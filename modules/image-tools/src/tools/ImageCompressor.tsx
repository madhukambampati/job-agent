import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { formatBytes, OUTPUT_EXT, outputName } from "../engine";
import { processImage, type OutputFormat } from "../browser/render";
import type { LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch } from "../components/batch";
import { useSupportedOutputs } from "../components/OutputOptions";
import { describeImage } from "./ImageConverter";

type Target = "same" | OutputFormat;

/** Format the compressor writes for a file: keeps JPG/WebP/AVIF; everything else becomes JPG (or WebP when chosen). */
function targetFormat(kind: string, target: Target, formats: OutputFormat[]): OutputFormat {
  if (target !== "same") return target;
  if (kind === "webp" && formats.includes("image/webp")) return "image/webp";
  if (kind === "avif" && formats.includes("image/avif")) return "image/avif";
  if (kind === "png") return "image/png";
  return "image/jpeg";
}

/**
 * Makes images smaller by re-encoding at a chosen quality and, optionally, a smaller size. A
 * result that isn't smaller than the original is never offered: the original is kept instead.
 * (Compressing to an exact size such as "under 50 KB" is a separate tool, planned for Phase 3.)
 */
export default function ImageCompressor() {
  const batch = useBatch();
  const formats = useSupportedOutputs();
  const [quality, setQuality] = useState(0.75);
  const [target, setTarget] = useState<Target>("same");
  const [maxEdge, setMaxEdge] = useState(0);

  const compress = async (f: LoadedFile) => {
    const format = targetFormat(f.kind, target, formats);
    const r = await processImage(f, {
      format,
      quality,
      dpi: f.info?.dpi?.x ?? null,
      resize: maxEdge ? { mode: "long-edge", size: maxEdge } : undefined,
    });
    const sameKind = OUTPUT_EXT[format] === (f.kind === "jpeg" ? "jpg" : f.kind);
    if (r.blob.size >= f.file.size && sameKind && !maxEdge) {
      return {
        blob: new Blob([f.bytes as BlobPart], { type: f.file.type || `image/${f.kind}` }),
        name: f.file.name,
        width: f.info?.displayWidth,
        height: f.info?.displayHeight,
        note: `Kept the original: compressing at this quality gave ${formatBytes(r.blob.size)}, which isn't smaller. Try a lower quality${f.kind === "png" ? " or WebP/JPG output" : ""}.`,
      };
    }
    const note = r.blob.size >= f.file.size ? "The result is not smaller than the original. Try a lower quality or a smaller size." : format === "image/png" ? "PNG is lossless, so the quality setting doesn't apply; savings come only from resizing or re-saving." : undefined;
    return { blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, OUTPUT_EXT[format], "-compressed"), note };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" hint="JPG, PNG, WebP, HEIC, AVIF and more." onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="compress-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="compress-options" className="font-semibold">Options</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`Quality: ${Math.round(quality * 100)}`} hint="70–80 gives much smaller photos with little visible change.">
            {(p) => <input {...p} type="range" min={10} max={95} value={Math.round(quality * 100)} onChange={(e) => setQuality(Number(e.target.value) / 100)} className="w-full accent-[var(--primary)]" />}
          </Field>
          <Field label="Output format" hint="WebP is usually smallest. HEIC, GIF, BMP and TIFF become JPG.">
            {(p) => (
              <select {...p} className={inputClass} value={target} onChange={(e) => setTarget(e.target.value as Target)}>
                <option value="same">Keep JPG, PNG, WebP or AVIF</option>
                <option value="image/jpeg">JPG</option>
                {formats.includes("image/webp") && <option value="image/webp">WebP</option>}
                {formats.includes("image/avif") && <option value="image/avif">AVIF</option>}
              </select>
            )}
          </Field>
          <Field label="Also shrink to" hint="Longest side, in pixels. Smaller images never get enlarged.">
            {(p) => (
              <select {...p} className={inputClass} value={maxEdge} onChange={(e) => setMaxEdge(Number(e.target.value))}>
                <option value={0}>Keep the original size</option>
                {[3840, 2560, 1920, 1600, 1280, 1024, 800, 640].map((n) => <option key={n} value={n}>{n} px</option>)}
              </select>
            )}
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(compress)}>
            {batch.running ? "Compressing…" : `Compress${batch.readable.length > 1 ? ` ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.running && <Button onClick={batch.cancel}>Stop</Button>}
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}
          <DownloadAll results={batch.results} zipName="compressed-images.zip" />
        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList items={batch.items} onRemove={batch.remove} running={batch.running} describe={describeImage} />
    </div>
  );
}
