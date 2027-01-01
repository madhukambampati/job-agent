import { beginToolOperation } from "@platform/core";
import { useMemo, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { openPdf, savePdf, stampPdf, type Stamp, type StampPosition } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";
import { usePdfOutput } from "../components/usePdfOutput";
import { englishPdfText } from "../engine/messages";
import { PagesField, usePagesValue } from "../components/pages-field";

export type StampMode = "watermark" | "header-footer" | "date" | "bates";

const POSITIONS: [StampPosition, string][] = [
  ["top-left", "Top left"], ["top-center", "Top centre"], ["top-right", "Top right"],
  ["center", "Centre"],
  ["bottom-left", "Bottom left"], ["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"],
];
// A date input holds a local calendar day. UTC can already be on a different day.
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Text stamped on pages: watermarks, headers and footers, dates and Bates numbers. */
export default function StampPdf({ mode }: { mode: StampMode }) {
  const translate = useToolText();
  const tx = mode === "watermark" ? translate : englishPdfText;
  const list = usePdfList(false);
  const it = list.ready[0];
  const [text, setText] = useState(mode === "watermark" ? "CONFIDENTIAL" : "");
  const [diagonal, setDiagonal] = useState(true);
  const [opacity, setOpacity] = useState(mode === "watermark" ? 0.25 : 1);
  const [size, setSize] = useState(mode === "watermark" ? 60 : mode === "bates" ? 10 : 9);
  const [color, setColor] = useState(mode === "watermark" ? "#cc0000" : "#333333");
  const [bold, setBold] = useState(mode === "watermark");
  const [position, setPosition] = useState<StampPosition>(mode === "date" ? "top-right" : "bottom-right");
  const [hf, setHf] = useState({ "top-left": "{file}", "top-center": "", "top-right": "{date}", "bottom-left": "", "bottom-center": "Page {n} of {total}", "bottom-right": "" } as Record<string, string>);
  const [date, setDate] = useState(today);
  const [datePrefix, setDatePrefix] = useState("");
  const [bates, setBates] = useState({ prefix: "DOC-", start: 1, digits: 6, suffix: "" });
  // Leave space for the 24 pt baseline used by Add Page Numbers.
  const [footerMargin, setFooterMargin] = useState(44);
  const [pagesText, setPagesText] = useState("");
  const [busy, setBusy] = useState(false);
  const inputs = [list.items, mode, text, diagonal, opacity, size, color, bold, position, hf, date, datePrefix, bates, pagesText, footerMargin];
  const [result, setResult] = usePdfOutput<(PdfResult & { count: number; last: string }) | null>(inputs, null);
  const [error, setError] = usePdfOutput<unknown>(inputs, null);
  const pv = usePagesValue(pagesText, it?.pages, true, tx);
  // Keep the downloaded file and its user-entered text unchanged when the interface language switches.
  const results = useMemo(() => {
    if (!result) return [];
    const { count, last, name, blob } = result;
    const note = count === 1 ? tx("1 page stamped") : tx("{count} pages stamped", { count });
    return [{ operation: result.operation, name, blob, note: last ? `${note}, last number ${last}` : note }];
  }, [result, tx]);
  const resetOutput = () => { setResult(null); setError(null); };

  const stamps = (): Stamp[] => {
    if (mode === "watermark") return [{ position: "center", text }];
    if (mode === "header-footer") return Object.entries(hf).filter(([, t]) => t.trim()).map(([p, t]) => ({ position: p as StampPosition, text: t }));
    if (mode === "date") return [{ position, text: `${datePrefix}${datePrefix && !datePrefix.endsWith(" ") ? " " : ""}{date}` }];
    return [{ position, text: "{bates}" }];
  };
  const nothing = !stamps().some((s) => s.text.trim());

  const run = async () => {
    if (!it?.bytes) return;
    const operation = beginToolOperation();
    setBusy(true); resetOutput();
    try {
      const doc = await openPdf(it.bytes, it.password);
      const n = await stampPdf(doc, {
        stamps: stamps(), fontSize: size, opacity, color, bold, margin: mode === "watermark" ? 0 : 24,
        footerMargin: mode === "header-footer" ? footerMargin : undefined,
        angle: mode === "watermark" && diagonal ? 45 : 0, pages: pv.set ?? undefined, date, file: it.file.name,
        bates: mode === "bates" ? bates : undefined,
      });
      const last = mode === "bates" ? `${bates.prefix}${String(bates.start + n - 1).padStart(bates.digits, "0")}${bates.suffix}` : "";
      setResult({ operation, name: outName(it.file.name, `-${mode}`), blob: pdfBlob(await savePdf(doc)), count: n, last });
    } catch (e) {
      operation.failure();
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const posSelect = (
    <Field label="Position">{(p) => <select {...p} className={inputClass} value={position} onChange={(e) => setPosition(e.target.value as StampPosition)}>{POSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
  );

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label={tx("Choose a PDF")} onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && (
        <section aria-labelledby="stamp-options" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="stamp-options" className="font-semibold">{tx("What to add")}</h2>
          {mode === "watermark" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx("Watermark text")}>{(p) => <input {...p} className={inputClass} dir="auto" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} />}</Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={diagonal} onChange={(e) => setDiagonal(e.target.checked)} /> {tx("Diagonal")}</label>
            </div>
          )}
          {mode === "header-footer" && (
            <>
              <p className="text-sm text-muted-foreground">Leave a box empty to print nothing there. You can use {"{n}"} (page number), {"{total}"} (page count), {"{date}"} and {"{file}"} (file name).</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {(["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const).map((k) => (
                  <Field key={k} label={POSITIONS.find((x) => x[0] === k)![1]}>{(p) => <input {...p} className={inputClass} value={hf[k]} maxLength={120} onChange={(e) => setHf({ ...hf, [k]: e.target.value })} />}</Field>
                ))}
              </div>
              <Field label="Footer distance from bottom edge" className="max-w-xs">
                {(p) => <select {...p} className={inputClass} value={footerMargin} onChange={e => setFooterMargin(Number(e.target.value))}>
                  {[12, 24, 36, 44, 54, 72].map(pt => <option key={pt} value={pt}>{pt} pt</option>)}
                </select>}
              </Field>
              <p className="text-sm text-muted-foreground">Check the result for overlap with existing text. If the PDF already has page numbers, clear the bottom centre field or move the footer to a free area.</p>
              <Field label="Date for {date}" className="max-w-48">{(p) => <input {...p} type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value || today())} />}</Field>
            </>
          )}
          {mode === "date" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Date">{(p) => <input {...p} type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value || today())} />}</Field>
              <Field label="Text before the date (optional)">{(p) => <input {...p} className={inputClass} value={datePrefix} maxLength={60} onChange={(e) => setDatePrefix(e.target.value)} placeholder="Received:" />}</Field>
              {posSelect}
            </div>
          )}
          {mode === "bates" && (
            <div className="grid gap-3 sm:grid-cols-5">
              <Field label="Prefix">{(p) => <input {...p} className={inputClass} value={bates.prefix} maxLength={30} onChange={(e) => setBates({ ...bates, prefix: e.target.value })} />}</Field>
              <Field label="First number">{(p) => <input {...p} inputMode="numeric" className={inputClass} value={bates.start} onChange={(e) => setBates({ ...bates, start: Math.max(0, Math.min(99_999_999, Number(e.target.value.replace(/\D/g, "")) || 0)) })} />}</Field>
              <Field label="Digits">{(p) => <select {...p} className={inputClass} value={bates.digits} onChange={(e) => setBates({ ...bates, digits: Number(e.target.value) })}>{[3, 4, 5, 6, 7, 8].map((d) => <option key={d} value={d}>{d}</option>)}</select>}</Field>
              <Field label="Suffix">{(p) => <input {...p} className={inputClass} value={bates.suffix} maxLength={30} onChange={(e) => setBates({ ...bates, suffix: e.target.value })} />}</Field>
              {posSelect}
              <p className="text-sm text-muted-foreground sm:col-span-5">First page: <strong>{bates.prefix}{String(bates.start).padStart(bates.digits, "0")}{bates.suffix}</strong></p>
            </div>
          )}
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{tx("Look and pages")}</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <Field label={tx("Text size")}>{(p) => <select {...p} className={inputClass} value={size} onChange={(e) => setSize(Number(e.target.value))}>{[8, 9, 10, 11, 12, 14, 18, 24, 36, 48, 60, 72, 96].map((s) => <option key={s} value={s}>{tx("{size} pt", { size: s })}</option>)}</select>}</Field>
              <Field label={tx("Colour")}>{(p) => <input {...p} type="color" className="h-10 w-full rounded border" value={color} onChange={(e) => setColor(e.target.value)} />}</Field>
              <Field label={tx("Opacity")}>{(p) => <select {...p} className={inputClass} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))}>{[1, 0.75, 0.5, 0.35, 0.25, 0.15].map((o) => <option key={o} value={o}>{tx("{value}%", { value: Math.round(o * 100) })}</option>)}</select>}</Field>
              <label className="flex items-end gap-2 pb-2"><input type="checkbox" className="accent-[var(--primary)]" checked={bold} onChange={(e) => setBold(e.target.checked)} /> {tx("Bold")}</label>
            </div>
            <div className="mt-3"><PagesField label={tx("Only these pages (empty for all)")} value={pagesText} onChange={setPagesText} error={pv.error} /></div>
          </details>
          <p className="text-xs text-muted-foreground">{tx("The built-in PDF font covers Latin letters, digits and common punctuation. Text is added on top of the page and can be selected in the result.")}</p>
          <Button variant="primary" disabled={busy || nothing || !!pv.error} onClick={() => void run()}>{busy ? tx("Adding…") : mode === "watermark" ? tx("Add watermark") : mode === "header-footer" ? "Add header and footer" : mode === "date" ? "Add date" : "Add Bates numbers"}</Button>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="stamped.zip" error={error ? errorText(error, tx) : null} />
    </div>
  );
}
