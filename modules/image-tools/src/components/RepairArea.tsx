import { useToolText } from "@platform/ui";
import { useId, useRef, useState, type PointerEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { areaError, type PatchPoint, type PercentRect, type RepairMethod } from "../engine/repair";

export const DEFAULT_AREA: PercentRect = { x: 65, y: 75, width: 30, height: 20 };
export const DEFAULT_DONOR: PatchPoint = { x: 5, y: 5 };
const round = (n: number) => Math.round(n * 10) / 10;
const rounded = (r: PercentRect): PercentRect => {
  const x = round(r.x), y = round(r.y);
  return { x, y, width: round(Math.min(100 - x, r.width)), height: round(Math.min(100 - y, r.height)) };
};

export function RepairControls({ area, onArea, method, onMethod, donor, onDonor, disabled = false }: {
  area: PercentRect; onArea(value: PercentRect): void; method: RepairMethod; onMethod(value: RepairMethod): void;
  donor: PatchPoint; onDonor(value: PatchPoint): void; disabled?: boolean;
}) {
  const tx = useToolText();
  const error = areaError(area);
  return <fieldset disabled={disabled} className="space-y-3 rounded-2xl border bg-card p-4">
    <legend className="px-1 font-semibold">{tx("Area to replace")}</legend>
    <p className="text-sm text-muted-foreground">{tx("Choose “Draw area” to mark the original preview, or enter percentages. Include a small margin of clean background around the mark.")}</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {([['x', 'Area X (%)'], ['y', 'Area Y (%)'], ['width', 'Area width (%)'], ['height', 'Area height (%)']] as const).map(([key, label]) => <Field key={key} label={tx(label)}>
        {(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={round(area[key])} onChange={(e) => onArea({ ...area, [key]: round(Number(e.target.value)) })} />}
      </Field>)}
    </div>
    <div role="group" aria-label={tx("Move or resize the selected area")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {([
        ["Move area left", -1, 0], ["Move area up", 0, -1], ["Move area down", 0, 1], ["Move area right", 1, 0],
      ] as const).map(([label, dx, dy]) => <Button key={label} className="min-h-11" onClick={() => onArea(rounded({ ...area, x: Math.max(0, Math.min(100 - area.width, area.x + dx)), y: Math.max(0, Math.min(100 - area.height, area.y + dy)) }))}>{tx(label)}</Button>)}
      {([
        ["Make area narrower", -1, 0], ["Make area wider", 1, 0], ["Make area shorter", 0, -1], ["Make area taller", 0, 1],
      ] as const).map(([label, dw, dh]) => <Button key={label} className="min-h-11" onClick={() => onArea(rounded({ ...area, width: Math.max(0.1, Math.min(100 - area.x, area.width + dw)), height: Math.max(0.1, Math.min(100 - area.y, area.height + dh)) }))}>{tx(label)}</Button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => onArea(DEFAULT_AREA)}>{tx("Bottom right")}</Button>
      <Button onClick={() => onArea({ ...DEFAULT_AREA, x: 5 })}>{tx("Bottom left")}</Button>
      <Button onClick={() => onArea({ ...DEFAULT_AREA, y: 5 })}>{tx("Top right")}</Button>
      <Button onClick={() => onArea({ x: 35, y: 40, width: 30, height: 20 })}>{tx("Centre")}</Button>
    </div>
    <Field label={tx("Repair method")}>
      {(p) => <select {...p} className={inputClass} value={method} onChange={(e) => onMethod(e.target.value as RepairMethod)}>
        <option value="blend">{tx("Blend surrounding colours")}</option><option value="patch">{tx("Copy a clean patch")}</option>
      </select>}
    </Field>
    {method === "patch" ? <>
      <p className="text-sm text-muted-foreground">{tx("The dashed outline shows the clean patch to copy. It uses the same size as the selected area and must stay outside it.")}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx("Clean patch X (%)")}>{(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={round(donor.x)} onChange={(e) => onDonor({ ...donor, x: round(Number(e.target.value)) })} />}</Field>
        <Field label={tx("Clean patch Y (%)")}>{(p) => <input {...p} type="number" min={0} max={100} step="0.1" className={inputClass} value={round(donor.y)} onChange={(e) => onDonor({ ...donor, y: round(Number(e.target.value)) })} />}</Field>
      </div>
    </> : <p className="text-sm text-muted-foreground">{tx("Estimates replacement colours from the edges. Best for small marks on plain backgrounds; it cannot reconstruct covered text, faces or texture.")}</p>}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{tx(error)}</p>}
  </fieldset>;
}

/** Pointer selection has equivalent labelled numeric controls in RepairControls. */
export function RepairArea({ src, width, height, area, onArea, donor, disabled = false, label = "Original preview" }: {
  src: string; width: number; height: number; area: PercentRect; onArea(value: PercentRect): void;
  donor?: PatchPoint; disabled?: boolean; label?: string;
}) {
  const tx = useToolText();
  const id = useId();
  const image = useRef<HTMLImageElement>(null);
  const [drawing, setDrawing] = useState(false);
  const start = useRef<{ point: PatchPoint; area: PercentRect; mode: "draw" | "move" | "resize" } | null>(null);
  const [draft, setDraft] = useState<PercentRect | null>(null);
  const at = (e: PointerEvent) => {
    const r = image.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), y: Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)) };
  };
  const shown = draft ?? area;
  const nextArea = (p: PatchPoint): PercentRect => {
    const s = start.current!;
    const dx = p.x - s.point.x, dy = p.y - s.point.y;
    if (s.mode === "move") return rounded({ ...s.area, x: Math.max(0, Math.min(100 - s.area.width, s.area.x + dx)), y: Math.max(0, Math.min(100 - s.area.height, s.area.y + dy)) });
    if (s.mode === "resize") return rounded({ ...s.area, width: Math.max(0.1, Math.min(100 - s.area.x, s.area.width + dx)), height: Math.max(0.1, Math.min(100 - s.area.y, s.area.height + dy)) });
    return rounded({ x: Math.min(p.x, s.point.x), y: Math.min(p.y, s.point.y), width: Math.abs(dx), height: Math.abs(dy) });
  };
  return <figure className="space-y-2">
    <figcaption id={id} className="text-sm font-medium">{tx(label)}</figcaption>
    <Button disabled={disabled} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>{drawing ? tx("Finish drawing") : tx("Draw area")}</Button>
    {drawing && <p className="text-xs text-muted-foreground">{tx("Drag anywhere to draw. Drag the centre handle to move, or the corner handle to resize. The labelled controls above provide keyboard alternatives.")}</p>}
    <div role="img" aria-labelledby={id} className="relative mx-auto max-w-2xl select-none overflow-hidden rounded-xl border bg-muted" style={{ aspectRatio: `${width} / ${height}`, cursor: !disabled && drawing ? "crosshair" : "default", touchAction: drawing ? "none" : "pan-y" }}
      onPointerDown={(e) => {
        if (disabled || !drawing || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const handle = (e.target as HTMLElement).closest<HTMLElement>("[data-repair-handle]")?.dataset.repairHandle;
        start.current = { point: at(e), area, mode: handle === "move" || handle === "resize" ? handle : "draw" };
        setDraft(start.current.mode === "draw" ? { ...start.current.point, width: 0, height: 0 } : area);
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        setDraft(nextArea(at(e)));
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        const next = nextArea(at(e));
        if (next.width >= 100 / width && next.height >= 100 / height) onArea(next);
        start.current = null; setDraft(null);
      }}
      onPointerCancel={() => { start.current = null; setDraft(null); }}>
      <img ref={image} src={src} alt="" draggable={false} className="pointer-events-none block h-full w-full object-contain" />
      {donor && <div aria-hidden className="pointer-events-none absolute border-2 border-dashed border-foreground bg-background/10" style={{ left: `${donor.x}%`, top: `${donor.y}%`, width: `${area.width}%`, height: `${area.height}%` }} />}
      <div aria-hidden className="pointer-events-none absolute border-2 border-primary bg-primary/15" style={{ left: `${shown.x}%`, top: `${shown.y}%`, width: `${shown.width}%`, height: `${shown.height}%` }}>
        {drawing && !disabled && <>
          <span data-repair-handle="move" className="pointer-events-auto absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-move place-items-center rounded-full border-2 border-primary bg-background text-lg text-foreground">✥</span>
          <span data-repair-handle="resize" className="pointer-events-auto absolute bottom-0 right-0 grid size-11 translate-x-1/2 translate-y-1/2 cursor-nwse-resize place-items-center rounded-full border-2 border-primary bg-background text-lg text-foreground">↘</span>
        </>}
      </div>
    </div>
  </figure>;
}
