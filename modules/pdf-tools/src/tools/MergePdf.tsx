import { useState } from "react";
import { Button } from "@platform/ui";
import { mergePdfs, openPdf, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

/** Joins several PDFs into one, in the order shown. */
export default function MergePdf() {
  const list = usePdfList(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const waiting = list.items.some((i) => i.status === "loading" || i.status === "needs-password");

  const merge = async () => {
    setBusy(true);
    setError(null);
    setResult([]);
    try {
      const docs: Awaited<ReturnType<typeof openPdf>>[] = [];
      for (const it of list.ready) docs.push(await openPdf(it.bytes!, it.password));
      const bytes = await savePdf(await mergePdfs(docs));
      const pages = list.ready.reduce((n, i) => n + (i.pages ?? 0), 0);
      setResult([{ name: outName(list.ready[0]!.file.name, "-merged"), blob: pdfBlob(bytes), note: `${pages} pages from ${list.ready.length} files` }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker label="Choose PDFs" onFiles={list.add} disabled={busy} />
      {list.notice && <p role="alert" className="text-sm font-medium text-destructive">{list.notice}</p>}
      <PdfFileList list={list} reorder />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={list.ready.length < 2 || busy || waiting} onClick={() => void merge()}>
          {busy ? "Merging…" : `Merge ${list.ready.length || ""} PDFs`.replace("  ", " ")}
        </Button>
        {list.items.length > 0 && !busy && <Button variant="ghost" onClick={() => { list.clear(); setResult([]); }}>Clear all</Button>}
        {list.ready.length === 1 && <p className="text-sm text-muted-foreground">Add at least one more PDF.</p>}
      </div>
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResult([]); }} results={result} zipName="merged.zip" error={error} />
    </div>
  );
}
