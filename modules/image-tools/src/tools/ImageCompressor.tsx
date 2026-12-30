import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { sendFiles } from "@platform/core";
import { OUTPUT_EXT, outputName, readImageInfo, stripMetadata } from "../engine";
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
 * result that isn't smaller keeps the original as the primary download; a processed copy
 * remains available with an explicit warning. Exact size limits use the existing target-size tool.
 */
export default function ImageCompressor() {
  const formats = useSupportedOutputs();
  const [quality, setQuality] = useState(0.75);
  const [target, setTarget] = useState<Target>("same");
  const [maxEdge, setMaxEdge] = useState(0);
  const [mode, setMode] = useState<"preserve" | "smaller">("preserve");

  const batch = useBatch([mode, quality, target, maxEdge]);
  const compress = async (f: LoadedFile) => {
    if (mode === "preserve") {
      // GIF application extensions can contain colour instructions: keep those originals intact.
      const cleaned = ["jpeg", "png", "webp"].includes(f.kind) ? stripMetadata(f.bytes, { keepColorProfile: true, keepOrientation: true }) : null;
      const bytes = cleaned && cleaned.bytes.length < f.bytes.length ? cleaned.bytes : f.bytes;
      const info = readImageInfo(bytes);
      if (!info || info.width !== f.info?.width || info.height !== f.info?.height || info.orientation !== f.info?.orientation || info.animated !== f.info?.animated || info.frames !== f.info?.frames) throw new Error("The optimized image did not pass its size, orientation or animation check. Keep the original.");
      const type = `image/${f.kind === "jpeg" ? "jpeg" : f.kind}`;
      return {
        blob: new Blob([bytes as BlobPart], { type }), width: info.width, height: info.height,
        name: bytes === f.bytes ? f.file.name : outputName(f.file.name, f.kind === "jpeg" ? "jpg" : f.kind, "-optimized"),
        note: bytes === f.bytes ? `The original is unchanged. ${cleaned ? "Lossless cleanup found no smaller version." : "Lossless cleanup is not available for this format."} Choose Make the file smaller if you accept re-encoding.` : "Removed optional metadata without re-encoding image pixels. Colour profile, orientation and image quality are kept.",
        compression: { original: f.file },
      };
    }
    const format = targetFormat(f.kind, target, formats);
    const r = await processImage(f, {
      format,
      quality,
      dpi: f.info?.dpi?.x ?? null,
      // Hint that encoding will read the entire JPEG canvas back. Software and GPU
      // sampling can round differently, so keep resizing and colour conversions unchanged.
      willReadFrequently: !maxEdge && f.kind === "jpeg" && format === "image/jpeg"
        && f.info?.jpegComponents === 3 && f.info.orientation === 1 && !f.info.metadata.includes("ICC colour profile"),
      resize: maxEdge ? { mode: "long-edge", size: maxEdge } : undefined,
    });
    const note = r.blob.size >= f.file.size ? "The result is not smaller than the original. Try a lower quality or a smaller size." : format === "image/png" ? "PNG is lossless, so the quality setting doesn't apply; savings come only from resizing or re-saving." : undefined;
    return { blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, OUTPUT_EXT[format], "-compressed"), note: [note, `${r.width} × ${r.height} pixels; ${format === "image/png" ? "lossless PNG" : `quality ${Math.round(quality * 100)}`} output.`].filter(Boolean).join(" "), compression: { original: f.file } };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" hint="JPG, PNG, WebP, HEIC, AVIF and more." onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="compress-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="compress-options" className="font-semibold">Choose your compression goal</h2>
        <fieldset className="space-y-2 text-sm" disabled={batch.running}><legend className="sr-only">Image compression goal</legend>
          <label className="flex items-start gap-2"><input className="mt-1" type="radio" name="image-compression-goal" checked={mode === "preserve"} onChange={() => setMode("preserve")} /><span><strong>Preserve quality</strong><span className="block text-xs text-muted-foreground">Lossless metadata cleanup for JPG, PNG and WebP. Other formats stay unchanged. Savings may be small.</span></span></label>
          <label className="flex items-start gap-2"><input className="mt-1" type="radio" name="image-compression-goal" checked={mode === "smaller"} onChange={() => setMode("smaller")} /><span><strong>Make the file smaller</strong><span className="block text-xs text-muted-foreground">Re-encode, change format or resize. Lossy formats can lose detail; the original remains available.</span></span></label>
        </fieldset>
        <a className="inline-flex min-h-11 items-center font-medium text-primary underline" aria-disabled={batch.running || undefined} href="/compress-image-to-size" onClick={e => { if (batch.running || batch.readable.length && sendFiles("/compress-image-to-size", batch.readable.map(f => f.file), "Image Compressor")) e.preventDefault(); }}>Fit a specific file-size limit →</a>
        {mode === "smaller" && <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">Advanced compression settings</summary><fieldset disabled={batch.running} className="mt-3 grid gap-3 sm:grid-cols-3"><legend className="sr-only">Encoding and image size</legend>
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
        </fieldset></details>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(compress)}>
            {batch.running ? "Compressing…" : `Compress${batch.readable.length > 1 ? ` ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.running && <Button onClick={batch.cancel}>Stop</Button>}
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="compressed-images.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={describeImage} />
    </div>
  );
}
