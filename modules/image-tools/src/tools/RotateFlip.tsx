import { useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { IDENTITY, OUTPUT_EXT, outputName, rotateBy, type Transform } from "../engine";
import { processImage, render } from "../browser/render";
import { decodeImage, type LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch } from "../components/batch";
import { defaultOutput, OutputOptions, sameFormat, useSupportedOutputs } from "../components/OutputOptions";
import { describeImage } from "./ImageConverter";

function describeTransform(t: Transform): string {
  const parts = [t.rotate ? `rotated ${t.rotate}° clockwise` : "", t.flipHorizontal ? "flipped left to right" : "", t.flipVertical ? "flipped top to bottom" : ""].filter(Boolean);
  return parts.length ? parts.join(", ") : "unchanged";
}

/** Live preview of the first image with the current transform, drawn small. */
function Preview({ file, t }: { file: LoadedFile | undefined; t: Transform }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    void decodeImage(file).then(
      (d) => {
        if (!live) return d.close();
        const r = render(d, { resize: { mode: "fit", width: 240, height: 240 }, transform: t });
        d.close();
        r.canvas.setAttribute("role", "img");
        r.canvas.setAttribute("aria-label", `Preview: ${describeTransform(t)}`);
        r.canvas.className = "max-h-60 max-w-full rounded-lg border";
        ref.current?.replaceChildren(r.canvas);
        setError(null);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [file, t]);
  if (!file) return null;
  return (
    <figure className="space-y-1">
      <div ref={ref} className="grid min-h-24 place-items-center" />
      <figcaption className="text-xs text-muted-foreground">{error ?? `Preview of ${file.file.name}: ${describeTransform(t)}`}</figcaption>
    </figure>
  );
}

export default function RotateFlip() {
  const batch = useBatch();
  const formats = useSupportedOutputs();
  const [t, setT] = useState<Transform>(IDENTITY);
  const [out, setOut] = useState({ ...defaultOutput("image/jpeg", 0.92), same: true });

  const apply = async (f: LoadedFile) => {
    const format = out.same ? sameFormat(f.kind, formats) : out.format;
    const r = await processImage(f, { format, quality: out.quality, background: out.background, dpi: out.keepDpi ? f.info?.dpi?.x ?? null : null, transform: t });
    return { blob: r.blob, width: r.width, height: r.height, name: outputName(f.file.name, OUTPUT_EXT[format], "-rotated") };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="rotate-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="rotate-options" className="font-semibold">Rotate and flip</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rotate and flip">
          <Button onClick={() => setT((p) => ({ ...p, rotate: rotateBy(p.rotate, -90) }))}>↺ Rotate left</Button>
          <Button onClick={() => setT((p) => ({ ...p, rotate: rotateBy(p.rotate, 90) }))}>↻ Rotate right</Button>
          <Button aria-pressed={t.flipHorizontal} onClick={() => setT((p) => ({ ...p, flipHorizontal: !p.flipHorizontal }))}>⇋ Flip horizontal</Button>
          <Button aria-pressed={t.flipVertical} onClick={() => setT((p) => ({ ...p, flipVertical: !p.flipVertical }))}>⇵ Flip vertical</Button>
          <Button variant="ghost" onClick={() => setT(IDENTITY)}>Reset</Button>
        </div>
        <p className="text-sm" aria-live="polite">Applies to every image: {describeTransform(t)}.</p>
        <Preview file={batch.readable[0]?.loaded} t={t} />
        <h2 className="pt-2 font-semibold">Output</h2>
        <OutputOptions value={out} onChange={(v) => setOut({ ...v, same: v.same ?? false })} formats={formats} allowSame sameAsInput="Same as original (HEIC becomes JPG)" />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(apply)}>
            {batch.running ? "Working…" : `Apply${batch.readable.length > 1 ? ` to ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="rotated-images.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={describeImage} />
    </div>
  );
}
