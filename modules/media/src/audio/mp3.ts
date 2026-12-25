import { AudioError, length, resample, type Audio } from "./engine";
// The published LAME worker, served unmodified as its own file (see THIRD_PARTY_NOTICES.txt). A
// blob worker would inherit the page's policy, which forbids WebAssembly.
import workerUrl from "mp3-encoder-worker?url&no-inline";

const RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
/** MP3 allows only these sample rates; anything else is converted to the next one up. */
export const mp3Rate = (rate: number) => RATES.find(r => r >= rate) ?? 48000;
/** Low sample rates have lower bit-rate ceilings in the MP3 standard. */
export const mp3Kbps = (kbps: number, rate: number) => Math.min(kbps, rate >= 32000 ? 320 : rate >= 16000 ? 160 : 64);

type Reply = { id: number; success: boolean; data?: { encodedData?: ArrayBuffer; flushedData?: ArrayBuffer } };

export async function encodeMp3(input: Audio, kbps = 192, onProgress?: (f: number) => void): Promise<Blob> {
  const rate = mp3Rate(input.sampleRate);
  const a = rate === input.sampleRate ? input : resample(input, rate);
  const channels = Math.min(2, a.channels.length), total = length(a);
  const worker = new Worker(workerUrl);
  const waiting = new Map<number, (r: Reply | null) => void>();
  let next = 0;
  worker.onmessage = (e: MessageEvent<Reply>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); };
  worker.onerror = () => { for (const f of waiting.values()) f(null); waiting.clear(); };
  const send = async (command: unknown, transfer: Transferable[] = []) => {
    const id = next++;
    const r = await new Promise<Reply | null>(resolve => { waiting.set(id, resolve); worker.postMessage({ id, command }, transfer); });
    if (!r?.success) throw new AudioError("This browser couldn't create the MP3. Save it as WAV instead.");
    return r.data!;
  };
  try {
    await send({ type: "init", data: { numberOfChannels: channels, sampleRate: rate, bitrate: mp3Kbps(kbps, rate) * 1000 } });
    const out: ArrayBuffer[] = [], block = rate * 10;
    for (let s = 0; s < total; s += block) {
      const n = Math.min(block, total - s), pcm = new Int16Array(n * channels);
      for (let c = 0; c < channels; c++) {
        const from = a.channels[c]!;
        for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, from[s + i]!)); pcm[c * n + i] = Math.round(v * 32767); }
      }
      const r = await send({ type: "encode", data: { audioData: pcm.buffer, numberOfFrames: n } }, [pcm.buffer]);
      if (r.encodedData?.byteLength) out.push(r.encodedData);
      onProgress?.((s + n) / total);
    }
    const end = await send({ type: "flush" });
    if (end.flushedData?.byteLength) out.push(end.flushedData);
    return new Blob(out, { type: "audio/mpeg" });
  } finally { worker.terminate(); }
}
