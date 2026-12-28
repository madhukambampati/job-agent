import {
  ALL_FORMATS, AudioSample, BufferSource, BufferTarget, Conversion, EncodedAudioPacketSource,
  EncodedPacketSink, Input, Mp4OutputFormat, Output, type ConversionAudioOptions, type EncodedPacket, type InputAudioTrack,
} from "mediabunny";
import { VideoError } from "../engine/project";
import { packetPadding } from "../engine/quick";

type Range = { start: number; end: number };
const failedCut = () => new VideoError("The selected sound could not be aligned to the cut. Try a longer range or WebM.");

// Only used when not even one full AAC packet fits. Measure the browser's
// encoder delay on the actual selection. If needed, encode the original PCM
// again with silence BEFORE its first sample. MP4 handles negative timestamps
// as priming, so the final whole packet ends exactly on the last selected sample.
async function shortPackets(track: InputAudioTrack, trim: Range, options: ConversionAudioOptions, signal: AbortSignal) {
  const rate = options.sampleRate!;
  let prefix = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    let end = 0;
    const conversion = await Conversion.init({
      input: track.input, output, trim, tags: {}, video: { discard: true },
      audio: t => t !== track ? { discard: true } : {
        ...options, sampleFormat: "f32",
        process(sample) {
          signal.throwIfAborted();
          const first = end === 0;
          end = sample.timestamp + sample.duration;
          if (!first || !prefix) return sample;
          return [new AudioSample({
            data: new Float32Array(prefix * sample.numberOfChannels), format: "f32",
            numberOfChannels: sample.numberOfChannels, sampleRate: rate, timestamp: sample.timestamp - prefix / rate,
          }), sample];
        },
      },
    });
    if (!conversion.isValid) throw failedCut();
    await conversion.execute();
    if (!target.buffer || end <= 0) throw failedCut();
    const temp = new Input({ formats: ALL_FORMATS, source: new BufferSource(target.buffer) });
    try {
      const audio = await temp.getPrimaryAudioTrack();
      if (!audio || audio.codec !== options.codec || audio.sampleRate !== rate) throw failedCut();
      const packets: EncodedPacket[] = [];
      for await (const packet of new EncodedPacketSink(audio).packets()) packets.push(packet);
      const cut = packetPadding(packets, Math.min(end, trim.end - trim.start), rate);
      if (!cut) throw failedCut();
      if (!cut.prefix) {
        return { packets: packets.slice(0, cut.count), decoderConfig: await audio.getDecoderConfig() ?? undefined };
      }
      prefix = cut.prefix;
    } finally { temp.dispose(); }
  }
  throw failedCut();
}

// A composable conversion lets us write just the aligned packets while leaving
// any other tracks in their original order and on the normal packet-copy path.
export async function writeShortCut(video: Conversion, tracks: InputAudioTrack[], options: ConversionAudioOptions[], trim: Range, signal: AbortSignal) {
  const { input, output } = video;
  const conversions = [video];
  const pumps: (() => Promise<void>)[] = [];
  const cancel = () => { for (const c of conversions) void c.cancel(); };
  signal.addEventListener("abort", cancel);
  try {
    for (const [index, track] of tracks.entries()) {
      signal.throwIfAborted();
      const option = options[index]!;
      if (option.discard) continue;
      if (!option.forceTranscode) {
        conversions.push(await Conversion.init({
          input, output, trim, composable: true, video: { discard: true }, copy: { boundaryPolicy: "shrink" },
          audio: t => t === track ? {} : { discard: true },
        }));
        continue;
      }
      const { packets, decoderConfig } = await shortPackets(track, trim, option, signal);
      const source = new EncodedAudioPacketSource(option.codec!);
      output.addAudioTrack(source, {
        name: await track.getName() ?? undefined, languageCode: await track.getLanguageCode(), disposition: await track.getDisposition(),
      });
      pumps.push(async () => {
        for (const packet of packets) await source.add(packet, { decoderConfig });
        source.close();
      });
    }
    signal.throwIfAborted();
    await output.start();
    await Promise.all([...conversions.map(c => c.execute()), ...pumps.map(pump => pump())]);
    await output.finalize();
  } catch (error) {
    cancel();
    await output.cancel();
    throw error;
  } finally { signal.removeEventListener("abort", cancel); }
}
