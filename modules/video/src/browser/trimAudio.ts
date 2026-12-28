import { EncodedPacketSink, getFirstEncodableAudioCodec, type Conversion, type ConversionAudioOptions, type InputAudioTrack } from "mediabunny";
import { VideoError } from "../engine/project";
import { aacCut } from "../engine/quick";
import { writeShortCut } from "./shortAudio";
import { OpusConsentRequired } from "./export";

// For sub-frame cuts prefer a standard rate to limit encoder padding at low
// sample rates. Other conversions probe the input rate first, as before.
export async function mp4Sound(source: InputAudioTrack, shortCut = false) {
  const { numberOfChannels, sampleRate } = source;
  const rates = shortCut ? [48000, 44100, sampleRate] : [sampleRate, 48000, 44100];
  for (const rate of new Set(rates)) {
    const aac = await getFirstEncodableAudioCodec(["aac"], { numberOfChannels, sampleRate: rate });
    if (aac) return { codec: "aac" as const, sampleRate: rate };
  }
  const rate = shortCut ? 48000 : sampleRate;
  const opus = await getFirstEncodableAudioCodec(["opus"], { numberOfChannels, sampleRate: rate });
  return opus ? { codec: "opus" as const, sampleRate: rate } : null;
}

// AAC packets are ordered by time. Only the packet at the cut and the first
// one after it are needed, even when the source is hours long.
async function aacSelection(track: InputAudioTrack, start: number, end: number) {
  const sink = new EncodedPacketSink(track);
  const meta = { metadataOnly: true };
  const at = await sink.getPacket(start, meta);
  const first = !at ? await sink.getFirstPacket(meta)
    : at.timestamp < start ? await sink.getNextPacket(at, meta) : at;
  const mode = aacCut(start, end, at, first);
  if (mode === "invalid") throw new VideoError("The AAC timing could not be read. Try a different file or WebM.");
  return mode;
}

/** Plan each track separately. Never expand the selection to include outside sound. */
export async function planAacTrim(tracks: InputAudioTrack[], trim: { start: number; end: number }, allowOpus: boolean) {
  const options: ConversionAudioOptions[] = [];
  const expected: { codec: string; sampleRate: number; channels: number }[] = [];
  const notes = new Set<string>();
  for (const track of tracks) {
    const mode = await aacSelection(track, trim.start, trim.end);
    if (mode === "gap") {
      options.push({ discard: true });
      continue;
    }
    if (mode === "copy") {
      options.push({});
      expected.push({ codec: "aac", sampleRate: track.sampleRate, channels: track.numberOfChannels });
      notes.add("Original AAC sound copied at " + track.sampleRate + " Hz.");
      continue;
    }

    // Conversion cuts decoded samples before resampling and encoding. A
    // complete source packet would include sound the user chose to remove.
    const target = await mp4Sound(track, true);
    if (!target || !await track.canDecode()) {
      throw new VideoError("No complete AAC frame fits this cut and your browser cannot re-encode it. Extend the selection to include a full frame or try another browser.");
    }
    if (target.codec === "opus" && !allowOpus) throw new OpusConsentRequired();
    options.push({ forceTranscode: true, ...target });
    expected.push({ ...target, channels: track.numberOfChannels });
    notes.add("No complete AAC frame fit this cut. Selected sound re-encoded as " +
      (target.codec === "aac" ? "AAC" : "Opus") + " at " + target.sampleRate + " Hz.");
    if (target.codec === "opus") notes.add("Some Apple apps cannot play Opus in MP4.");
  }
  if (expected.length === 0) notes.add("This selection has no audio samples. The clip is silent. Extend the selection to include sound.");
  else if (expected.length < tracks.length) notes.add("Tracks with no samples in this selection were omitted.");

  const partial = options.some(option => option.forceTranscode);
  return {
    write: partial ? (video: Conversion, signal: AbortSignal) => writeShortCut(video, tracks, options, trim, signal) : undefined,
    audio: (track: InputAudioTrack) => partial ? { discard: true } : options[track.number - 1]!,
    async verify(saved: InputAudioTrack[]) {
      if (saved.length !== expected.length || saved.some((track, index) => {
        const match = expected[index]!;
        return track.codec !== match.codec || track.sampleRate !== match.sampleRate || track.numberOfChannels !== match.channels;
      })) {
        throw new VideoError("The selected sound could not be verified. Try a longer range or WebM.");
      }
      if (partial) {
        for (const track of saved) {
          if (await track.computeDuration() > trim.end - trim.start + 1 / track.sampleRate) {
            throw new VideoError("The sound would extend past the cut. Try a longer range or WebM.");
          }
        }
      }
      return [...notes].join(" ");
    },
  };
}
