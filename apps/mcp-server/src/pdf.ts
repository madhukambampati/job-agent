/** The PDF tools, working on files the agent names. Same engine as the web pages (pdf-lib). */
import { basename, dirname, extname, join } from "node:path";
import type { PDFDocument } from "@cantoo/pdf-lib";
import * as P from "@platform/pdf-tools/engine";
import { readImageInfo, sniff } from "@platform/image-tools/engine";
import { bool, kb, num, readFile, str, writeFile } from "./files";
import { encodePng } from "./png";
import { ok, ToolError, type Args, type JsonSchema, type Result, type Tool } from "./types";

type Props = JsonSchema["properties"];

const FILE = { type: "string", description: "Path of the PDF." };
const PASSWORD = { type: "string", description: "Password, if the PDF needs one to open." };
const OUTPUT = { type: "string", description: "Path for the new PDF. Default: next to the input, with a suffix." };
const OVERWRITE = { type: "boolean", default: false, description: "Replace the output file if it exists." };
const PAGES = (what: string) => ({ type: "string", description: `${what}, 1-based, e.g. "1-3, 5, 8-" ("8-" means to the end).` });
const PAPERS = Object.keys(P.PAPER);

function schema(props: Props, required: string[]): JsonSchema {
  return { type: "object", properties: props, required, additionalProperties: false };
}

function checkArgs(args: Args, s: JsonSchema) {
  const unknown = Object.keys(args).filter((k) => !(k in s.properties));
  if (unknown.length) throw new ToolError(`Unknown argument${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Accepted: ${Object.keys(s.properties).join(", ")}.`);
}

async function open(args: Args, key = "file"): Promise<{ doc: PDFDocument; bytes: Uint8Array; path: string }> {
  const path = str(args, key);
  const bytes = readFile(path);
  try {
    return { doc: await P.openPdf(bytes, typeof args.password === "string" && args.password ? args.password : undefined), bytes, path };
  } catch (e) {
    if (e instanceof P.PdfError) throw new ToolError(`${path}: ${e.message}${e.code === "needs-password" ? ' Pass it as "password".' : ""}`);
    throw e;
  }
}

function outPath(args: Args, input: string, suffix: string, ext = ".pdf"): string {
  const given = typeof args.output === "string" && args.output ? args.output : "";
  if (given) return given;
  return join(dirname(input), `${basename(input, extname(input))}-${suffix}${ext}`);
}

async function save(doc: PDFDocument, args: Args, input: string | string[], suffix: string, extra?: P.SaveOptions): Promise<string> {
  return writePdf(await P.savePdf(doc, extra), doc.getPageCount(), args, input, suffix);
}

function writePdf(bytes: Uint8Array, pages: number, args: Args, input: string | string[], suffix: string): string {
  const inputs = Array.isArray(input) ? input : [input];
  const full = writeFile(outPath(args, inputs[0] ?? "document.pdf", suffix), bytes, { overwrite: args.overwrite === true, inputs });
  return `Saved ${full} (${pages} page${pages === 1 ? "" : "s"}, ${kb(bytes.length)}).`;
}

function pageSet(args: Args, key: string, count: number, required: boolean): number[] {
  const text = typeof args[key] === "string" ? (args[key] as string).trim() : "";
  if (!text) {
    if (required) throw new ToolError(`"${key}" is required, e.g. "1-3, 5".`);
    return [];
  }
  const r = P.parseRanges(text, count);
  if (!r.ok) throw new ToolError(`"${key}": ${r.error}`);
  return r.ranges.flat();
}

function paper(args: Args, key: string, def: string): [number, number] {
  const name = typeof args[key] === "string" && args[key] ? String(args[key]) : def;
  const size = P.PAPER[name];
  if (!size) throw new ToolError(`"${key}" must be one of ${PAPERS.join(", ")}.`);
  return size;
}

function make(name: string, title: string, description: string, props: Props, required: string[], run: (a: Args) => Promise<string>, readOnly = false): Tool {
  const inputSchema = schema(props, required);
  return {
    name, title, description, group: "pdf", inputSchema, readOnly,
    call: async (args): Promise<Result> => { checkArgs(args, inputSchema); return ok(await run(args)); },
  };
}

const date = () => new Date().toISOString().slice(0, 10);

export function pdfTools(): Tool[] {
  return [
    make("pdf-info", "PDF information", "Page count, page sizes, PDF version, metadata (title, author, software, dates), fonts, attachments, forms, signatures, JavaScript, and what takes up the space. Reads only.",
      { file: FILE, password: PASSWORD }, ["file"], async (a) => {
        const { doc, bytes, path } = await open(a);
        const scan = P.scanPdf(bytes);
        const meta = P.readMetadata(doc);
        const r = P.inspectPdf(doc, bytes);
        const sizes = new Map<string, number>();
        for (const p of r.pages) { const k = `${Math.round(p.width)} × ${Math.round(p.height)} pt (${p.paper}${p.rotation ? `, rotated ${p.rotation}°` : ""})`; sizes.set(k, (sizes.get(k) ?? 0) + 1); }
        const lines = [
          `File: ${path} (${kb(bytes.length)})`,
          `PDF version: ${r.version}`,
          `Pages: ${r.pages.length}`,
          ...[...sizes].map(([k, n]) => `  ${n} × ${k}`),
          `Encrypted: ${scan.encrypted ? "yes" : "no"} · Digitally signed: ${scan.signed ? "yes (editing invalidates the signature)" : "no"} · Saved ${scan.revisions} time${scan.revisions === 1 ? "" : "s"}`,
          `JavaScript: ${scan.hasJavaScript ? "yes" : "no"} · Forms: ${r.hasForms ? "yes" : "no"} · Tagged: ${r.tagged ? "yes" : "no"} · Fast web view: ${r.linearized ? "yes" : "no"}`,
          `Metadata: ${Object.keys(meta.info).length ? Object.entries(meta.info).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(", ") : "none"}${meta.hasXmp ? " (plus XMP)" : ""}`,
          `Fonts (${r.fonts.length}): ${r.fonts.map((f) => `${f.name} [${f.type}${f.embedded ? "" : ", not embedded"}]`).join(", ") || "none"}`,
          `Attachments (${r.attachments.length}): ${r.attachments.map((x) => `${x.name} (${kb(x.size)})`).join(", ") || "none"}`,
          `Annotations: ${Object.entries(r.annotations).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`,
          `Colour spaces: ${Object.entries(r.colorSpaces).map(([k, n]) => `${k} ${n}`).join(", ") || "none found"}`,
          `Space used: images ${kb(r.size.images)} (${r.size.imageCount}), fonts ${kb(r.size.fonts)}, page content ${kb(r.size.content)}, attachments ${kb(r.size.attachments)}, metadata ${kb(r.size.metadata)}, other ${kb(r.size.other)}`,
        ];
        return lines.join("\n");
      }, true),

    make("pdf-merge", "Merge PDFs", "Join PDFs into one, in the order given. Links inside each file keep working; bookmarks are not carried over.",
      { files: { type: "array", items: { type: "string" }, minItems: 2, description: "Paths of the PDFs, in order." }, output: { ...OUTPUT, description: "Path for the merged PDF. Default: <first>-merged.pdf." }, overwrite: OVERWRITE }, ["files"], async (a) => {
        const files = a.files;
        if (!Array.isArray(files) || files.length < 2 || !files.every((f) => typeof f === "string")) throw new ToolError('"files" must list at least two PDF paths.');
        const docs: PDFDocument[] = [];
        for (const f of files as string[]) docs.push((await open({ file: f })).doc);
        return save(await P.mergePdfs(docs), a, files as string[], "merged");
      }),

    make("pdf-extract-pages", "Extract pages", "A new PDF with only the pages chosen, in the order typed (pages can repeat: \"3, 1, 2\" reorders).",
      { file: FILE, pages: PAGES("Pages to keep"), password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file", "pages"], async (a) => {
        const { doc, path } = await open(a);
        const picks = pageSet(a, "pages", doc.getPageCount(), true);
        return save(await P.pickPages(doc, picks.map((index) => ({ index }))), a, path, "pages");
      }),

    make("pdf-delete-pages", "Delete pages", "A copy of the PDF without the pages listed.",
      { file: FILE, pages: PAGES("Pages to remove"), password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file", "pages"], async (a) => {
        const { doc, path } = await open(a);
        const n = doc.getPageCount();
        const order = P.deleteOrder(n, new Set(pageSet(a, "pages", n, true)));
        if (!order.length) throw new ToolError("That would remove every page.");
        return save(await P.pickPages(doc, order.map((index) => ({ index }))), a, path, "trimmed");
      }),

    make("pdf-split", "Split PDF", 'Split into several PDFs: by ranges ("1-3, 4-6" gives two files) or every N pages. Files are written to a folder.',
      { file: FILE, ranges: { type: "string", description: 'Ranges, one file each, e.g. "1-3, 4-6, 7-". Give this or every.' }, every: { type: "integer", minimum: 1, description: "Pages per file. Give this or ranges." }, output_dir: { type: "string", description: "Folder for the files. Default: next to the input." }, password: PASSWORD, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const n = doc.getPageCount();
        let groups: number[][];
        if (a.every !== undefined && a.ranges) throw new ToolError('Give "ranges" or "every", not both.');
        if (a.every !== undefined) groups = P.everyN(n, num(a, "every", 1, 1, n));
        else if (typeof a.ranges === "string" && a.ranges.trim()) {
          const r = P.parseRanges(a.ranges, n);
          if (!r.ok) throw new ToolError(`"ranges": ${r.error}`);
          groups = r.ranges;
        } else throw new ToolError('Give "ranges" (e.g. "1-3, 4-") or "every" (e.g. 2).');
        const dir = typeof a.output_dir === "string" && a.output_dir ? a.output_dir : dirname(path);
        const stem = basename(path, extname(path));
        const width = String(groups.length).length;
        const lines: string[] = [];
        for (let k = 0; k < groups.length; k++) {
          const g = groups[k]!;
          const part = await P.pickPages(await P.openPdf(readFile(path), typeof a.password === "string" ? a.password : undefined), g.map((index) => ({ index })));
          const bytes = await P.savePdf(part);
          const full = writeFile(join(dir, `${stem}-part${String(k + 1).padStart(width, "0")}.pdf`), bytes, { overwrite: a.overwrite === true, inputs: [path] });
          lines.push(`${full}: pages ${P.describePages(g)} (${kb(bytes.length)})`);
        }
        return `Wrote ${groups.length} file${groups.length === 1 ? "" : "s"}:\n${lines.join("\n")}`;
      }),

    make("pdf-rotate", "Rotate pages", "Turn pages clockwise by 90, 180 or 270 degrees (all pages, or those listed). Lossless.",
      { file: FILE, angle: { type: "integer", enum: [90, 180, 270], default: 90, description: "Clockwise degrees." }, pages: PAGES("Pages to rotate (default: all)"), password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const angle = num(a, "angle", 90);
        if (![90, 180, 270].includes(angle)) throw new ToolError('"angle" must be 90, 180 or 270.');
        const list = pageSet(a, "pages", doc.getPageCount(), false);
        P.rotatePages(doc, list.length ? list : doc.getPageIndices(), angle as 90 | 180 | 270);
        return save(doc, a, path, "rotated");
      }),

    make("pdf-reverse", "Reverse page order", "Last page first. Lossless.",
      { file: FILE, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        return save(await P.pickPages(doc, P.reverseOrder(doc.getPageCount()).map((index) => ({ index }))), a, path, "reversed");
      }),

    make("pdf-interleave", "Interleave scanned fronts and backs", "Combine a PDF of front sides and a PDF of back sides into one, alternating pages (for one-sided scanners).",
      { fronts: { type: "string", description: "PDF of the front sides." }, backs: { type: "string", description: "PDF of the back sides." }, backs_reversed: { type: "boolean", default: true, description: "The backs were scanned last page first (the stack turned over)." }, output: OUTPUT, overwrite: OVERWRITE }, ["fronts", "backs"], async (a) => {
        const f = await open(a, "fronts"), b = await open(a, "backs");
        const out = await P.newPdf();
        for (const step of P.interleaveOrder(f.doc.getPageCount(), b.doc.getPageCount(), bool(a, "backs_reversed", true))) {
          await P.pickPages(step.doc === 0 ? f.doc : b.doc, [{ index: step.index }], out);
        }
        return save(out, a, [f.path, b.path], "interleaved");
      }),

    make("pdf-page-numbers", "Add page numbers", 'Number the pages, e.g. "Page {n} of {total}", in a corner or the middle of the top or bottom edge.',
      {
        file: FILE,
        position: { type: "string", enum: ["bottom-center", "bottom-right", "bottom-left", "top-center", "top-right", "top-left"], default: "bottom-center" },
        format: { type: "string", default: "{n}", description: 'Text with {n} and {total}, e.g. "Page {n} of {total}".' },
        start: { type: "integer", default: 1, description: "Number of the first numbered page." },
        skip: PAGES("Pages to leave unnumbered, e.g. a cover"),
        count_skipped: { type: "boolean", default: true, description: "Skipped pages still count towards the numbers." },
        font_size: { type: "number", default: 11, minimum: 6, maximum: 48 },
        margin: { type: "number", default: 28, minimum: 0, maximum: 200, description: "Distance from the edge, in points." },
        password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE,
      }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        await P.addPageNumbers(doc, {
          position: (typeof a.position === "string" ? a.position : "bottom-center") as P.NumberPosition,
          format: typeof a.format === "string" && a.format ? a.format : "{n}",
          start: num(a, "start", 1, -1e6, 1e6),
          skip: new Set(pageSet(a, "skip", doc.getPageCount(), false)),
          countSkipped: bool(a, "count_skipped", true),
          fontSize: num(a, "font_size", 11, 6, 48),
          margin: num(a, "margin", 28, 0, 200),
        });
        return save(doc, a, path, "numbered");
      }),

    make("pdf-stamp", "Watermark, header or footer", "Draw text on pages: a diagonal watermark, a header or footer, with {n}, {total}, {date} and {file} placeholders. Built-in fonts cover Western European letters only.",
      {
        file: FILE,
        text: { type: "string", description: 'The text, e.g. "CONFIDENTIAL" or "Page {n} of {total}".' },
        position: { type: "string", enum: ["top-left", "top-center", "top-right", "middle-left", "center", "middle-right", "bottom-left", "bottom-center", "bottom-right"], default: "center" },
        font_size: { type: "number", default: 48, minimum: 4, maximum: 300 },
        opacity: { type: "number", default: 0.25, minimum: 0.05, maximum: 1 },
        color: { type: "string", default: "#c00000", description: "Hex colour, #rrggbb." },
        angle: { type: "number", default: 45, minimum: -180, maximum: 180, description: "Rotation, counter-clockwise degrees (45 for a diagonal watermark, 0 for headers)." },
        bold: { type: "boolean", default: true },
        margin: { type: "number", default: 36, minimum: 0, maximum: 300 },
        pages: PAGES("Pages to stamp (default: all)"),
        password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE,
      }, ["file", "text"], async (a) => {
        const { doc, path } = await open(a);
        const color = typeof a.color === "string" && a.color ? a.color : "#c00000";
        if (!/^#[0-9a-f]{6}$/i.test(color)) throw new ToolError('"color" must look like #rrggbb.');
        try {
          await P.stampPdf(doc, {
            stamps: [{ position: (typeof a.position === "string" ? a.position : "center") as P.StampPosition, text: str(a, "text") }],
            fontSize: num(a, "font_size", 48, 4, 300), opacity: num(a, "opacity", 0.25, 0.05, 1), color,
            angle: num(a, "angle", 45, -180, 180), bold: bool(a, "bold", true), margin: num(a, "margin", 36, 0, 300),
            pages: new Set(pageSet(a, "pages", doc.getPageCount(), false)), date: date(), file: basename(path),
          });
        } catch (e) {
          if (e instanceof P.PdfError) throw new ToolError(e.message);
          throw e;
        }
        return save(doc, a, path, "stamped");
      }),

    make("pdf-remove-metadata", "Remove PDF metadata", "Remove the title, author, software, dates, XMP and private application data. Page content is unchanged.",
      { file: FILE, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const removed = P.stripMetadata(doc);
        return `${removed.length ? `Removed: ${removed.join(", ")}.` : "No metadata was found."}\n${await save(doc, a, path, "clean")}`;
      }),

    make("pdf-flatten-forms", "Flatten form fields", "Turn filled-in form fields into ordinary page content, so they can't be changed.",
      { file: FILE, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const n = P.flattenForms(doc);
        if (!n) return "This PDF has no form fields; nothing was written.";
        return `Flattened ${n} field${n === 1 ? "" : "s"}.\n${await save(doc, a, path, "flat")}`;
      }),

    make("pdf-n-up", "Several pages per sheet", "Print-style layout: 2, 4, 6, 9 or 16 pages on each sheet.",
      { file: FILE, per_sheet: { type: "integer", enum: [2, 4, 6, 9, 16], default: 2 }, paper: { type: "string", enum: PAPERS, default: "A4" }, landscape: { type: "boolean", description: "Landscape sheets. Default: landscape for 2 and 6, portrait otherwise." }, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const per = num(a, "per_sheet", 2);
        if (!(per in P.N_UP)) throw new ToolError('"per_sheet" must be 2, 4, 6, 9 or 16.');
        const sheets = P.nUpSheets(doc.getPageCount(), per as P.NUp, paper(a, "paper", "A4"), bool(a, "landscape", per === 2 || per === 6));
        return save(await P.layoutPages(doc, sheets), a, path, `${per}up`);
      }),

    make("pdf-booklet", "Booklet layout", "Arrange pages for printing double-sided and folding in half into a booklet.",
      { file: FILE, paper: { type: "string", enum: PAPERS, default: "A4" }, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        return save(await P.layoutPages(doc, P.bookletSheets(doc.getPageCount(), paper(a, "paper", "A4"))), a, path, "booklet");
      }),

    make("pdf-resize-pages", "Resize pages", "Put every page on one paper size (scaled to fit, centred), or add a margin around each page.",
      { file: FILE, paper: { type: "string", enum: [...PAPERS, "keep"], default: "A4", description: '"keep" keeps each page\'s size (use with margin).' }, margin: { type: "number", default: 0, minimum: 0, maximum: 200, description: "Margin in points." }, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const keep = a.paper === "keep";
        return save(await P.layoutPages(doc, P.resizeSheets(doc, keep ? null : paper(a, "paper", "A4"), num(a, "margin", 0, 0, 200))), a, path, "resized");
      }),

    make("pdf-crop", "Crop page margins", "Trim margins from pages (in points, as the page is shown). Content outside is hidden, not deleted.",
      { file: FILE, top: { type: "number", default: 0, minimum: 0 }, right: { type: "number", default: 0, minimum: 0 }, bottom: { type: "number", default: 0, minimum: 0 }, left: { type: "number", default: 0, minimum: 0 }, pages: PAGES("Pages to crop (default: all)"), password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc, path } = await open(a);
        const m = { top: num(a, "top", 0, 0), right: num(a, "right", 0, 0), bottom: num(a, "bottom", 0, 0), left: num(a, "left", 0, 0) };
        if (!m.top && !m.right && !m.bottom && !m.left) throw new ToolError("Give at least one margin to crop.");
        try { P.cropPages(doc, m, new Set(pageSet(a, "pages", doc.getPageCount(), false))); } catch (e) { if (e instanceof P.PdfError) throw new ToolError(e.message); throw e; }
        return save(doc, a, path, "cropped");
      }),

    make("pdf-protect", "Password-protect PDF", "Encrypt with AES-256 and a password to open it, with optional limits on printing, copying and editing.",
      { file: FILE, new_password: { type: "string", description: "Password needed to open the new file." }, owner_password: { type: "string", description: "Optional separate password for changing permissions." }, allow_printing: { type: "boolean", default: true }, allow_copying: { type: "boolean", default: true }, allow_editing: { type: "boolean", default: true }, password: PASSWORD, output: OUTPUT, overwrite: OVERWRITE }, ["file", "new_password"], async (a) => {
        const { doc, path } = await open(a);
        return save(doc, a, path, "protected", { password: { user: str(a, "new_password"), owner: typeof a.owner_password === "string" ? a.owner_password : undefined, allowPrinting: bool(a, "allow_printing", true), allowCopying: bool(a, "allow_copying", true), allowEditing: bool(a, "allow_editing", true) } });
      }),

    make("pdf-unlock", "Remove PDF password", "Save an unencrypted copy of a PDF whose password you know.",
      { file: FILE, password: { type: "string", description: "The PDF's password." }, output: OUTPUT, overwrite: OVERWRITE }, ["file", "password"], async (a) => {
        const { doc, path } = await open(a);
        return save(doc, a, path, "unlocked");
      }),

    make("pdf-attachments", "List or save PDF attachments", "List files embedded in a PDF, and optionally save them to a folder.",
      { file: FILE, output_dir: { type: "string", description: "Folder to save the attachments in. Leave out to only list them." }, password: PASSWORD, overwrite: OVERWRITE }, ["file"], async (a) => {
        const { doc } = await open(a);
        const list = P.attachmentsOf(doc);
        if (!list.length) return "This PDF has no attachments.";
        const dir = typeof a.output_dir === "string" && a.output_dir ? a.output_dir : "";
        const lines = list.map((x) => {
          if (!dir) return `${x.name} (${kb(x.size)})${x.description ? ` — ${x.description}` : ""}`;
          const full = writeFile(join(dir, basename(x.name) || "attachment"), x.bytes(), { overwrite: a.overwrite === true });
          return `Saved ${full}`;
        });
        return lines.join("\n");
      }, false),

    make("pdf-extract-images", "Extract images from PDF", "Save the images stored in a PDF to a folder: JPEGs byte for byte, plain RGB and grey images as PNG. Other encodings are counted, not converted.",
      { file: FILE, output_dir: { type: "string", description: "Folder to save the images in." }, min_side: { type: "integer", default: 16, minimum: 1, description: "Skip images smaller than this many pixels on a side (icons, lines)." }, password: PASSWORD, overwrite: OVERWRITE }, ["file", "output_dir"], async (a) => {
        const { doc, path } = await open(a);
        const { images, skipped } = P.extractImages(doc, num(a, "min_side", 16, 1));
        const dir = str(a, "output_dir");
        const stem = basename(path, extname(path));
        const w = String(images.length).length;
        const lines = images.map((im, k) => {
          const n = String(k + 1).padStart(w, "0");
          const [bytes, ext] = im.kind === "pixels" ? [encodePng({ data: im.pixels, width: im.width, height: im.height }, im.channels), "png"] : [im.bytes, im.kind === "jpeg" ? "jpg" : "jp2"];
          const full = writeFile(join(dir, `${stem}-image${n}.${ext}`), bytes, { overwrite: a.overwrite === true });
          return `${full} (${im.width} × ${im.height}, ${kb(bytes.length)})`;
        });
        return `${images.length} image${images.length === 1 ? "" : "s"} saved${skipped ? `; ${skipped} in other encodings skipped` : ""}.${lines.length ? "\n" + lines.join("\n") : ""}`;
      }),

    make("images-to-pdf", "Images to PDF", "Make a PDF from JPEG and PNG images, one per page, without re-compressing them. Photos are turned upright using their EXIF orientation.",
      { files: { type: "array", items: { type: "string" }, minItems: 1, description: "JPEG or PNG paths, in page order." }, page_size: { type: "string", enum: ["fit", "a4", "letter", "legal"], default: "fit", description: '"fit" makes each page the size of its image.' }, orientation: { type: "string", enum: ["auto", "portrait", "landscape"], default: "auto" }, margin: { type: "number", default: 0, minimum: 0, maximum: 144, description: "Margin in points (fixed page sizes only)." }, output: { ...OUTPUT, description: "Path for the PDF. Default: <first image>-images.pdf." }, overwrite: OVERWRITE }, ["files"], async (a) => {
        const files = a.files;
        if (!Array.isArray(files) || !files.length || !files.every((f) => typeof f === "string")) throw new ToolError('"files" must list image paths.');
        const images: P.PdfImage[] = [];
        for (const f of files as string[]) {
          const bytes = readFile(f);
          const kind = sniff(bytes).kind;
          if (kind !== "jpeg" && kind !== "png") throw new ToolError(`${f} is not a JPEG or PNG (it looks like ${kind}). Convert it first.`);
          const info = readImageInfo(bytes);
          if (!info) throw new ToolError(`${f}: the image size couldn't be read; it may be damaged.`);
          images.push({ bytes, kind, width: info.width, height: info.height, orientation: info.orientation, dpi: info.dpi?.x && info.dpi.x > 0 ? info.dpi.x : undefined });
        }
        const bytes = await P.saveImagePdf(images, { pageSize: (a.page_size ?? "fit") as P.PageSizeName, orientation: (a.orientation ?? "auto") as "auto", margin: num(a, "margin", 0, 0, 144) });
        return writePdf(bytes, images.length, a, files as string[], "images");
      }),

    make("text-to-pdf", "Text to PDF", "Make a PDF from plain text, wrapped to the page. Built-in fonts cover Western European letters only; other characters are reported.",
      { input: { type: "string", description: "The text." }, input_file: { type: "string", description: "Instead of input: a UTF-8 text file." }, font: { type: "string", enum: ["helvetica", "courier", "times"], default: "helvetica" }, font_size: { type: "number", default: 11, minimum: 6, maximum: 36 }, page_size: { type: "string", enum: ["a4", "letter", "legal"], default: "a4" }, margin: { type: "number", default: 54, minimum: 18, maximum: 144 }, output: { type: "string", description: "Path for the PDF." }, overwrite: OVERWRITE }, ["output"], async (a) => {
        let text = typeof a.input === "string" ? a.input : "";
        if (typeof a.input_file === "string" && a.input_file) text = new TextDecoder().decode(readFile(a.input_file));
        if (!text.trim()) throw new ToolError('Give "input" or "input_file".');
        let doc: PDFDocument;
        try {
          doc = await P.textToPdf(text, { font: (a.font ?? "helvetica") as "helvetica", fontSize: num(a, "font_size", 11, 6, 36), pageSize: (a.page_size ?? "a4") as "a4", margin: num(a, "margin", 54, 18, 144) });
        } catch (e) {
          if (e instanceof P.PdfError || e instanceof Error) throw new ToolError(e.message);
          throw e;
        }
        str(a, "output");
        return save(doc, a, typeof a.input_file === "string" && a.input_file ? [a.input_file] : [], "text");
      }),
  ];
}
