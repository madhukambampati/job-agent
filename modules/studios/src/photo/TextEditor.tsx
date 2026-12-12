import { useToolText } from "@platform/ui";
import { useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { canvas, canvasToPixels, ctx2d } from "../browser";
import type { PhotoText } from "./layers";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { parseCanonicalNumber } from "@platform/i18n/numbers";
import { useStudioStatus } from "../locale";

/** Uses the same browser text shaping as the preview, including Indic and Arabic scripts. */
export function drawPhotoText(t: PhotoText, width: number, height: number) {
  const c = canvas(width, height), x = ctx2d(c);
  x.direction = "ltr"; x.textAlign = "left";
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
  const tx = useToolText();
  const [draft, setDraft] = useState(value), [error, setError] = useStudioStatus();
  const [numbers, setNumbers] = useState(() => ({ size: String(value.size), x: String(value.x), y: String(value.y), outlineWidth: String(value.outlineWidth) }));
  const set = <K extends keyof PhotoText>(key: K, v: PhotoText[K]) => setDraft(d => ({ ...d, [key]: v }));
  return <form aria-label={tx("Edit photo text")} className="space-y-3 rounded-xl border bg-card p-3" onSubmit={e => {
    e.preventDefault();
    if (!draft.text.trim()) return setError("Enter some text first.");
    const next = { ...draft, size: parseCanonicalNumber(numbers.size) ?? NaN, x: parseCanonicalNumber(numbers.x) ?? NaN, y: parseCanonicalNumber(numbers.y) ?? NaN, outlineWidth: parseCanonicalNumber(numbers.outlineWidth) ?? NaN };
    if (![next.size, next.x, next.y, next.outlineWidth].every(Number.isFinite) || next.size < 1 || next.size > 512 || next.x < 0 || next.x >= width || next.y < 0 || next.y >= height || next.outlineWidth < 0 || next.outlineWidth > 32) return setError("Use a text size from 1–512, an outline from 0–32 and a position inside the photo.");
    setError(""); onApply(next);
  }}>
    <h3 className="font-semibold">{tx("Edit text layer")}</h3>
    <label className="block text-sm">{tx("Text")}<textarea className={inputClass} rows={2} maxLength={1000} value={draft.text} onChange={e => set("text", e.target.value)} /></label>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <label className="text-sm">{tx("Font")}<select aria-label={tx("Font")} className={inputClass} value={draft.font} onChange={e => set("font", e.target.value as PhotoText["font"])}><option value="sans-serif">{tx("Sans serif")}</option><option value="serif">{tx("Serif")}</option><option value="monospace">{tx("Monospace")}</option></select></label>
      {([["size", "Text size (px)"], ["x", "Text X (px)"], ["y", "Text Y (px)"], ["outlineWidth", "Outline width (px)"]] as const).map(([key, label]) => <LocaleNumberField key={key} label={tx(label)} value={numbers[key]} onChange={v => setNumbers(n => ({ ...n, [key]: v }))} />)}
      <label className="text-sm">{tx("Text colour")}<input className="block h-11 w-full rounded border" type="color" value={draft.color} onChange={e => set("color", e.target.value)} /></label>
      <label className="text-sm">{tx("Text outline colour")}<input className="block h-11 w-full rounded border" type="color" value={draft.outline} onChange={e => set("outline", e.target.value)} /></label>
    </div>
    <p className="text-xs text-muted-foreground">{tx("Apply changes to preview them. Use the layer Opacity control to fade text. Cropping, painting or pixel edits turn text into pixels; Undo restores the editable text layer.")}</p>
    <Button type="submit" variant="primary">{tx("Apply text")}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>;
}

export function PhotoCrop({ width, height, onApply }: { width: number; height: number; onApply: (r: { x: number; y: number; w: number; h: number }) => void }) {
  const tx = useToolText();
  const [r, setR] = useState({ x: "0", y: "0", w: String(width), h: String(height) }), [error, setError] = useStudioStatus();
  return <form aria-label={tx("Crop photo")} className="space-y-3 rounded-xl border p-3" onSubmit={e => {
    e.preventDefault();
    const rect = { x: parseCanonicalNumber(r.x) ?? NaN, y: parseCanonicalNumber(r.y) ?? NaN, w: parseCanonicalNumber(r.w) ?? NaN, h: parseCanonicalNumber(r.h) ?? NaN };
    if (!Object.values(rect).every(Number.isInteger) || rect.x < 0 || rect.y < 0 || rect.w < 1 || rect.h < 1 || rect.x + rect.w > width || rect.y + rect.h > height) return setError("Choose a whole-pixel rectangle inside the {width} × {height} photo.", { width, height });
    onApply(rect); setError("");
  }}><p className="text-sm">{tx("Choose the crop rectangle in pixels. Undo can restore the full photo.")}</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([["x", "Crop X"], ["y", "Crop Y"], ["w", "Crop width"], ["h", "Crop height"]] as const).map(([key, label]) => <LocaleNumberField key={key} label={tx(label)} value={r[key]} onChange={v => setR(p => ({ ...p, [key]: v }))} />)}</div><Button type="submit" variant="primary">{tx("Apply crop")}</Button>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</form>;
}
