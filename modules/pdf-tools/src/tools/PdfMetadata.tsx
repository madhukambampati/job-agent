import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { openPdf, readMetadata, savePdf, scanPdf, stripMetadata, type PdfMetadata as Meta } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

/** Shows a PDF's hidden document details and removes them. */
export default function PdfMetadata() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [meta, setMeta] = useState<Meta | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMeta(null);
    if (!it?.bytes) return;
    let live = true;
    openPdf(it.bytes, it.password).then((d) => live && setMeta(readMetadata(d)), (e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [it?.id, it?.bytes, it?.password]);

  const strip = async () => {
    if (!it?.bytes) return;
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const doc = await openPdf(it.bytes, it.password);
      const removed = stripMetadata(doc);
      const bytes = await savePdf(doc);
      // Check the saved file, not the in-memory document.
      const after = readMetadata(await openPdf(bytes));
      const left = Object.keys(after.info);
      if (left.length || after.hasXmp) throw new Error(`Some details were still present after saving: ${[...left, ...(after.hasXmp ? ["XMP"] : [])].join(", ")}.`);
      const scan = scanPdf(bytes);
      const notes = [removed.length ? `Removed: ${removed.join(", ")}.` : "There were no document details to remove."];
      if (it.scan && it.scan.revisions > 1) notes.push(`${it.scan.revisions - 1} earlier saved version${it.scan.revisions > 2 ? "s were" : " was"} also dropped.`);
      notes.push(`Checked: the new file has no document details or XMP${scan.revisions === 1 ? " and one version" : ""}.`);
      setResults([{ name: outName(it.file.name, "-clean"), blob: pdfBlob(bytes), note: notes.join(" ") }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const rows: [string, string][] = meta ? Object.entries(meta.info) : [];
  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setResults([]); setError(null); }} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {meta && it && (
        <section aria-labelledby="meta-heading" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="meta-heading" className="font-semibold">Document details</h2>
          {rows.length ? (
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="font-medium">{k}</dt>
                  <dd className="break-words text-muted-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">No title, author or other document details are stored.</p>
          )}
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
            <li>PDF version {it.scan?.version ?? "unknown"}, {meta.pageCount} page{meta.pageCount === 1 ? "" : "s"}.</li>
            <li>{meta.hasXmp ? "Has an XMP metadata block (may repeat the details above and add editing history)." : "No XMP metadata block."}</li>
            {it.scan && it.scan.revisions > 1 && <li>Saved {it.scan.revisions} times with changes appended: earlier versions of the content may still be inside the file.</li>}
            {meta.attachments > 0 && <li>{meta.attachments} attached file{meta.attachments === 1 ? "" : "s"}. Attachments are kept; check them before sharing.</li>}
            {meta.hasForms && <li>Has form fields. Their values are kept.</li>}
            {it.scan?.hasJavaScript && <li>Contains scripts. They never run here.</li>}
          </ul>
          <Button variant="primary" disabled={busy} onClick={() => void strip()}>
            {busy ? "Removing…" : "Remove document details"}
          </Button>
          <p className="text-xs text-muted-foreground">The pages themselves are not changed. Text on the pages, such as a name in a header, stays.</p>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResults([]); }} results={results} zipName="clean.zip" error={error} />
    </div>
  );
}
