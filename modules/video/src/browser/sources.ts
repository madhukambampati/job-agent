import { ALL_FORMATS, BlobSource, CanvasSink, Input, type InputAudioTrack, type InputVideoTrack } from "mediabunny";
import { VideoError } from "../engine/project";

export const MAX_FILE_BYTES = 4 * 1024 ** 3; // 4 GB
export const MAX_SOURCE_PIXELS = 3840 * 2160;
export const VIDEO_ACCEPT = "video/*,audio/*,image/*,.mp4,.m4v,.mov,.webm,.mkv,.mp3,.m4a,.wav,.ogg,.opus,.flac,.jpg,.jpeg,.png,.webp,.gif";

export interface MediaSource {
  id: string;
  name: string;
  file: File;
  kind: "video" | "audio" | "image";
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  /** Object URL of the file, for preview elements. */
  url: string;
  /** Small preview picture (object URL), if any. */
  thumb: string;
  image?: ImageBitmap;
  input?: Input;
  video?: InputVideoTrack;
  audio?: InputAudioTrack;
}

const isImage = (f: File) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name);

async function canvasUrl(c: HTMLCanvasElement | OffscreenCanvas): Promise<string> {
  const blob = c instanceof OffscreenCanvas ? await c.convertToBlob({ type: "image/jpeg", quality: 0.8 }) : await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));
  return blob ? URL.createObjectURL(blob) : "";
}

/** Opens a file, checks it can be used, and reads its basic facts. Nothing leaves the device. */
export async function openSource(id: string, file: File, allowImages = true): Promise<MediaSource> {
  if (file.size > MAX_FILE_BYTES) throw new VideoError(`${file.name} is larger than 4 GB, which is more than a browser can safely edit.`);
  if (file.size === 0) throw new VideoError(`${file.name} is empty.`);
  const url = URL.createObjectURL(file);
  try {
    if (allowImages && isImage(file)) {
      const image = await createImageBitmap(file).catch(() => { throw new VideoError(`${file.name} couldn't be read as a picture.`); });
      if (image.width * image.height > 100e6) throw new VideoError(`${file.name} is too large a picture (over 100 megapixels).`);
      return { id, name: file.name, file, kind: "image", duration: 5, width: image.width, height: image.height, hasAudio: false, url, thumb: url, image };
    }
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    let video: InputVideoTrack | null = null, audio: InputAudioTrack | null = null;
    try {
      video = await input.getPrimaryVideoTrack();
      audio = await input.getPrimaryAudioTrack();
    } catch {
      throw new VideoError(`${file.name} isn't a video or audio format this site can read. Try MP4, MOV, WebM, MKV, MP3, M4A, WAV, Ogg or FLAC.`);
    }
    if (video && !(await video.canDecode())) {
      throw new VideoError(`This browser can't decode the video in ${file.name} (${video.codec ?? "unknown codec"}). Try converting it to MP4 (H.264) first, or use another browser.`);
    }
    // Studio sound uses the native audio/WAV engine. WebCodecs audio support can differ;
    // never erase a real track merely because that separate decoder cannot handle it.
    if (!video && !audio) throw new VideoError(`${file.name} has no video or audio this browser can play.`);
    const duration = await input.computeDuration();
    if (!(duration > 0)) throw new VideoError(`${file.name} has no playable length.`);
    if (duration > 3 * 3600) throw new VideoError(`${file.name} is longer than 3 hours, which is more than this editor supports.`);
    let thumb = "";
    if (video) {
      if (video.displayWidth * video.displayHeight > MAX_SOURCE_PIXELS * 1.01) throw new VideoError(`${file.name} is larger than 4K, which this editor doesn't support.`);
      try {
        const frame = await new CanvasSink(video, { width: 160 }).getCanvas(Math.min(1, duration / 3) + (await video.getFirstTimestamp()));
        if (frame) thumb = await canvasUrl(frame.canvas);
      } catch { /* a thumbnail is optional */ }
    }
    return {
      id, name: file.name, file, kind: video ? "video" : "audio", duration, width: video?.displayWidth ?? 0, height: video?.displayHeight ?? 0,
      hasAudio: !!audio, url, thumb, input, video: video ?? undefined, audio: audio ?? undefined,
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e instanceof VideoError ? e : new VideoError(`${file.name} couldn't be opened.`);
  }
}

export function closeSource(s: MediaSource) {
  URL.revokeObjectURL(s.url);
  if (s.thumb && s.thumb !== s.url) URL.revokeObjectURL(s.thumb);
  s.image?.close();
  try { s.input?.dispose(); } catch { /* already closed */ }
}

/** Rough check before importing: warns when the device reports little memory for a large file. */
export function memoryWarning(files: File[]): string {
  const total = files.reduce((s, f) => s + f.size, 0);
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (mem && mem <= 4 && total > 1024 ** 3) return `These files total ${(total / 1024 ** 3).toFixed(1)} GB and this device reports ${mem} GB of memory. Editing may be slow; shorter clips work best.`;
  return "";
}
