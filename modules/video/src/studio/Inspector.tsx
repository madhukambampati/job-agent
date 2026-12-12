import { useToolText } from "@platform/ui";
import { Button } from "@platform/ui";
import {
  FILTER_PRESETS, isMedia, NO_FILTERS, setKeyframe, TEXT_ANIMATIONS, transformAt, TRANSITIONS, type Filters, type TextStyle, type Transform, type TransitionType, type VClip,
} from "../engine/project";
import { Labeled, NumberField, Section, selectClass, Slider } from "./controls";

const hex = (rgb: [number, number, number]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

export function Inspector({ clip, local, sourceLength, onPatch, onSpeed, onPickKey, actions }: {
  clip: VClip;
  /** Playhead position relative to the clip's start. */
  local: number;
  sourceLength: number;
  onPatch: (patch: Partial<VClip>) => void;
  onSpeed: (speed: number) => void;
  onPickKey: () => void;
  actions: { split: () => void; duplicate: () => void; remove: () => void };
}) {
  const tx = useToolText();
  const inside = local >= 0 && local <= clip.duration;
  const tf = transformAt(clip, Math.min(Math.max(0, local), clip.duration));
  const setTf = (patch: Partial<Transform>) => {
    const next = { ...tf, ...patch };
    // With keyframes, editing changes (or adds) the keyframe at the playhead.
    if (clip.keyframes.length) onPatch({ keyframes: setKeyframe(clip, local, next) });
    else onPatch({ transform: next });
  };
  const f = clip.filters;
  const setF = (patch: Partial<Filters>) => onPatch({ filters: { ...f, ...patch } });
  const visual = clip.kind !== "audio";
  const text = clip.text;
  const setText = (patch: Partial<TextStyle>) => text && onPatch({ text: { ...text, ...patch } });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={actions.split} aria-keyshortcuts="S">{tx("Split at playhead")}</Button>
        <Button onClick={actions.duplicate}>{tx("Duplicate")}</Button>
        <Button onClick={actions.remove} aria-keyshortcuts="Delete">{tx("Delete")}</Button>
      </div>

      {text && (
        <Section title={tx("Text")} open>
          <Labeled label={tx("Text")}>{(id) => <textarea id={id} value={text.content} rows={3} maxLength={2000} onChange={(e) => setText({ content: e.target.value })} className="w-full rounded-lg border bg-background px-2 py-1.5 text-sm" />}</Labeled>
          <div className="grid grid-cols-2 gap-2">
            <Labeled label={tx("Font")}>{(id) => <select id={id} value={text.font} onChange={(e) => setText({ font: e.target.value as TextStyle["font"] })} className={selectClass}><option value="sans">{tx("Sans")}</option><option value="serif">{tx("Serif")}</option><option value="mono">{tx("Monospace")}</option><option value="rounded">{tx("Rounded")}</option></select>}</Labeled>
            <Labeled label={tx("Animation")}>{(id) => <select id={id} value={text.animation} onChange={(e) => setText({ animation: e.target.value as TextStyle["animation"] })} className={selectClass}>{Object.entries(TEXT_ANIMATIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Labeled>
            <Labeled label={tx("Align")}>{(id) => <select id={id} value={text.align} onChange={(e) => setText({ align: e.target.value as TextStyle["align"] })} className={selectClass}><option value="left">{tx("Left")}</option><option value="center">{tx("Centre")}</option><option value="right">{tx("Right")}</option></select>}</Labeled>
            <NumberField label={tx("Size")} suffix="% of height" value={text.size * 100} min={1} max={50} step={0.5} onCommit={(v) => setText({ size: v / 100 })} className="w-full" />
            <Labeled label={tx("Colour")}>{(id) => <input id={id} type="color" value={text.color.startsWith("#") ? text.color.slice(0, 7) : "#ffffff"} onChange={(e) => setText({ color: e.target.value })} className="h-9 w-full rounded border" />}</Labeled>
            <Labeled label={tx("Box colour")}>{(id) => <input id={id} type="color" value={text.background.startsWith("#") ? text.background.slice(0, 7) : "#000000"} onChange={(e) => setText({ background: e.target.value })} className="h-9 w-full rounded border" />}</Labeled>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={text.bold} onChange={(e) => setText({ bold: e.target.checked })} /> {tx("Bold")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={!!text.background} onChange={(e) => setText({ background: e.target.checked ? "#000000" : "" })} /> {tx("Box behind text")}</label>
          </div>
        </Section>
      )}

      {clip.kind === "color" && (
        <Section title={tx("Colour card")} open>
          <Labeled label={tx("Colour")}>{(id) => <input id={id} type="color" value={clip.color.slice(0, 7)} onChange={(e) => onPatch({ color: e.target.value })} className="h-9 w-full rounded border" />}</Labeled>
        </Section>
      )}

      <Section title={tx("Timing and sound")} open={!text}>
        <div className="flex flex-wrap gap-2">
          <NumberField label={tx("Start")} suffix="s" value={clip.start} min={0} onCommit={(v) => onPatch({ start: v })} />
          {!isMedia(clip) && <NumberField label={tx("Length")} suffix="s" value={clip.duration} min={0.1} max={3600} onCommit={(v) => onPatch({ duration: v, keyframes: clip.keyframes.filter((k) => k.t <= v) })} />}
          {isMedia(clip) && (
            <Labeled label={tx("Speed")}>{(id) => (
              <select id={id} value={clip.speed} onChange={(e) => onSpeed(Number(e.target.value))} className={`${selectClass} w-24`}>
                {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>
            )}</Labeled>
          )}
        </div>
        {isMedia(clip) && (
          <>
            <Slider label={tx("Volume")} value={clip.volumeDb} min={-30} max={12} step={1} onChange={(v) => onPatch({ volumeDb: v })} format={(v) => `${v > 0 ? "+" : ""}${v} dB`} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={clip.muted} onChange={(e) => onPatch({ muted: e.target.checked })} /> {tx("Mute this clip")}</label>
            <p className="text-xs text-muted-foreground">Source: {sourceLength.toFixed(2)} s. Speed also changes the pitch of the sound.</p>
          </>
        )}
      </Section>

      {visual && (
        <Section title={tx("Position and size")}>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={tx("Horizontal")} suffix="%" value={tf.x * 100} min={-100} max={200} step={1} onCommit={(v) => setTf({ x: v / 100 })} className="w-full" />
            <NumberField label={tx("Vertical")} suffix="%" value={tf.y * 100} min={-100} max={200} step={1} onCommit={(v) => setTf({ y: v / 100 })} className="w-full" />
            <NumberField label={tx("Scale")} suffix="%" value={tf.scale * 100} min={1} max={2000} step={5} onCommit={(v) => setTf({ scale: v / 100 })} className="w-full" />
            <NumberField label={tx("Rotation")} suffix="°" value={tf.rotation} min={-3600} max={3600} step={1} onCommit={(v) => setTf({ rotation: v })} className="w-full" />
          </div>
          <Slider label={tx("Opacity")} value={tf.opacity} min={0} max={1} step={0.05} onChange={(v) => setTf({ opacity: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setTf({ x: 0.5, y: 0.5, scale: 1, rotation: 0 })}>{tx("Centre")}</Button>
            {(clip.kind === "video" || clip.kind === "image") && <Button onClick={() => setTf({ x: 0.78, y: 0.78, scale: 0.35, rotation: 0 })}>{tx("Picture-in-picture")}</Button>}
          </div>
          {(clip.kind === "video" || clip.kind === "image") && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Labeled label={tx("Fit")}>{(id) => <select id={id} value={clip.fit} onChange={(e) => onPatch({ fit: e.target.value as VClip["fit"] })} className={selectClass}><option value="contain">{tx("Fit (show all)")}</option><option value="cover">{tx("Fill (crop edges)")}</option></select>}</Labeled>
                <label className="flex items-end gap-2 pb-1.5 text-sm"><input type="checkbox" checked={clip.flip} onChange={(e) => onPatch({ flip: e.target.checked })} /> {tx("Mirror")}</label>
              </div>
              <fieldset className="grid grid-cols-4 gap-2">
                <legend className="mb-1 text-xs font-medium">{tx("Crop (% removed)")}</legend>
                {(["left", "top", "right", "bottom"] as const).map((side) => (
                  <NumberField key={side} label={side[0]!.toUpperCase() + side.slice(1)} value={clip.crop[side] * 100} min={0} max={45} step={1} onCommit={(v) => onPatch({ crop: { ...clip.crop, [side]: v / 100 } })} className="w-full" />
                ))}
              </fieldset>
            </>
          )}
        </Section>
      )}

      {visual && (
        <Section title={`Keyframes${clip.keyframes.length ? ` (${clip.keyframes.length})` : ""}`}>
          <p className="text-xs text-muted-foreground">{tx("Keyframes animate position, size, rotation and opacity. Add one, move the playhead, change the values above, and the clip moves smoothly between them.")}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!inside} onClick={() => onPatch({ keyframes: setKeyframe(clip.keyframes.length ? clip : { ...clip, keyframes: [{ ...clip.transform, t: 0 }] }, local, tf) })}>{tx("Add keyframe at playhead")}</Button>
            {clip.keyframes.length > 0 && <Button onClick={() => onPatch({ keyframes: [], transform: tf })}>{tx("Remove all keyframes")}</Button>}
          </div>
          {!inside && <p className="text-xs text-muted-foreground">{tx("Move the playhead over this clip to add keyframes.")}</p>}
          {clip.keyframes.length > 0 && <p className="text-xs">At {clip.keyframes.map((k) => `${k.t.toFixed(2)} s`).join(", ")}</p>}
        </Section>
      )}

      {(clip.kind === "video" || clip.kind === "image") && (
        <Section title={tx("Colour and filters")}>
          <Labeled label={tx("Filter")}>{(id) => (
            <select id={id} value="" onChange={(e) => { const pr = FILTER_PRESETS[e.target.value]; if (pr) onPatch({ filters: { ...NO_FILTERS, ...pr.f } }); }} className={selectClass}>
              <option value="">{tx("Apply a look…")}</option>
              {Object.entries(FILTER_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          )}</Labeled>
          <Slider label={tx("Brightness")} value={f.brightness} min={0.3} max={2} step={0.05} onChange={(v) => setF({ brightness: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label={tx("Contrast")} value={f.contrast} min={0.3} max={2} step={0.05} onChange={(v) => setF({ contrast: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label={tx("Saturation")} value={f.saturation} min={0} max={2.5} step={0.05} onChange={(v) => setF({ saturation: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label={tx("Hue")} value={f.hue} min={-180} max={180} step={1} onChange={(v) => setF({ hue: v })} format={(v) => `${v}°`} />
          <Slider label={tx("Warmth (sepia)")} value={f.sepia} min={0} max={1} step={0.05} onChange={(v) => setF({ sepia: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label={tx("Black and white")} value={f.grayscale} min={0} max={1} step={0.05} onChange={(v) => setF({ grayscale: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label={tx("Blur")} value={f.blur} min={0} max={30} step={1} onChange={(v) => setF({ blur: v })} format={(v) => `${v}px`} />
          <Button onClick={() => onPatch({ filters: { ...NO_FILTERS } })}>{tx("Reset colour")}</Button>
        </Section>
      )}

      {(clip.kind === "video" || clip.kind === "image") && (
        <Section title={tx("Green screen")}>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!clip.chroma} onChange={(e) => onPatch({ chroma: e.target.checked ? { color: [0, 255, 0], tolerance: 0.3, softness: 0.1 } : null })} /> {tx("Remove a coloured background")}</label>
          {clip.chroma && (
            <>
              <div className="flex items-end gap-2">
                <Labeled label={tx("Key colour")}>{(id) => <input id={id} type="color" value={hex(clip.chroma!.color)} onChange={(e) => onPatch({ chroma: { ...clip.chroma!, color: rgb(e.target.value) } })} className="h-9 w-20 rounded border" />}</Labeled>
                <Button onClick={onPickKey}>{tx("Pick from the frame's edges")}</Button>
              </div>
              <Slider label={tx("Tolerance")} value={clip.chroma.tolerance} min={0.05} max={0.8} step={0.01} onChange={(v) => onPatch({ chroma: { ...clip.chroma!, tolerance: v } })} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label={tx("Edge softness")} value={clip.chroma.softness} min={0} max={0.5} step={0.01} onChange={(v) => onPatch({ chroma: { ...clip.chroma!, softness: v } })} format={(v) => `${Math.round(v * 100)}%`} />
              <p className="text-xs text-muted-foreground">{tx("Put this clip on an overlay track above the new background. Works best with an evenly lit green or blue backdrop.")}</p>
            </>
          )}
        </Section>
      )}

      {visual && (
        <Section title={tx("Transition in")}>
          <Labeled label={tx("Transition")}>{(id) => (
            <select id={id} value={clip.transition?.type ?? ""} onChange={(e) => onPatch({ transition: e.target.value ? { type: e.target.value as TransitionType, duration: clip.transition?.duration ?? 0.5 } : null })} className={selectClass}>
              <option value="">{tx("None")}</option>
              {Object.entries(TRANSITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          )}</Labeled>
          {clip.transition && <NumberField label={tx("Length")} suffix="s" value={clip.transition.duration} min={0.1} max={Math.min(5, clip.duration)} onCommit={(v) => onPatch({ transition: { ...clip.transition!, duration: v } })} />}
          <p className="text-xs text-muted-foreground">{tx("Cross-dissolve, wipe and slide blend with the clip just before this one on the same track; place them back to back.")}</p>
        </Section>
      )}
    </div>
  );
}
