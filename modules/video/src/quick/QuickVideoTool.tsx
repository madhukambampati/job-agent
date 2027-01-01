import { beginToolOperation } from "@platform/core";
import { MediaPreview } from "@platform/media/preview";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, OggOutputFormat, Output, QUALITY_LOW, QUALITY_MEDIUM, QUALITY_VERY_LOW,
  WavOutputFormat, WebMOutputFormat, type ConversionAudioOptions, type ConversionVideoOptions, type Rotation,
} from "mediabunny";
import { Button, CompressionResult, focusResult, OutputFile } from "@platform/ui";
import { FilePicker, makeZip } from "@platform/image-tools/ui";
import { baseName, decodeFile, download, exportAudio, formatTime } from "@platform/media/audio-browser";
import { addClip, ASPECTS, emptyProject, newClip, newId, trackEnd, VideoError, type Aspect, type Resolution } from "../engine/project";
import { cropError, rangeError } from "../engine/quick";
import { buildPalette, encodeIndexedGif, mapToPalette } from "../engine/gif";
import { exportVideo, OpusConsentRequired, pickCodecs, type Container } from "../browser/export";
import { mp4Sound, planAacTrim } from "../browser/trimAudio";
import { closeSource, openSource, type MediaSource } from "../browser/sources";
import { Labeled, NumberField, selectClass } from "../studio/controls";

export type QuickMode = "trim" | "split" | "merge" | "compress" | "crop" | "resize" | "rotate" | "mute" | "convert" | "audio" | "frames" | "gif";

export const QUICK_MODES: Record<QuickMode, { label: string; action: string; help: string }> = {
  trim: { label: "Trim a video", action: "Trim video", help: "Keep only the part between a start and an end time." },
  split: { label: "Split a video into parts", action: "Split video", help: "Cut the video at the times you choose; each part is saved as its own file." },
  merge: { label: "Join videos together", action: "Join videos", help: "Put several videos (or pictures) one after another in a single file." },
  compress: { label: "Make a video smaller", action: "Compress video", help: "Re-encode at a lower quality and, if you like, a smaller size." },
  crop: { label: "Crop a video", action: "Crop video", help: "Cut away the edges, for example to make a square or vertical video." },
  resize: { label: "Resize a video", action: "Resize video", help: "Change the picture size, keeping its shape." },
  rotate: { label: "Rotate or flip a video", action: "Rotate video", help: "Turn a sideways or upside-down video the right way round." },
  mute: { label: "Remove the sound", action: "Remove sound", help: "Save the video without its audio track." },
  convert: { label: "Convert to MP4 or WebM", action: "Convert video", help: "Change the file type, for example a MOV from an iPhone to MP4." },
  audio: { label: "Extract the audio", action: "Extract audio", help: "Save just the sound as MP3, WAV or Opus." },
  frames: { label: "Save frames as pictures", action: "Save frames", help: "Save still pictures from the video at a regular interval, as a ZIP." },
  gif: { label: "Make a GIF", action: "Make GIF", help: "Turn a short part of the video into an animated GIF." },
};

const VIDEO_ONLY = "video/*,.mp4,.m4v,.mov,.webm,.mkv";
const MERGE_ACCEPT = `${VIDEO_ONLY},image/*,.jpg,.jpeg,.png,.webp`;
const MAX_FRAMES = 300;
const MAX_GIF_SECONDS = 15;

interface Result { name: string; blob: Blob; url: string; original?: File; quality?: string }
const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 2 : 1)} MB`;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const errText = (e: unknown) => ((e as Error)?.name === "AbortError" ? "Cancelled." : e instanceof VideoError ? e.message : e instanceof Error && e.message ? e.message : "Something went wrong.");

type OutKind = Container | "wav" | "opus";
function outputFormat(k: OutKind) {
  if (k === "mp4") return new Mp4OutputFormat({ fastStart: "in-memory" });
  if (k === "webm") return new WebMOutputFormat();
  if (k === "wav") return new WavOutputFormat();
  return new OggOutputFormat();
}
const MIME: Record<OutKind, string> = { mp4: "video/mp4", webm: "video/webm", wav: "audio/wav", opus: "audio/ogg" };

function Mp4SoundNotice({source}: {source?: MediaSource}) {
  const [result, setResult] = useState<{source: MediaSource; note: string}>();
  useEffect(() => {
    if (!source?.audio || source.audio.codec === "aac") return;
    let active = true;
    const track = source.audio;
    void mp4Sound(track).then(plan => {
      if (!active) return;
      const note = !plan ? "This browser cannot encode this audio track for MP4. Try another browser before exporting."
        : plan.codec === "opus" ? "With your approval this browser will use Opus audio. QuickTime and some iPhone or iPad apps may play the video without sound. Try a browser with AAC support if you need Apple playback."
        : "AAC audio is available for this file." + (plan.sampleRate !== track.sampleRate ? " The audio will be resampled to " + plan.sampleRate + " Hz." : "");
      setResult({source, note});
    }).catch(() => { if (active) setResult({source, note:"Audio support could not be checked. Verify the downloaded file in your player."}); });
    return () => { active = false; };
  }, [source]);
  const note = !source ? "MP4 uses H.264 video and prefers AAC audio. If AAC is unavailable, Opus audio may be silent in QuickTime and some Apple apps."
    : !source.hasAudio ? "No audio track was detected. The MP4 will be silent."
    : source.audio?.codec === "aac" ? "This file already has AAC audio."
    : result?.source === source ? result.note : "Checking AAC support for this audio track…";
  return <p data-mp4-audio role="status" className="max-w-2xl rounded-xl border-s-4 border-primary bg-accent p-4 text-sm leading-relaxed"><strong>MP4 compatibility</strong><br />{note}</p>;
}

/** Runs a video export. Tracks that can be copied are copied without re-encoding. */
export async function convert(s: MediaSource, kind: OutKind, o: { allowOpus?: boolean; video?: ConversionVideoOptions; audio?: ConversionAudioOptions; trim?: { start: number; end: number } },
  onProgress: (f: number) => void, signal: AbortSignal): Promise<{ blob: Blob; note: string }> {
  const input = new Input({ source: new BlobSource(s.file), formats: ALL_FORMATS });
  const output = new Output({ format: outputFormat(kind), target: new BufferTarget() });
  try {
    let video = o.video;
    let audio = o.audio;
    let compatibilityNote = "";
    const sourceVideo = await input.getPrimaryVideoTrack();
    const sourceAudio = await input.getPrimaryAudioTrack();
    const first = s.video ? await s.video.getFirstTimestamp() : 0;
    const trim = o.trim ? { start: o.trim.start + first, end: o.trim.end + first } : undefined;
    // Trim Video can keep AAC without a browser AAC encoder. Conversion handles
    // all tracks, so a mixed-codec file still needs the compatibility check.
    const tracks = trim && kind === "mp4" && !audio && sourceAudio?.codec === "aac"
      ? await input.getAudioTracks() : [];
    const aacTrim = trim && tracks.length && tracks.every(track => track.codec === "aac")
      ? await planAacTrim(tracks, trim, !!o.allowOpus) : null;
    if (trim) {
      // Always re-encode video to remove hidden frames before the cut. Never
      // expand audio to a packet that contains sound outside the selected range.
      if (sourceVideo && !video?.discard) video = { ...video, forceTranscode: true };
      if (sourceAudio && !audio?.discard && !aacTrim) audio = { ...audio, forceTranscode: true };
    }
    const videoChange = video && (video.forceTranscode || video.process || video.width || video.height || video.crop || video.rotate || video.flip);
    // MP4 conversion must not silently remux WebM's VP9 video into an Apple-incompatible file.
    if (!video?.discard && sourceVideo && (kind === "mp4" || kind === "webm") && (videoChange || kind === "webm" || sourceVideo.codec !== "avc")) {
      const { video: codec } = await pickCodecs(kind, video?.processedWidth ?? video?.width ?? s.width, video?.processedHeight ?? video?.height ?? s.height);
      if (!codec) throw new VideoError(`This browser can't encode ${kind === "mp4" ? "H.264 for MP4" : "WebM"} video at that size. Try the other file type or a smaller size.`);
      video = { ...video, codec };
    }
    const audioChange = audio && (audio.forceTranscode || audio.bitrate || audio.quality || audio.numberOfChannels || audio.sampleRate || audio.process);
    if (kind === "mp4" && !audio?.discard && sourceAudio && (sourceAudio.codec !== "aac" || audioChange)) {
      const plan = await mp4Sound(sourceAudio);
      if (!plan) throw new VideoError("This browser can't encode sound for MP4. Try WebM or remove the sound first.");
      if (plan.codec === "opus" && !o.allowOpus) throw new OpusConsentRequired();
      audio = { ...audio, codec: plan.codec, ...(plan.sampleRate !== sourceAudio.sampleRate ? { sampleRate: plan.sampleRate } : {}) };
      if (plan.codec === "opus") compatibilityNote = "This browser can't encode AAC for this file. The sound is Opus and some Apple apps can't play it.";
      else if (plan.sampleRate !== sourceAudio.sampleRate) compatibilityNote = "Audio resampled to " + plan.sampleRate + " Hz.";
    }
    const conversion = await Conversion.init({
      input, output, video, audio: aacTrim?.audio ?? audio, trim, composable: !!aacTrim?.write,
      copy: aacTrim ? { boundaryPolicy: "shrink" } : undefined,
    });
    if (!conversion.isValid) {
      const why = conversion.discardedTracks.map((d) => d.reason).join(", ");
      throw new VideoError(`This file can't be converted that way in this browser${why ? ` (${why.replace(/_/g, " ")})` : ""}. Try the other file type.`);
    }
    const lostAudio = conversion.discardedTracks.some((d) => d.track.isAudioTrack() && d.reason !== "discarded_by_user");
    conversion.onProgress = (f) => onProgress(f);
    const abort = () => void conversion.cancel();
    signal.addEventListener("abort", abort);
    try {
      if (aacTrim?.write) await aacTrim.write(conversion, signal);
      else await conversion.execute();
    } finally { signal.removeEventListener("abort", abort); }
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const buf = (output.target as BufferTarget).buffer;
    if (!buf) throw new VideoError("Nothing was written.");
    const blob = new Blob([buf], { type: MIME[kind] });
    const saved = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    let codecs = "";
    try {
      const savedVideo = await saved.getPrimaryVideoTrack(), savedAudio = await saved.getPrimaryAudioTrack();
      if (sourceVideo && !video?.discard && !savedVideo?.codec) throw new VideoError("No video was saved. Try a different range or file type.");
      if (kind === "mp4" && sourceVideo && !video?.discard && savedVideo?.codec !== "avc") throw new VideoError("The saved MP4 could not be verified as H.264. Nothing was kept.");
      if (aacTrim) {
        compatibilityNote = await aacTrim.verify(await saved.getAudioTracks());
      } else if (sourceAudio && !audio?.discard && (kind === "mp4" || !lostAudio) && !savedAudio?.codec) {
        throw new VideoError("The saved sound track could not be verified. Nothing was kept.");
      }
      codecs = [savedVideo ? `Video: ${savedVideo.codec === "avc" ? "H.264" : savedVideo.codec?.toUpperCase() ?? "unknown"}` : "", savedAudio ? `Audio: ${savedAudio.codec?.toUpperCase() ?? "unknown"}` : "No audio track"].filter(Boolean).join(" · ");
      if (kind === "mp4" && savedAudio?.codec === "opus" && !o.allowOpus) throw new OpusConsentRequired();
      if (kind === "mp4" && savedAudio?.codec === "opus" && !compatibilityNote) compatibilityNote = "The saved sound is Opus; some Apple apps can't play it. AAC is not available for this export.";
    } finally { saved.dispose(); }
    return { blob, note: [codecs, compatibilityNote, lostAudio ? "The sound couldn't be kept in this file type in this browser, so it was left out." : ""].filter(Boolean).join(" ") };
  } catch (e) {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    throw e;
  } finally {
    input.dispose();
  }
}

export function canvasBlob(c: HTMLCanvasElement | OffscreenCanvas, type: string, quality?: number): Promise<Blob> {
  if (c instanceof OffscreenCanvas) return c.convertToBlob({ type, quality });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new VideoError("The picture couldn't be saved."))), type, quality));
}
function pixels(c: HTMLCanvasElement | OffscreenCanvas): Uint8ClampedArray {
  const ctx = c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  return ctx.getImageData(0, 0, c.width, c.height).data;
}

/** Keep invalid values visible while editing. Studio controls use a separate clamping field. */
function CutField({ label, value, set, step = 0.01, min = 0, max, unit }: {
  label: string; value: number; set: (value: number) => void; step?: number; min?: number; max: number; unit: "px" | "s";
}) {
  return <Labeled label={`${label} (${unit})`}>{id => (
    <input id={id} type="number" inputMode={unit === "px" ? "numeric" : "decimal"} className={selectClass}
      min={min} max={max} step={step} value={Number.isFinite(value) ? value : ""} onChange={e => set(e.target.valueAsNumber)} />
  )}</Labeled>;
}

export default function QuickVideoTool({ mode: fixed, to }: { mode?: QuickMode; to?: Container }) {
  const [mode, setMode] = useState<QuickMode>(() => {
    const task = typeof location === "undefined" ? "" : new URLSearchParams(location.search).get("task") ?? "";
    return fixed ?? (Object.hasOwn(QUICK_MODES, task) ? task as QuickMode : "trim");
  });
  const [files, setFiles] = useState<MediaSource[]>([]);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [askOpus, setAskOpus] = useState(false);
  const [note, setNote] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const compressionFile = useMemo(() => results[0]?.original ? new File([results[0].blob], results[0].name, { type: results[0].blob.type }) : null, [results]);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (results.length && !compressionFile) focusResult(resultHeading.current); }, [results, compressionFile]);
  const abort = useRef<AbortController | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const live = useRef(files);
  live.current = files;

  // Options
  const [container, setContainer] = useState<Container>(to ?? "mp4");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [cuts, setCuts] = useState("");
  const [every, setEvery] = useState(10);
  const [quality, setQuality] = useState<"medium" | "small" | "smallest">("medium");
  const [maxHeight, setMaxHeight] = useState(0);
  const [crop, setCrop] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [height, setHeight] = useState(720);
  const [rotate, setRotate] = useState<Rotation>(90);
  const [flip, setFlip] = useState(false);
  const [audioFormat, setAudioFormat] = useState<"wav" | "mp3" | "opus">("wav");
  const [interval, setIntervalSec] = useState(1);
  const [frameType, setFrameType] = useState<"png" | "jpg">("png");
  const [gifFps, setGifFps] = useState(10);
  const [gifWidth, setGifWidth] = useState(320);
  const [aspect, setAspect] = useState<Aspect>("16:9");
  const [resolution, setResolution] = useState<Resolution>(720);

  const s = files[0];
  const multi = mode === "merge";
  const needsRange = mode === "trim" || mode === "audio" || mode === "frames" || mode === "gif";
  const duration = s ? +s.duration.toFixed(2) : 0;
  const problem = !s ? "" : needsRange ? rangeError(start, end, duration)
    : mode === "crop" ? cropError(crop, s.width, s.height) : "";
  useEffect(() => () => { for (const f of live.current) closeSource(f); }, []);
  useEffect(() => () => { for (const r of results) URL.revokeObjectURL(r.url); }, [results]);
  useEffect(() => { if (fixed) setMode(fixed); }, [fixed]);

  const reset = (src: MediaSource | undefined, action = mode) => {
    setStart(0);
    setEnd(src ? +src.duration.toFixed(2) : 0);
    if (src) {
      setMaxHeight(0);
      setCrop({ left: 0, top: 0, width: src.width - src.width % 2, height: src.height - src.height % 2 });
      setHeight(src.height > 720 ? 720 : src.height >= 480 ? 480 : src.height);
      setContainer(to ?? (/\.webm$/i.test(src.name) && action !== "convert" ? "webm" : "mp4"));
      setCuts(src.duration > 2 ? String(+(src.duration / 2).toFixed(1)) : "");
    }
  };

  const choose = async (picked: File[]) => {
    setError(""); setNote(""); setResults([]); setAskOpus(false);
    const list = multi ? picked.slice(0, 50) : picked.slice(0, 1);
    const opened: MediaSource[] = [], errors: string[] = [];
    for (const [i, f] of list.entries()) {
      setBusy(`Opening ${f.name}${list.length > 1 ? ` (${i + 1} of ${list.length})` : ""}…`);
      try {
        const src = await openSource(newId("s"), f, multi);
        if (src.kind === "audio") { closeSource(src); throw new VideoError(`${f.name} has no video. For audio files, use the Audio Converter.`); }
        if (src.kind === "image" && !multi) { closeSource(src); throw new VideoError(`${f.name} is a picture, not a video.`); }
        opened.push(src);
      } catch (e) { errors.push(errText(e)); }
    }
    setBusy("");
    setError(errors.join(" "));
    if (multi) setFiles((cur) => [...cur, ...opened].slice(0, 50));
    else if (opened[0]) { for (const f of files) closeSource(f); setFiles([opened[0]]); reset(opened[0]); }
  };

  const now = () => +(videoRef.current?.currentTime ?? 0).toFixed(2);
  const cutList = () => [...new Set(cuts.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0.1 && s && n < s.duration - 0.1))].sort((a, b) => a - b);

  const run = async (allowOpus = false) => {
    if (!files.length || problem) return;
    const operation = beginToolOperation();
    setError(""); setNote(""); setResults([]); setAskOpus(false);
    const ctrl = (abort.current = new AbortController());
    setProgress(0);
    const out: Result[] = [];
    const add = (blob: Blob, name: string) => out.push({ name, blob, url: URL.createObjectURL(blob), ...(mode === "compress" && s ? { original: s.file, quality: `Re-encoded at ${quality} quality${maxHeight ? `; at most ${maxHeight} pixels high` : "; original dimensions"}. Re-encoding can lose detail.` } : {}) });
    const stem = s ? baseName(s.name) : "video";
    let msg = "";
    try {
      const vid = (o: Parameters<typeof convert>[2], suffix: string, kind: OutKind = container) =>
        convert(s!, kind, { ...o, allowOpus }, (f) => setProgress(f), ctrl.signal).then((r) => { add(r.blob, `${stem}-${suffix}.${kind}`); if (r.note) msg = r.note; return r; });
      switch (mode) {
        case "trim":
          setBusy("Trimming…");
          await vid({ trim: { start, end } }, "trimmed");
          break;
        case "split": {
          const points = cutList();
          if (!points.length) throw new VideoError("Add at least one cut time inside the video.");
          const edges = [0, ...points, s!.duration];
          for (let i = 0; i < edges.length - 1; i++) {
            setBusy(`Saving part ${i + 1} of ${edges.length - 1}…`);
            // Split needs continuous sound across adjacent parts, including cut frames.
            const r = await convert(s!, container, { allowOpus, audio: { forceTranscode: true }, trim: { start: edges[i]!, end: edges[i + 1]! } }, (f) => setProgress((i + f) / (edges.length - 1)), ctrl.signal);
            add(r.blob, `${stem}-part${i + 1}.${container}`);
            if (r.note) msg = r.note;
          }
          break;
        }
        case "merge": {
          if (files.length < 2) throw new VideoError("Choose at least two files to join.");
          let p = emptyProject(aspect);
          const track = p.tracks[0]!;
          for (const f of files) {
            const t = p.tracks.find((x) => x.id === track.id)!;
            p = addClip(p, track.id, { ...newClip(f.kind === "image" ? "image" : "video", f.id, trackEnd(t), f.kind === "image" ? 3 : f.duration), fit: "contain" });
          }
          const r = await exportVideo(p, new Map(files.map((f) => [f.id, f])), { container, resolution, quality: "high", allowOpus }, (f, stage) => { setProgress(f); setBusy(stage); }, ctrl.signal);
          add(r.blob, `joined-${r.width}x${r.height}.${container}`);
          if (r.audioCodec === "Opus" && container === "mp4") msg = "This browser can't encode AAC, so the sound is Opus (plays in Chrome, Edge, Firefox and VLC; some Apple apps can't play it).";
          break;
        }
        case "compress": {
          setBusy("Compressing… this re-encodes every frame and can take a while.");
          const q = { medium: QUALITY_MEDIUM, small: QUALITY_LOW, smallest: QUALITY_VERY_LOW }[quality];
          const scale = maxHeight && s!.height > maxHeight ? maxHeight / s!.height : 1;
          const r = await vid({ video: { forceTranscode: true, bitrate: q, ...(scale < 1 ? { width: even(s!.width * scale), height: even(s!.height * scale), fit: "fill" as const } : {}) }, audio: { bitrate: q } }, "smaller");
          const saved = 1 - r.blob.size / s!.file.size;
          msg = [msg, saved > 0 ? `${mb(s!.file.size)} → ${mb(r.blob.size)} (${(saved * 100).toFixed(1)}% smaller).` : `The result (${mb(r.blob.size)}) isn't smaller than the original (${mb(s!.file.size)}). Keep the original, or try "Smallest" with a lower size.`].filter(Boolean).join(" ");
          break;
        }
        case "crop": {
          const c = crop;
          setBusy("Cropping…");
          // WebKit can ignore the source rectangle of drawImage(VideoFrame, …)
          // and squeeze the full picture into the crop. Draw at full size on
          // a translated canvas so its bounds clip the unwanted edges instead.
          const canvas = document.createElement("canvas");
          canvas.width = c.width;
          canvas.height = c.height;
          const ctx = canvas.getContext("2d", { alpha: false });
          if (!ctx) throw new VideoError("Your browser could not create the crop area.");
          ctx.translate(-c.left, -c.top);
          await vid({ video: {
            processedWidth: c.width, processedHeight: c.height,
            process(sample) {
              ctx.drawImage(sample.toCanvasImageSource(), 0, 0, sample.displayWidth, sample.displayHeight);
              return canvas;
            },
          } }, "cropped");
          break;
        }
        case "resize": {
          const w = even((s!.width * height) / s!.height);
          setBusy(`Resizing to ${w}×${even(height)}…`);
          await vid({ video: { width: w, height: even(height), fit: "fill" } }, `${even(height)}p`);
          break;
        }
        case "rotate":
          if (!rotate && !flip) throw new VideoError("Choose a rotation or tick Mirror.");
          setBusy("Rotating…");
          await vid({ video: { rotate, flip, allowRotationMetadata: false } }, "rotated");
          break;
        case "mute":
          setBusy("Removing the sound…");
          await vid({ audio: { discard: true } }, "muted");
          break;
        case "convert":
          setBusy(`Converting to ${container.toUpperCase()}…`);
          await vid({}, "converted");
          break;
        case "audio": {
          if (!s!.hasAudio) throw new VideoError("This video has no sound track that this browser can read.");
          setBusy("Extracting the audio…");
          // MP3 is made from the exact decoded sound, so cut points stay the same in every format.
          const r = await convert(s!, audioFormat === "opus" ? "opus" : "wav", { video: { discard: true }, audio: audioFormat === "opus" ? { codec: "opus", bitrate: 128000 } : { codec: "pcm-s16" }, trim: start > 0 || end < s!.duration - 0.01 ? { start, end } : undefined }, (f) => setProgress(audioFormat === "mp3" ? f / 2 : f), ctrl.signal);
          const sound = audioFormat === "mp3" ? await exportAudio(await decodeFile(r.blob), "mp3", (f) => setProgress(0.5 + f / 2)) : r.blob;
          if (ctrl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
          add(sound, `${stem}.${audioFormat}`);
          break;
        }
        case "frames": {
          if (!s!.video) throw new VideoError("This file has no video.");
          const times: number[] = [];
          for (let t = start; t < end - 0.001 && times.length < MAX_FRAMES; t += Math.max(0.04, interval)) times.push(t);
          if (!times.length) times.push(start);
          const k = Math.min(1, 1920 / Math.max(s!.width, s!.height));
          const sink = new CanvasSink(s!.video, { width: even(s!.width * k), height: even(s!.height * k), fit: "fill", poolSize: 1 });
          const first = await s!.video.getFirstTimestamp();
          const pics: Result[] = [];
          let i = 0;
          for await (const wc of sink.canvasesAtTimestamps(times.map((t) => t + first))) {
            if (ctrl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
            if (wc) {
              const blob = await canvasBlob(wc.canvas, frameType === "png" ? "image/png" : "image/jpeg", 0.92);
              pics.push({ name: `${stem}-${formatTime(times[i]!).replace(/[:.]/g, "-")}.${frameType}`, blob, url: "" });
            }
            i++;
            setProgress(i / times.length); setBusy(`Saving frame ${i} of ${times.length}…`);
          }
          if (!pics.length) throw new VideoError("No frames could be read from this video.");
          if (pics.length === 1) add(pics[0]!.blob, pics[0]!.name);
          else add(await makeZip(pics), `${stem}-frames.zip`);
          if (times.length === MAX_FRAMES) msg = `Stopped at ${MAX_FRAMES} pictures. Use a longer interval or a shorter range for the rest.`;
          break;
        }
        case "gif": {
          if (!s!.video) throw new VideoError("This file has no video.");
          const len = Math.min(MAX_GIF_SECONDS, end - start);
          if (!(len >= 0.2)) throw new VideoError("Choose at least 0.2 s of video.");
          const w = Math.min(gifWidth, even(s!.width)), h = even((w * s!.height) / s!.width);
          const n = Math.max(1, Math.round(len * gifFps));
          const times = Array.from({ length: n }, (_, i) => start + i / gifFps);
          const sink = new CanvasSink(s!.video, { width: w, height: h, fit: "fill", poolSize: 1 });
          const first = await s!.video.getFirstTimestamp();
          setBusy("Choosing colours…");
          const samples: Uint8ClampedArray[] = [];
          const sampleAt = times.filter((_, i) => i % Math.max(1, Math.floor(n / 8)) === 0);
          for await (const wc of sink.canvasesAtTimestamps(sampleAt.map((t) => t + first))) if (wc) samples.push(pixels(wc.canvas));
          const pal = buildPalette(samples);
          const cache = new Map<number, number>();
          const frames: { indices: Uint8Array; delayCs: number }[] = [];
          let i = 0, last: Uint8Array | null = null;
          for await (const wc of sink.canvasesAtTimestamps(times.map((t) => t + first))) {
            if (ctrl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
            const idx: Uint8Array | null = wc ? mapToPalette(pixels(wc.canvas), pal, cache) : last;
            if (idx) frames.push({ indices: idx, delayCs: Math.round(100 / gifFps) });
            last = idx;
            i++;
            if (i % 3 === 0) { setProgress((i / n) * 0.9); setBusy(`Frame ${i} of ${n}…`); }
          }
          if (!frames.length) throw new VideoError("No frames could be read from this video.");
          setBusy("Writing the GIF…");
          add(new Blob([encodeIndexedGif(w, h, frames, pal) as BlobPart], { type: "image/gif" }), `${stem}.gif`);
          if (end - start > MAX_GIF_SECONDS) msg = `GIFs are limited to ${MAX_GIF_SECONDS} seconds, so only the first ${MAX_GIF_SECONDS} s of your range were used.`;
          break;
        }
      }
      setResults(out);
      setNote(msg);
      if (!ctrl.signal.aborted) {
        if (out.length && out.every(result => result.blob.size > 0)) operation.success();
        else operation.failure();
      }
    } catch (e) {
      for (const r of out) URL.revokeObjectURL(r.url);
      if (e instanceof OpusConsentRequired) setAskOpus(true);
      else {
        // A cancelled task or a request for codec consent is not a failed export.
        if (!ctrl.signal.aborted) operation.failure();
        setError(errText(e));
      }
    }
    setProgress(null); setBusy(""); abort.current = null;
  };

  const running = progress !== null;
  const info = QUICK_MODES[mode];
  const total = results.reduce((n, r) => n + r.blob.size, 0);
  const containerChoice = !["audio", "frames", "gif"].includes(mode) && !(mode === "convert" && to);
  const setPreset = (r: number) => {
    if (!s) return;
    let w = s.width, h = Math.round(w / r);
    if (h > s.height) { h = s.height; w = Math.round(h * r); }
    w -= w % 2; h -= h % 2;
    setCrop({ left: Math.round((s.width - w) / 2), top: Math.round((s.height - h) / 2), width: w, height: h });
  };

  return (
    <div className="space-y-4">
      {!fixed && (
        <Labeled label="What do you want to do?">{(id) => (
          <select id={id} value={mode} disabled={running || !!busy} onChange={(e) => {
            const m = e.target.value as QuickMode;
            setMode(m);
            setAskOpus(false);
            setResults([]);
            setNote("");
            setError("");
            if (mode === "merge" && m !== "merge") {
              const video = files.find(f => f.kind === "video");
              files.filter(f => f !== video).forEach(closeSource);
              setFiles(video ? [video] : []);
              reset(video, m);
            }
          }} className={`${selectClass} max-w-sm`}>
            {Object.entries(QUICK_MODES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        )}</Labeled>
      )}
      <p className="text-sm text-muted-foreground">{info.help}</p>

      {mode === "convert" && container === "mp4" && <Mp4SoundNotice source={s} />}
      <FilePicker accept={multi ? MERGE_ACCEPT : VIDEO_ONLY} multiple={multi} label={multi ? "Add videos or pictures" : files.length ? "Choose a different video" : "Choose a video"}
        hint="MP4, MOV, WebM or MKV. Processed on this device; nothing is uploaded." onFiles={(f) => void choose(f)} disabled={running || !!busy} />

      <div aria-live="polite" className="min-h-5 text-sm">
        {busy && <p className="text-muted-foreground">{busy}</p>}
        {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
      </div>

      {multi && files.length > 0 && (
        <ol className="space-y-2" aria-label="Files to join, in order">
          {files.map((f, i) => (
            <li key={f.id} className="flex items-center gap-3 rounded-lg border bg-card p-2 text-sm">
              {f.thumb ? <img src={f.thumb} alt="" className="h-10 w-16 rounded object-cover" /> : <span className="h-10 w-16 rounded bg-muted" />}
              <span className="min-w-0 flex-1 truncate"><span className="font-medium">{i + 1}. {f.name}</span> <span className="text-muted-foreground">{f.kind === "image" ? "picture, 3 s" : formatTime(f.duration)}</span></span>
              <Button variant="ghost" disabled={i === 0 || running} onClick={() => setFiles((l) => { const c = [...l]; [c[i - 1], c[i]] = [c[i]!, c[i - 1]!]; return c; })} aria-label={`Move ${f.name} up`}>↑</Button>
              <Button variant="ghost" disabled={i === files.length - 1 || running} onClick={() => setFiles((l) => { const c = [...l]; [c[i + 1], c[i]] = [c[i]!, c[i + 1]!]; return c; })} aria-label={`Move ${f.name} down`}>↓</Button>
              <Button variant="ghost" disabled={running} onClick={() => { closeSource(f); setFiles((l) => l.filter((x) => x.id !== f.id)); }} aria-label={`Remove ${f.name}`}>✕</Button>
            </li>
          ))}
        </ol>
      )}

      {!multi && s && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <MediaPreview kind="video" videoRef={videoRef} src={s.url} label={`Preview of ${s.name}`} className="h-full w-full"
              frameStyle={{ aspectRatio: `${s.width} / ${s.height}`, width: `min(100%, calc(60vh * ${s.width / s.height}))` }}>
              {mode === "crop" && !problem && (
                <div aria-hidden className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
                  style={{ left: `${(crop.left / s.width) * 100}%`, top: `${(crop.top / s.height) * 100}%`, width: `${(crop.width / s.width) * 100}%`, height: `${(crop.height / s.height) * 100}%` }} />
              )}
            </MediaPreview>
            <p className="mt-1 text-center text-xs text-muted-foreground">{s.name} · {s.width}×{s.height} · {formatTime(s.duration)} · {mb(s.file.size)}{s.hasAudio ? "" : " · no sound"}</p>
          </div>

          <fieldset disabled={running} className="min-w-0 space-y-3" onChange={() => { setResults([]); setNote(""); setError(""); setAskOpus(false); }}>
            <legend className="sr-only">Video settings</legend>
            {needsRange && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><CutField label="Start" unit="s" value={start} max={duration} set={setStart} /><Button variant="ghost" onClick={() => setStart(now())}>Use current time</Button></div>
                <div className="space-y-1"><CutField label="End" unit="s" value={end} max={duration} set={setEnd} /><Button variant="ghost" onClick={() => setEnd(now())}>Use current time</Button></div>
                <p className="col-span-2 text-xs text-muted-foreground">Play or drag the video to a moment, then press "Use current time".{!problem && ` Length: ${formatTime(end - start)}.`}</p>
              </div>
            )}
            {mode === "split" && (
              <div className="space-y-2">
                <Labeled label="Cut at (seconds, separated by commas)">{(id) => <input id={id} value={cuts} onChange={(e) => setCuts(e.target.value)} className={selectClass} inputMode="decimal" />}</Labeled>
                <div className="flex flex-wrap items-end gap-2">
                  <Button onClick={() => setCuts((c) => [c, now()].filter(Boolean).join(", "))}>Add current time</Button>
                  <NumberField label="Every" suffix="s" value={every} min={1} max={3600} step={1} onCommit={setEvery} className="w-20" />
                  <Button onClick={() => { const pts: number[] = []; for (let t = every; t < s.duration - 0.1 && pts.length < 99; t += every) pts.push(+t.toFixed(2)); setCuts(pts.join(", ")); }}>Fill in</Button>
                </div>
                <p className="text-xs text-muted-foreground">This makes {cutList().length + 1} part{cutList().length ? "s" : ""}.</p>
              </div>
            )}
            {mode === "compress" && (
              <div className="grid grid-cols-2 gap-2">
                <Labeled label="Quality">{(id) => <select id={id} value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)} className={selectClass}><option value="medium">Good</option><option value="small">Smaller</option><option value="smallest">Smallest</option></select>}</Labeled>
                <Labeled label="Size">{(id) => (
                  <select id={id} value={maxHeight} onChange={(e) => setMaxHeight(Number(e.target.value))} className={selectClass}>
                    <option value={0}>Keep {s.width}×{s.height}</option>
                    {[1080, 720, 480, 360].filter((x) => x < s.height).map((x) => <option key={x} value={x}>{x}p</option>)}
                  </select>
                )}</Labeled>
              </div>
            )}
            {mode === "crop" && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {([["Square", 1], ["Vertical 9:16", 9 / 16], ["Wide 16:9", 16 / 9], ["Portrait 4:5", 4 / 5]] as const).map(([l, r]) => <Button key={l} onClick={() => setPreset(r)}>{l}</Button>)}
                  <Button variant="ghost" onClick={() => setCrop({ left: 0, top: 0, width: s.width - s.width % 2, height: s.height - s.height % 2 })}>Reset</Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <CutField label="Left" unit="px" value={crop.left} max={s.width - 16} step={1} set={left => setCrop(c => ({ ...c, left }))} />
                  <CutField label="Top" unit="px" value={crop.top} max={s.height - 16} step={1} set={top => setCrop(c => ({ ...c, top }))} />
                  <CutField label="Width" unit="px" value={crop.width} min={16} max={s.width} step={2} set={width => setCrop(c => ({ ...c, width }))} />
                  <CutField label="Height" unit="px" value={crop.height} min={16} max={s.height} step={2} set={height => setCrop(c => ({ ...c, height }))} />
                </div>
                <p className="text-xs text-muted-foreground">The bright box shows what is kept. Use even dimensions of 16 px or more.</p>
              </div>
            )}
            {mode === "resize" && (
              <Labeled label="New size">{(id) => (
                <select id={id} value={height} onChange={(e) => setHeight(Number(e.target.value))} className={selectClass}>
                  {[...new Set([2160, 1440, 1080, 720, 480, 360, 240, s.height])].filter((x) => x <= 2160 && (x * s.width) / s.height <= 3840).sort((a, b) => b - a).map((x) => (
                    <option key={x} value={x}>{even((s.width * x) / s.height)}×{even(x)}{x === s.height ? " (same)" : x > s.height ? " (larger: no extra detail)" : ""}</option>
                  ))}
                </select>
              )}</Labeled>
            )}
            {mode === "rotate" && (
              <div className="space-y-2">
                <Labeled label="Rotate">{(id) => <select id={id} value={rotate} onChange={(e) => setRotate(Number(e.target.value) as Rotation)} className={selectClass}><option value={90}>90° clockwise</option><option value={180}>180° (upside down)</option><option value={270}>90° anticlockwise</option><option value={0}>Don't rotate</option></select>}</Labeled>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} /> Mirror (flip left to right)</label>
              </div>
            )}
            {mode === "audio" && (
              <Labeled label="Audio format">{(id) => <select id={id} value={audioFormat} onChange={(e) => setAudioFormat(e.target.value as typeof audioFormat)} className={selectClass}><option value="wav">WAV (largest, plays everywhere)</option><option value="mp3">MP3, 192 kbps (small, plays everywhere)</option><option value="opus">Opus (small, modern players)</option></select>}</Labeled>
            )}
            {mode === "frames" && (
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="One picture every" suffix="s" value={interval} min={0.04} max={600} step={0.5} onCommit={setIntervalSec} className="w-full" />
                <Labeled label="Picture type">{(id) => <select id={id} value={frameType} onChange={(e) => setFrameType(e.target.value as "png" | "jpg")} className={selectClass}><option value="png">PNG</option><option value="jpg">JPG</option></select>}</Labeled>
                <p className="col-span-2 text-xs text-muted-foreground">About {problem ? "—" : Math.min(MAX_FRAMES, Math.max(1, Math.ceil((end - start) / Math.max(0.04, interval))))} pictures (at most {MAX_FRAMES}).</p>
              </div>
            )}
            {mode === "gif" && (
              <div className="grid grid-cols-2 gap-2">
                <Labeled label="Frames per second">{(id) => <select id={id} value={gifFps} onChange={(e) => setGifFps(Number(e.target.value))} className={selectClass}>{[5, 10, 15].map((f) => <option key={f} value={f}>{f}</option>)}</select>}</Labeled>
                <Labeled label="Width">{(id) => <select id={id} value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} className={selectClass}>{[240, 320, 480].map((w) => <option key={w} value={w}>{w} px</option>)}</select>}</Labeled>
                <p className="col-span-2 text-xs text-muted-foreground">Up to {MAX_GIF_SECONDS} seconds. GIFs have 256 colours and get large quickly; short clips at 320 px work best.</p>
              </div>
            )}
            {containerChoice && <SaveAs container={container} setContainer={setContainer} />}
            {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
          </fieldset>
        </div>
      )}

      {multi && files.length > 0 && (
        <div className="grid max-w-xl grid-cols-3 gap-2" onChange={() => setAskOpus(false)}>
          <Labeled label="Shape">{(id) => <select id={id} value={aspect} onChange={(e) => setAspect(e.target.value as Aspect)} className={selectClass}>{Object.entries(ASPECTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}</Labeled>
          <Labeled label="Resolution">{(id) => <select id={id} value={resolution} onChange={(e) => setResolution(Number(e.target.value) as Resolution)} className={selectClass}><option value={480}>480p</option><option value={720}>720p</option><option value={1080}>1080p</option></select>}</Labeled>
          <SaveAs container={container} setContainer={setContainer} />
          <p className="col-span-3 text-xs text-muted-foreground">Videos of a different shape get black bars. For transitions, music or text, use the Video Studio.</p>
        </div>
      )}

      {files.length > 0 && (
        <>
        {mode === "trim" && container === "mp4" && s?.audio?.codec === "aac" ? (
          <p className="max-w-2xl rounded-xl bg-accent p-3 text-sm">
            For AAC tracks, Trim Video copies complete frames inside the cut. Sound can start slightly later or end earlier.
            If only part of a frame fits, the selected sound is re-encoded. A range with no audio samples saves as silent video.
          </p>
        ) : containerChoice && mode !== "convert" && mode !== "mute" && container === "mp4" && files.some(f => f.hasAudio) && <p className="max-w-2xl rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">MP4 uses H.264 video. Sound uses AAC when supported. Otherwise you can opt into Opus, which may not play in QuickTime or some iPhone/iPad apps. The exported file reports the selected audio codec. Choose WebM or remove sound if that fallback is unsuitable.</p>}
        {askOpus && container === "mp4" && !running && !problem ? (
          <div className="space-y-2 rounded-xl border border-warning/50 p-3">
            <p role="alert" className="text-sm">{new OpusConsentRequired().message}</p>
            <Button variant="primary" disabled={!!busy || (multi && files.length < 2)} onClick={() => void run(true)}>Use Opus audio in MP4</Button>
            <Button onClick={() => setAskOpus(false)}>Cancel</Button>
          </div>
        ) : !running ? (
          <Button variant="primary" onClick={() => void run()} disabled={!!busy || !!problem || (multi && files.length < 2)}>{info.action}</Button>
        ) : (
          <div className="max-w-xl space-y-2">
            <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress ?? 0) * 100)} className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${(progress ?? 0) * 100}%` }} />
            </div>
            <Button onClick={() => abort.current?.abort()}>Cancel</Button>
          </div>
        )}
        </>
      )}

      {compressionFile && results[0]?.original && <CompressionResult original={results[0].original} processed={compressionFile} quality={[results[0].quality, note].filter(Boolean).join(" ")} onRetry={() => { setResults([]); setNote(""); }}>
        <MediaPreview kind="video" src={results[0].url} label="Result" className="max-h-72 max-w-full rounded bg-black" />
      </CompressionResult>}
      {results.length > 0 && !compressionFile && (
        <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Results">
          <h2 ref={resultHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">Results</h2>
          {note && <p className="text-sm">{note}</p>}
          {results.length === 1 && results[0]!.blob.type.startsWith("video/") && <MediaPreview kind="video" src={results[0]!.url} label="Result" className="max-h-72 max-w-full rounded bg-black" />}
          {results.length === 1 && results[0]!.blob.type === "image/gif" && <img src={results[0]!.url} alt="The animated GIF" className="max-h-72 max-w-full rounded border" />}
          {results.length === 1 && results[0]!.blob.type.startsWith("audio/") && <MediaPreview kind="audio" src={results[0]!.url} label="Result" className="max-w-full" />}
          <ul className="space-y-1 text-sm">
            {results.map((r) => (
              <li key={r.url}><OutputFile name={r.name} blob={r.blob} /></li>
            ))}
          </ul>
          {results.length > 1 && <Button variant="primary" onClick={async () => download(await makeZip(results), "video-parts.zip")}>Download all as ZIP ({mb(total)})</Button>}
        </section>
      )}
    </div>
  );
}

function SaveAs({ container, setContainer }: { container: Container; setContainer: (c: Container) => void }) {
  return (
    <Labeled label="Save as">{(id) => (
      <select id={id} value={container} onChange={(e) => setContainer(e.target.value as Container)} className={selectClass}>
        <option value="mp4">MP4 (H.264; audio support varies)</option>
        <option value="webm">WebM</option>
      </select>
    )}</Labeled>
  );
}
