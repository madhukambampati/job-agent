import { clipEnd, transformAt, type Caption, type Filters, type VClip, type VProject, type VTrack, type Transform } from "./project";

/** One thing to draw in a frame, bottom to top. Pure data: the renderer turns it into canvas calls. */
export interface DrawOp {
  clip: VClip;
  trackId: string;
  /** Time in the source to show (media clips), seconds. */
  sourceTime: number;
  /** Seconds since the clip started on the timeline (can be negative for an incoming transition preview). */
  local: number;
  transform: Transform;
  /** Extra multiplier from transitions. */
  alpha: number;
  /** Horizontal offset in frame widths (slide transitions). */
  shiftX: number;
  /** Extra scale from transitions. */
  zoom: number;
  /** Visible fraction from the left (wipe), 1 = all. */
  reveal: number;
  /** Text animation state. */
  text?: { alpha: number; dy: number; scale: number; chars: number };
}

/** Clips whose end and the next clip's start are this close count as adjacent for transitions. */
export const ADJACENT = 0.06;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Source time for a clip at timeline time `t` (frozen on the last frame past the source end). */
export const sourceTimeAt = (c: VClip, t: number, sourceSeconds = Infinity) => Math.min(Math.max(0, sourceSeconds - 1e-3), c.offset + Math.max(0, t - c.start) * c.speed);

/** The previous clip on the same track that ends where `c` starts, if any. */
export function previousAdjacent(track: VTrack, c: VClip): VClip | null {
  let best: VClip | null = null;
  for (const o of track.clips) if (o.id !== c.id && Math.abs(clipEnd(o) - c.start) <= ADJACENT && o.start < c.start) best = o;
  return best;
}

export function textState(c: VClip, local: number): DrawOp["text"] {
  const s = c.text;
  if (!s) return undefined;
  const len = [...s.content].length, inT = Math.min(0.5, c.duration / 3), outT = Math.min(0.35, c.duration / 4);
  const fin = clamp01(local / inT), fout = clamp01((c.duration - local) / outT);
  switch (s.animation) {
    case "fade": return { alpha: Math.min(fin, fout), dy: 0, scale: 1, chars: len };
    case "slide-up": return { alpha: Math.min(fin, fout), dy: (1 - easeOut(fin)) * 0.05, scale: 1, chars: len };
    case "pop": { const p = easeOut(fin); return { alpha: Math.min(fin * 2, 1, fout), dy: 0, scale: 0.6 + 0.4 * p + Math.sin(p * Math.PI) * 0.08, chars: len }; }
    case "typewriter": return { alpha: fout, dy: 0, scale: 1, chars: Math.min(len, Math.floor((local / Math.max(0.3, c.duration * 0.6)) * len + 1e-9)) };
    default: return { alpha: 1, dy: 0, scale: 1, chars: len };
  }
}

/**
 * Everything visible at time `t`. Within a track, a clip with a transition draws the previous adjacent
 * clip under it (still moving) while it comes in. `sourceLength` gives each source's length in seconds.
 */
export function frameOps(p: VProject, t: number, sourceLength: (id: string) => number = () => Infinity): DrawOp[] {
  const ops: DrawOp[] = [];
  for (const track of p.tracks) {
    if (track.kind !== "video" || track.hidden) continue;
    for (const c of track.clips) {
      if (t < c.start || t >= clipEnd(c)) continue;
      const local = t - c.start;
      const base: DrawOp = { clip: c, trackId: track.id, sourceTime: sourceTimeAt(c, t, c.sourceId ? sourceLength(c.sourceId) : Infinity), local, transform: transformAt(c, local), alpha: 1, shiftX: 0, zoom: 1, reveal: 1, text: textState(c, local) };
      const tr = c.transition, d = tr ? Math.min(tr.duration, c.duration) : 0;
      if (tr && local < d) {
        const f = local / d, prev = previousAdjacent(track, c);
        if (prev && (tr.type === "crossfade" || tr.type === "slide" || tr.type === "wipe")) {
          // The outgoing clip keeps playing past its end (frozen on its last source frame if needed).
          const pl = t - prev.start;
          ops.push({ clip: prev, trackId: track.id, sourceTime: sourceTimeAt(prev, t, prev.sourceId ? sourceLength(prev.sourceId) : Infinity), local: pl, transform: transformAt(prev, Math.min(pl, prev.duration)), alpha: 1, shiftX: tr.type === "slide" ? -easeOut(f) : 0, zoom: 1, reveal: 1, text: textState(prev, Math.min(pl, prev.duration - 1e-3)) });
        }
        if (tr.type === "fade" || tr.type === "crossfade") base.alpha = f;
        else if (tr.type === "slide") base.shiftX = 1 - easeOut(f);
        else if (tr.type === "wipe") base.reveal = f;
        else if (tr.type === "zoom") { base.alpha = Math.min(1, f * 1.5); base.zoom = 0.7 + 0.3 * easeOut(f); }
      }
      ops.push(base);
    }
  }
  return ops;
}

/** Canvas 2D filter string for a clip's colour settings (`blurScale` converts 1080p pixels to output pixels). */
export function filterString(f: Filters, blurScale = 1): string {
  const parts: string[] = [];
  if (f.brightness !== 1) parts.push(`brightness(${+f.brightness.toFixed(3)})`);
  if (f.contrast !== 1) parts.push(`contrast(${+f.contrast.toFixed(3)})`);
  if (f.saturation !== 1) parts.push(`saturate(${+f.saturation.toFixed(3)})`);
  if (f.hue) parts.push(`hue-rotate(${+f.hue.toFixed(1)}deg)`);
  if (f.grayscale) parts.push(`grayscale(${+f.grayscale.toFixed(3)})`);
  if (f.sepia) parts.push(`sepia(${+f.sepia.toFixed(3)})`);
  if (f.blur) parts.push(`blur(${+(f.blur * blurScale).toFixed(2)}px)`);
  return parts.join(" ") || "none";
}

/** Rectangle (in output pixels, centred at 0,0 before translation) for a media frame of `w`×`h`. */
export function fitSize(srcW: number, srcH: number, outW: number, outH: number, fit: "contain" | "cover"): { w: number; h: number } {
  const k = fit === "cover" ? Math.max(outW / srcW, outH / srcH) : Math.min(outW / srcW, outH / srcH);
  return { w: srcW * k, h: srcH * k };
}

export const captionAt = (caps: Caption[], t: number) => caps.find((c) => t >= c.start && t < c.end) ?? null;

/** Frame timestamps for an export of `duration` seconds at `fps`. */
export function frameTimes(duration: number, fps: number): number[] {
  const n = Math.max(1, Math.round(duration * fps));
  return Array.from({ length: n }, (_, i) => i / fps);
}

/**
 * For export: for each media clip, the source timestamps it needs, in frame order. Decoders can then
 * read each clip's frames as one forward pass.
 */
export function framePlan(p: VProject, fps: number, sourceLength: (id: string) => number = () => Infinity) {
  const times = frameTimes(Math.max(1 / fps, projectEnd(p)), fps);
  const perClip = new Map<string, number[]>();
  const frames = times.map((t) => {
    const ops = frameOps(p, t, sourceLength);
    for (const o of ops) if (o.clip.kind === "video") { let l = perClip.get(o.clip.id); if (!l) perClip.set(o.clip.id, (l = [])); l.push(o.sourceTime); }
    return ops;
  });
  return { times, frames, perClip };
}

const projectEnd = (p: VProject) => Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd)), ...p.captions.map((c) => c.end));

/** Rough output size in bytes, for the resource check before export. */
export function estimateBytes(width: number, height: number, fps: number, seconds: number): number {
  const videoBps = width * height * fps * 0.1; // about 0.1 bits per pixel per frame for H.264/VP9 at good quality
  return Math.round(((videoBps + 160_000) * seconds) / 8);
}
