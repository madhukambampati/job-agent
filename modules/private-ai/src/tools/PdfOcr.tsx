import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { openForView, pageText, renderPage } from "@platform/pdf-tools/pdfjs";
import { createOcr, type Ocr, type OcrProgress } from "../ocr";
import { OcrSetup, OcrStatus, TextResults, type OcrRunProps, type TextResult } from "./OcrShared";

export const MAX_PAGES = 50;
/** Scans are recognised at 200 dpi: enough for normal print, without huge pages. */
const DPI = 200;

/** Scanned PDF to Text: renders each page and recognises its text on this device. */
export default function PdfOcr() {
  return <OcrSetup run={Run} />;
}

function Run({ models, langs, onFileSelection }: OcrRunProps) {
  const [file, setFile] = useState<File | null>(null);
  const [skipText, setSkipText] = useState(true);
  const [result, setResult] = useState<TextResult[]>([]);
  const [progress, setProgress] = useState<(OcrProgress & { label?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const engine = useRef<Ocr | null>(null);
  const stopped = useRef(false);

  useEffect(() => () => {
    stopped.current = true;
    void engine.current?.terminate().catch(() => {});
  }, []);

  const run = async () => {
    if (!file) return;
    const operation = beginToolOperation();
    let hasText = false;
    setError(null);
    setResult([]);
    stopped.current = false;
    const pages: string[] = [];
    let used = 0, copied = 0, total = 0, conf = 0;
    let doc: Awaited<ReturnType<typeof openForView>> | undefined;
    try {
      setProgress({ status: "Opening PDF", progress: 0 });
      doc = await openForView(new Uint8Array(await file.arrayBuffer()));
      total = Math.min(doc.numPages, MAX_PAGES);
      let label = "";
      for (let i = 0; i < total && !stopped.current; i++) {
        label = `Page ${i + 1} of ${total}`;
        const existing = skipText ? await pageText(doc, i) : "";
        if (existing.replace(/\s/g, "").length > 20) {
          pages.push(`--- Page ${i + 1} (text already in the PDF) ---\n${existing}`);
          hasText = true;
          copied++;
          continue;
        }
        setProgress({ status: "Drawing the page", progress: 0, label });
        const { canvas, dpi } = await renderPage(doc, i, DPI);
        try {
          if (stopped.current) break;
          engine.current ??= await createOcr(models.env, models.caps, langs, (p) => setProgress({ ...p, label }));
          if (stopped.current) break;
          const r = await engine.current.recognize(canvas, { pageDpi: dpi });
          pages.push(`--- Page ${i + 1} ---\n${r.text}`);
          if (r.text.trim()) hasText = true;
          conf += r.confidence;
          used++;
        } finally { canvas.width = canvas.height = 0; }
      }
      if (stopped.current) return;
      const note = [
        used ? `${used} page${used === 1 ? "" : "s"} recognised, average confidence ${Math.round(conf / used)}% for recognised text only. Check for missing headings and lines against the original.` : "",
        copied ? `${copied} page${copied === 1 ? "" : "s"} already had text, which was copied as is.` : "",
        doc.numPages > MAX_PAGES ? `Only the first ${MAX_PAGES} of ${doc.numPages} pages were read.` : "",
      ].filter(Boolean).join(" ");
      setResult([{ name: file.name, text: pages.join("\n\n"), confidence: used ? Math.round(conf / used) : 100, note: note || "No pages were read." }]);
      if (hasText && pages.length === doc.numPages) operation.success();
    } catch (e) {
      if (!stopped.current) operation.failure();
      if (!stopped.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      await engine.current?.terminate().catch(() => {});
      engine.current = null;
      await doc?.loadingTask.destroy().catch(() => {});
      setProgress(null);
      if (stopped.current) {
        setError(`Stopped after ${pages.length} of ${total} pages.`);
        if (pages.length && file) setResult([{ name: file.name, text: pages.join("\n\n"), confidence: 0, note: "Stopped early: this is the text of the pages finished so far." }]);
      }
    }
  };

  const stop = () => {
    stopped.current = true;
    void engine.current?.terminate().catch(() => {});
  };

  return (
    <div className="space-y-4">
      <FilePicker multiple={false} accept="application/pdf,.pdf" label="Choose a PDF" hint={`A scanned PDF, up to ${MAX_PAGES} pages are read.`} disabled={!!progress} onFiles={(f) => { onFileSelection(f.length > 0); setFile(f[0] ?? null); setResult([]); setError(null); }} />
      {file && <p className="text-sm">{file.name}</p>}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={skipText} onChange={(e) => setSkipText(e.target.checked)} disabled={!!progress} />
        Copy pages that already contain text instead of recognising them (faster and exact)
      </label>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {progress ? <OcrStatus progress={progress} onCancel={stop} /> : <Button variant="primary" disabled={!file} onClick={() => void run()}>Recognise text</Button>}
      <TextResults results={result} allName="recognised-text.txt" />
    </div>
  );
}
