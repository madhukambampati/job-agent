import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "create",
  formats: { input: ["mp4", "mov", "webm", "mkv"], output: ["mp4", "webm"] }, processing: "In your browser (WebCodecs)",
  browserRequirements: ["WebCodecs (recent Chrome, Edge, Firefox or Safari)"], dependencies: ["mediabunny (MPL-2.0)"],
};

const QUICK_LIMITS = [
  "Needs a browser with WebCodecs: recent Chrome, Edge, Firefox or Safari. Which codecs can be read and written depends on the browser and device.",
  "Files up to 4 GB, 3 hours and 4K. Long or large videos take time and memory; phones handle short clips best.",
  "Changes that re-encode the picture (compress, crop, resize, rotate, WebM) process every frame and can take longer than the video itself.",
];

export interface QuickPreset { id: string; name: string; mode: string; to?: "mp4" | "webm"; description: string; keywords: string[]; output?: string[]; limits?: string[] }

/** One page per common task; each is a preset of Video Quick Tools. */
export const QUICK_PRESETS: QuickPreset[] = [
  { id: "trim-video", name: "Trim Video", mode: "trim", description: "Cut the start and end off a video and keep only the part you want.", keywords: ["trim video", "cut video", "video cutter", "shorten video", "clip video"] },
  { id: "split-video", name: "Split Video", mode: "split", description: "Split a video into parts at the times you choose, or every few seconds (for example for WhatsApp status).", keywords: ["split video", "video splitter", "cut video into parts", "whatsapp status", "divide video"] },
  { id: "merge-videos", name: "Merge Videos", mode: "merge", description: "Join several videos and pictures into one video, in the order you choose.", keywords: ["merge videos", "join videos", "combine videos", "video joiner", "video merger"], limits: ["Joining re-encodes every frame; videos of a different shape get black bars."] },
  { id: "compress-video", name: "Compress Video", mode: "compress", description: "Make a video file smaller by lowering its quality and, optionally, its size. Shows how much smaller it got.", keywords: ["compress video", "reduce video size", "video compressor", "shrink video", "smaller video", "email video"] },
  { id: "crop-video", name: "Crop Video", mode: "crop", description: "Crop a video to a square, vertical (9:16), wide (16:9) or any area you choose.", keywords: ["crop video", "video cropper", "square video", "vertical video", "reels", "shorts"] },
  { id: "resize-video", name: "Resize Video", mode: "resize", description: "Change a video's resolution, for example from 4K or 1080p down to 720p, keeping its shape.", keywords: ["resize video", "change resolution", "1080p to 720p", "scale video", "video resizer"] },
  { id: "rotate-video", name: "Rotate Video", mode: "rotate", description: "Rotate a sideways or upside-down video by 90° or 180°, or mirror it.", keywords: ["rotate video", "flip video", "mirror video", "sideways video", "turn video"] },
  { id: "mute-video", name: "Mute Video", mode: "mute", description: "Remove the sound from a video without re-encoding the picture.", keywords: ["mute video", "remove audio from video", "silent video", "remove sound"] },
  { id: "mov-to-mp4", name: "MOV to MP4", mode: "convert", to: "mp4", description: "Convert iPhone and camera MOV videos to MP4. When the codecs allow it, the video is copied without quality loss.", keywords: ["mov to mp4", "iphone video", "quicktime", "convert mov"], output: ["mp4"] },
  { id: "mp4-to-webm", name: "MP4 to WebM", mode: "convert", to: "webm", description: "Convert MP4 videos to WebM (VP9 or VP8 with Opus sound) for the web.", keywords: ["mp4 to webm", "convert to webm", "vp9"], output: ["webm"] },
  { id: "webm-to-mp4", name: "WebM to MP4", mode: "convert", to: "mp4", description: "Convert WebM videos, such as screen recordings, to MP4 so they play on more devices.", keywords: ["webm to mp4", "convert webm", "screen recording to mp4"], output: ["mp4"] },
  { id: "extract-audio-from-video", name: "Extract Audio from Video", mode: "audio", description: "Save the sound of a video as WAV or Opus. MP3 isn't offered because browsers can't create MP3 files without extra software.", keywords: ["video to audio", "extract audio", "video to mp3", "video to wav", "rip audio"], output: ["wav", "opus"], limits: ["MP3 output isn't available: browsers can't encode MP3. WAV plays everywhere; Opus is small."] },
  { id: "video-to-frames", name: "Extract Frames from Video", mode: "frames", description: "Save still pictures from a video at a regular interval, as PNG or JPG in a ZIP.", keywords: ["extract frames", "video to images", "video to jpg", "video to png", "screenshot video", "thumbnail"], output: ["png", "jpg", "zip"], limits: ["At most 300 pictures per run."] },
  { id: "video-to-gif", name: "Video to GIF", mode: "gif", description: "Turn up to 15 seconds of a video into an animated GIF.", keywords: ["video to gif", "gif maker", "make gif", "mp4 to gif", "animated gif"], output: ["gif"], limits: ["Up to 15 seconds, 480 px wide. GIFs have 256 colours, so gradients can look banded."] },
];

export const tools: ToolEntry[] = [
  { ...common, id: "video-watermark-remover", name: "Video Watermark Remover", route: "/video-watermark-remover",
    description: "Replace a fixed watermark area in every video frame, preview the repair and export a new MP4 or WebM on your device.",
    keywords: ["watermark remover", "remove watermark", "video", "logo removal", "clean patch"],
    knownLimitations: ["Manual fixed-area repair; no motion tracking, automatic detection or recovery of detail hidden by a mark. Preview several moments and review the entire result.", "Up to 5 minutes, 500 MB and 4K; up to 2 million selected pixels per frame. Every frame is re-encoded, which can take longer than the clip.", "MP4 uses H.264. Where AAC cannot be encoded, sound uses Opus with a visible compatibility notice; some Apple apps cannot play that sound.", ...QUICK_LIMITS.slice(0, 1)] },

  { ...common, id: "video-studio", name: "Video Studio", route: "/video-studio",
    description: "Edit videos on a multi-track timeline in your browser: trim, split, move and layer clips, picture-in-picture, text with animations, colour cards, transitions, filters and colour correction, green screen, keyframes, speed, background music and voice-overs, captions (typed or imported SRT/VTT), Reels, Shorts and landscape formats. Export MP4 or WebM without a watermark.",
    keywords: ["video editor", "edit video", "capcut alternative", "timeline", "reels", "shorts", "youtube", "instagram", "text on video", "subtitles", "captions", "green screen", "chroma key", "picture in picture", "transitions", "filters", "background music", "voice over", "no watermark"],
    formats: { input: ["mp4", "mov", "webm", "mkv", "mp3", "m4a", "wav", "ogg", "jpg", "png", "webp"], output: ["mp4", "webm", "srt", "vtt", "json (project)"] },
    knownLimitations: [
      ...QUICK_LIMITS,
      "Exports are rendered on this device and can take longer than the video itself; 4K is offered only when the device's encoder supports it.",
      "Your media stays on this device. Project files save your edits only, so you choose the same media again when you reopen a project.",
      "Reverse playback isn't available. Automatic captions need a local speech model and aren't available yet; type captions or import SRT/VTT.",
      "Where a browser can't encode AAC, MP4 sound is saved as Opus, which some Apple apps can't play; WebM is offered as well.",
      "Up to 10 tracks and 300 clips. The preview can't play louder than 100%; louder clip volumes apply in the export.",
    ] },
  { ...common, id: "video-tools", name: "Video Quick Tools", route: "/video-tools",
    description: "One-step video jobs on your device: trim, split, merge, compress, crop, resize, rotate, mute, convert between MOV, MP4 and WebM, extract the audio, save frames as pictures and make GIFs.",
    keywords: ["video tools", "video converter", "convert video", "video cutter", "compress video", "video to gif"],
    formats: { input: ["mp4", "mov", "webm", "mkv"], output: ["mp4", "webm", "wav", "opus", "png", "jpg", "gif", "zip"] },
    knownLimitations: QUICK_LIMITS },
  ...QUICK_PRESETS.map<ToolEntry>((p) => ({
    ...common, id: p.id, name: p.name, route: `/${p.id}`, description: p.description, keywords: p.keywords,
    formats: { input: ["mp4", "mov", "webm", "mkv"], output: p.output ?? ["mp4", "webm"] },
    knownLimitations: [...(p.limits ?? []), ...QUICK_LIMITS], variantOf: "video-tools",
  })),
];
