import { Button, inputClass } from "@platform/ui";
import { FONTS, PALETTES, type Element } from "./model";
import { measureText } from "../browser";
import { fitTextSize, textCollisions, textOverflows } from "./text-layout";

/** What a layer is called in lists: text layers show their words. */
export const layerLabel = (e: Element) => (e.type === "text" ? e.text.replace(/\s+/g, " ").trim().slice(0, 40) || "Empty text" : e.name);

type Patch = (fn: (e: Element) => Partial<Element>) => void;

function Num({ label, value, onChange, step = 1, min, max }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  return (
    <label className="block text-xs">
      <span className="font-medium">{label}</span>
      <input
        type="number"
        className={`${inputClass} !py-1`}
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = e.target.valueAsNumber;
          if (Number.isFinite(v)) onChange(min !== undefined || max !== undefined ? Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)) : v);
        }}
      />
    </label>
  );
}

function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : /^#[0-9a-f]{3}$/i.test(value) ? `#${[...value.slice(1)].map((c) => c + c).join("")}` : "#000000";
  return (
    <label className="flex items-center gap-2 text-xs">
      <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border" />
      <span className="font-medium">{label}</span>
    </label>
  );
}

export function Palettes({ onPick }: { onPick: (c: string) => void }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium">Colour palettes</summary>
      <ul className="mt-2 space-y-2">
        {PALETTES.map((p) => (
          <li key={p.name}>
            <span className="block">{p.name}</span>
            <span className="flex gap-1">
              {p.colors.map((c) => (
                <button key={c} type="button" onClick={() => onPick(c)} title={c} aria-label={`Apply ${c} from ${p.name}`} className="h-6 w-6 rounded border" style={{ background: c }} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Properties of the selected elements. Shared fields apply to all; type fields to the first. */
export function Properties({ selected, elements = [], patch, onReplaceImage }: { selected: Element[]; elements?: Element[]; patch: Patch; onReplaceImage: () => void }) {
  const e = selected[0];
  if (!e) return <p className="text-sm text-muted-foreground">Select something on the canvas, or in the layers list, to edit it.</p>;
  const multi = selected.length > 1;
  return (
    <div className="space-y-3" aria-label="Properties">
      <p className="text-sm font-medium">{multi ? `${selected.length} items selected` : layerLabel(e)}</p>
      {!multi && (
        <div className="grid grid-cols-2 gap-2">
          <Num label="X" value={e.x} onChange={(v) => patch(() => ({ x: v }))} />
          <Num label="Y" value={e.y} onChange={(v) => patch(() => ({ y: v }))} />
          <Num label="Width" value={e.w} min={1} onChange={(v) => patch(() => ({ w: v }))} />
          {e.type !== "line" && <Num label="Height" value={e.h} min={1} onChange={(v) => patch(() => ({ h: v }))} />}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Num label="Rotation (°)" value={e.rotation} min={-360} max={360} onChange={(v) => patch(() => ({ rotation: v }))} />
        <Num label="Opacity (%)" value={e.opacity * 100} min={0} max={100} onChange={(v) => patch(() => ({ opacity: v / 100 }))} />
      </div>
      {e.rotation !== 0 && !multi && <p className="text-xs text-muted-foreground">Rotated items are resized with the fields above rather than the handles.</p>}

      {(e.type === "rect" || e.type === "ellipse") && (
        <>
          <Colour label="Fill" value={e.fill} onChange={(v) => patch((x) => ("fill" in x ? { fill: v } : {}))} />
          <Colour label="Outline" value={e.stroke} onChange={(v) => patch((x) => ("stroke" in x ? { stroke: v } : {}))} />
          <Num label="Outline width" value={e.strokeWidth} min={0} max={500} onChange={(v) => patch((x) => ("strokeWidth" in x ? { strokeWidth: v } : {}))} />
          {e.type === "rect" && <Num label="Corner radius" value={e.radius} min={0} onChange={(v) => patch((x) => (x.type === "rect" ? { radius: v } : {}))} />}
        </>
      )}
      {e.type === "line" && (
        <>
          <Colour label="Colour" value={e.stroke} onChange={(v) => patch((x) => ("stroke" in x ? { stroke: v } : {}))} />
          <Num label="Thickness" value={e.strokeWidth} min={1} max={500} onChange={(v) => patch((x) => ("strokeWidth" in x ? { strokeWidth: v } : {}))} />
        </>
      )}
      {e.type === "text" && (
        <>
          {textOverflows(e, measureText) && <p role="status" className="rounded-lg border border-amber-500 p-2 text-sm">Text extends outside its box. Reduce the size, enlarge the box or use Fit text.</p>}
          {!!textCollisions(e, elements).length && <p role="status" className="rounded-lg border border-amber-500 p-2 text-sm">Text may overlap a decoration: {textCollisions(e, elements).join(", ")}. Check the canvas before exporting.</p>}
          <Button disabled={multi} onClick={() => patch(x => x.type === "text" ? { size: fitTextSize(x, measureText) } : {})}>Fit text to box</Button>
          {!multi && (
            <label className="block text-xs">
              <span className="font-medium">Text</span>
              <textarea className={`${inputClass} min-h-20`} value={e.text} maxLength={5000} onChange={(ev) => patch(() => ({ text: ev.target.value }))} />
            </label>
          )}
          <label className="block text-xs">
            <span className="font-medium">Font</span>
            <select className={`${inputClass} !py-1`} value={e.font} onChange={(ev) => patch((x) => (x.type === "text" ? { font: ev.target.value as typeof e.font } : {}))}>
              {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Num label="Size" value={e.size} min={1} max={2000} onChange={(v) => patch((x) => (x.type === "text" ? { size: v } : {}))} />
            <Num label="Line height" value={e.lineHeight} step={0.1} min={0.5} max={4} onChange={(v) => patch((x) => (x.type === "text" ? { lineHeight: v } : {}))} />
            <Num label="Letter spacing" value={e.letterSpacing} min={-50} max={200} onChange={(v) => patch((x) => (x.type === "text" ? { letterSpacing: v } : {}))} />
            <label className="block text-xs">
              <span className="font-medium">Align</span>
              <select className={`${inputClass} !py-1`} value={e.align} onChange={(ev) => patch((x) => (x.type === "text" ? { align: ev.target.value as typeof e.align } : {}))}>
                <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
              </select>
            </label>
          </div>
          <div className="flex gap-4 text-xs">
            <label className="flex items-center gap-1"><input type="checkbox" checked={e.weight === 700} onChange={(ev) => patch((x) => (x.type === "text" ? { weight: ev.target.checked ? 700 : 400 } : {}))} /> Bold</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={e.italic} onChange={(ev) => patch((x) => (x.type === "text" ? { italic: ev.target.checked } : {}))} /> Italic</label>
          </div>
          <Colour label="Text colour" value={e.color} onChange={(v) => patch((x) => (x.type === "text" ? { color: v } : {}))} />
        </>
      )}
      {e.type === "image" && !multi && (
        <>
          <Button onClick={onReplaceImage}>{e.src ? "Replace image" : "Choose image"}</Button>
          <label className="block text-xs">
            <span className="font-medium">Fit</span>
            <select className={`${inputClass} !py-1`} value={e.fit} onChange={(ev) => patch((x) => (x.type === "image" ? { fit: ev.target.value as "cover" | "contain" } : {}))}>
              <option value="cover">Fill the frame (crop edges)</option>
              <option value="contain">Show the whole image</option>
            </select>
          </label>
        </>
      )}
      <Palettes onPick={(c) => patch((x) => (x.type === "text" ? { color: c } : x.type === "line" ? { stroke: c } : x.type === "image" ? {} : { fill: c }))} />
    </div>
  );
}

/** Layers, top of the stack first: a keyboard-friendly way to select, hide, lock and reorder. */
export function Layers({ elements, selection, onSelect, onToggle, onOrder }: {
  elements: Element[];
  selection: string[];
  onSelect: (id: string, add: boolean) => void;
  onToggle: (id: string, what: "hidden" | "locked") => void;
  onOrder: (id: string, dir: "forward" | "backward") => void;
}) {
  const top = [...elements].reverse();
  return (
    <ul aria-label="Layers" className="max-h-72 space-y-1 overflow-auto text-xs">
      {top.length === 0 && <li className="text-muted-foreground">No layers yet: add text, a shape or an image.</li>}
      {top.map((e, i) => (
        <li key={e.id} className={`flex items-center gap-1 rounded border px-1 ${selection.includes(e.id) ? "border-primary bg-primary/10" : ""}`}>
          <button type="button" className="flex-1 truncate py-1 text-start" aria-pressed={selection.includes(e.id)} onClick={(ev) => onSelect(e.id, ev.shiftKey)}>
            {e.hidden ? "(hidden) " : ""}{e.locked ? "(locked) " : ""}{layerLabel(e)}{e.groupId ? " · grouped" : ""}
          </button>
          <button type="button" className="px-1" aria-label={`${e.hidden ? "Show" : "Hide"} ${layerLabel(e)}`} onClick={() => onToggle(e.id, "hidden")}>{e.hidden ? "Show" : "Hide"}</button>
          <button type="button" className="px-1" aria-label={`${e.locked ? "Unlock" : "Lock"} ${layerLabel(e)}`} onClick={() => onToggle(e.id, "locked")}>{e.locked ? "Unlock" : "Lock"}</button>
          <button type="button" className="px-1" aria-label={`Move ${layerLabel(e)} up`} disabled={i === 0} onClick={() => onOrder(e.id, "forward")}>↑</button>
          <button type="button" className="px-1" aria-label={`Move ${layerLabel(e)} down`} disabled={i === top.length - 1} onClick={() => onOrder(e.id, "backward")}>↓</button>
        </li>
      ))}
    </ul>
  );
}
