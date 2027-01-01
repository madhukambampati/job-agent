import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { DocxError } from "../engine/docx";
import type { ConvertOptions } from "../browser/convert";
import { errorText, formatBytes, outName, PdfPreview, PdfResults, type PdfResult } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

const MAX_FILES = 20;
const KINDS = {
  any: { accept: ".epub,.docx,.pptx,.odt,.rtf,.html,.htm,.xhtml,.md,.markdown,.txt,.xlsx,.xlsm,.csv,.tsv,.cbz", label: "Choose files", hint: "EPUB, Word, PowerPoint, OpenDocument, RTF, HTML, Markdown, text, Excel, CSV or CBZ" },
  epub: { accept: ".epub,application/epub+zip", label: "Choose EPUB books", hint: ".epub books without copy protection" },
  slides: { accept: ".pptx,.ppsx,.potx,.pptm", label: "Choose PowerPoint files", hint: ".pptx files" },
  odt: { accept: ".odt", label: "Choose OpenDocument files", hint: ".odt files" },
  rtf: { accept: ".rtf", label: "Choose RTF files", hint: ".rtf files" },
  html: { accept: ".html,.htm,.xhtml", label: "Choose HTML files", hint: "Saved .html pages" },
  markdown: { accept: ".md,.markdown", label: "Choose Markdown files", hint: ".md files" },
  sheet: { accept: ".xlsx,.xlsm,.csv,.tsv", label: "Choose spreadsheets", hint: ".xlsx, .xlsm, .csv or .tsv files" },
  comic: { accept: ".cbz", label: "Choose comics", hint: ".cbz archives" },
} as const;

/** Books, documents, pages and tables to PDF, read and typeset on this device. */
export default function FileToPdf({ kind = "any" }: { kind?: keyof typeof KINDS }) {
  const k = KINDS[kind];
  const [files, setFiles] = useState<File[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const clear = () => { setFiles([]); setRejected([]); };
  const choose = (selection: File[]) => {
    // The native accept hint is bypassed by drops and some file pickers.
    const extensions = k.accept.split(",").filter(s => s.startsWith("."));
    const accepts = (f: File) => kind === "any" || extensions.some(ext => f.name.toLowerCase().endsWith(ext));
    setRejected(selection.filter(f => !accepts(f)).map(f => f.name));
    setFiles(old => [...old, ...selection.filter(accepts)].slice(0, MAX_FILES));
  };
  const [page, setPage] = useState<ConvertOptions["page"]>("auto");
  const [size, setSize] = useState<ConvertOptions["size"]>("medium");
  const [pageNumbers, setPageNumbers] = useState(true);
  const [header, setHeader] = useState(true);
  const [busy, setBusy] = useState("");
  const inputs = [files, page, size, pageNumbers, header];
  const { results, error, beginExport } = usePdfResults(inputs);
  const [notes, setNotes] = usePdfOutput<string[]>(inputs, []);

  const run = async () => {
    const { setResults, setError } = beginExport();
    setResults([]); setNotes([]);
    const out: PdfResult[] = [], failed: string[] = [], remarks: string[] = [], used = new Set<string>();
    for (const f of files) {
      setBusy(`Reading ${f.name}…`);
      try {
        const { convertFile } = await import("../browser/convert");
        const expected = kind === "any" ? undefined : kind === "slides" ? "pptx" : kind;
        const r = await convertFile(f, { page, size, pageNumbers, header, expected }, setBusy);
        let name = outName(f.name, "");
        for (let n = 2; used.has(name); n++) name = outName(f.name, `-${n}`);
        used.add(name);
        out.push({ name, blob: r.blob, note: `${r.pages} page${r.pages === 1 ? "" : "s"} · ${formatBytes(r.blob.size)}` });
        remarks.push(...r.notes.map(x => files.length > 1 ? `${f.name}: ${x}` : x));
      } catch (e) { failed.push(`${f.name}: ${e instanceof DocxError ? e.message : errorText(e)}`); }
    }
    setResults(out); setNotes(remarks); setError(failed.length ? failed.join(" ") : null); setBusy("");
  };

  // Documents that carry their own page keep it; the reading options are for everything else.
  const reflows = !/^(odt|rtf|comic|slides)$/.test(kind);
  const check = (label: string, on: boolean, set: (v: boolean) => void) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={on} disabled={!!busy} onChange={e => set(e.target.checked)} /><span>{label}</span></label>;
  return (
    <div className="space-y-4">
      <FilePicker accept={k.accept} label={k.label} hint={`${k.hint}, up to 100 MB each and ${MAX_FILES} at a time. Nothing is uploaded.`} disabled={!!busy}
        onFiles={choose} />
      {rejected.length > 0 && <p role="alert" className="break-words text-sm text-destructive">
        Skipped {rejected.join(", ")}. This converter accepts {k.hint}. For other formats, use <a className="underline" href="/file-to-pdf">File to PDF</a>.
      </p>}
      {files.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{files.length} file{files.length === 1 ? "" : "s"} chosen</h2><Button variant="ghost" disabled={!!busy} onClick={clear}>Clear</Button></div>
          {files.some(f => /\.xls[xm]$/i.test(f.name)) && <p className="text-sm text-muted-foreground">The PDF skips hidden Excel sheets, rows and columns. To include them, unhide them in Excel, save the workbook and choose it again.</p>}
          <ul className="divide-y rounded-lg border bg-card text-sm">{files.map((f, i) => <li key={i} className="truncate px-3 py-2">{f.name}</li>)}</ul>
        </div>
      )}
      {kind !== "comic" && kind !== "slides" && <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Page size">
          {p => <select {...p} className={inputClass} value={page} disabled={!!busy} onChange={e => setPage(e.target.value as typeof page)}>
            <option value="auto">{reflows ? kind === "epub" ? "A5 (book)" : kind === "any" ? "Automatic" : "A4" : "Same as the document"}</option>
            {(kind === "any" || !reflows || kind === "epub") && <option value="a4">A4</option>}<option value="letter">US Letter</option>{kind !== "epub" && <option value="a5">A5</option>}
          </select>}
        </Field>
        {reflows && <Field label="Text size">
          {p => <select {...p} className={inputClass} value={size} disabled={!!busy} onChange={e => setSize(e.target.value as typeof size)}>
            <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
          </select>}
        </Field>}
      </div>}
      {reflows && <div className="space-y-2">
        {check("Add page numbers", pageNumbers, setPageNumbers)}
        {(kind === "sheet" || kind === "any") && check(kind === "any" ? "In tables, repeat the first row on every page" : "Repeat the first row on every page", header, setHeader)}
      </div>}
      <Button variant="primary" disabled={!files.length || !!busy} onClick={() => void run()}>{busy ? "Making PDF…" : "Convert to PDF"}</Button>
      <p role="status" className="text-sm break-words text-muted-foreground">{busy}</p>
      <PdfResults results={results} zipName="converted-to-pdf.zip" error={error} onRestart={clear} />
      {results.length === 1 && <PdfPreview blob={results[0]!.blob} />}
      {notes.length > 0 && <section aria-label="What to check" className="rounded-lg border bg-card p-3 text-sm"><h2 className="font-semibold">What to check</h2><ul className="mt-1 list-disc space-y-1 ps-5">{notes.map(n => <li key={n}>{n}</li>)}</ul></section>}
    </div>
  );
}
