import { useId, useRef, useState, type PointerEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { areaError, type PatchPoint, type PercentRect, type RepairMethod } from "../engine/repair";

export const DEFAULT_AREA: PercentRect = { x: 65, y: 75, width: 30, height: 20 };
export const DEFAULT_DONOR: PatchPoint = { x: 5, y: 5 };

export function RepairControls({ area, onArea, method, onMethod, donor, onDonor, disabled = false }: {
  area: PercentRect; onArea(value: PercentRect): void; method: RepairMethod; onMethod(value: RepairMethod): void;
  donor: PatchPoint; onDonor(value: PatchPoint): void; disabled?: boolean;
}) {
  const error = areaError(area);
  return <fieldset disabled={disabled} className="space-y-3 rounded-2xl border bg-card p-4">
    <legend className="px-1 font-semibold">Area to replace</legend>
    <p className="text-sm text-muted-foreground">Choose “Draw area” to mark the original preview, or enter percentages. Include a small margin of clean background around the mark.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {([['x', 'Area X (%)'], ['y', 'Area Y (%)'], ['width', 'Area width (%)'], ['height', 'Area height (%)']] as const).map(([key, label]) => <Field key={key} label={label}>
        {(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={area[key]} onChange={(e) => onArea({ ...area, [key]: Number(e.target.value) })} />}
      </Field>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => onArea(DEFAULT_AREA)}>Bottom right</Button>
      <Button onClick={() => onArea({ ...DEFAULT_AREA, x: 5 })}>Bottom left</Button>
      <Button onClick={() => onArea({ ...DEFAULT_AREA, y: 5 })}>Top right</Button>
      <Button onClick={() => onArea({ x: 35, y: 40, width: 30, height: 20 })}>Centre</Button>
    </div>
    <Field label="Removal method">
      {(p) => <select {...p} className={inputClass} value={method} onChange={(e) => onMethod(e.target.value as RepairMethod)}>
        <option value="blend">Blend surrounding colours</option><option value="patch">Copy a clean patch</option>
      </select>}
    </Field>
    {method === "patch" ? <>
      <p className="text-sm text-muted-foreground">The dashed outline shows the clean patch to copy. It uses the same size as the selected area and must stay outside it.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Clean patch X (%)">{(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={donor.x} onChange={(e) => onDonor({ ...donor, x: Number(e.target.value) })} />}</Field>
        <Field label="Clean patch Y (%)">{(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={donor.y} onChange={(e) => onDonor({ ...donor, y: Number(e.target.value) })} />}</Field>
      </div>
    </> : <p className="text-sm text-muted-foreground">Estimates replacement colours from the edges. Best for small marks on plain backgrounds; it cannot reconstruct covered text, faces or texture.</p>}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
  </fieldset>;
}

/** Pointer selection has equivalent labelled numeric controls in RepairControls. */
export function RepairArea({ src, width, height, area, onArea, donor, disabled = false, label = "Original preview" }: {
  src: string; width: number; height: number; area: PercentRect; onArea(value: PercentRect): void;
  donor?: PatchPoint; disabled?: boolean; label?: string;
}) {
  const id = useId();
  const image = useRef<HTMLImageElement>(null);
  const [drawing, setDrawing] = useState(false);
  const start = useRef<PatchPoint | null>(null);
  const [draft, setDraft] = useState<PercentRect | null>(null);
  const at = (e: PointerEvent) => {
    const r = image.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), y: Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)) };
  };
  const shown = draft ?? area;
  return <figure className="space-y-2">
    <figcaption id={id} className="text-sm font-medium">{label}</figcaption>
    <Button disabled={disabled} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>{drawing ? "Finish drawing" : "Draw area"}</Button>
    <div role="img" aria-labelledby={id} className="relative mx-auto max-w-2xl select-none overflow-hidden rounded-xl border bg-muted" style={{ aspectRatio: `${width} / ${height}`, cursor: !disabled && drawing ? "crosshair" : "default", touchAction: drawing ? "none" : "pan-y" }}
      onPointerDown={(e) => {
        if (disabled || !drawing || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e);
        setDraft({ ...start.current, width: 0, height: 0 });
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const p = at(e), s = start.current;
        setDraft({ x: Math.min(p.x, s.x), y: Math.min(p.y, s.y), width: Math.abs(p.x - s.x), height: Math.abs(p.y - s.y) });
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        const p = at(e), s = start.current;
        const next = { x: Math.min(p.x, s.x), y: Math.min(p.y, s.y), width: Math.abs(p.x - s.x), height: Math.abs(p.y - s.y) };
        if (next.width >= 100 / width && next.height >= 100 / height) onArea(next);
        start.current = null; setDraft(null);
      }}
      onPointerCancel={() => { start.current = null; setDraft(null); }}>
      <img ref={image} src={src} alt="" draggable={false} className="pointer-events-none block h-full w-full object-contain" />
      {donor && <div aria-hidden className="pointer-events-none absolute border-2 border-dashed border-foreground bg-background/10" style={{ left: `${donor.x}%`, top: `${donor.y}%`, width: `${area.width}%`, height: `${area.height}%` }} />}
      <div aria-hidden className="pointer-events-none absolute border-2 border-primary bg-primary/15" style={{ left: `${shown.x}%`, top: `${shown.y}%`, width: `${shown.width}%`, height: `${shown.height}%` }} />
    </div>
  </figure>;
}
