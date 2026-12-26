import { useToolText } from "@platform/ui";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatTime } from "@platform/media/audio-browser";
import { clipEnd, moveClip, trimClip, type VClip, type VProject } from "../engine/project";
import type { MediaSource } from "../browser/sources";

const KIND_STYLE: Record<VClip["kind"], string> = {
  video: "bg-primary/15 border-primary/60",
  image: "bg-emerald-500/20 border-emerald-500/60",
  text: "bg-amber-400/25 border-amber-500/70",
  color: "bg-slate-500/20 border-slate-500/60",
  audio: "bg-sky-500/20 border-sky-600/60",
};

export function clipLabel(c: VClip, sources: Map<string, MediaSource>) {
  if (c.kind === "text") return `Text: ${c.text?.content.split("\n")[0]?.slice(0, 30) || "(empty)"}`;
  if (c.kind === "color") return "Colour card";
  return sources.get(c.sourceId)?.name ?? "Missing file";
}

const tick = (z: number) => (z >= 120 ? 1 : z >= 40 ? 5 : z >= 15 ? 10 : 30);

export function Timeline({ project, sources, zoom, playhead, selected, activeTrack, disabled = false, onSelect, onSeek, onCommit, onActiveTrack, onTrackChange, onRemoveTrack, onKeyAction }: {
  project: VProject; sources: Map<string, MediaSource>; zoom: number; playhead: number; selected: string | null; activeTrack: string;
  disabled?: boolean;
  onSelect: (id: string | null) => void; onSeek: (t: number) => void; onCommit: (p: VProject) => void; onActiveTrack: (id: string) => void;
  onTrackChange: (id: string, patch: { mute?: boolean; hidden?: boolean }) => void; onRemoveTrack?: (id: string) => void;
  onKeyAction: (c: VClip, action: "left" | "right" | "delete", big: boolean) => void;
}) {
  const tx = useToolText();
  const drag = useRef<{ id: string; mode: "move" | "start" | "end"; x0: number; start0: number; end0: number; moved: boolean } | null>(null);
  const [preview, showPreview] = useState<VProject | null>(null);
  // The last move may not have rendered yet when the pointer is released, so the latest value is kept in a ref.
  const latest = useRef<VProject | null>(null);
  const setPreview = (p: VProject | null) => { latest.current = p; showPreview(p); };
  const shown = preview ?? project;
  const trackLabel = (name: string) => name.replace(/^(Video|Overlay|Audio) (\d+)$/, (_, kind: string, n: string) => tx(kind + " {number}", { number: Number(n) }));
  const total = Math.max(...shown.tracks.flatMap((t) => t.clips.map(clipEnd)), 0);
  const width = Math.max(700, (total + 15) * zoom);

  const down = (e: PointerEvent<HTMLElement>, c: VClip, mode: "move" | "start" | "end") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(c.id);
    drag.current = { id: c.id, mode, x0: e.clientX, start0: c.start, end0: clipEnd(c), moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x0) > 3) d.moved = true;
    if (!d.moved) return;
    const dt = (e.clientX - d.x0) / zoom;
    const clip = project.tracks.flatMap((t) => t.clips).find((c) => c.id === d.id);
    if (!clip) return;
    const len = sources.get(clip.sourceId)?.duration ?? Infinity;
    // Snap to the playhead and to other clips' edges within 6 px.
    const snapTo = (t: number) => {
      const edges = [0, playhead, ...project.tracks.flatMap((tr) => tr.clips.filter((c) => c.id !== d.id).flatMap((c) => [c.start, clipEnd(c)]))];
      const near = edges.find((x) => Math.abs(x - t) * zoom < 6);
      return near ?? t;
    };
    if (d.mode === "move") {
      let s = snapTo(d.start0 + dt);
      const endSnap = snapTo(d.start0 + dt + clip.duration);
      if (endSnap !== d.start0 + dt + clip.duration && s === d.start0 + dt) s = endSnap - clip.duration;
      setPreview(moveClip(project, d.id, s));
    } else setPreview(trimClip(project, d.id, d.mode, snapTo((d.mode === "start" ? d.start0 : d.end0) + dt), len));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && latest.current) onCommit(latest.current);
    setPreview(null);
  };
  const seek = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSeek(Math.max(0, (e.clientX - r.left) / zoom));
  };
  const key = (e: KeyboardEvent, c: VClip) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onKeyAction(c, e.key === "ArrowLeft" ? "left" : "right", e.shiftKey); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onKeyAction(c, "delete", false); }
  };

  return (
    <div dir="ltr" inert={disabled} className={`flex overflow-hidden rounded-xl border bg-card ${disabled ? "opacity-60" : ""}`}>
      <div className="w-40 shrink-0 border-e sm:w-44">
        <div className="h-7 border-b" />
        {[...shown.tracks].reverse().map((t) => (
          <div key={t.id} className={`flex h-24 flex-col justify-center gap-1 border-b px-2 ${t.id === activeTrack ? "bg-accent/60" : ""}`}>
            <button type="button" onClick={() => onActiveTrack(t.id)} aria-pressed={t.id === activeTrack} className="min-h-9 truncate text-start text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary">{trackLabel(t.name)}</button>
            <div className="flex gap-1 [overflow-wrap:anywhere]">
              <button type="button" onClick={() => onTrackChange(t.id, { mute: !t.mute })} aria-pressed={t.mute} aria-label={`${tx("Mute")} ${trackLabel(t.name)}`} className={`min-h-11 min-w-0 flex-1 rounded px-0.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${t.mute ? "bg-destructive text-destructive-foreground" : "border"}`}>{tx("Mute")}</button>
              {t.kind === "video" && <button type="button" onClick={() => onTrackChange(t.id, { hidden: !t.hidden })} aria-pressed={t.hidden} aria-label={`${tx("Hide")} ${trackLabel(t.name)}`} className={`min-h-11 min-w-0 flex-1 rounded px-0.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${t.hidden ? "bg-foreground text-background" : "border"}`}>{tx("Hide")}</button>}
              {onRemoveTrack && t.clips.length === 0 && <button type="button" onClick={() => onRemoveTrack(t.id)} aria-label={`${tx("Remove")} ${trackLabel(t.name)}`} className="min-h-11 min-w-11 rounded px-1 text-xs text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-primary">✕</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1 overflow-x-auto" tabIndex={0} role="region" aria-label={tx("Timeline")}>
        <div className="relative" style={{ width }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="relative h-7 cursor-pointer select-none border-b text-[10px] text-muted-foreground" onPointerDown={seek} data-testid="ruler">
            {Array.from({ length: Math.ceil(width / zoom / tick(zoom)) }, (_, i) => i * tick(zoom)).map((s) => (
              <span key={s} aria-hidden className="pointer-events-none absolute top-0 h-full border-l pl-1 pt-1" style={{ left: s * zoom }}>{formatTime(s).replace(/\.00$/, "")}</span>
            ))}
          </div>
          {[...shown.tracks].reverse().map((t) => (
            <div key={t.id} className={`relative h-24 border-b ${t.id === activeTrack ? "bg-accent/30" : ""} ${t.hidden || t.mute ? "bg-muted/50" : ""}`}
              onPointerDown={(e) => { if (e.target === e.currentTarget) { onActiveTrack(t.id); onSelect(null); seek(e); } }}>
              {t.clips.map((c) => {
                const s = sources.get(c.sourceId), isSel = c.id === selected, label = clipLabel(c, sources);
                return (
                  <div key={c.id} className={`absolute top-1.5 h-[80px] overflow-hidden rounded-md border ${KIND_STYLE[c.kind]} ${isSel ? "ring-2 ring-primary" : ""}`} style={{ left: c.start * zoom, width: Math.max(6, c.duration * zoom) }}>
                    {s?.thumb && c.kind === "video" && <div aria-hidden className="pointer-events-none absolute inset-0 bg-repeat-x opacity-50" style={{ backgroundImage: `url(${s.thumb})`, backgroundSize: "auto 100%" }} />}
                    {c.transition && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-white/70 to-transparent" style={{ width: Math.min(c.duration, c.transition.duration) * zoom }} />}
                    <button type="button" className="absolute inset-0 cursor-grab touch-none px-2 text-left focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing"
                      aria-label={`${label}${c.muted || t.mute ? " · muted" : ""}, ${formatTime(c.start)} to ${formatTime(clipEnd(c))} on ${t.name}`} aria-pressed={isSel}
                      onPointerDown={(e) => down(e, c, "move")} onClick={() => onSelect(c.id)} onKeyDown={(e) => key(e, c)}>
                      <span className="relative block truncate rounded bg-card px-1 text-xs font-semibold text-foreground">{label}{c.muted || t.mute ? tx(" · muted") : ""}</span>
                      {c.speed !== 1 && <span className="relative text-[10px]">{c.speed}×</span>}
                    </button>
                    <span aria-hidden className="absolute inset-y-0 left-0 w-6 cursor-ew-resize touch-none border-s-2 border-primary/60 hover:bg-primary/30 sm:w-2" onPointerDown={(e) => down(e, c, "start")} />
                    <span aria-hidden className="absolute inset-y-0 right-0 w-6 cursor-ew-resize touch-none border-e-2 border-primary/60 hover:bg-primary/30 sm:w-2" onPointerDown={(e) => down(e, c, "end")} />
                  </div>
                );
              })}
            </div>
          ))}
          {shown.captions.length > 0 && (
            <div aria-hidden className="relative h-5 border-b">
              {shown.captions.map((c) => <span key={c.id} className="absolute top-0.5 h-4 overflow-hidden truncate rounded bg-sky-500/30 px-1 text-[9px]" style={{ left: c.start * zoom, width: Math.max(4, (c.end - c.start) * zoom) }}>{c.text}</span>)}
            </div>
          )}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-destructive" style={{ left: playhead * zoom }} />
        </div>
      </div>
    </div>
  );
}
