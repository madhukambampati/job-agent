/**
 * Video project model. Sources (files) are referenced by id; clips place part of a source (or a text
 * or colour card) on a track. Nothing here touches the DOM, so every rule is unit tested in Node.
 */

export class VideoError extends Error {}

export type Aspect = "16:9" | "9:16" | "1:1" | "4:5";
export const ASPECTS: Record<Aspect, { label: string; w: number; h: number }> = {
  "16:9": { label: "Landscape 16:9 (YouTube)", w: 16, h: 9 },
  "9:16": { label: "Vertical 9:16 (Reels, Shorts, TikTok)", w: 9, h: 16 },
  "1:1": { label: "Square 1:1", w: 1, h: 1 },
  "4:5": { label: "Portrait 4:5 (feed posts)", w: 4, h: 5 },
};

export type Resolution = 480 | 720 | 1080 | 2160;
/** Output size for an aspect at a resolution (the shorter side), rounded to even numbers for encoders. */
export function outputSize(aspect: Aspect, res: Resolution): { width: number; height: number } {
  const a = ASPECTS[aspect];
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return a.w >= a.h ? { width: even((res * a.w) / a.h), height: even(res) } : { width: even(res), height: even((res * a.h) / a.w) };
}

export type TransitionType = "fade" | "crossfade" | "wipe" | "slide" | "zoom";
export const TRANSITIONS: Record<TransitionType, string> = {
  fade: "Fade from black",
  crossfade: "Cross-dissolve",
  wipe: "Wipe",
  slide: "Slide",
  zoom: "Zoom in",
};
export type TextAnimation = "none" | "fade" | "slide-up" | "pop" | "typewriter";
export const TEXT_ANIMATIONS: Record<TextAnimation, string> = { none: "None", fade: "Fade", "slide-up": "Slide up", pop: "Pop", typewriter: "Typewriter" };

export interface Filters {
  brightness: number; // 1 = unchanged
  contrast: number;
  saturation: number;
  hue: number; // degrees
  blur: number; // px at 1080p
  grayscale: number; // 0–1
  sepia: number; // 0–1
}
export const NO_FILTERS: Filters = { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, grayscale: 0, sepia: 0 };
export const FILTER_PRESETS: Record<string, { label: string; f: Partial<Filters> }> = {
  none: { label: "None", f: {} },
  vivid: { label: "Vivid", f: { saturation: 1.4, contrast: 1.1 } },
  warm: { label: "Warm", f: { sepia: 0.25, saturation: 1.15, brightness: 1.03 } },
  cool: { label: "Cool", f: { hue: 12, saturation: 0.9, brightness: 1.02 } },
  mono: { label: "Black & white", f: { grayscale: 1, contrast: 1.1 } },
  vintage: { label: "Vintage", f: { sepia: 0.5, contrast: 0.9, saturation: 0.8, brightness: 1.05 } },
  fade: { label: "Faded", f: { contrast: 0.8, saturation: 0.75, brightness: 1.08 } },
  dramatic: { label: "Dramatic", f: { contrast: 1.35, saturation: 0.85, brightness: 0.95 } },
};

/** Animated properties; positions are fractions of the frame (0.5 = centre). */
export interface Transform { x: number; y: number; scale: number; rotation: number; opacity: number }
export interface Keyframe extends Transform { t: number }
export const IDENTITY: Transform = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };

export interface TextStyle {
  content: string;
  font: "sans" | "serif" | "mono" | "rounded";
  size: number; // fraction of frame height
  color: string;
  background: string; // "" for none
  bold: boolean;
  align: "left" | "center" | "right";
  animation: TextAnimation;
}

export interface Crop { left: number; top: number; right: number; bottom: number } // fractions removed
export interface ChromaKey { color: [number, number, number]; tolerance: number; softness: number }

export type ClipKind = "video" | "audio" | "image" | "text" | "color";
export const isMedia = (c: Pick<VClip, "kind">) => c.kind === "video" || c.kind === "audio";
export interface VClip {
  id: string;
  kind: ClipKind;
  sourceId: string; // "" for text and colour clips
  start: number;
  offset: number; // seconds into the source
  duration: number; // seconds on the timeline
  speed: number; // 0.25–4
  volumeDb: number;
  muted: boolean;
  fit: "contain" | "cover";
  transform: Transform;
  keyframes: Keyframe[];
  crop: Crop;
  flip: boolean;
  filters: Filters;
  chroma: ChromaKey | null;
  transition: { type: TransitionType; duration: number } | null;
  text: TextStyle | null;
  color: string; // colour cards
}

export type TrackKind = "video" | "audio";
export interface VTrack { id: string; kind: TrackKind; name: string; mute: boolean; hidden: boolean; clips: VClip[] }

export interface Caption { id: string; start: number; end: number; text: string }
export interface CaptionStyle { size: number; color: string; background: string; position: "bottom" | "top" }

export interface VProject {
  version: 1;
  aspect: Aspect;
  fps: number;
  background: string;
  /** Bottom to top for video tracks; audio tracks are mixed. */
  tracks: VTrack[];
  captions: Caption[];
  captionStyle: CaptionStyle;
  burnCaptions: boolean;
}

export const MAX_TRACKS = 10;
export const MAX_CLIPS = 300;
export const MIN_CLIP = 0.05;
export const FPS_CHOICES = [24, 25, 30, 60] as const;

let n = 0;
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;

export function emptyProject(aspect: Aspect = "16:9"): VProject {
  return {
    version: 1, aspect, fps: 30, background: "#000000",
    tracks: [newTrack("video", "Video 1"), newTrack("video", "Overlay 1"), newTrack("audio", "Audio 1")],
    captions: [], captionStyle: { size: 0.05, color: "#ffffff", background: "rgba(0,0,0,0.6)", position: "bottom" }, burnCaptions: true,
  };
}

export const newTrack = (kind: TrackKind, name: string): VTrack => ({ id: newId("t"), kind, name, mute: false, hidden: false, clips: [] });

export function newClip(kind: ClipKind, sourceId: string, start: number, duration: number, extra: Partial<VClip> = {}): VClip {
  return {
    id: newId("c"), kind, sourceId, start: Math.max(0, start), offset: 0, duration, speed: 1, volumeDb: 0, muted: false,
    fit: "contain", transform: { ...IDENTITY }, keyframes: [],
    crop: { left: 0, top: 0, right: 0, bottom: 0 }, flip: false, filters: { ...NO_FILTERS }, chroma: null, transition: null,
    text: kind === "text" ? { content: "Your text", font: "sans", size: 0.08, color: "#ffffff", background: "", bold: true, align: "center", animation: "fade" } : null,
    color: "#1f2937", ...extra,
  };
}

export const clipEnd = (c: VClip) => c.start + c.duration;
export const projectDuration = (p: VProject) => Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd)), ...p.captions.map((c) => c.end));
export const clipCount = (p: VProject) => p.tracks.reduce((s, t) => s + t.clips.length, 0);

export function findClip(p: VProject, id: string) {
  for (const t of p.tracks) { const c = t.clips.find((x) => x.id === id); if (c) return { track: t, clip: c }; }
  return null;
}

const mapClips = (p: VProject, fn: (c: VClip, t: VTrack) => VClip | VClip[] | null): VProject => ({
  ...p,
  tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.flatMap((c) => { const r = fn(c, t); return r === null ? [] : Array.isArray(r) ? r : [r]; }) })),
});

/** End of the last clip on a track (where the next added clip goes). */
export const trackEnd = (t: VTrack) => Math.max(0, ...t.clips.map(clipEnd));

export function addClip(p: VProject, trackId: string, clip: VClip): VProject {
  if (clipCount(p) >= MAX_CLIPS) throw new VideoError(`A project can hold up to ${MAX_CLIPS} clips.`);
  const t = p.tracks.find((x) => x.id === trackId);
  if (!t) throw new VideoError("That track no longer exists.");
  if ((t.kind === "audio") !== (clip.kind === "audio")) throw new VideoError(t.kind === "audio" ? "Only audio goes on an audio track." : "Audio goes on an audio track.");
  return { ...p, tracks: p.tracks.map((x) => (x.id === trackId ? { ...x, clips: [...x.clips, clip].sort((a, b) => a.start - b.start) } : x)) };
}

export function splitAt(p: VProject, clipId: string, time: number): VProject {
  return mapClips(p, (c) => {
    if (c.id !== clipId) return c;
    const cut = time - c.start;
    if (cut < MIN_CLIP || cut > c.duration - MIN_CLIP) return c;
    const kfA = c.keyframes.filter((k) => k.t <= cut), kfB = c.keyframes.filter((k) => k.t >= cut).map((k) => ({ ...k, t: k.t - cut }));
    const at = transformAt(c, cut);
    return [
      { ...c, duration: cut, keyframes: kfA.length && c.keyframes.length ? [...kfA, { ...at, t: cut }] : kfA },
      { ...c, id: newId("c"), start: time, offset: c.offset + cut * c.speed, duration: c.duration - cut, transition: null, keyframes: kfB.length ? [{ ...at, t: 0 }, ...kfB] : [] },
    ];
  });
}

/** Moves an edge of a clip. Media clips can't extend beyond their source (`sourceSeconds`). */
export function trimClip(p: VProject, clipId: string, edge: "start" | "end", time: number, sourceSeconds = Infinity): VProject {
  return mapClips(p, (c) => {
    if (c.id !== clipId) return c;
    const media = isMedia(c);
    if (edge === "start") {
      const earliest = media ? c.start - c.offset / c.speed : 0;
      const s = Math.min(clipEnd(c) - MIN_CLIP, Math.max(earliest, Math.max(0, time)));
      const d = s - c.start;
      return { ...c, start: s, offset: Math.max(0, c.offset + d * c.speed), duration: c.duration - d, keyframes: c.keyframes.map((k) => ({ ...k, t: k.t - d })).filter((k) => k.t >= 0) };
    }
    const latest = media ? c.start + (sourceSeconds - c.offset) / c.speed : Infinity;
    const e = Math.max(c.start + MIN_CLIP, Math.min(latest, time));
    return { ...c, duration: e - c.start, keyframes: c.keyframes.filter((k) => k.t <= e - c.start) };
  });
}

export const moveClip = (p: VProject, clipId: string, start: number) => mapClips(p, (c) => (c.id === clipId ? { ...c, start: Math.max(0, start) } : c));
export const updateClip = (p: VProject, clipId: string, patch: Partial<Omit<VClip, "id">>) => mapClips(p, (c) => (c.id === clipId ? { ...c, ...patch } : c));
export const removeClip = (p: VProject, clipId: string) => mapClips(p, (c) => (c.id === clipId ? null : c));
export const updateTrack = (p: VProject, trackId: string, patch: Partial<Omit<VTrack, "id" | "clips" | "kind">>) => ({ ...p, tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)) });

/** Changes speed keeping the clip's start and the source range it covers where possible. */
export function setSpeed(p: VProject, clipId: string, speed: number, sourceSeconds = Infinity): VProject {
  if (!(speed >= 0.25 && speed <= 4)) throw new VideoError("Speed must be between 0.25× and 4×.");
  return mapClips(p, (c) => {
    if (c.id !== clipId) return c;
    const covered = c.duration * c.speed;
    const available = Math.min(covered, sourceSeconds - c.offset);
    return { ...c, speed, duration: Math.max(MIN_CLIP, available / speed), keyframes: [] };
  });
}

export function moveClipToTrack(p: VProject, clipId: string, trackId: string): VProject {
  const f = findClip(p, clipId), to = p.tracks.find((t) => t.id === trackId);
  if (!f || !to || f.track.id === trackId || to.kind !== f.track.kind) return p;
  const without = removeClip(p, clipId);
  return { ...without, tracks: without.tracks.map((t) => (t.id === trackId ? { ...t, clips: [...t.clips, f.clip].sort((a, b) => a.start - b.start) } : t)) };
}

/** Closes gaps on a track so clips play back to back (used after deleting from the main track). */
export function closeGaps(p: VProject, trackId: string): VProject {
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (t.id !== trackId) return t;
      let at = 0;
      return { ...t, clips: [...t.clips].sort((a, b) => a.start - b.start).map((c) => { const out = { ...c, start: at }; at += c.duration; return out; }) };
    }),
  };
}

// ---------------------------------------------------------------- keyframes

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** Transform of a clip at `local` seconds after its start: keyframes (eased) or the static transform. */
export function transformAt(c: Pick<VClip, "transform" | "keyframes">, local: number): Transform {
  const k = [...c.keyframes].sort((a, b) => a.t - b.t);
  if (!k.length) return c.transform;
  if (local <= k[0]!.t) return strip(k[0]!);
  if (local >= k.at(-1)!.t) return strip(k.at(-1)!);
  const i = k.findIndex((x) => x.t > local);
  const a = k[i - 1]!, b = k[i]!, f = ease((local - a.t) / (b.t - a.t || 1));
  return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), scale: lerp(a.scale, b.scale, f), rotation: lerp(a.rotation, b.rotation, f), opacity: lerp(a.opacity, b.opacity, f) };
}
const strip = ({ x, y, scale, rotation, opacity }: Transform): Transform => ({ x, y, scale, rotation, opacity });

/** Adds or replaces the keyframe at `local` (within 1/30 s) with `value`. */
export function setKeyframe(c: VClip, local: number, value: Transform): Keyframe[] {
  const t = Math.max(0, Math.min(c.duration, local));
  const rest = c.keyframes.filter((k) => Math.abs(k.t - t) > 1 / 30);
  return [...rest, { ...value, t }].sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------- validation of opened project files

const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const str = (v: unknown, max: number, d = "") => (typeof v === "string" ? v.slice(0, max) : d);
const colour = (v: unknown, d: string) => (typeof v === "string" && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(v) ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function readTransform(v: unknown): Transform {
  const o = obj(v);
  return { x: num(o.x, -2, 3, 0.5), y: num(o.y, -2, 3, 0.5), scale: num(o.scale, 0.01, 20, 1), rotation: num(o.rotation, -3600, 3600, 0), opacity: num(o.opacity, 0, 1, 1) };
}

function readClip(v: unknown, sourceIds: Set<string>): VClip | null {
  const o = obj(v);
  const kind = oneOf(o.kind, ["video", "audio", "image", "text", "color"] as const, "video");
  const sourceId = str(o.sourceId, 64);
  if ((kind === "video" || kind === "audio" || kind === "image") && !sourceIds.has(sourceId)) return null;
  const f = obj(o.filters), cr = obj(o.crop), tx = o.text ? obj(o.text) : null, ch = o.chroma ? obj(o.chroma) : null, tr = o.transition ? obj(o.transition) : null;
  return {
    id: str(o.id, 64) || newId("c"), kind, sourceId: kind === "text" || kind === "color" ? "" : sourceId,
    start: num(o.start, 0, 36000, 0), offset: num(o.offset, 0, 36000, 0), duration: num(o.duration, MIN_CLIP, 36000, 1), speed: num(o.speed, 0.25, 4, 1),
    volumeDb: num(o.volumeDb, -60, 12, 0), muted: o.muted === true, fit: oneOf(o.fit, ["contain", "cover"] as const, "contain"),
    transform: readTransform(o.transform),
    keyframes: Array.isArray(o.keyframes) ? o.keyframes.slice(0, 100).map((k) => ({ ...readTransform(k), t: num(obj(k).t, 0, 36000, 0) })) : [],
    crop: { left: num(cr.left, 0, 0.9, 0), top: num(cr.top, 0, 0.9, 0), right: num(cr.right, 0, 0.9, 0), bottom: num(cr.bottom, 0, 0.9, 0) },
    flip: o.flip === true,
    filters: { brightness: num(f.brightness, 0, 3, 1), contrast: num(f.contrast, 0, 3, 1), saturation: num(f.saturation, 0, 3, 1), hue: num(f.hue, -180, 180, 0), blur: num(f.blur, 0, 40, 0), grayscale: num(f.grayscale, 0, 1, 0), sepia: num(f.sepia, 0, 1, 0) },
    chroma: ch ? { color: (Array.isArray(ch.color) && ch.color.length === 3 ? ch.color.map((x) => num(x, 0, 255, 0)) : [0, 255, 0]) as [number, number, number], tolerance: num(ch.tolerance, 0, 1, 0.3), softness: num(ch.softness, 0, 1, 0.1) } : null,
    transition: tr ? { type: oneOf(tr.type, Object.keys(TRANSITIONS) as TransitionType[], "crossfade"), duration: num(tr.duration, 0.1, 5, 0.5) } : null,
    text: tx ? {
      content: str(tx.content, 2000), font: oneOf(tx.font, ["sans", "serif", "mono", "rounded"] as const, "sans"), size: num(tx.size, 0.01, 0.5, 0.08),
      color: colour(tx.color, "#ffffff"), background: tx.background === "" ? "" : colour(tx.background, ""), bold: tx.bold === true,
      align: oneOf(tx.align, ["left", "center", "right"] as const, "center"), animation: oneOf(tx.animation, Object.keys(TEXT_ANIMATIONS) as TextAnimation[], "none"),
    } : null,
    color: colour(o.color, "#1f2937"),
  };
}

/** Reads an opened project file field by field; anything unexpected is dropped or replaced by a default. */
export function readProject(raw: unknown, sourceIds: Set<string>): VProject {
  const o = obj(raw);
  if (o.version !== 1 || !Array.isArray(o.tracks)) throw new VideoError("This isn't a video project file from this site.");
  const tracks: VTrack[] = o.tracks.slice(0, MAX_TRACKS).map((t) => {
    const x = obj(t);
    const kind = oneOf(x.kind, ["video", "audio"] as const, "video");
    const clips = Array.isArray(x.clips) ? x.clips.slice(0, MAX_CLIPS).map((c) => readClip(c, sourceIds)).filter((c): c is VClip => !!c && (c.kind === "audio") === (kind === "audio")) : [];
    return { id: str(x.id, 64) || newId("t"), kind, name: str(x.name, 40, "Track"), mute: x.mute === true, hidden: x.hidden === true, clips };
  });
  const cs = obj(o.captionStyle);
  return {
    version: 1, aspect: oneOf(o.aspect, Object.keys(ASPECTS) as Aspect[], "16:9"), fps: (FPS_CHOICES as readonly number[]).includes(o.fps as number) ? (o.fps as number) : 30,
    background: colour(o.background, "#000000"), tracks: tracks.length ? tracks : emptyProject().tracks,
    captions: Array.isArray(o.captions) ? o.captions.slice(0, 2000).map((c) => { const x = obj(c); const start = num(x.start, 0, 36000, 0); return { id: str(x.id, 64) || newId("cap"), start, end: Math.max(start + 0.1, num(x.end, 0, 36000, start + 2)), text: str(x.text, 500) }; }) : [],
    captionStyle: { size: num(cs.size, 0.02, 0.15, 0.05), color: colour(cs.color, "#ffffff"), background: cs.background === "" ? "" : colour(cs.background, "rgba(0,0,0,0.6)"), position: oneOf(cs.position, ["bottom", "top"] as const, "bottom") },
    burnCaptions: o.burnCaptions !== false,
  };
}
