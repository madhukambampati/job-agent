import { useToolText } from "@platform/ui";
import { Button, inputClass } from "@platform/ui";
import { FONTS, PALETTES, type Element } from "./model";
import { measureText } from "../browser";
import { fitTextSize, textCollisions, textOverflows } from "./text-layout";

/** What a layer is called in lists: text layers show their words. */
export const layerLabel = (e: Element, empty: string) => (e.type === "text" ? e.text.replace(/\s+/g, " ").trim().slice(0, 40) || empty : e.name);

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
  const tx = useToolText();
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium">{tx("Colour palettes")}</summary>
      <ul className="mt-2 space-y-2">
        {PALETTES.map((p) => (
          <li key={p.name}>
            <span className="block">{tx(p.name)}</span>
            <span className="flex gap-1">
              {p.colors.map((c) => (
                <button key={c} type="button" onClick={() => onPick(c)} title={c} aria-label={tx("Apply {color} from {palette}", { color: c, palette: tx(p.name) })} className="h-6 w-6 rounded border" style={{ background: c }} />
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
  const tx = useToolText();
  const e = selected[0];
  if (!e) return <p className="text-sm text-muted-foreground">{tx("Select something on the canvas, or in the layers list, to edit it.")}</p>;
  const multi = selected.length > 1;
  return (
    <fieldset disabled={e.locked} className="min-w-0 space-y-3 disabled:opacity-70" aria-label={tx("Properties")}>
      <p className="text-sm font-medium">{e.locked && tx("(locked) ")}{multi ? tx("{count} items selected", { count: selected.length }) : layerLabel(e, tx("Empty text"))}</p>
      {!multi && (
        <div className="grid grid-cols-2 gap-2">
          <Num label="X" value={e.x} onChange={(v) => patch(() => ({ x: v }))} />
          <Num label="Y" value={e.y} onChange={(v) => patch(() => ({ y: v }))} />
          <Num label={tx("Width")} value={e.w} min={1} onChange={(v) => patch(() => ({ w: v }))} />
          {e.type !== "line" && <Num label={tx("Height")} value={e.h} min={1} onChange={(v) => patch(() => ({ h: v }))} />}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Num label={tx("Rotation (°)")} value={e.rotation} min={-360} max={360} onChange={(v) => patch(() => ({ rotation: v }))} />
        <Num label={tx("Opacity (%)")} value={e.opacity * 100} min={0} max={100} onChange={(v) => patch(() => ({ opacity: v / 100 }))} />
      </div>
      {e.rotation !== 0 && !multi && <p className="text-xs text-muted-foreground">{tx("Rotated items are resized with the fields above rather than the handles.")}</p>}

      {(e.type === "rect" || e.type === "ellipse") && (
        <>
          <Colour label={tx("Fill")} value={e.fill} onChange={(v) => patch((x) => ("fill" in x ? { fill: v } : {}))} />
          <Colour label={tx("Outline")} value={e.stroke} onChange={(v) => patch((x) => ("stroke" in x ? { stroke: v } : {}))} />
          <Num label={tx("Outline width")} value={e.strokeWidth} min={0} max={500} onChange={(v) => patch((x) => ("strokeWidth" in x ? { strokeWidth: v } : {}))} />
          {e.type === "rect" && <Num label={tx("Corner radius")} value={e.radius} min={0} onChange={(v) => patch((x) => (x.type === "rect" ? { radius: v } : {}))} />}
        </>
      )}
      {e.type === "line" && (
        <>
          <Colour label={tx("Colour")} value={e.stroke} onChange={(v) => patch((x) => ("stroke" in x ? { stroke: v } : {}))} />
          <Num label={tx("Thickness")} value={e.strokeWidth} min={1} max={500} onChange={(v) => patch((x) => ("strokeWidth" in x ? { strokeWidth: v } : {}))} />
        </>
      )}
      {e.type === "text" && (
        <>
          {textOverflows(e, measureText) && <p role="status" className="rounded-lg border border-amber-500 p-2 text-sm">{tx("Text extends outside its box. Reduce the size, enlarge the box or use Fit text.")}</p>}
          {!!textCollisions(e, elements).length && <p role="status" className="rounded-lg border border-amber-500 p-2 text-sm">{tx("Text may overlap a decoration: {names}. Check the canvas before exporting.", { names: textCollisions(e, elements).join(", ") })}</p>}
          <Button disabled={multi} onClick={() => patch(x => x.type === "text" ? { size: fitTextSize(x, measureText) } : {})}>{tx("Fit text to box")}</Button>
          {!multi && (
            <label className="block text-xs">
              <span className="font-medium">{tx("Text")}</span>
              <textarea dir="auto" className={`${inputClass} min-h-20`} value={e.text} maxLength={5000} onChange={(ev) => patch(() => ({ text: ev.target.value }))} />
            </label>
          )}
          <label className="block text-xs">
            <span className="font-medium">{tx("Font")}</span>
            <select className={`${inputClass} !py-1`} value={e.font} onChange={(ev) => patch((x) => (x.type === "text" ? { font: ev.target.value as typeof e.font } : {}))}>
              {FONTS.map((f) => <option key={f.id} value={f.id}>{tx(f.label)}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Num label={tx("Size")} value={e.size} min={1} max={2000} onChange={(v) => patch((x) => (x.type === "text" ? { size: v } : {}))} />
            <Num label={tx("Line height")} value={e.lineHeight} step={0.1} min={0.5} max={4} onChange={(v) => patch((x) => (x.type === "text" ? { lineHeight: v } : {}))} />
            <Num label={tx("Letter spacing")} value={e.letterSpacing} min={-50} max={200} onChange={(v) => patch((x) => (x.type === "text" ? { letterSpacing: v } : {}))} />
            <label className="block text-xs">
              <span className="font-medium">{tx("Align")}</span>
              <select className={`${inputClass} !py-1`} value={e.align} onChange={(ev) => patch((x) => (x.type === "text" ? { align: ev.target.value as typeof e.align } : {}))}>
                <option value="left">{tx("Left")}</option><option value="center">{tx("Centre")}</option><option value="right">{tx("Right")}</option>
              </select>
            </label>
          </div>
          <div className="flex gap-4 text-xs">
            <label className="flex items-center gap-1"><input type="checkbox" checked={e.weight === 700} onChange={(ev) => patch((x) => (x.type === "text" ? { weight: ev.target.checked ? 700 : 400 } : {}))} /> {tx("Bold")}</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={e.italic} onChange={(ev) => patch((x) => (x.type === "text" ? { italic: ev.target.checked } : {}))} /> {tx("Italic")}</label>
          </div>
          <Colour label={tx("Text colour")} value={e.color} onChange={(v) => patch((x) => (x.type === "text" ? { color: v } : {}))} />
        </>
      )}
      {e.type === "image" && !multi && (
        <>
          <Button onClick={onReplaceImage}>{e.src ? tx("Replace image") : tx("Choose image")}</Button>
          <label className="block text-xs">
            <span className="font-medium">{tx("Fit")}</span>
            <select className={`${inputClass} !py-1`} value={e.fit} onChange={(ev) => patch((x) => (x.type === "image" ? { fit: ev.target.value as "cover" | "contain" } : {}))}>
              <option value="cover">{tx("Fill the frame (crop edges)")}</option>
              <option value="contain">{tx("Show the whole image")}</option>
            </select>
          </label>
        </>
      )}
      <Palettes onPick={(c) => patch((x) => (x.type === "text" ? { color: c } : x.type === "line" ? { stroke: c } : x.type === "image" ? {} : { fill: c }))} />
    </fieldset>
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
  const tx = useToolText();
  const top = [...elements].reverse();
  return (
    <ul aria-label={tx("Layers")} className="max-h-72 space-y-1 overflow-auto text-xs">
      {top.length === 0 && <li className="text-muted-foreground">{tx("No layers yet: add text, a shape or an image.")}</li>}
      {top.map((e, i) => (
        <li key={e.id} className={`flex flex-wrap items-center gap-1 rounded border px-1 ${selection.includes(e.id) ? "border-primary bg-primary/10" : ""}`}>
          <button type="button" className="min-w-16 flex-1 truncate py-2 text-start" aria-pressed={selection.includes(e.id)} onClick={(ev) => onSelect(e.id, ev.shiftKey)}>
            {e.hidden ? tx("(hidden) ") : ""}{e.locked ? tx("(locked) ") : ""}{layerLabel(e, tx("Empty text"))}{e.groupId ? tx(" · grouped") : ""}
          </button>
          <button type="button" className="min-h-9 min-w-7 px-1" aria-label={`${e.hidden ? tx("Show") : tx("Hide")} ${layerLabel(e, tx("Empty text"))}`} onClick={() => onToggle(e.id, "hidden")}>{e.hidden ? tx("Show") : tx("Hide")}</button>
          <button type="button" className="min-h-9 min-w-7 px-1" aria-label={`${e.locked ? tx("Unlock") : tx("Lock")} ${layerLabel(e, tx("Empty text"))}`} onClick={() => onToggle(e.id, "locked")}>{e.locked ? tx("Unlock") : tx("Lock")}</button>
          <button type="button" className="min-h-9 min-w-7 px-1" aria-label={tx("Move {name} up", { name: layerLabel(e, tx("Empty text")) })} disabled={e.locked || i === 0} onClick={() => onOrder(e.id, "forward")}>↑</button>
          <button type="button" className="min-h-9 min-w-7 px-1" aria-label={tx("Move {name} down", { name: layerLabel(e, tx("Empty text")) })} disabled={e.locked || i === top.length - 1} onClick={() => onOrder(e.id, "backward")}>↓</button>
        </li>
      ))}
    </ul>
  );
}
