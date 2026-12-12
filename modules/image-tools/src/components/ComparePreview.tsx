import { useToolText } from "@platform/ui";
import { useId, useState } from "react";
import { Field, inputClass } from "@platform/ui";

/** Compares actual local previews. No animation, uploads or additional image processing. */
export function ComparePreview({ before, after, width, height, label = "Before and after repair" }: {
  before: string; after: string; width: number; height: number; label?: string;
}) {
  const tx = useToolText();
  const id = useId();
  const [position, setPosition] = useState(50);
  const [zoom, setZoom] = useState(100);
  return <section aria-labelledby={id} className="min-w-0 space-y-3">
    <h2 id={id} className="font-semibold">{tx(label)}</h2>
    <p className="text-sm text-muted-foreground">{tx("Move the comparison slider to inspect the original and repaired area. Zoom in and scroll the preview to check edges.")}</p>
    <div className="max-h-[65vh] max-w-full overflow-auto rounded-xl border bg-muted" tabIndex={0} role="region" aria-label={tx("Zoomable repair comparison")}>
      <div dir="ltr" className="relative" style={{ width: `${zoom}%`, aspectRatio: `${width} / ${height}` }}>
        <img src={before} alt={tx("Original before repair")} draggable={false} className="block h-full w-full" />
        <img src={after} alt={tx("Result after repair")} draggable={false} className="absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_#12233F]" style={{ left: `${position}%` }} />
        <span aria-hidden className="absolute start-2 top-2 rounded bg-background px-2 py-1 text-xs text-foreground">{tx("Repaired")}</span>
        <span aria-hidden className="absolute end-2 bottom-2 rounded bg-background px-2 py-1 text-xs text-foreground">{tx("Original")}</span>
      </div>
    </div>
    <Field label={tx("Compare original and repaired image")} hint={tx("{fixed}% repaired · {original}% original. Arrow keys adjust the comparison.", { fixed: position, original: 100 - position })}>
      {(p) => <input {...p} dir="ltr" type="range" min={0} max={100} value={position} onChange={(e) => setPosition(Number(e.target.value))} aria-valuetext={tx("{fixed}% repaired", { fixed: position })} className="min-h-11 w-full accent-[var(--primary)]" />}
    </Field>
    <Field label={tx("Preview zoom")} className="max-w-xs">{(p) => <select {...p} className={inputClass} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>{[100, 150, 200, 300].map((n) => <option key={n} value={n}>{n}%</option>)}</select>}</Field>
  </section>;
}
