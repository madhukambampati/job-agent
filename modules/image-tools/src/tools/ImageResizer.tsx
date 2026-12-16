import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { OUTPUT_EXT, outputName, type ResizeMode } from "../engine";
import { processImage } from "../browser/render";
import type { LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch } from "../components/batch";
import { defaultOutput, OutputOptions, sameFormat, useSupportedOutputs } from "../components/OutputOptions";
import { describeImage } from "./ImageConverter";

type Mode = ResizeMode["mode"];
const MODES: { mode: Mode; label: string }[] = [
  { mode: "fit", label: "Fit inside width × height (keep proportions)" },
  { mode: "fill", label: "Fill width × height (crop the edges)" },
  { mode: "exact", label: "Exactly width × height (may stretch)" },
  { mode: "width", label: "Set the width" },
  { mode: "height", label: "Set the height" },
  { mode: "long-edge", label: "Set the longest side" },
  { mode: "percent", label: "Percentage of the original" },
];

export default function ImageResizer() {
  const formats = useSupportedOutputs();
  const [mode, setMode] = useState<Mode>("fit");
  const [width, setWidth] = useState("1280");
  const [height, setHeight] = useState("1280");
  const [percent, setPercent] = useState("50");
  const [upscale, setUpscale] = useState(false);
  const [out, setOut] = useState({ ...defaultOutput("image/jpeg", 0.9), same: true });

  const batch = useBatch([mode, width, height, percent, upscale, out]);
  const num = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN);
  const w = num(width), h = num(height), pc = num(percent);
  const needsW = ["fit", "fill", "exact", "width", "long-edge"].includes(mode), needsH = ["fit", "fill", "exact", "height"].includes(mode);
  const wError = needsW && !(w >= 1 && w <= 16384) ? "Enter a whole number from 1 to 16384." : undefined;
  const hError = needsH && !(h >= 1 && h <= 16384) ? "Enter a whole number from 1 to 16384." : undefined;
  const pError = mode === "percent" && !(pc >= 1 && pc <= 1000) ? "Enter 1 to 1000." : undefined;
  const invalid = Boolean(wError || hError || pError);

  const spec = (): ResizeMode => {
    switch (mode) {
      case "width": return { mode, width: w };
      case "height": return { mode, height: h };
      case "long-edge": return { mode, size: w };
      case "percent": return { mode, percent: pc };
      default: return { mode, width: w, height: h };
    }
  };

  const resize = async (f: LoadedFile) => {
    const format = out.same ? sameFormat(f.kind, formats) : out.format;
    const r = await processImage(f, { format, quality: out.quality, background: out.background, dpi: out.keepDpi ? f.info?.dpi?.x ?? null : null, resize: spec(), upscale: mode === "exact" || upscale });
    const asked = spec();
    const askedText = asked.mode === "percent" ? `${asked.percent}%` : asked.mode === "width" ? `${asked.width} px wide` : asked.mode === "height" ? `${asked.height} px high` : asked.mode === "long-edge" ? `${asked.size} px on the longest side` : `${asked.width} × ${asked.height} px`;
    const original = f.info ? `${f.info.width} × ${f.info.height} px` : "smaller";
    const notes = [r.limitedByNoUpscale && `Not enlarged: you asked for ${askedText}, but the original is only ${original}, so it was kept at ${r.width} × ${r.height} px. Tick “Allow enlarging” to make it bigger (it will look soft).`, r.limitedByMaxSide && "Limited to 16,384 pixels per side, the most browsers can create."].filter(Boolean);
    return { blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, OUTPUT_EXT[format], `-${r.width}x${r.height}`), note: notes.join(" ") || undefined };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="resize-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="resize-options" className="font-semibold">Size</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Resize method" className="lg:col-span-2">
            {(p) => (
              <select {...p} className={inputClass} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                {MODES.map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
              </select>
            )}
          </Field>
          {needsW && (
            <Field label={mode === "long-edge" ? "Longest side (px)" : "Width (px)"} error={wError}>
              {(p) => <input {...p} inputMode="numeric" className={inputClass} value={width} onChange={(e) => setWidth(e.target.value)} />}
            </Field>
          )}
          {needsH && (
            <Field label="Height (px)" error={hError}>
              {(p) => <input {...p} inputMode="numeric" className={inputClass} value={height} onChange={(e) => setHeight(e.target.value)} />}
            </Field>
          )}
          {mode === "percent" && (
            <Field label="Percent" error={pError}>
              {(p) => <input {...p} inputMode="numeric" className={inputClass} value={percent} onChange={(e) => setPercent(e.target.value)} />}
            </Field>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-[var(--primary)]" checked={mode === "exact" || upscale} disabled={mode === "exact"} onChange={(e) => setUpscale(e.target.checked)} />
          {mode === "exact" ? "Exact dimensions can enlarge or stretch the image. Choose Fit to avoid enlargement." : "Allow enlarging images smaller than the requested size (enlarged photos look soft)"}
        </label>
        <h2 className="pt-2 font-semibold">Output</h2>
        <OutputOptions value={out} onChange={(v) => setOut({ ...v, same: v.same ?? false })} formats={formats} allowSame sameAsInput="Same as original (HEIC becomes JPG)" />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running || invalid} onClick={() => void batch.run(resize)}>
            {batch.running ? "Resizing…" : `Resize${batch.readable.length > 1 ? ` ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.running && <Button onClick={batch.cancel}>Stop</Button>}
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="resized-images.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={describeImage} />
    </div>
  );
}
