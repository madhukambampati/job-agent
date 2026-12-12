import { useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { canvas, canvasToPixels, ctx2d } from "../browser";
import type { PhotoText } from "./layers";

/** Uses the same browser text shaping as the preview, including Indic and Arabic scripts. */
export function drawPhotoText(t: PhotoText, width: number, height: number) {
  const c = canvas(width, height), x = ctx2d(c);
  x.font = `${t.size}px ${t.font}`; x.textBaseline = "top"; x.lineJoin = "round";
  x.fillStyle = t.color; x.strokeStyle = t.outline; x.lineWidth = t.outlineWidth * 2;
  const lines = t.text.split("\n");
  let overflow = t.y + lines.length * t.size * 1.2 > height;
  for (const [i, line] of lines.entries()) {
    overflow ||= t.x + x.measureText(line).width + t.outlineWidth > width;
    const y = t.y + i * t.size * 1.2;
    if (t.outlineWidth) x.strokeText(line, t.x, y);
    x.fillText(line, t.x, y);
  }
  return { pixels: canvasToPixels(c), overflow };
}

export function PhotoTextEditor({ value, width, height, onApply }: { value: PhotoText; width: number; height: number; onApply: (t: PhotoText) => void }) {
  const [draft, setDraft] = useState(value), [error, setError] = useState("");
  const set = <K extends keyof PhotoText>(key: K, v: PhotoText[K]) => setDraft(d => ({ ...d, [key]: v }));
  return <form aria-label="Edit photo text" className="space-y-3 rounded-xl border bg-card p-3" onSubmit={e => {
    e.preventDefault();
    if (!draft.text.trim()) return setError("Enter some text first.");
    if (![draft.size, draft.x, draft.y, draft.outlineWidth].every(Number.isFinite) || draft.size < 1 || draft.size > 512 || draft.x < 0 || draft.x >= width || draft.y < 0 || draft.y >= height || draft.outlineWidth < 0 || draft.outlineWidth > 32) return setError("Use a text size from 1–512, an outline from 0–32 and a position inside the photo.");
    setError(""); onApply(draft);
  }}>
    <h3 className="font-semibold">Edit text layer</h3>
    <label className="block text-sm">Text<textarea className={inputClass} rows={2} maxLength={1000} value={draft.text} onChange={e => set("text", e.target.value)} /></label>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <label className="text-sm">Font<select className={inputClass} value={draft.font} onChange={e => set("font", e.target.value as PhotoText["font"])}><option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option></select></label>
      {([["size", "Text size (px)", 1, 512], ["x", "Text X (px)", 0, width - 1], ["y", "Text Y (px)", 0, height - 1], ["outlineWidth", "Outline width (px)", 0, 32]] as const).map(([key, label, min, max]) => <label key={key} className="text-sm">{label}<input className={inputClass} type="number" min={min} max={max} step={1} value={draft[key]} onChange={e => set(key, e.target.valueAsNumber)} /></label>)}
      <label className="text-sm">Text colour<input className="block h-11 w-full rounded border" type="color" value={draft.color} onChange={e => set("color", e.target.value)} /></label>
      <label className="text-sm">Text outline colour<input className="block h-11 w-full rounded border" type="color" value={draft.outline} onChange={e => set("outline", e.target.value)} /></label>
    </div>
    <p className="text-xs text-muted-foreground">Apply changes to preview them. Use the layer Opacity control to fade text. Cropping, painting or pixel edits turn text into pixels; Undo restores the editable text layer.</p>
    <Button type="submit" variant="primary">Apply text</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>;
}

export function PhotoCrop({ width, height, onApply }: { width: number; height: number; onApply: (r: { x: number; y: number; w: number; h: number }) => void }) {
  const [r, setR] = useState({ x: 0, y: 0, w: width, h: height }), [error, setError] = useState("");
  return <form aria-label="Crop photo" className="space-y-3 rounded-xl border p-3" onSubmit={e => {
    e.preventDefault();
    if (!Object.values(r).every(Number.isInteger) || r.x < 0 || r.y < 0 || r.w < 1 || r.h < 1 || r.x + r.w > width || r.y + r.h > height) return setError(`Choose a whole-pixel rectangle inside the ${width} × ${height} photo.`);
    onApply(r); setError("");
  }}><p className="text-sm">Choose the crop rectangle in pixels. Undo can restore the full photo.</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([["x", "Crop X"], ["y", "Crop Y"], ["w", "Crop width"], ["h", "Crop height"]] as const).map(([key, label]) => <label className="text-sm" key={key}>{label}<input className={inputClass} type="number" min={key === "x" || key === "y" ? 0 : 1} max={key === "x" || key === "w" ? width : height} value={r[key]} onChange={e => setR(p => ({ ...p, [key]: e.target.valueAsNumber }))} /></label>)}</div><Button type="submit" variant="primary">Apply crop</Button>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</form>;
}
