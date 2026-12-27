/** One entry point for every document that becomes a PDF by being typeset here. */
import { unzip } from "fflate";
import { listZip } from "@platform/image-tools/engine";
import { newPdf, savePdf } from "../engine/pdf";
import { DocxError, type Parts } from "../engine/docx";
import { typeset, MAX_DOCX_PAGES } from "../engine/docx-pdf";
import { decodeText, readEpub, type DomEnv, type Read } from "../engine/epub";
import { pageOf, type PageSize } from "../engine/html-doc";
import { comicPages, htmlText, readMarkdown, readSheets, readable, readText, readWebPage } from "../engine/reflow";
import { readOdt } from "../engine/odt";
import { readRtf } from "../engine/rtf";
import { readPptx } from "../engine/pptx";
import { browserText, jpeg, openDocx, png, preparePictures, redraw, turned } from "./docx";

export type FileKind = "epub" | "docx" | "pptx" | "odt" | "rtf" | "html" | "markdown" | "text" | "sheet" | "comic";
export interface ConvertOptions { page: "auto" | PageSize; size: "small" | "medium" | "large"; pageNumbers: boolean; header: boolean; expected?: FileKind }
export interface Converted { blob: Blob; pages: number; notes: string[] }

const MB = 1024 * 1024;
export const MAX_FILE = 100 * MB;
const MAX_EXPANDED = 500 * MB, MAX_TEXT = 20 * MB;
// Parsed pages never run, but the browser would still report each inline event handler as blocked.
const quiet = (text: string) => text.replace(/<[a-z][^<>]*>/gi, tag => tag.replace(/(\s)(on[a-z]+\s*=)/gi, "$1data-$2"));
const dom: DomEnv = { parse: (text, type) => new DOMParser().parseFromString(type === "application/xml" ? text : quiet(text), type) };
const ext = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
const starts = (b: Uint8Array, s: string) => [...s].every((c, i) => b[i] === c.charCodeAt(0));

export async function openZip(bytes: Uint8Array, wanted: (name: string) => boolean): Promise<Parts> {
  let total = 0;
  return new Promise((resolve, reject) => unzip(bytes, { filter: f => !f.name.endsWith("/") && wanted(f.name) && (total += f.originalSize) <= MAX_EXPANDED }, (e, data) =>
    e ? reject(new DocxError("This file is damaged and can't be read.")) : total > MAX_EXPANDED ? reject(new DocxError("This file unpacks to too much data to open safely.")) : resolve(data)));
}

/** Tells the kind of file by its contents, and by its name only for plain text formats. */
export function kindOf(name: string, b: Uint8Array): FileKind {
  const e = ext(name);
  if (starts(b, "PK")) {
    const zip = listZip(b), has = (n: string) => zip?.entries.some(x => x.name === n) ?? false;
    if (!zip) throw new DocxError("This file is damaged and can't be read.");
    if (zip.totalEntries > 20_000 || zip.totalSize > MAX_EXPANDED) throw new DocxError("This file unpacks to too much data to open safely.");
    if (has("META-INF/container.xml")) return "epub";
    if (has("word/document.xml") || zip.entries.some(x => /^word\//.test(x.name))) return "docx";
    if (zip.entries.some(x => /^xl\/workbook\./.test(x.name))) return "sheet";
    if (zip.entries.some(x => /^ppt\//.test(x.name))) return "pptx";
    if (has("content.xml")) return "odt";
    if (e === "cbz" || (zip.entries.some(x => /\.(jpe?g|png|webp|gif|avif)$/i.test(x.name)) && e === "zip")) return "comic";
    throw new DocxError("This kind of file can't be converted here.");
  }
  if (starts(b, "{\\rtf")) return "rtf";
  if (starts(b, "%PDF-")) throw new DocxError("This is already a PDF.");
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) throw new DocxError("This is an old Office file (.doc, .xls or .ppt) or a password-protected one. Open it, remove any password, and save it as .docx, .xlsx or .pptx first.");
  if (starts(b.subarray(60, 68), "BOOKMOBI") || /^(azw3?|azw4|kfx|mobi|prc|kpf)$/.test(e)) throw new DocxError("Kindle books aren't supported. Most are sold with copy protection. If the shop or author offers an EPUB without protection, use that.");
  if (starts(b, "Rar!") || e === "cbr") throw new DocxError("This archive uses RAR (.cbr). Unpack it and make a .cbz (ZIP) instead.");
  if (jpeg(b) || png(b) || starts(b, "GIF8") || starts(b.subarray(8, 12), "WEBP")) throw new DocxError("For photos and pictures, use Images to PDF.");
  if (/^(html?|xhtml)$/.test(e)) return "html";
  if (/^(md|markdown|mdown|mkd)$/.test(e)) return "markdown";
  if (/^(csv|tsv|json)$/.test(e)) return "sheet";
  if (/^(txt|text|log)$/.test(e) || !e) return "text";
  if (/^(epub|docx|docm|xlsx|xlsm|pptx|odt|cbz|rtf)$/.test(e)) throw new DocxError(`This file is damaged, or it isn't really a .${e} file.`);
  throw new DocxError(`.${e} files can't be converted here.`);
}

const SIZES = { small: 10, medium: 11.5, large: 14.5 };
const LANDSCAPE_FREE = new Set<FileKind>(["docx", "pptx", "odt", "rtf"]);

export async function convertFile(file: File, o: ConvertOptions, status: (text: string) => void): Promise<Converted & { kind: FileKind }> {
  if (!file.size) throw new DocxError("This file is empty.");
  if (file.size > MAX_FILE) throw new DocxError("This file is larger than 100 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer()), kind = kindOf(file.name, bytes);
  if (o.expected && kind !== o.expected) throw new DocxError("The contents do not match this converter. Use File to PDF for other formats.");
  if (kind === "comic") return { kind, ...await comic(bytes, status) };
  if (/^(html|markdown|text)$/.test(kind) && file.size > MAX_TEXT) throw new DocxError("This text file is larger than 20 MB.");
  const page = o.page === "auto" ? kind === "epub" ? "a5" : "a4" : o.page;
  const flow = { page: pageOf(page, false, kind === "sheet" ? 36 : undefined), size: SIZES[o.size], pageNumbers: o.pageNumbers };
  let read: Read;
  if (kind === "docx") read = await openDocx(file);
  else if (kind === "pptx") { const parts = await openZip(bytes, n => /^(_rels\/|docProps\/core\.xml|ppt\/)/.test(n) && !/^ppt\/(embeddings|fonts|activeX|notesSlides|comments)\/|\.(mp4|m4v|mov|wmv|avi|mp3|m4a|wav)$/i.test(n)); read = { parts, model: readPptx(parts, xml => dom.parse(xml, "application/xml")) }; }
  else if (kind === "odt") read = readOdt(await openZip(bytes, n => /^(content|styles|meta)\.xml$|^META-INF\/manifest\.xml$|^Pictures\/|^media\/|^ObjectReplacements\//.test(n)), dom);
  else if (kind === "epub") read = await readEpub(await openZip(bytes, n => !/\.(otf|ttf|woff2?|mp3|mp4|m4a|ogg|wav|js)$/i.test(n)), dom, flow, async (n, of) => { status(`${file.name}: reading part ${n} of ${of}…`); if (n % 10 === 0) await new Promise(r => setTimeout(r)); });
  else if (kind === "rtf") read = readRtf(bytes, dom);
  else if (kind === "html") read = readWebPage(readable(htmlText(bytes)), dom, flow);
  else if (kind === "markdown") read = await readMarkdown(bytes, dom, flow);
  else if (kind === "text") read = readText(bytes, flow);
  else {
    const { SheetError, textToRows } = await import("@platform/data-lab/excel-engine");
    let hidden = false;
    try {
      const sheets = starts(bytes, "PK")
        ? await (await import("@platform/data-lab/excel-files")).readExcel(file, { onHidden: () => { hidden = true; } })
        : [{ name: "", rows: textToRows(decodeText(bytes), false).rows }];
      if (hidden && !sheets.some(s => s.rows.length)) throw new DocxError("No filled cells are visible. Unhide the data you need in Excel and save the workbook first.");
      read = readSheets(await Promise.all(sheets.map(async s => ({ name: s.name, rows: await textRows(s.rows) }))), { ...flow, header: o.header });
      if (hidden) read.model.warnings.push("Hidden sheets, rows and columns were left out of the PDF.");
      if (sheets.some(s => "missingResults" in s && s.missingResults)) {
        read.model.warnings.push("Some formulas had no saved result. The PDF marks those cells as [No saved result]. Recalculate and save the spreadsheet to include those values.");
      }
    } catch (e) {
      if (e instanceof SheetError) throw new DocxError(e.message);
      throw e;
    }
  }
  const made = await draw(read, LANDSCAPE_FREE.has(kind) && kind !== "pptx" && o.page !== "auto" ? o.page : "document", text => status(`${file.name}: ${text}`), kind === "epub");
  return { kind, ...made };
}

async function draw({ model, parts }: Read, pageSize: "document" | PageSize, status: (text: string) => void, author = false): Promise<Converted> {
  const { pictures, skipped } = await preparePictures(model, parts);
  const env = await browserText(model, n => status(`page ${n}…`));
  const { doc, pages, drawn } = await typeset(model, { family: "auto", pageSize, pictures }, env);
  if (author && model.author) doc.setAuthor(model.author);
  status("saving…");
  const notes = [...model.warnings];
  if (skipped) notes.push(`${skipped} picture${skipped === 1 ? "" : "s"} couldn't be read and ${skipped === 1 ? "was" : "were"} left out.`);
  if (drawn) notes.push("Some words use letters the standard PDF fonts don't have. They look right, but are pictures, so they can't be searched or copied.");
  return { blob: new Blob([await savePdf(doc) as BlobPart], { type: "application/pdf" }), pages, notes };
}

/** HTML written by one of our own tools, with its pictures by name, as a PDF. */
export async function htmlToPdf(html: string, o: { css?: string; files?: Parts; page?: PageSize; landscape?: boolean; size?: number; pageNumbers?: boolean; margin?: number; footer?: string } = {}, status: (text: string) => void = () => {}): Promise<Converted> {
  const flow = { page: pageOf(o.page ?? "a4", !!o.landscape, o.margin), size: o.size ?? 11, pageNumbers: !!o.pageNumbers, ...(o.footer ? { footer: o.footer } : {}) };
  return draw(readWebPage(html, dom, flow, o.css, o.files), "document", status);
}

async function textRows(rows: (string | number | boolean | Date | null)[][]) {
  const { dateText } = await import("@platform/data-lab/excel-engine");
  return rows.map(r => r.map(v => v instanceof Date ? dateText(v) : v));
}

/** Each picture of a comic becomes a page of its own shape. */
async function comic(bytes: Uint8Array, status: (text: string) => void): Promise<Converted> {
  const parts = await openZip(bytes, n => /\.(jpe?g|png|webp|gif|avif)$/i.test(n)), names = comicPages(parts);
  if (names.length > MAX_DOCX_PAGES) throw new DocxError(`This comic has more than ${MAX_DOCX_PAGES.toLocaleString("en")} pages.`);
  const doc = await newPdf();
  let skipped = 0;
  for (const [i, n] of names.entries()) {
    status(`Page ${i + 1} of ${names.length}…`);
    try {
      const b = parts[n]!, asIs = (jpeg(b) && !turned(b)) || png(b);
      const image = asIs && jpeg(b) ? await doc.embedJpg(b) : await doc.embedPng(asIs ? b : await redraw(b, jpeg(b) ? "image/jpeg" : `image/${ext(n)}`));
      const w = 595.28, h = w * image.height / image.width;
      doc.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
    } catch { skipped++; }
    delete parts[n];
    await new Promise(r => setTimeout(r));
  }
  if (!doc.getPageCount()) throw new DocxError("None of the pictures in this archive could be read.");
  return { blob: new Blob([await savePdf(doc) as BlobPart], { type: "application/pdf" }), pages: doc.getPageCount(), notes: skipped ? [`${skipped} picture${skipped === 1 ? "" : "s"} couldn't be read and ${skipped === 1 ? "was" : "were"} left out.`] : [] };
}
