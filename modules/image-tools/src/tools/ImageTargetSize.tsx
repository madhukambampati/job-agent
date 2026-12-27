import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { maxKbToBytes, minKbToBytes, outputName } from "../engine";
import type { LoadedFile } from "../browser/decode";
import { compressToSize } from "../browser/target";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch, type BatchResult } from "../components/batch";
import { useSupportedOutputs } from "../components/OutputOptions";
import { describeImage } from "./ImageConverter";

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const exact = (n: number) => `${n.toLocaleString()} bytes`;

/**
 * Compresses images to fit a size limit ("under 50 KB", or "between 20 and 50 KB" as many
 * application forms ask). Quality is lowered first; dimensions only if quality alone can't get there.
 */
/** Limits offered as one-click choices on the general page, which starts with no limit chosen. */
const COMMON_KB = [20, 50, 100, 200, 500];

export default function ImageTargetSize({ defaultMaxKb, intro }: { defaultMaxKb?: number; intro?: string }) {
  const formats = useSupportedOutputs();
  // The "Compress to 100 KB" style pages pre-fill their limit; the general page asks for yours (QA audit:
  // it used to start at 100 KB, the same as one of the shortcut pages).
  const [maxKb, setMaxKb] = useState(defaultMaxKb ? String(defaultMaxKb) : "");
  const [minKb, setMinKb] = useState("");
  const [format, setFormat] = useState<"image/jpeg" | "image/webp">("image/jpeg");
  const [allowResize, setAllowResize] = useState(true);
  const [pad, setPad] = useState(true);

  const batch = useBatch([maxKb, minKb, format, allowResize, pad]);
  const max = num(maxKb), min = num(minKb);
  const noMax = !maxKb.trim();
  const maxError = !noMax && (!Number.isFinite(max) || max < 1 || max > 50_000) ? "Enter a size from 1 to 50,000 KB." : undefined;
  const minError = minKb.trim() && (!Number.isFinite(min) || min < 0 || (Number.isFinite(max) && min >= max)) ? "The minimum must be smaller than the maximum."
    : minKb.trim() && !maxError && !noMax && minKbToBytes(min) > maxKbToBytes(max) ? "These limits leave no room under both KB definitions. Lower the minimum or raise the maximum." : undefined;
  const limits = { maxBytes: maxKbToBytes(max), minBytes: minKb.trim() && !minError ? minKbToBytes(min) : undefined };

  const run = async (f: LoadedFile): Promise<BatchResult> => {
    // A JPG that already meets the limits is handed back untouched.
    if (format === "image/jpeg" && f.kind === "jpeg" && f.file.size <= limits.maxBytes && (!limits.minBytes || f.file.size >= limits.minBytes)) {
      return { blob: new Blob([f.bytes as BlobPart], { type: "image/jpeg" }), name: f.file.name, width: f.info?.displayWidth, height: f.info?.displayHeight, note: `Already within the limit (${exact(f.file.size)}), so it is unchanged.`, compression: { original: f.file, targetBytes: limits.maxBytes, minimumBytes: limits.minBytes } };
    }
    const r = await compressToSize(f, limits, { format, allowResize, pad, dpi: f.info?.dpi?.x ?? null });
    const notes = [`${exact(r.blob.size)} at quality ${Math.round(r.quality * 100)}.`];
    if (r.scale < 1 && f.info) notes.push(`Dimensions reduced from ${f.info.displayWidth} × ${f.info.displayHeight} to fit.`);
    if (r.padded) notes.push(`${exact(r.padded)} of padding were added to reach the minimum; the picture is unchanged.`);
    if (limits.minBytes && r.blob.size < limits.minBytes) {
      notes.push(format === "image/jpeg" && !pad ? "This is below the minimum. Turn on padding to reach it." : "This is below the minimum: even at the best quality the picture is smaller. Choose JPG with padding turned on.");
    }
    return { blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, format === "image/jpeg" ? "jpg" : "webp", `-${Math.round(max)}kb`), note: notes.join(" "), compression: { original: f.file, targetBytes: limits.maxBytes, minimumBytes: limits.minBytes } };
  };

  return (
    <div className="space-y-4">
      {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      <FilePicker label="Choose images" hint="JPG, PNG, WebP, HEIC, AVIF and more." onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="size-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="size-options" className="font-semibold">Size limit</h2>
        <p className="text-sm text-muted-foreground">Upload forms count a KB as either 1,000 or 1,024 bytes. We use the stricter limit at each end so the file fits both definitions.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Maximum size (KB)" error={maxError} hint={noMax || maxError ? "Enter your form’s upper limit." : `At most ${exact(limits.maxBytes)} (1,000 per KB).`}>
            {(p) => <input {...p} inputMode="decimal" className={inputClass} value={maxKb} onChange={(e) => setMaxKb(e.target.value)} />}
          </Field>
          <Field label="Minimum size (KB, optional)" error={minError} hint={limits.minBytes === undefined ? "Leave blank if there is no minimum." : `At least ${exact(limits.minBytes)} (1,024 per KB).`}>
            {(p) => <input {...p} inputMode="decimal" className={inputClass} value={minKb} onChange={(e) => setMinKb(e.target.value)} />}
          </Field>
          <Field label="Output format" hint="Most forms ask for JPG.">
            {(p) => (
              <select {...p} className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as "image/jpeg" | "image/webp")}>
                <option value="image/jpeg">JPG</option>
                {formats.includes("image/webp") && <option value="image/webp">WebP</option>}
              </select>
            )}
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={allowResize} onChange={(e) => setAllowResize(e.target.checked)} />
          <span>Reduce the dimensions if quality alone isn't enough <span className="block text-xs text-muted-foreground">Turn off if the form also requires exact pixel dimensions.</span></span>
        </label>
        {limits.minBytes !== undefined && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={pad} onChange={(e) => setPad(e.target.checked)} />
            <span>Pad small JPGs up to the minimum <span className="block text-xs text-muted-foreground">Adds an empty comment block that viewers ignore. The picture doesn't change.</span></span>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running || noMax || Boolean(maxError || minError)} onClick={() => void batch.run(run)}>
            {batch.running ? "Compressing…" : `Compress to under ${Number.isFinite(max) ? max : "…"} KB${batch.readable.length > 1 ? ` (${batch.readable.length} images)` : ""}`}
          </Button>
          {batch.running && <Button onClick={batch.cancel}>Stop</Button>}
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
        {!defaultMaxKb && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Common limits">
            <span className="text-muted-foreground">Common limits:</span>
            {COMMON_KB.map((kb) => <Button key={kb} className="!px-2 !py-1 text-xs" aria-pressed={maxKb.trim() === String(kb)} onClick={() => setMaxKb(String(kb))}>{kb} KB</Button>)}
          </div>
        )}
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName={`images-under-${Math.round(max)}kb.zip`} />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={describeImage} />
    </div>
  );
}
