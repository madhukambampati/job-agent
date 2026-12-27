import {
  ALL_FORMATS, AudioBufferSource, BufferSource, BufferTarget, CanvasSink, CanvasSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Input, Mp4OutputFormat, Output,
  QUALITY_HIGH, QUALITY_MEDIUM, QUALITY_LOW, WebMOutputFormat, type AudioCodec, type Quality, type VideoCodec, type WrappedCanvas,
} from "mediabunny";
import { changeSpeed, slice, type Audio } from "@platform/media/audio-engine";
import { decodeFile } from "@platform/media/audio-browser";
import { emptyProject as emptyAudioProject, render as renderAudio, newId as audioId, type Project as AudioProject, type Track as AudioTrack } from "@platform/media/audio-project";
import { clipEnd, outputSize, projectDuration, VideoError, type Resolution, type VProject } from "../engine/project";
import { estimateBytes, framePlan, type DrawOp } from "../engine/timing";
import { drawFrame, type FrameImage } from "./draw";
import type { MediaSource } from "./sources";

export type Container = "mp4" | "webm";
export type QualityName = "high" | "medium" | "small";
const QUALITIES: Record<QualityName, Quality> = { high: QUALITY_HIGH, medium: QUALITY_MEDIUM, small: QUALITY_LOW };

export const VIDEO_CODECS: Record<Container, VideoCodec[]> = { mp4: ["avc"], webm: ["vp9", "vp8", "av1"] };
export const AUDIO_CODECS: Record<Container, AudioCodec[]> = { mp4: ["aac", "opus"], webm: ["opus"] };
export const CODEC_NAMES: Record<string, string> = { avc: "H.264", hevc: "H.265", vp8: "VP8", vp9: "VP9", av1: "AV1", aac: "AAC", opus: "Opus" };

export async function pickCodecs(container: Container, width: number, height: number, fps = 30) {
  const video = await getFirstEncodableVideoCodec(VIDEO_CODECS[container], { width, height, frameRate: fps });
  const audio = await getFirstEncodableAudioCodec(AUDIO_CODECS[container], { numberOfChannels: 2, sampleRate: 48000 });
  return { video, audio };
}

/** Which resolutions this device can encode for an aspect (4K only when the encoder accepts it). */
export async function encodableResolutions(p: VProject, container: Container): Promise<Resolution[]> {
  const out: Resolution[] = [];
  for (const r of [480, 720, 1080, 2160] as Resolution[]) {
    const { width, height } = outputSize(p.aspect, r);
    if (await getFirstEncodableVideoCodec(VIDEO_CODECS[container], { width, height, frameRate: p.fps })) out.push(r);
  }
  return out;
}

const audioCache = new WeakMap<MediaSource, Promise<Audio | null>>();
/** Decoded audio of a source (null when it has none). Cached per source. */
export function sourceAudio(s: MediaSource): Promise<Audio | null> {
  let p = audioCache.get(s);
  if (!p) {
    p = s.hasAudio || s.kind === "audio" ? decodeFile(s.file).catch(() => {
      audioCache.delete(s);
      throw new VideoError(`Sound from ${s.name} could not be decoded. Try a WAV source, replace the media, or mute this clip to export without its sound. The original file is unchanged.`);
    }) : Promise.resolve(null);
    audioCache.set(s, p);
  }
  return p;
}

/** Mixes the audio of every unmuted clip (video sound, music, voice-overs) with the audio engine. */
export async function mixAudio(p: VProject, sources: Map<string, MediaSource>, rate = 48000, signal?: AbortSignal): Promise<Audio | null> {
  const derived = new Map<string, Audio>();
  const ap: AudioProject = { ...emptyAudioProject(), tracks: [] };
  for (const t of p.tracks) {
    if (t.mute) continue;
    const at: AudioTrack = { id: audioId("t"), name: t.name, gainDb: 0, pan: 0, mute: t.mute, solo: false, clips: [] };
    for (const c of t.clips) {
      if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
      if ((c.kind !== "video" && c.kind !== "audio") || c.muted) continue;
      const s = sources.get(c.sourceId);
      if (!s) throw new VideoError("Some timeline media is missing. Relink the original files in Project, or remove the missing clips before exporting.");
      const a = await sourceAudio(s);
      if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
      if (!a) continue;
      let id = c.sourceId, offset = c.offset;
      if (c.speed !== 1) {
        // Speed changes are rendered as a new piece of audio (pitch follows speed, like the picture).
        const key = `${c.id}:${c.offset}:${c.duration}:${c.speed}`;
        if (!derived.has(key)) derived.set(key, changeSpeed(slice(a, c.offset, Math.min(a.channels[0]!.length / a.sampleRate, c.offset + c.duration * c.speed)), c.speed));
        id = key; offset = 0;
      } else derived.set(id, a);
      at.clips.push({ id: audioId("c"), sourceId: id, start: c.start, offset, duration: c.duration, gainDb: c.volumeDb, fadeIn: 0, fadeOut: 0 });
    }
    if (at.clips.length) ap.tracks.push(at);
  }
  if (!ap.tracks.length) return null;
  return renderAudio(ap, derived, rate, [0, Math.max(0.01, projectDuration(p))]);
}

export class OpusConsentRequired extends VideoError {
  constructor() {
    super("AAC encoding is unavailable for this export. MP4 with Opus audio may play silently in QuickTime or on iPhone and iPad. Choose WebM where available, use an AAC-capable browser, or confirm Opus for this export.");
  }
}

export interface ExportOptions { allowOpus?: boolean; container: Container; resolution: Resolution; quality: QualityName }
export interface ExportResult { blob: Blob; videoCodec: string; audioCodec: string | null; width: number; height: number; seconds: number }

/** Checks before a long export. Returns a message to show, or "" when it looks fine. */
export function exportWarning(p: VProject, o: ExportOptions): string {
  const { width, height } = outputSize(p.aspect, o.resolution);
  const bytes = estimateBytes(width, height, p.fps, projectDuration(p));
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (bytes > 2 * 1024 ** 3) return `This export would be about ${(bytes / 1024 ** 3).toFixed(1)} GB, more than a browser can hold. Use a lower resolution or a shorter project.`;
  if (mem && mem <= 4 && bytes > 500 * 1024 ** 2) return `This export may be about ${Math.round(bytes / 1024 ** 2)} MB and this device reports ${mem} GB of memory. A lower resolution is safer.`;
  return "";
}

/**
 * Renders the project frame by frame and encodes it with the browser's own encoders (WebCodecs) into
 * MP4 or WebM. Each clip's frames are decoded in one forward pass.
 */
export async function exportVideo(p: VProject, sources: Map<string, MediaSource>, o: ExportOptions, onProgress: (f: number, stage: string) => void, signal?: AbortSignal): Promise<ExportResult> {
  const duration = projectDuration(p);
  if (!(duration > 0)) throw new VideoError("Add something to the timeline first.");
  if (p.tracks.some(t => t.clips.some(c => ["video", "audio", "image"].includes(c.kind) && !sources.has(c.sourceId)))) throw new VideoError("Some timeline media is missing. Relink the original files in Project, or remove the missing clips before exporting.");
  const { width, height } = outputSize(p.aspect, o.resolution);
  const big = exportWarning(p, o);
  if (big.startsWith("This export would be")) throw new VideoError(big);
  const codecs = await pickCodecs(o.container, width, height, p.fps);
  if (!codecs.video) throw new VideoError(`This browser can't encode ${o.container.toUpperCase()} video at ${width}×${height}. Try WebM, MP4 or a lower resolution.`);

  onProgress(0, "Preparing audio…");
  const mix = await mixAudio(p, sources, 48000, signal);
  if (mix && o.container === "mp4" && codecs.audio === "opus" && !o.allowOpus) throw new OpusConsentRequired();
  if (mix && !codecs.audio) throw new VideoError(`This browser can't encode audio for ${o.container.toUpperCase()}. Try WebM, or mute the clips.`);

  const output = new Output({ format: o.container === "mp4" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const videoSource = new CanvasSource(canvas, { codec: codecs.video, bitrate: QUALITIES[o.quality], keyFrameInterval: 2 });
  output.addVideoTrack(videoSource, { frameRate: p.fps });
  let audioSource: AudioBufferSource | null = null;
  if (mix && codecs.audio) { audioSource = new AudioBufferSource({ codec: codecs.audio, bitrate: QUALITIES[o.quality] }); output.addAudioTrack(audioSource); }
  await output.start();

  const lengthOf = (id: string) => sources.get(id)?.duration ?? Infinity;
  const plan = framePlan(p, p.fps, lengthOf);
  try {
    // One frame iterator per clip, fed with exactly the timestamps that clip needs.
    const iters = new Map<string, AsyncGenerator<WrappedCanvas | null>>();
    const sinks = new Map<string, CanvasSink>();
    const maxSide = Math.max(width, height);
    for (const [clipId, times] of plan.perClip) {
      const clip = p.tracks.flatMap((t) => t.clips).find((c) => c.id === clipId)!;
      const s = sources.get(clip.sourceId);
      if (!s?.video) continue;
      let sink = sinks.get(s.id);
      if (!sink) {
        const k = Math.min(1, maxSide / Math.max(s.width, s.height));
        sink = new CanvasSink(s.video, { width: Math.max(2, Math.round((s.width * k) / 2) * 2), height: Math.max(2, Math.round((s.height * k) / 2) * 2), fit: "fill" });
        sinks.set(s.id, sink);
      }
      const first = await s.video.getFirstTimestamp();
      iters.set(clipId, sink.canvasesAtTimestamps(times.map((t) => t + first)));
    }
    for (let f = 0; f < plan.times.length; f++) {
      if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
      const ops = plan.frames[f]!;
      const frames = new Map<DrawOp, FrameImage>();
      for (const op of ops) {
        if (op.clip.kind === "video") {
          const r = await iters.get(op.clip.id)?.next();
          const wc = r && !r.done ? r.value : null;
          if (wc) frames.set(op, { source: wc.canvas, width: wc.canvas.width, height: wc.canvas.height });
        } else if (op.clip.kind === "image") {
          const s = sources.get(op.clip.sourceId);
          if (s?.image) frames.set(op, { source: s.image, width: s.image.width, height: s.image.height });
        }
      }
      drawFrame(ctx, p, ops, plan.times[f]!, width, height, (op) => frames.get(op) ?? null);
      await videoSource.add(plan.times[f]!, 1 / p.fps);
      if (f % 5 === 0) onProgress((f / plan.times.length) * 0.92, `Rendering frame ${f + 1} of ${plan.times.length}…`);
    }
    for (const it of iters.values()) await it.return(undefined);
    if (audioSource && mix) {
      onProgress(0.93, "Encoding audio…");
      const chunk = mix.sampleRate * 5, total = mix.channels[0]!.length, end = Math.min(total, Math.round(plan.times.length / p.fps * mix.sampleRate));
      for (let s = 0; s < end; s += chunk) {
        const n = Math.min(chunk, end - s);
        const buf = new AudioBuffer({ length: n, numberOfChannels: mix.channels.length, sampleRate: mix.sampleRate });
        mix.channels.forEach((c, i) => buf.copyToChannel(c.subarray(s, s + n) as Float32Array<ArrayBuffer>, i));
        await audioSource.add(buf);
      }
    }
    onProgress(0.98, "Finishing the file…");
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  const buf = (output.target as BufferTarget).buffer!;
  onProgress(0.99, "Checking the saved video and sound tracks…");
  const saved = new Input({ source: new BufferSource(new Uint8Array(buf)), formats: ALL_FORMATS });
  try {
    const video = await saved.getPrimaryVideoTrack(), audio = await saved.getPrimaryAudioTrack(), seconds = await saved.computeDuration();
    if (!video?.codec || video.displayWidth !== width || video.displayHeight !== height || !(seconds > 0)) throw new VideoError("The saved video could not be verified. Keep the sources and retry with a different format or resolution.");
    if (o.container === "mp4" && video.codec !== "avc") throw new VideoError("The saved MP4 is not verified H.264. Try a different format or resolution.");
    if (o.container === "mp4" && audio?.codec === "opus" && !o.allowOpus) throw new OpusConsentRequired();
    if (mix && (!audio?.codec || !(await audio.computeDuration() > 0))) throw new VideoError("The saved file is missing its expected sound track. Nothing was offered for download; retry or choose the other format.");
    return {
      blob: new Blob([buf], { type: o.container === "mp4" ? "video/mp4" : "video/webm" }),
      videoCodec: CODEC_NAMES[video.codec] ?? video.codec, audioCodec: audio?.codec ? CODEC_NAMES[audio.codec] ?? audio.codec : null,
      width, height, seconds,
    };
  } finally { saved.dispose(); }
}

export const lastClipEnd = (p: VProject) => Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd)));
