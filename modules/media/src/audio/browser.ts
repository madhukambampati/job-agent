import { trackDownload } from "@platform/core";
import { AudioError, decodeWav, duration, encodeWav, length, MAX_SECONDS, resample, toChannels, type Audio, type WavFormat } from "./engine";
import { muxOggOpus } from "./ogg";

export const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GB per file
export const AUDIO_ACCEPT = "audio/*,.wav,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm,.mp4";

let shared: AudioContext | null = null;
/** One AudioContext for decoding and playback (browsers limit how many a page may open). */
export function audioContext(): AudioContext {
  if (!shared || shared.state === "closed") shared = new AudioContext({ latencyHint: "interactive" });
  return shared;
}

export function fromAudioBuffer(b: AudioBuffer): Audio {
  return { sampleRate: b.sampleRate, channels: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => new Float32Array(b.getChannelData(i))) };
}

export function toAudioBuffer(ctx: BaseAudioContext, a: Audio): AudioBuffer {
  const b = ctx.createBuffer(a.channels.length, Math.max(1, length(a)), a.sampleRate);
  a.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return b;
}

/** Decodes an audio file in the browser. WAV is read here exactly; other formats use the browser's decoders. */
export async function decodeFile(file: Blob & { name?: string }): Promise<Audio> {
  if (file.size > MAX_FILE_BYTES) throw new AudioError(`${file.name ?? "This file"} is larger than 1 GB.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isWav = bytes.length > 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WAVE";
  let a: Audio;
  if (isWav) a = toChannels(decodeWav(bytes), Math.min(2, decodeWav(bytes).channels.length) as 1 | 2);
  else {
    try {
      a = fromAudioBuffer(await audioContext().decodeAudioData(bytes.buffer.slice(0)));
    } catch {
      throw new AudioError(`${file.name ?? "This file"} couldn't be read as audio by this browser. Try WAV, MP3, M4A/AAC, Ogg, Opus, FLAC or WebM audio.`);
    }
  }
  if (duration(a) > MAX_SECONDS) throw new AudioError("Audio longer than 3 hours isn't supported.");
  if (!length(a)) throw new AudioError(`${file.name ?? "This file"} contains no audio.`);
  return a;
}

/** Plays rendered audio from a position, reporting the time; returns a stop function. */
export function play(a: Audio, fromSec: number, onTime: (t: number) => void, onEnd: () => void): () => void {
  const ctx = audioContext();
  void ctx.resume();
  const src = ctx.createBufferSource();
  src.buffer = toAudioBuffer(ctx, a);
  src.connect(ctx.destination);
  const t0 = ctx.currentTime;
  src.start(0, Math.max(0, Math.min(fromSec, duration(a))));
  let raf = 0, stopped = false;
  const tick = () => { if (stopped) return; onTime(fromSec + (ctx.currentTime - t0)); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  src.onended = () => { if (!stopped) { stopped = true; cancelAnimationFrame(raf); onEnd(); } };
  return () => { stopped = true; cancelAnimationFrame(raf); try { src.stop(); } catch { /* already stopped */ } src.disconnect(); };
}

export type ExportFormat = WavFormat | "opus" | "mp3";

export async function opusSupported(channels = 2): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    return (await AudioEncoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels: channels, bitrate: 128000 })).supported === true;
  } catch {
    return false;
  }
}

/** Opus in an Ogg file via WebCodecs (no server, no library). Audio is resampled to 48 kHz first. */
export async function encodeOpus(input: Audio, bitrate = 128000, onProgress?: (f: number) => void): Promise<Uint8Array> {
  const a = input.sampleRate === 48000 ? input : resample(input, 48000);
  const ch = a.channels.length, total = length(a);
  const packets: { data: Uint8Array; samples48k: number }[] = [];
  let preSkip = 312, failure: unknown = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength);
      chunk.copyTo(d);
      packets.push({ data: d, samples48k: Math.round(((chunk.duration ?? 20000) * 48000) / 1e6) });
      const desc = meta?.decoderConfig?.description;
      if (desc && desc.byteLength >= 12) {
        const v = desc instanceof ArrayBuffer ? new DataView(desc) : new DataView(desc.buffer, desc.byteOffset, desc.byteLength);
        preSkip = v.getUint16(10, true);
      }
    },
    error: (e) => { failure = e; },
  });
  enc.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: ch, bitrate });
  const block = 48000; // 1 s at a time
  for (let s = 0; s < total; s += block) {
    const n = Math.min(block, total - s), planar = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) planar.set(a.channels[c]!.subarray(s, s + n), c * n);
    enc.encode(new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round((s / 48000) * 1e6), data: planar }));
    if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
    onProgress?.(s / total);
  }
  await enc.flush();
  enc.close();
  if (failure) throw new AudioError("This browser couldn't encode Opus. Download as WAV instead.");
  return muxOggOpus(packets, ch, input.sampleRate, total, preSkip);
}

export async function exportAudio(a: Audio, format: ExportFormat, onProgress?: (f: number) => void, mp3Kbps = 192): Promise<Blob> {
  if (format === "mp3") return (await import("./mp3")).encodeMp3(a, mp3Kbps, onProgress);
  if (format === "opus") return new Blob([(await encodeOpus(a, 128000, onProgress)) as Uint8Array<ArrayBuffer>], { type: "audio/ogg" });
  return new Blob([encodeWav(a, format) as Uint8Array<ArrayBuffer>], { type: "audio/wav" });
}

export const extensionFor = (f: ExportFormat) => (f === "opus" || f === "mp3" ? f : "wav");

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  if (blob.size) trackDownload();
}

export const baseName = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "audio";

export function formatTime(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

/** Lists microphones. Labels are only available after the user has allowed microphone access once. */
export async function microphones(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
}

/** A MediaRecorder MIME type this browser supports, preferring Opus. */
export function recorderMime(kind: "audio" | "video"): string {
  const list = kind === "audio" ? ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"] : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return list.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}
