import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { savePdf } from "../engine";
import { DocxError } from "../engine/docx";
import type { DocxPdfOptions } from "../engine/docx-pdf";
import { errorText, formatBytes, outName, pdfBlob, PdfPreview, PdfResults, type PdfResult } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

const MAX_WORD_FILES = 20;

/** Word (.docx) to PDF, read and typeset on this device. */
export default function WordToPdf() {
  const [files, setFiles] = useState<File[]>([]);
  const [family, setFamily] = useState<DocxPdfOptions["family"]>("auto");
  const [pageSize, setPageSize] = useState<DocxPdfOptions["pageSize"]>("document");
  const [busy, setBusy] = useState("");
  const inputs = [files, family, pageSize];
  const { results, error, beginExport } = usePdfResults(inputs);
  const [notes, setNotes] = usePdfOutput<string[]>(inputs, []);

  const run = async () => {
    const { setResults, setError } = beginExport();
    setResults([]); setNotes([]);
    const out: PdfResult[] = [], failed: string[] = [], remarks: string[] = [], used = new Set<string>();
    for (const f of files) {
      setBusy(`Reading ${f.name}…`);
      try {
        const [{ browserText, openDocx, preparePictures }, { typeset }] = await Promise.all([import("../browser/docx"), import("../engine/docx-pdf")]);
        const { model, parts } = await openDocx(f);
        const { pictures, skipped } = await preparePictures(model, parts);
        const env = await browserText(model, page => setBusy(`${f.name}: page ${page}…`));
        const { doc, pages, drawn } = await typeset(model, { family, pageSize, pictures }, env);
        const blob = pdfBlob(await savePdf(doc));
        let name = outName(f.name, "");
        for (let n = 2; used.has(name); n++) name = outName(f.name, `-${n}`);
        used.add(name);
        out.push({ name, blob, note: `${pages} page${pages === 1 ? "" : "s"} · ${formatBytes(blob.size)}` });
        const list = [...model.warnings];
        if (skipped) list.push(`${skipped} picture${skipped === 1 ? " is" : "s are"} in a format browsers can't show (such as EMF or WMF) and ${skipped === 1 ? "was" : "were"} left out.`);
        if (drawn) list.push("Some words use letters the standard PDF fonts don't have. They look right, but are pictures, so they can't be searched or copied.");
        remarks.push(...list.map(x => files.length > 1 ? `${f.name}: ${x}` : x));
      } catch (e) {
        failed.push(`${f.name}: ${e instanceof DocxError ? e.message : errorText(e)}`);
      }
    }
    setResults(out); setNotes(remarks); setError(failed.length ? failed.join(" ") : null); setBusy("");
  };

  return (
    <div className="space-y-4">
      <FilePicker accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" label="Choose Word files" hint={`.docx files up to 50 MB each, ${MAX_WORD_FILES} at a time. Nothing is uploaded.`} disabled={!!busy}
        onFiles={f => setFiles(old => [...old, ...f].slice(0, MAX_WORD_FILES))} />
      {files.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{files.length} file{files.length === 1 ? "" : "s"} chosen</h2><Button variant="ghost" disabled={!!busy} onClick={() => setFiles([])}>Clear</Button></div>
          <ul className="divide-y rounded-lg border bg-card text-sm">{files.map((f, i) => <li key={i} className="truncate px-3 py-2">{f.name}</li>)}</ul>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Page size">
          {p => <select {...p} className={inputClass} value={pageSize} disabled={!!busy} onChange={e => setPageSize(e.target.value as typeof pageSize)}>
            <option value="document">Same as the document</option><option value="a4">A4</option><option value="letter">US Letter</option>
          </select>}
        </Field>
        <Field label="Font">
          {p => <select {...p} className={inputClass} value={family} disabled={!!busy} onChange={e => setFamily(e.target.value as typeof family)}>
            <option value="auto">Closest match to the document</option><option value="sans">Helvetica (sans-serif)</option><option value="serif">Times (serif)</option>
          </select>}
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">Text, headings, lists, tables, pictures, links, headers and footers are kept. Fonts are replaced with similar ones, so line and page breaks can move. Check the PDF before you send it.</p>
      <Button variant="primary" disabled={!files.length || !!busy} onClick={() => void run()}>{busy ? "Making PDF…" : "Convert to PDF"}</Button>
      <p role="status" className="text-sm text-muted-foreground">{busy}</p>
      <PdfResults results={results} zipName="word-to-pdf.zip" error={error} onRestart={() => setFiles([])} />
      {results.length === 1 && <PdfPreview blob={results[0]!.blob} />}
      {notes.length > 0 && <section aria-label="What to check" className="rounded-lg border bg-card p-3 text-sm"><h2 className="font-semibold">What to check</h2><ul className="mt-1 list-disc space-y-1 ps-5">{notes.map(n => <li key={n}>{n}</li>)}</ul></section>}
    </div>
  );
}
