/** Reading and filling PDF form fields, and writing marks onto pages. */
import { BlendMode, degrees, LineCapStyle, PDFCheckBox, PDFDropdown, PDFHexString, PDFName, PDFOptionList, PDFRadioGroup, PDFString, PDFTextField, rgb, StandardFonts, type PDFDocument, type PDFField, type PDFPage } from "@cantoo/pdf-lib";
import { flattenForms, rotationOf, shownSize, toPageSpace, undrawable } from "./more";

export type FormField = { name: string; label: string; /** 0-based pages it appears on. */ page: number; /** Share of the page as shown, from its top left. */ at: { x: number; y: number }; readOnly: boolean; required: boolean } & (
  | { kind: "text"; value: string; multiline: boolean; max?: number }
  | { kind: "check"; value: boolean }
  | { kind: "choice"; value: string[]; options: string[]; many: boolean; free: boolean });
export type FormValue = string | boolean | string[];

const spoken = (f: PDFField) => { const v = f.acroField.dict.lookup(PDFName.of("TU")); return v instanceof PDFString || v instanceof PDFHexString ? v.decodeText().trim() : ""; };

/** Fields in reading order. Buttons and signature fields can't be filled, so they are left out. */
export function readForm(doc: PDFDocument): FormField[] {
  const pages = doc.getPages(), out: FormField[] = [];
  const annots = pages.map(p => new Set(p.node.Annots()?.asArray().map(String) ?? []));
  for (const f of doc.getForm().getFields()) {
    const w = f.acroField.getWidgets()[0], ref = w && doc.context.getObjectRef(w.dict)?.toString();
    const page = Math.max(0, annots.findIndex(a => ref && a.has(ref))), r = w?.getRectangle() ?? { x: 0, y: 0, width: 0, height: 0 }, [sw, sh] = shownSize(pages[page]!);
    const box = pages[page]!.getCropBox(), px = r.x - box.x, py = r.y + r.height - box.y, turn = rotationOf(pages[page]!);
    const [vx, vy] = turn === 90 ? [py, sh - px] : turn === 180 ? [sw - px, sh - py] : turn === 270 ? [sw - py, px] : [px, py];
    const name = f.getName(), base = { name, label: spoken(f) || name.split(".").at(-1)!.replace(/\[\d+\]$/, "").replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"), page, at: { x: vx / sw, y: 1 - vy / sh }, readOnly: f.isReadOnly(), required: f.isRequired() };
    if (f instanceof PDFTextField) { let value = ""; try { value = f.getText() ?? ""; } catch { /* rich text: starts empty */ } out.push({ ...base, kind: "text", value, multiline: f.isMultiline(), max: f.getMaxLength() }); }
    else if (f instanceof PDFCheckBox) out.push({ ...base, kind: "check", value: f.isChecked() });
    else if (f instanceof PDFRadioGroup) out.push({ ...base, kind: "choice", value: [f.getSelected() ?? ""].filter(Boolean), options: f.getOptions(), many: false, free: false });
    else if (f instanceof PDFDropdown) out.push({ ...base, kind: "choice", value: f.getSelected(), options: f.getOptions(), many: false, free: f.isEditable() });
    else if (f instanceof PDFOptionList) out.push({ ...base, kind: "choice", value: f.getSelected(), options: f.getOptions(), many: f.isMultiselect(), free: false });
  }
  return out.sort((a, b) => a.page - b.page || Math.round(a.at.y * 50) - Math.round(b.at.y * 50) || a.at.x - b.at.x);
}

export async function fillForm(doc: PDFDocument, values: Map<string, FormValue>, flatten: boolean): Promise<void> {
  const form = doc.getForm(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [name, v] of values) {
    const f = form.getField(name);
    const bad = undrawable(font, (Array.isArray(v) ? v.join("") : String(v)).replace(/[\r\n\t]/g, ""));
    if (bad.length) throw new Error(`Form fields can hold only Latin letters. Change: ${bad.slice(0, 8).join(" ")} in “${name}”. For Telugu, Hindi and other scripts, use Annotate PDF to write on the page.`);
    if (f instanceof PDFTextField) f.setText(String(v) || undefined);
    else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
    else if (f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) { const list = v as string[]; if (!list.length) f.clear(); else if (f instanceof PDFOptionList) f.select(list); else f.select(list[0]!); }
  }
  form.updateFieldAppearances(font);
  if (flatten) flattenForms(doc);
}

// ---------------------------------------------------------------------------------------------
// Marks. Positions are points from the top left of the page as shown.

export type Pt = [x: number, y: number];
export type Mark = { page: number; color: string } & (
  | { kind: "text"; at: Pt; text: string; size: number }
  | { kind: "highlight" | "box"; from: Pt; to: Pt; width: number }
  | { kind: "line" | "arrow"; from: Pt; to: Pt; width: number }
  | { kind: "pen"; points: Pt[]; width: number });
/** A line of text drawn by the browser, for scripts the built-in fonts lack. */
export type DrawLine = (text: string, size: number, color: string) => Promise<{ png: Uint8Array; w: number; h: number; ascent: number }>;

export const LINE_HEIGHT = 1.25;
/** The two short strokes of an arrow head. */
export function arrowHead([x1, y1]: Pt, [x2, y2]: Pt, width: number): [Pt, Pt] {
  const a = Math.atan2(y2 - y1, x2 - x1), n = 6 + width * 3;
  return [2.6, -2.6].map(t => [x2 + n * Math.cos(a + t), y2 + n * Math.sin(a + t)] as Pt) as [Pt, Pt];
}
const colour = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

export async function drawMarks(doc: PDFDocument, marks: Mark[], drawLine: DrawLine): Promise<void> {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const m of marks) {
    const page: PDFPage = doc.getPage(m.page), [, h] = shownSize(page), at = ([x, y]: Pt) => { const [px, py] = toPageSpace(page, x, h - y); return { x: px, y: py }; };
    const color = colour(m.color), stroke = (a: Pt, b: Pt, thickness: number) => page.drawLine({ start: at(a), end: at(b), thickness, color, lineCap: LineCapStyle.Round });
    if (m.kind === "text") {
      const rotate = degrees(rotationOf(page));
      for (const [i, line] of m.text.split("\n").entries()) {
        if (!line.trim()) continue;
        const base: Pt = [m.at[0], m.at[1] + m.size * (0.95 + i * LINE_HEIGHT)];
        if (!undrawable(font, line).length) page.drawText(line, { ...at(base), size: m.size, font, color, rotate });
        else { const p = await drawLine(line, m.size, m.color); page.drawImage(await doc.embedPng(p.png), { ...at([base[0], base[1] + p.h - p.ascent]), width: p.w, height: p.h, rotate }); }
      }
    } else if (m.kind === "highlight" || m.kind === "box") {
      const a = at(m.from), b = at(m.to), r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
      page.drawRectangle(m.kind === "box" ? { ...r, borderColor: color, borderWidth: m.width } : { ...r, color, blendMode: BlendMode.Multiply });
    } else if (m.kind === "pen") for (let i = 1; i < m.points.length; i++) stroke(m.points[i - 1]!, m.points[i]!, m.width);
    else { stroke(m.from, m.to, m.width); if (m.kind === "arrow") for (const p of arrowHead(m.from, m.to, m.width)) stroke(m.to, p, m.width); }
  }
}

/** Share of a page's pixels that differ clearly from its background, in thousandths. A small `gap` also counts faint marks. */
export function inkOf(data: Uint8ClampedArray, gap = 48): number {
  // The commonest brightness is the paper, which in scans is often grey or cream.
  const seen = new Uint32Array(32), light = (i: number) => (data[i]! * 3 + data[i + 1]! * 6 + data[i + 2]!) / 10;
  for (let i = 0; i < data.length; i += 4) seen[light(i) >> 3]!++;
  const paper = seen.indexOf(Math.max(...seen)) * 8 + 4; let ink = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.abs(light(i) - paper) > gap) ink++;
  return ink / (data.length / 4) * 1000;
}

/** What was found on a page. `text` is null when words are drawn but can't be read. */
export interface PageSigns { text: string | null; extras: boolean; pictures: boolean; ink: number; faint: number }
/**
 * Decides if a page may be deleted as blank. Losing a page is worse than keeping an empty one, so only a page
 * with nothing at all is "blank"; anything doubtful is "unsure" and stays unless the person picks it.
 */
export function judgePage(p: PageSigns): { state: "blank" | "unsure" | "keep"; reason: string } {
  if (p.text?.trim()) return { state: "keep", reason: "has text" };
  if (p.extras) return { state: "keep", reason: "has a form field, note or link" };
  if (p.text === null) return { state: "keep", reason: "has letters that can't be read as text" };
  if (p.ink > 2) return { state: "keep", reason: "has a picture, drawing or scan" };
  if (p.ink > 0 || p.faint > 0) return { state: "unsure", reason: "No text, but there are small or faint marks" };
  if (p.pictures) return { state: "unsure", reason: "No text, but there is a picture that looks empty" };
  return { state: "blank", reason: "No text, pictures or marks" };
}
