import type { Audio } from "./engine";

export type Wave = "sine" | "square" | "triangle" | "sawtooth";
export type Noise = "white" | "pink" | "brown";
/** A tone with short fades, so it neither starts nor ends with a click. */
export function tone(wave: Wave, hz: number, seconds: number, volume: number, sampleRate = 44100): Audio {
  const d = new Float32Array(Math.round(seconds * sampleRate)), fade = Math.min(d.length / 2, sampleRate * 0.01);
  for (let i = 0; i < d.length; i++) {
    const t = (i * hz / sampleRate) % 1, v = wave === "sine" ? Math.sin(2 * Math.PI * t) : wave === "square" ? (t < 0.5 ? 1 : -1) : wave === "sawtooth" ? 2 * t - 1 : 1 - 4 * Math.abs(t - 0.5);
    d[i] = v * volume * Math.min(1, i / fade, (d.length - 1 - i) / fade);
  }
  return { sampleRate, channels: [d] };
}
/** Noise with equal loudness limits: the loudest sample equals the volume. */
export function noise(kind: Noise, seconds: number, volume: number, sampleRate = 44100, random = Math.random): Audio {
  // Generate the overlap beyond the requested duration so crossfading never shortens the file.
  const frames = Math.round(seconds * sampleRate);
  const blend = Math.min(Math.floor(frames / 4), Math.round(sampleRate * 0.05));
  const d = new Float32Array(frames + blend);
  let b0 = 0, b1 = 0, b2 = 0, brown = 0, top = 0;
  for (let i = 0; i < d.length; i++) {
    const w = random() * 2 - 1;
    if (kind === "white") d[i] = w;
    // Paul Kellet's three-pole approximation of a 3 dB an octave slope.
    else if (kind === "pink") { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = b0 + b1 + b2 + w * 0.1848; }
    else { brown = (brown + 0.02 * w) / 1.02; d[i] = brown; }
  }
  // The end blends into the start, so a loop has no seam.
  const out = d.subarray(0, frames);
  for (let i = 0; i < blend; i++) out[i] = d[i]! * Math.sqrt(i / blend) + d[frames + i]! * Math.sqrt(1 - i / blend);
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / (top || 1) * volume;
  return { sampleRate, channels: [out] };
}
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export function noteOf(hz: number) { const n = 69 + 12 * Math.log2(hz / 440), k = Math.round(n); return { name: `${NAMES[((k % 12) + 12) % 12]}${Math.floor(k / 12) - 1}`, cents: Math.round((n - k) * 100) }; }
/** Beats a minute from tap times in milliseconds; a pause of over two seconds starts again. */
export function tapTempo(taps: number[]): number | null {
  let from = 0; taps.forEach((t, i) => { if (i && t - taps[i - 1]! > 2000) from = i; });
  const run = taps.slice(from).slice(-8);
  return run.length < 2 ? null : Math.min(240, Math.max(30, Math.round(60000 * (run.length - 1) / (run.at(-1)! - run[0]!))));
}
