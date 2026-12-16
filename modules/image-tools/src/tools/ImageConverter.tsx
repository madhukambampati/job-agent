import { useToolText } from "@platform/ui";
import { useMemo, useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { OUTPUT_EXT, outputName } from "../engine";
import { processImage, FORMAT_LABEL, type OutputFormat } from "../browser/render";
import type { LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch, type BatchItem } from "../components/batch";
import { defaultOutput, OutputOptions, useSupportedOutputs } from "../components/OutputOptions";

export function describeImage(it: BatchItem, tx?: ReturnType<typeof useToolText>): string | null {
  const i = it.loaded?.info;
  if (!it.loaded) return null;
  if (!i) return it.loaded.kind === "unknown" || it.loaded.kind === "text" ? tx?.("not an image") ?? "not an image" : it.loaded.kind.toUpperCase();
  const parts = [`${i.displayWidth} × ${i.displayHeight}`, i.kind.toUpperCase()];
  if (i.animated) parts.push(tx ? tx("Animated image: only the first frame is converted.") : `animated (${i.frames ?? "several"} frames): only the first frame is converted`);
  return parts.join(" · ");
}

/** Converts images between formats. Presets (HEIC to JPG etc.) pass their output format. */
export default function ImageConverter({ defaultFormat = "image/jpeg" as OutputFormat, intro }: { defaultFormat?: OutputFormat; intro?: string }) {
  const tx = useToolText();
  const formats = useSupportedOutputs();
  const [out, setOut] = useState(() => defaultOutput(defaultFormat));
  const [svgScale, setSvgScale] = useState(1);
  const format = formats.includes(out.format) ? out.format : "image/png";
  const batch = useBatch([out, svgScale, format]);
  const hasSvg = useMemo(() => batch.items.some((i) => i.loaded?.kind === "svg"), [batch.items]);

  const convert = (f: LoadedFile) =>
    processImage(f, {
      format,
      quality: out.quality,
      background: out.background,
      dpi: out.keepDpi ? f.info?.dpi?.x ?? null : null,
      resize: f.kind === "svg" && svgScale !== 1 ? { mode: "percent", percent: svgScale * 100 } : undefined,
    }).then((r) => ({ blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, OUTPUT_EXT[format]) }));

  return (
    <div className="space-y-4">
      {intro && <p className="max-w-3xl text-sm">{intro}</p>}
      {intro && <p className="text-sm text-muted-foreground">{tx("This shortcut preselects the output format below. You can also open other supported image formats or change the output in Options.")}</p>}
      <FilePicker label={tx("Choose images")} hint={tx("JPG, PNG, WebP, HEIC, HEIF, AVIF, GIF, BMP, TIFF or SVG.")} onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="convert-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="convert-options" className="font-semibold">{tx("Options")}</h2>
        <OutputOptions value={{ ...out, format }} onChange={setOut} formats={formats} />
        {hasSvg && (
          <Field label={tx("SVG output size")} className="max-w-xs" hint={tx("Drawings are redrawn at this size, so they stay sharp.")}>
            {(p) => (
              <select {...p} className={inputClass} value={svgScale} onChange={(e) => setSvgScale(Number(e.target.value))}>
                {[1, 2, 3, 4, 8].map((s) => <option key={s} value={s}>{s === 1 ? tx("Original size") : tx("{scale}× larger", { scale: s })}</option>)}
              </select>
            )}
          </Field>
        )}
        {!formats.includes("image/avif") && <p className="text-xs text-muted-foreground">{tx("AVIF output isn't offered because this browser can't create AVIF files. It can still read them.")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(convert)}>
            {batch.running ? tx("Converting…") : batch.readable.length > 1 ? tx("Convert to {format} ({count} images)", { format: FORMAT_LABEL[format], count: batch.readable.length }) : tx("Convert to {format}", { format: FORMAT_LABEL[format] })}
          </Button>
          {batch.running && <Button onClick={batch.cancel}>{tx("Stop")}</Button>}
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>{tx("Clear all")}</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="converted-images.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={it => describeImage(it, tx)} />
    </div>
  );
}
