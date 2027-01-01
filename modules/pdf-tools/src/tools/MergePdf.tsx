import { useToolText } from "@platform/ui";
import { useState } from "react";
import { Button } from "@platform/ui";
import { mergePdfs, openPdf, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfPreview, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

/** Joins several PDFs into one, in the order shown. */
export default function MergePdf() {
  const tx = useToolText();
  const list = usePdfList(true);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items]);
  const [progress, setProgress] = useState(0);
  const waiting = list.items.some((i) => i.status === "loading" || i.status === "needs-password");
  const pages = list.ready.reduce((n, i) => n + (i.pages ?? 0), 0);

  const merge = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    setProgress(0);
    try {
      const docs: Awaited<ReturnType<typeof openPdf>>[] = [];
      for (const it of list.ready) { docs.push(await openPdf(it.bytes!, it.password)); setProgress(docs.length); await new Promise<void>(r => requestAnimationFrame(() => r())); }
      const bytes = await savePdf(await mergePdfs(docs));
      setProgress(docs.length + 1);
      if ((await openPdf(bytes)).getPageCount() !== pages) throw new Error(tx("The saved PDF page count did not match. Keep the originals and retry."));
      setProgress(docs.length + 2);
      setResults([{ name: outName(list.ready[0]!.file.name, "-merged"), blob: pdfBlob(bytes), note: tx("{pages} pages from {files} files", { pages, files: list.ready.length }) }]);
    } catch (e) {
      setError(errorText(e, tx));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker label={tx("Choose PDFs")} onFiles={list.add} disabled={busy} />
      {list.notice && <p role="alert" className="text-sm font-medium text-destructive">{list.notice}</p>}
      <PdfFileList list={list} reorder thumbnails disabled={busy} />
      {!!list.ready.length && <p role="status" className="text-sm text-muted-foreground">{list.ready.length === 1 ? tx("1 document · {pages} total pages.", { pages }) : tx("{files} documents · {pages} total pages. Drag documents to change their order, or use the up/down buttons. Choose PDFs again to add more.", { files: list.ready.length, pages })}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={list.ready.length < 2 || busy || waiting} onClick={() => void merge()}>
          {busy ? tx("Merging…") : list.ready.length ? tx("Merge {count} PDFs", { count: list.ready.length }) : tx("Merge PDFs")}
        </Button>
        {list.items.length > 0 && !busy && <Button variant="ghost" onClick={list.clear}>{tx("Clear all")}</Button>}
        {list.ready.length === 1 && <p className="text-sm text-muted-foreground">{tx("Add at least one more PDF.")}</p>}
      </div>
      {busy && <label className="block text-sm">{tx("Preparing, merging and checking your PDF")}<progress className="mt-1 w-full accent-amber-500" aria-label={tx("Merge progress")} max={list.ready.length + 2} value={progress} /></label>}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="merged.zip" error={error} />
      {results[0] && <PdfPreview blob={results[0].blob} />}
    </div>
  );
}
