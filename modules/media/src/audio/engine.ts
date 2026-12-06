/**
 * Audio processing for the Audio Studio, converter and recorders. Pure functions on PCM samples, so
 * every result is exact and testable without a browser. Decoding compressed files (MP3, AAC, Ogg)
 * is left to the browser; WAV is read and written here.
 */

export interface Audio {
  sampleRate: number;
  /** One Float32Array per channel, samples in -1…1. */
  channels: Float32Array[];
}

export class AudioError extends Error {}

export const MAX_SECONDS = 60 * 60 * 3; // 3 hours of audio per source
export const MAX_SAMPLE_RATE = 192_000;

export const length = (a: Audio) => a.channels[0]?.length ?? 0;
export const duration = (a: Audio) => length(a) / a.sampleRate;
export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => (g <= 0 ? -Infinity : 20 * Math.log10(g));

export function silence(sampleRate: number, channelCount: number, frames: number): Audio {
  return { sampleRate, channels: Array.from({ length: channelCount }, () => new Float32Array(Math.max(0, Math.round(frames)))) };
}

export function clone(a: Audio): Audio {
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => new Float32Array(c)) };
}

/** Highest absolute sample over all channels. */
export function peak(a: Audio): number {
  let p = 0;
  for (const c of a.channels) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]!); if (v > p) p = v; }
  return p;
}

/** Root-mean-square level over all channels. */
export function rms(a: Audio): number {
  let s = 0, n = 0;
  for (const c of a.channels) { for (let i = 0; i < c.length; i++) s += c[i]! * c[i]!; n += c.length; }
  return n ? Math.sqrt(s / n) : 0;
}

// ---------------------------------------------------------------------------------------------
// WAV

const ascii = (v: DataView, o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
const readAscii = (v: DataView, o: number, n: number) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(o + i)));

export type WavFormat = "pcm16" | "pcm24" | "float32";

/** RIFF WAVE file. Samples outside -1…1 are clipped for integer formats. */
export function encodeWav(a: Audio, format: WavFormat = "pcm16"): Uint8Array {
  const ch = a.channels.length, frames = length(a);
  const bytesPer = format === "pcm16" ? 2 : format === "pcm24" ? 3 : 4;
  const dataBytes = frames * ch * bytesPer;
  if (dataBytes > 0xffffffff - 44) throw new AudioError("This audio is too long for a WAV file (4 GB limit).");
  const buf = new ArrayBuffer(44 + dataBytes), v = new DataView(buf);
  ascii(v, 0, "RIFF"); v.setUint32(4, 36 + dataBytes, true); ascii(v, 8, "WAVE");
  ascii(v, 12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, format === "float32" ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, a.sampleRate, true); v.setUint32(28, a.sampleRate * ch * bytesPer, true); v.setUint16(32, ch * bytesPer, true); v.setUint16(34, bytesPer * 8, true);
  ascii(v, 36, "data"); v.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      const s = a.channels[c]![i]!;
      if (format === "float32") { v.setFloat32(o, s, true); o += 4; continue; }
      const x = Math.max(-1, Math.min(1, s));
      if (format === "pcm16") { v.setInt16(o, Math.round(x < 0 ? x * 32768 : x * 32767), true); o += 2; }
      else { const n = Math.round(x < 0 ? x * 8388608 : x * 8388607); v.setUint8(o, n & 0xff); v.setUint8(o + 1, (n >> 8) & 0xff); v.setUint8(o + 2, (n >> 16) & 0xff); o += 3; }
    }
  }
  return new Uint8Array(buf);
}

/** Reads PCM (8, 16, 24, 32-bit) and 32/64-bit float WAV, including WAVE_FORMAT_EXTENSIBLE. */
export function decodeWav(bytes: Uint8Array): Audio {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || readAscii(v, 0, 4) !== "RIFF" || readAscii(v, 8, 4) !== "WAVE") throw new AudioError("This is not a WAV file.");
  let o = 12, fmt: { tag: number; ch: number; rate: number; bits: number } | null = null, data: [number, number] | null = null;
  while (o + 8 <= bytes.length) {
    const id = readAscii(v, o, 4), size = v.getUint32(o + 4, true), body = o + 8;
    if (id === "fmt ") {
      let tag = v.getUint16(body, true);
      if (tag === 0xfffe && size >= 26) tag = v.getUint16(body + 24, true); // extensible: sub-format GUID starts with the tag
      fmt = { tag, ch: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
    } else if (id === "data") data = [body, Math.min(size, bytes.length - body)];
    o = body + size + (size & 1);
  }
  if (!fmt || !data) throw new AudioError("This WAV file is missing its format or audio data.");
  const { tag, ch, rate, bits } = fmt;
  if (!ch || ch > 32 || !rate || rate > MAX_SAMPLE_RATE) throw new AudioError("This WAV file has an unsupported channel count or sample rate.");
  const float = tag === 3, pcm = tag === 1;
  if (!(pcm && [8, 16, 24, 32].includes(bits)) && !(float && (bits === 32 || bits === 64))) throw new AudioError(`WAV encoding ${tag}/${bits}-bit isn't supported.`);
  const bpsmp = bits / 8, frames = Math.floor(data[1] / (bpsmp * ch));
  if (frames / rate > MAX_SECONDS) throw new AudioError("This audio is longer than 3 hours.");
  const out = silence(rate, ch, frames);
  let p = data[0];
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) {
    let s: number;
    if (float) s = bits === 32 ? v.getFloat32(p, true) : v.getFloat64(p, true);
    else if (bits === 8) s = (v.getUint8(p) - 128) / 128;
    else if (bits === 16) s = v.getInt16(p, true) / 32768;
    else if (bits === 24) { let n = v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getUint8(p + 2) << 16); if (n & 0x800000) n -= 0x1000000; s = n / 8388608; }
    else s = v.getInt32(p, true) / 2147483648;
    out.channels[c]![i] = s;
    p += bpsmp;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Channels, gain, fades

/** Mono ↔ stereo. Mono from stereo averages the channels; more channels are averaged too. */
export function toChannels(a: Audio, n: 1 | 2): Audio {
  if (a.channels.length === n) return a;
  const frames = length(a);
  if (n === 1) {
    const m = new Float32Array(frames);
    for (const c of a.channels) for (let i = 0; i < frames; i++) m[i]! += c[i]! / a.channels.length;
    return { sampleRate: a.sampleRate, channels: [m] };
  }
  if (a.channels.length === 1) return { sampleRate: a.sampleRate, channels: [new Float32Array(a.channels[0]!), new Float32Array(a.channels[0]!)] };
  return { sampleRate: a.sampleRate, channels: [new Float32Array(a.channels[0]!), new Float32Array(a.channels[1]!)] };
}

export function applyGain(a: Audio, gain: number): Audio {
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => c.map((s) => s * gain)) };
}

/** Scales so the loudest sample reaches `targetDb` (dBFS, e.g. -1). Silence is returned unchanged. */
export function normalize(a: Audio, targetDb = -1): Audio {
  const p = peak(a);
  return p === 0 ? clone(a) : applyGain(a, dbToGain(targetDb) / p);
}

export type FadeCurve = "linear" | "smooth";
const curve = (t: number, c: FadeCurve) => (c === "linear" ? t : Math.sin((t * Math.PI) / 2) ** 2);

/** Fade in over the first `inSec` and out over the last `outSec` seconds. */
export function fade(a: Audio, inSec: number, outSec: number, c: FadeCurve = "smooth"): Audio {
  const out = clone(a), n = length(a);
  const fi = Math.min(n, Math.round(inSec * a.sampleRate)), fo = Math.min(n, Math.round(outSec * a.sampleRate));
  for (const ch of out.channels) {
    for (let i = 0; i < fi; i++) ch[i]! *= curve(i / fi, c);
    for (let i = 0; i < fo; i++) ch[n - 1 - i]! *= curve(i / fo, c);
  }
  return out;
}

/** Samples [startSec, endSec). */
export function slice(a: Audio, startSec: number, endSec: number): Audio {
  const s = Math.max(0, Math.round(startSec * a.sampleRate)), e = Math.min(length(a), Math.round(endSec * a.sampleRate));
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => c.slice(s, Math.max(s, e))) };
}

/** Joins audio end to end (same sample rate; channels follow the first, mono sources are copied). */
export function concat(parts: Audio[], gapSec = 0): Audio {
  if (!parts.length) throw new AudioError("Nothing to join.");
  const rate = parts[0]!.sampleRate, ch = Math.max(...parts.map((p) => p.channels.length)) >= 2 ? 2 : 1;
  const norm = parts.map((p) => toChannels(p.sampleRate === rate ? p : resample(p, rate), ch as 1 | 2));
  const gap = Math.round(gapSec * rate);
  const total = norm.reduce((s, p) => s + length(p), 0) + gap * (norm.length - 1);
  const out = silence(rate, ch, total);
  let o = 0;
  norm.forEach((p, k) => { p.channels.forEach((c, i) => out.channels[i]!.set(c, o)); o += length(p) + (k < norm.length - 1 ? gap : 0); });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Resampling and speed

/** Windowed-sinc resampling (Lanczos, a = 8): good quality for sample-rate conversion. */
export function resample(a: Audio, rate: number): Audio {
  if (rate === a.sampleRate) return clone(a);
  if (!(rate >= 3000 && rate <= MAX_SAMPLE_RATE)) throw new AudioError("Sample rate must be between 3,000 and 192,000 Hz.");
  return { sampleRate: rate, channels: a.channels.map((c) => stretch(c, a.sampleRate / rate)) };
}

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/** Reads `src` at steps of `step` input samples per output sample. Low-pass filters when shrinking. */
function stretch(src: Float32Array, step: number): Float32Array {
  const n = Math.round(src.length / step), out = new Float32Array(n), A = 8;
  const cutoff = Math.min(1, 1 / step); // anti-aliasing when output rate is lower
  const radius = Math.ceil(A / cutoff);
  for (let i = 0; i < n; i++) {
    const x = i * step, c = Math.floor(x);
    let s = 0, w = 0;
    for (let k = c - radius + 1; k <= c + radius; k++) {
      const d = (x - k) * cutoff;
      if (Math.abs(d) >= A) continue;
      const wk = sinc(d) * sinc(d / A);
      w += wk;
      if (k >= 0 && k < src.length) s += src[k]! * wk;
    }
    out[i] = w ? s / w : 0;
  }
  return out;
}

/** Plays faster or slower like a tape: duration and pitch both change. 0.5×–2×. */
export function changeSpeed(a: Audio, factor: number): Audio {
  if (!(factor >= 0.5 && factor <= 2)) throw new AudioError("Speed must be between 0.5× and 2×.");
  if (factor === 1) return clone(a);
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => stretch(c, factor)) };
}

// ---------------------------------------------------------------------------------------------
// Filters (RBJ audio EQ cookbook biquads)

export type BiquadType = "lowshelf" | "peaking" | "highshelf" | "highpass" | "lowpass";

export function biquadCoefficients(type: BiquadType, freq: number, rate: number, gainDb = 0, q = Math.SQRT1_2) {
  const A = 10 ** (gainDb / 40), w0 = (2 * Math.PI * Math.min(freq, rate * 0.49)) / rate, cos = Math.cos(w0), sin = Math.sin(w0), alpha = sin / (2 * q);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (type) {
    case "peaking": b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A; break;
    case "lowshelf": { const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 - (A - 1) * cos + s); b1 = 2 * A * (A - 1 - (A + 1) * cos); b2 = A * (A + 1 - (A - 1) * cos - s);
      a0 = A + 1 + (A - 1) * cos + s; a1 = -2 * (A - 1 + (A + 1) * cos); a2 = A + 1 + (A - 1) * cos - s; break; }
    case "highshelf": { const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 + (A - 1) * cos + s); b1 = -2 * A * (A - 1 + (A + 1) * cos); b2 = A * (A + 1 + (A - 1) * cos - s);
      a0 = A + 1 - (A - 1) * cos + s; a1 = 2 * (A - 1 - (A + 1) * cos); a2 = A + 1 - (A - 1) * cos - s; break; }
    case "highpass": b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "lowpass": b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

export function biquad(a: Audio, type: BiquadType, freq: number, gainDb = 0, q = Math.SQRT1_2): Audio {
  const k = biquadCoefficients(type, freq, a.sampleRate, gainDb, q);
  return {
    sampleRate: a.sampleRate,
    channels: a.channels.map((c) => {
      const o = new Float32Array(c.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < c.length; i++) {
        const x = c[i]!, y = k.b0 * x + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2;
        o[i] = y; x2 = x1; x1 = x; y2 = y1; y1 = y;
      }
      return o;
    }),
  };
}

/** Magnitude response of a biquad at `freq`, in dB (for drawing the EQ curve and for tests). */
export function biquadResponseDb(type: BiquadType, f0: number, rate: number, gainDb: number, freq: number, q = Math.SQRT1_2): number {
  const k = biquadCoefficients(type, f0, rate, gainDb, q), w = (2 * Math.PI * freq) / rate;
  const re = (b0: number, b1: number, b2: number) => b0 + b1 * Math.cos(w) + b2 * Math.cos(2 * w);
  const im = (b1: number, b2: number) => -(b1 * Math.sin(w) + b2 * Math.sin(2 * w));
  const num = Math.hypot(re(k.b0, k.b1, k.b2), im(k.b1, k.b2)), den = Math.hypot(re(1, k.a1, k.a2), im(k.a1, k.a2));
  return 20 * Math.log10(num / den);
}

export interface Eq { low: number; mid: number; high: number }
export const FLAT_EQ: Eq = { low: 0, mid: 0, high: 0 };
export const EQ_BANDS = { low: 120, mid: 1000, high: 6000 } as const;

/** Three-band equaliser: low shelf 120 Hz, bell 1 kHz, high shelf 6 kHz; gains in dB (−12…+12). */
export function equalize(a: Audio, eq: Eq): Audio {
  let out = a;
  if (eq.low) out = biquad(out, "lowshelf", EQ_BANDS.low, eq.low);
  if (eq.mid) out = biquad(out, "peaking", EQ_BANDS.mid, eq.mid, 1);
  if (eq.high) out = biquad(out, "highshelf", EQ_BANDS.high, eq.high);
  return out === a ? clone(a) : out;
}

// ---------------------------------------------------------------------------------------------
// Levels over time, silence and noise

/** RMS level per window of `winSec`, in dBFS (all channels together). */
export function levels(a: Audio, winSec = 0.02): number[] {
  const w = Math.max(1, Math.round(winSec * a.sampleRate)), n = length(a), out: number[] = [];
  for (let s = 0; s < n; s += w) {
    let sum = 0, cnt = 0;
    for (const c of a.channels) for (let i = s; i < Math.min(n, s + w); i++) { sum += c[i]! * c[i]!; cnt++; }
    out.push(gainToDb(Math.sqrt(sum / cnt)));
  }
  return out;
}

/** Stretches of at least `minSec` quieter than `thresholdDb`, as [start, end] seconds. */
export function findSilences(a: Audio, thresholdDb = -45, minSec = 0.6, winSec = 0.02): [number, number][] {
  const lv = levels(a, winSec), out: [number, number][] = [];
  let start = -1;
  lv.forEach((db, i) => {
    if (db < thresholdDb) { if (start < 0) start = i; }
    else if (start >= 0) { if ((i - start) * winSec >= minSec) out.push([start * winSec, i * winSec]); start = -1; }
  });
  if (start >= 0 && (lv.length - start) * winSec >= minSec) out.push([start * winSec, Math.min(duration(a), lv.length * winSec)]);
  return out.map(([s, e]) => [s, Math.min(e, duration(a))]);
}

/** Shortens each silence to `keepSec` (half kept at each side), with short crossfades so cuts don't click. */
export function removeSilences(a: Audio, silences: [number, number][], keepSec = 0.25): Audio {
  const keep: [number, number][] = [];
  let pos = 0;
  for (const [s, e] of silences) {
    if (e - s <= keepSec) continue;
    keep.push([pos, s + keepSec / 2]);
    pos = e - keepSec / 2;
  }
  keep.push([pos, duration(a)]);
  const parts = keep.filter(([s, e]) => e > s).map(([s, e]) => fade(slice(a, s, e), 0.005, 0.005, "linear"));
  return concat(parts);
}

/**
 * Background-noise gate: lowers the level wherever it stays below `thresholdDb`, with smooth
 * attack and release. Removes hiss and hum between words; it can't separate noise from speech.
 */
export function noiseGate(a: Audio, thresholdDb = -50, reductionDb = -30, attackSec = 0.005, releaseSec = 0.12, winSec = 0.01): Audio {
  const lv = levels(a, winSec), w = Math.round(winSec * a.sampleRate), floor = dbToGain(reductionDb), n = length(a);
  const target = new Float32Array(n);
  for (let i = 0; i < n; i++) target[i] = lv[Math.floor(i / w)]! >= thresholdDb ? 1 : floor;
  const up = 1 - Math.exp(-1 / (attackSec * a.sampleRate)), down = 1 - Math.exp(-1 / (releaseSec * a.sampleRate));
  const g = new Float32Array(n);
  let cur = target[0] ?? 1;
  // Look ahead by the attack time so word onsets aren't cut.
  const ahead = Math.round(attackSec * 4 * a.sampleRate);
  for (let i = 0; i < n; i++) {
    const t = target[Math.min(n - 1, i + ahead)]! > target[i]! ? target[Math.min(n - 1, i + ahead)]! : target[i]!;
    cur += (t - cur) * (t > cur ? up : down);
    g[i] = cur;
  }
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => c.map((s, i) => s * g[i]!)) };
}

/** Clean-up chain for voice: high-pass at 80 Hz (rumble, hum) then the noise gate. */
export function reduceNoise(a: Audio, thresholdDb = -50, reductionDb = -30): Audio {
  return noiseGate(biquad(a, "highpass", 80), thresholdDb, reductionDb);
}

/** Min/max per bucket of channel 0+1 (for drawing a waveform). */
export function peaks(a: Audio, buckets: number, startSec = 0, endSec = duration(a)): { min: number; max: number }[] {
  const s = Math.max(0, Math.floor(startSec * a.sampleRate)), e = Math.min(length(a), Math.ceil(endSec * a.sampleRate));
  const per = (e - s) / buckets, out: { min: number; max: number }[] = [];
  for (let b = 0; b < buckets; b++) {
    let mn = 0, mx = 0;
    const from = Math.floor(s + b * per), to = Math.max(from + 1, Math.floor(s + (b + 1) * per));
    for (const c of a.channels) for (let i = from; i < Math.min(to, e); i++) { const v = c[i]!; if (v < mn) mn = v; if (v > mx) mx = v; }
    out.push({ min: mn, max: mx });
  }
  return out;
}

/** A test tone (for tests and the "try a sample" button). */
export function tone(freq: number, seconds: number, rate = 48000, amp = 0.5, channelCount = 1): Audio {
  const n = Math.round(seconds * rate), c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = amp * Math.sin((2 * Math.PI * freq * i) / rate);
  return { sampleRate: rate, channels: Array.from({ length: channelCount }, () => new Float32Array(c)) };
}
