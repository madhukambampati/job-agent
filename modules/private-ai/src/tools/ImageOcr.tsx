import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { decodeImage, FilePicker, loadFile, render } from "@platform/image-tools/ui";
import { createOcr, type Ocr, type OcrProgress } from "../ocr";
import { memoryWarning } from "../capability";
import { OcrSetup, OcrStatus, TextResults, type OcrRunProps, type TextResult } from "./OcrShared";

/** Longest side an image is recognised at: larger photos are scaled down to bound memory. */
export const MAX_SIDE = 4000;
export const MAX_FILES = 20;

/** Image to Text (OCR): recognises printed text in photos and scans, on this device. */
export default function ImageOcr() {
  return <OcrSetup run={Run} />;
}

function Run({ models, langs, onFileSelection }: OcrRunProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<TextResult[]>([]);
  const [progress, setProgress] = useState<(OcrProgress & { label?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const engine = useRef<Ocr | null>(null);
  const stopped = useRef(false);
  const warn = memoryWarning(models.caps, 2);

  useEffect(() => () => {
    stopped.current = true;
    void engine.current?.terminate().catch(() => {});
  }, []);

  const run = async () => {
    const operation = beginToolOperation();
    let failed = false;
    setError(null);
    setResults([]);
    stopped.current = false;
    const out: TextResult[] = [];
    try {
      setProgress({ status: "Starting the engine", progress: 0 });
      let label = "";
      engine.current = await createOcr(models.env, models.caps, langs, (p) => setProgress({ ...p, label }));
      for (const [i, f] of files.entries()) {
        if (stopped.current) break;
        label = files.length > 1 ? `Image ${i + 1} of ${files.length}` : "";
        try {
          const d = await decodeImage(await loadFile(f));
          let canvas: HTMLCanvasElement | undefined;
          try {
            if (stopped.current) break;
            canvas = render(d, { resize: { mode: "fit", width: MAX_SIDE, height: MAX_SIDE }, background: "#ffffff" }).canvas;
          } finally { d.close(); }
          try {
            const res = await engine.current.recognize(canvas, { review: true });
            if (!stopped.current) out.push({ name: f.name, ...res });
          } finally { canvas.width = canvas.height = 0; }
        } catch (e) {
          if (stopped.current) break;
          failed = true;
          out.push({ name: f.name, text: "", confidence: 0, note: e instanceof Error ? e.message : String(e) });
        }
        setResults([...out]);
      }
      if (!stopped.current && out.length === files.length && out.length) {
        if (failed) operation.failure();
        else if (out.every(r => r.text.trim())) operation.success();
      }
    } catch (e) {
      if (!stopped.current) operation.failure();
      if (!stopped.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      await engine.current?.terminate().catch(() => {});
      engine.current = null;
      setProgress(null);
      if (stopped.current) setError(out.length ? `Stopped after ${out.length} of ${files.length} images.` : "Stopped.");
    }
  };

  const stop = () => {
    stopped.current = true;
    void engine.current?.terminate().catch(() => {});
  };

  return (
    <div className="space-y-4">
      {warn && <p className="text-sm text-muted-foreground">{warn}</p>}
      <FilePicker label="Choose images" hint={`Photos or scans of printed text: JPG, PNG, WebP, HEIC and more, up to ${MAX_FILES} at a time.`} disabled={!!progress} onFiles={(f) => { onFileSelection(f.length > 0); setFiles(f.slice(0, MAX_FILES)); setResults([]); setError(f.length > MAX_FILES ? `Only the first ${MAX_FILES} images were kept.` : null); }} />
      {files.length > 0 && <p className="text-sm">{files.length === 1 ? files[0]!.name : `${files.length} images chosen`}</p>}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {progress ? <OcrStatus progress={progress} onCancel={stop} /> : <Button variant="primary" disabled={!files.length} onClick={() => void run()}>Recognise text</Button>}
      <TextResults results={results} allName="recognised-text.txt" />
    </div>
  );
}
