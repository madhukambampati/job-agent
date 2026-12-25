import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "create",
  formats: { input: [], output: [] }, processing: "In your browser", browserRequirements: ["Web Audio"], dependencies: [],
};

const LAME = "@mediabunny/mp3-encoder (MPL-2.0) with LAME (LGPL)";
const AUDIO_IN = ["wav", "mp3", "m4a", "aac", "ogg", "opus", "flac", "webm"];

export const tools: ToolEntry[] = [
  { ...common, id: "audio-studio", name: "Audio & Podcast Studio", route: "/audio-studio",
    description: "Edit podcasts, voice-overs and music on a multi-track timeline: record from your microphone, import audio, move, trim, split and duplicate clips, fades, clip and track volume, pan, mute and solo, normalize, background-noise reduction, shortening long pauses, speed, a three-band equaliser, undo and redo. Export MP3, WAV or Opus.",
    keywords: ["audio editor", "podcast editor", "audacity alternative", "voice over", "record audio", "trim audio", "cut audio", "merge audio", "multitrack", "noise reduction", "remove silence", "normalize", "fade in", "fade out", "equalizer", "mp3 editor", "wav editor"],
    formats: { input: AUDIO_IN, output: ["mp3", "wav", "opus"] },
    browserRequirements: ["Web Audio", "MediaRecorder (for recording)", "WebAssembly (for MP3 export)", "WebCodecs (for Opus export)"], dependencies: [LAME],
    knownLimitations: [
      "Your project is kept only while the page is open; export the mix before closing it.",
      "AAC (M4A) can be opened but not exported. MP3, WAV and Opus are offered.",
      "Noise reduction removes low rumble and quietens hiss between words; it can't remove noise underneath speech.",
      "Speed changes also change pitch, like a tape.",
      "Up to 8 tracks, 200 clips and 3 hours per file. Long projects use a lot of memory on phones.",
      "Transcripts and subtitles need a local speech model and are not available yet.",
    ] },
  { ...common, id: "tone-generator", name: "Tone Generator", route: "/tone-generator",
    description: "Play a steady tone from 20 to 20,000 Hz and save it as WAV.", keywords: ["frequency", "hz", "sine wave", "test tone", "tuning"], formats: { input: [], output: ["wav"] },
    knownLimitations: ["Not a hearing test. Small speakers can't play very low or very high tones.", "Start quietly: loud sound can harm hearing."] },
  { ...common, id: "noise-generator", name: "White, Pink and Brown Noise", route: "/noise-generator",
    description: "Play steady background noise for focus or rest and save it as WAV.", keywords: ["white noise", "pink noise", "brown noise", "sleep", "focus"], formats: { input: [], output: ["wav"] },
    knownLimitations: ["Not a medical treatment. Keep it quiet, above all near babies.", "Phones may stop the sound when the screen locks. Save the file and play it in your music app instead."] },
  { ...common, id: "metronome", name: "Metronome", route: "/metronome",
    description: "Keep time from 30 to 240 beats a minute, with a tap-tempo button.", keywords: ["bpm", "tempo", "beat", "music practice"], formats: { input: [], output: [] },
    knownLimitations: ["Phones may stop the sound when the screen locks."] },
  { ...common, id: "audio-converter", name: "Audio Converter", route: "/audio-converter",
    description: "Convert MP3, M4A, AAC, Ogg, Opus, FLAC and WebM audio to MP3, WAV or Opus, in batches. Change the sample rate, switch between mono and stereo, normalize the volume and trim silence at the ends.",
    keywords: ["audio converter", "mp3 to wav", "m4a to wav", "convert audio", "opus", "flac to wav", "webm to wav", "ogg to wav", "sample rate", "stereo to mono", "voice note converter", "whatsapp audio"],
    formats: { input: AUDIO_IN, output: ["mp3", "wav", "opus"] },
    browserRequirements: ["Web Audio", "WebAssembly (for MP3)", "WebCodecs (for Opus)"], dependencies: [LAME],
    knownLimitations: [
      "Which input formats open depends on your browser (for example, some browsers can't read FLAC or Opus inside M4A).",
      "Output is MP3, WAV or Opus; AAC (M4A) can't be created here.", "Converting an MP3, AAC or other compressed file to MP3 again loses a little quality. Song details such as title and cover are not copied.",
      "Up to 50 files at a time, 1 GB and 3 hours each.",
    ] },
  { ...common, id: "mp3-converter", variantOf: "audio-converter", name: "MP3 Converter", route: "/mp3-converter",
    description: "Turn WAV, M4A, Ogg, Opus, FLAC and WebM audio into MP3 files that play almost everywhere. Choose 96 to 320 kbps and convert many files at once.",
    keywords: ["mp3 converter", "convert to mp3", "wav to mp3", "m4a to mp3", "opus to mp3", "ogg to mp3", "flac to mp3", "whatsapp audio to mp3", "voice note to mp3", "make mp3"],
    formats: { input: AUDIO_IN, output: ["mp3", "wav", "opus"] },
    browserRequirements: ["Web Audio", "WebAssembly"], dependencies: [LAME],
    knownLimitations: [
      "Which input formats open depends on your browser (for example, some browsers can't read FLAC or Opus inside M4A).",
      "Song details such as title and cover are not copied.",
      "Up to 50 files at a time, 1 GB and 3 hours each.",
    ] },
  { ...common, id: "voice-recorder", name: "Voice Recorder", route: "/voice-recorder",
    description: "Record your voice with a level meter, pause and resume, and a choice of microphone. Play takes back, then download them as recorded or as normalized WAV. Recording starts only when you press the button.",
    keywords: ["voice recorder", "record voice", "audio recorder", "microphone", "voice memo", "dictaphone", "record audio online"],
    formats: { input: [], output: ["webm", "ogg", "m4a", "wav"] },
    browserRequirements: ["MediaRecorder", "Microphone permission"],
    knownLimitations: [
      "Takes are kept only while the tab is open; download the ones you want to keep.",
      "The recorded format depends on the browser (WebM or Ogg in Chrome, Edge and Firefox; M4A in Safari). WAV is always available.",
      "Recordings stop after 2 hours.",
    ] },
  { ...common, id: "screen-recorder", name: "Screen Recorder", route: "/screen-recorder",
    description: "Record a browser tab, a window or your whole screen, optionally with your camera in a corner, your microphone and the shared tab's sound. Or record from your camera only. Preview while recording and download a WebM video.",
    keywords: ["screen recorder", "record screen", "screen capture", "webcam recorder", "record tutorial", "loom alternative", "screencast", "camera recorder"],
    formats: { input: [], output: ["webm", "mp4"] },
    browserRequirements: ["MediaRecorder", "Screen sharing (getDisplayMedia)", "Camera and microphone permission as chosen"],
    knownLimitations: [
      "Most phones and tablets can't share their screen with a web page; camera recording still works there.",
      "Shared sound is only available where the browser offers it (usually when sharing a Chrome or Edge tab).",
      "Videos are WebM in most browsers (MP4 in Safari) and are kept only while the tab is open.",
      "Recordings stop after 2 hours. Long screen recordings can be large.",
    ] },
];
