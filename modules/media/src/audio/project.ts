import { AudioError, dbToGain, equalize, FLAT_EQ, length, normalize as normalizeAudio, resample, silence, toChannels, type Audio, type Eq } from "./engine";

/**
 * A multi-track project: sources (decoded audio, in memory) are placed on tracks as clips. Editing
 * never changes a source; the mix is rendered from the clip list, so every edit can be undone.
 */
export interface Clip {
  id: string;
  sourceId: string;
  /** Position on the timeline, seconds. */
  start: number;
  /** Where in the source the clip begins, seconds. */
  offset: number;
  /** Length on the timeline, seconds. */
  duration: number;
  gainDb: number;
  fadeIn: number;
  fadeOut: number;
}

export interface Track {
  id: string;
  name: string;
  gainDb: number;
  /** −1 (left) … 1 (right). */
  pan: number;
  mute: boolean;
  solo: boolean;
  clips: Clip[];
}

export interface Project {
  tracks: Track[];
  /** Master effects applied to the mix. */
  eq: Eq;
  normalize: boolean;
}

export const MAX_TRACKS = 8;
export const MAX_CLIPS = 200;
export const MIN_CLIP = 0.01;

let counter = 0;
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyProject = (): Project => ({ tracks: [newTrack("Track 1")], eq: { ...FLAT_EQ }, normalize: false });
export const newTrack = (name: string): Track => ({ id: newId("t"), name, gainDb: 0, pan: 0, mute: false, solo: false, clips: [] });

export function projectDuration(p: Project): number {
  return Math.max(0, ...p.tracks.flatMap((t) => t.clips.map((c) => c.start + c.duration)));
}

export const findClip = (p: Project, id: string) => {
  for (const t of p.tracks) { const c = t.clips.find((x) => x.id === id); if (c) return { track: t, clip: c }; }
  return null;
};

const mapClips = (p: Project, fn: (c: Clip, t: Track) => Clip | Clip[] | null): Project => ({
  ...p,
  tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.flatMap((c) => { const r = fn(c, t); return r === null ? [] : Array.isArray(r) ? r : [r]; }) })),
});

/** Adds a whole source as a clip at the end of a track (or at `start`). */
export function addClip(p: Project, trackId: string, sourceId: string, sourceSeconds: number, start?: number): Project {
  if (p.tracks.reduce((n, t) => n + t.clips.length, 0) >= MAX_CLIPS) throw new AudioError(`A project can hold up to ${MAX_CLIPS} clips.`);
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (t.id !== trackId) return t;
      const at = start ?? Math.max(0, ...t.clips.map((c) => c.start + c.duration));
      return { ...t, clips: [...t.clips, { id: newId("c"), sourceId, start: at, offset: 0, duration: sourceSeconds, gainDb: 0, fadeIn: 0, fadeOut: 0 }] };
    }),
  };
}

/** Splits the clip under `time` into two; returns the project unchanged if no clip is there. */
export function splitAt(p: Project, clipId: string, time: number): Project {
  return mapClips(p, (c) => {
    if (c.id !== clipId) return c;
    const cut = time - c.start;
    if (cut < MIN_CLIP || cut > c.duration - MIN_CLIP) return c;
    return [
      { ...c, duration: cut, fadeOut: 0 },
      { ...c, id: newId("c"), start: time, offset: c.offset + cut, duration: c.duration - cut, fadeIn: 0 },
    ];
  });
}

/** Trims a clip's start or end by moving its edge to `time` (kept within the source). */
export function trimClip(p: Project, clipId: string, edge: "start" | "end", time: number, sourceSeconds: number): Project {
  return mapClips(p, (c) => {
    if (c.id !== clipId) return c;
    if (edge === "start") {
      const minStart = c.start - c.offset, maxStart = c.start + c.duration - MIN_CLIP;
      const s = Math.min(maxStart, Math.max(minStart, Math.max(0, time)));
      return { ...c, start: s, offset: c.offset + (s - c.start), duration: c.duration - (s - c.start) };
    }
    const maxEnd = c.start + (sourceSeconds - c.offset);
    const e = Math.max(c.start + MIN_CLIP, Math.min(maxEnd, time));
    return { ...c, duration: e - c.start };
  });
}

export const moveClip = (p: Project, clipId: string, start: number) => mapClips(p, (c) => (c.id === clipId ? { ...c, start: Math.max(0, start) } : c));
export const updateClip = (p: Project, clipId: string, patch: Partial<Omit<Clip, "id">>) => mapClips(p, (c) => (c.id === clipId ? { ...c, ...patch } : c));
export const removeClip = (p: Project, clipId: string) => mapClips(p, (c) => (c.id === clipId ? null : c));
export const updateTrack = (p: Project, trackId: string, patch: Partial<Omit<Track, "id" | "clips">>) => ({ ...p, tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)) });

/** Moves a clip to another track at the same time. */
export function moveClipToTrack(p: Project, clipId: string, trackId: string): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.id === trackId) return p;
  const without = removeClip(p, clipId);
  return { ...without, tracks: without.tracks.map((t) => (t.id === trackId ? { ...t, clips: [...t.clips, f.clip] } : t)) };
}

/** Removes a time range from every track, closing the gap (ripple delete). */
export function deleteRange(p: Project, from: number, to: number): Project {
  const len = to - from;
  if (len <= 0) return p;
  return mapClips(p, (c) => {
    const end = c.start + c.duration;
    if (end <= from) return c;
    if (c.start >= to) return { ...c, start: c.start - len };
    const parts: Clip[] = [];
    if (c.start < from) parts.push({ ...c, duration: from - c.start, fadeOut: 0 });
    if (end > to) parts.push({ ...c, id: parts.length ? newId("c") : c.id, start: from, offset: c.offset + (to - c.start), duration: end - to, fadeIn: 0 });
    return parts;
  });
}

const curve = (t: number) => Math.sin((t * Math.PI) / 2) ** 2;

/**
 * Renders the mix to stereo at `rate`: clip gain and fades, track gain, equal-power pan, mute and
 * solo, then the master EQ and optional normalisation. Sources at other rates are resampled once.
 */
export function render(p: Project, sources: Map<string, Audio>, rate = 48000, range?: [number, number]): Audio {
  const [from, to] = range ?? [0, projectDuration(p)];
  const frames = Math.max(0, Math.round((to - from) * rate));
  const out = silence(rate, 2, frames);
  const anySolo = p.tracks.some((t) => t.solo);
  const cache = new Map<string, Audio>();
  const at = (id: string) => {
    let a = cache.get(id);
    if (!a) {
      const s = sources.get(id);
      if (!s) throw new AudioError("A clip's audio is missing. Add the file again.");
      a = toChannels(s.sampleRate === rate ? s : resample(s, rate), 2);
      cache.set(id, a);
    }
    return a;
  };
  for (const t of p.tracks) {
    if (t.mute || (anySolo && !t.solo)) continue;
    const tg = dbToGain(t.gainDb), angle = ((Math.max(-1, Math.min(1, t.pan)) + 1) * Math.PI) / 4;
    const pans = [Math.cos(angle) * Math.SQRT2, Math.sin(angle) * Math.SQRT2]; // unity at centre
    for (const c of t.clips) {
      const src = at(c.sourceId), cg = dbToGain(c.gainDb) * tg;
      const n = Math.round(c.duration * rate), srcStart = Math.round(c.offset * rate), dst = Math.round((c.start - from) * rate);
      const fi = Math.round(Math.min(c.fadeIn, c.duration) * rate), fo = Math.round(Math.min(c.fadeOut, c.duration) * rate);
      for (let i = 0; i < n; i++) {
        const d = dst + i;
        if (d < 0) continue;
        if (d >= frames) break;
        const si = srcStart + i;
        if (si >= length(src)) break;
        let g = cg;
        if (i < fi) g *= curve(i / fi);
        if (n - 1 - i < fo) g *= curve((n - 1 - i) / fo);
        out.channels[0]![d]! += src.channels[0]![si]! * g * pans[0]!;
        out.channels[1]![d]! += src.channels[1]![si]! * g * pans[1]!;
      }
    }
  }
  let mixed = p.eq.low || p.eq.mid || p.eq.high ? equalize(out, p.eq) : out;
  if (p.normalize) mixed = normalizeAudio(mixed, -1);
  return mixed;
}

