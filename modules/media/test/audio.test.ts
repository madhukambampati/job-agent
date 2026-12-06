import { describe, expect, it } from "vitest";
import {
  AudioError, biquadResponseDb, changeSpeed, concat, decodeWav, duration, encodeWav, equalize, fade, findSilences, gainToDb, length, levels,
  noiseGate, normalize, peak, peaks, removeSilences, resample, rms, slice, toChannels, tone, type Audio,
} from "../src/audio/engine";
import { addClip, deleteRange, emptyProject, moveClip, newTrack, projectDuration, render, splitAt, trimClip, updateTrack, type Project } from "../src/audio/project";
import { muxOggOpus, oggCrc, readOggPages } from "../src/audio/ogg";

const close = (a: number, b: number, eps = 1e-3) => expect(Math.abs(a - b)).toBeLessThan(eps);
const join = (...parts: Audio[]) => concat(parts);

describe("WAV", () => {
  it("round-trips 16-bit, 24-bit and float samples", () => {
    const a = tone(440, 0.1, 44100, 0.8, 2);
    for (const [fmt, eps] of [["pcm16", 1 / 32767], ["pcm24", 1 / 8388607], ["float32", 1e-7]] as const) {
      const b = decodeWav(encodeWav(a, fmt));
      expect(b.sampleRate).toBe(44100);
      expect(b.channels).toHaveLength(2);
      expect(length(b)).toBe(length(a));
      let err = 0;
      for (let i = 0; i < length(a); i++) err = Math.max(err, Math.abs(a.channels[1]![i]! - b.channels[1]![i]!));
      expect(err).toBeLessThanOrEqual(eps * 1.5); // positive and negative full scale differ by one step
    }
  });

  it("writes a standard header and clips integer samples", () => {
    const bytes = encodeWav({ sampleRate: 8000, channels: [new Float32Array([2, -2, 0.5])] });
    const v = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
    expect(v.getUint32(24, true)).toBe(8000);
    expect(v.getUint16(34, true)).toBe(16);
    expect([v.getInt16(44, true), v.getInt16(46, true)]).toEqual([32767, -32768]);
  });

  it("refuses files that aren't WAV", () => {
    expect(() => decodeWav(new TextEncoder().encode("ID3 not a wav file at all"))).toThrow(AudioError);
  });
});

describe("processing", () => {
  it("normalises the peak to the target level", () => {
    const n = normalize(tone(440, 0.2, 48000, 0.1), -1);
    close(gainToDb(peak(n)), -1, 0.01);
  });

  it("fades start at silence and end at silence", () => {
    const f = fade(tone(100, 1, 1000, 1), 0.2, 0.2);
    expect(f.channels[0]![0]).toBe(0);
    expect(Math.abs(f.channels[0]![999]!)).toBeLessThan(0.01);
    // the middle is untouched
    close(f.channels[0]![500]!, tone(100, 1, 1000, 1).channels[0]![500]!);
  });

  it("converts mono and stereo", () => {
    const st: Audio = { sampleRate: 10, channels: [new Float32Array([1, 0]), new Float32Array([0, 1])] };
    expect([...toChannels(st, 1).channels[0]!]).toEqual([0.5, 0.5]);
    expect(toChannels(toChannels(st, 1), 2).channels).toHaveLength(2);
  });

  it("resamples keeping length and pitch", () => {
    const a = tone(1000, 1, 48000, 0.5);
    const b = resample(a, 44100);
    expect(length(b)).toBe(44100);
    // A 1 kHz tone at 44.1 kHz has a period of 44.1 samples: count zero crossings.
    let z = 0;
    for (let i = 1; i < length(b); i++) if ((b.channels[0]![i - 1]! < 0) !== (b.channels[0]![i]! < 0)) z++;
    expect(Math.abs(z - 2000)).toBeLessThanOrEqual(2);
    close(rms(b), rms(a), 0.01);
  });

  it("speed changes duration (and pitch) like a tape", () => {
    const b = changeSpeed(tone(500, 2, 8000), 2);
    close(duration(b), 1, 0.01);
    expect(() => changeSpeed(tone(500, 1, 8000), 3)).toThrow(AudioError);
  });

  it("EQ shelves and bell have the requested gain at their bands", () => {
    close(biquadResponseDb("lowshelf", 120, 48000, 6, 20), 6, 0.2);
    close(biquadResponseDb("highshelf", 6000, 48000, -6, 20000), -6, 0.3);
    close(biquadResponseDb("peaking", 1000, 48000, 9, 1000, 1), 9, 0.01);
    close(biquadResponseDb("peaking", 1000, 48000, 9, 100, 1), 0, 0.5);
    // Applied to signals: boosting the lows raises a 60 Hz tone but barely changes 5 kHz.
    const low = equalize(tone(60, 1, 48000, 0.1), { low: 6, mid: 0, high: 0 });
    const high = equalize(tone(5000, 1, 48000, 0.1), { low: 6, mid: 0, high: 0 });
    close(gainToDb(rms(slice(low, 0.5, 1)) / rms(slice(tone(60, 1, 48000, 0.1), 0.5, 1))), 6, 0.5);
    close(gainToDb(rms(slice(high, 0.5, 1)) / rms(slice(tone(5000, 1, 48000, 0.1), 0.5, 1))), 0, 0.3);
  });

  it("finds silences and shortens them", () => {
    const rate = 8000, quiet = { sampleRate: rate, channels: [new Float32Array(rate * 2)] };
    const a = join(tone(300, 1, rate), quiet, tone(300, 1, rate));
    const s = findSilences(a, -45, 0.6);
    expect(s).toHaveLength(1);
    close(s[0]![0], 1, 0.03);
    close(s[0]![1], 3, 0.03);
    const cut = removeSilences(a, s, 0.2);
    close(duration(cut), 2.2, 0.05);
  });

  it("the noise gate lowers quiet hiss but keeps speech-level sound", () => {
    const rate = 16000, hiss = new Float32Array(rate);
    let seed = 1;
    for (let i = 0; i < rate; i++) { seed = (seed * 16807) % 2147483647; hiss[i] = ((seed / 2147483647) * 2 - 1) * 0.001; }
    const a = join({ sampleRate: rate, channels: [hiss] }, tone(300, 1, rate, 0.3));
    const g = noiseGate(a, -50, -30);
    expect(rms(slice(g, 0.2, 0.8))).toBeLessThan(rms(slice(a, 0.2, 0.8)) * 0.1);
    close(rms(slice(g, 1.3, 1.9)), rms(slice(a, 1.3, 1.9)), 0.01);
  });

  it("levels and peaks summarise the signal", () => {
    const a = tone(100, 1, 8000, 0.5);
    expect(levels(a, 0.1)).toHaveLength(10);
    const p = peaks(a, 4);
    expect(p).toHaveLength(4);
    close(p[0]!.max, 0.5, 0.01);
    close(p[0]!.min, -0.5, 0.01);
  });
});

describe("multi-track project", () => {
  const rate = 8000;
  const one = { sampleRate: rate, channels: [new Float32Array(rate).fill(0.25)] }; // 1 s of DC at 0.25
  const sources = new Map([["a", one]]);

  it("places, moves and renders clips with equal-power centre pan", () => {
    let p: Project = emptyProject();
    const t = p.tracks[0]!.id;
    p = addClip(p, t, "a", 1);
    p = addClip(p, t, "a", 1); // appended at 1 s
    expect(projectDuration(p)).toBe(2);
    const out = render(p, sources, rate);
    expect(length(out)).toBe(2 * rate);
    close(out.channels[0]![100]!, 0.25);
    close(out.channels[1]![rate + 100]!, 0.25);
    p = moveClip(p, p.tracks[0]!.clips[1]!.id, 3);
    expect(projectDuration(p)).toBe(4);
    close(render(p, sources, rate).channels[0]![Math.round(2.5 * rate)]!, 0);
  });

  it("splits, trims and ripple-deletes without changing the source", () => {
    let p = addClip(emptyProject(), emptyProject().tracks[0]!.id, "a", 1);
    p = { ...p, tracks: [{ ...newTrack("T"), clips: [] }] };
    const tid = p.tracks[0]!.id;
    p = addClip(p, tid, "a", 1);
    const id = p.tracks[0]!.clips[0]!.id;
    p = splitAt(p, id, 0.4);
    expect(p.tracks[0]!.clips.map((c) => [c.start, c.offset, c.duration].map((x) => +x.toFixed(3)))).toEqual([[0, 0, 0.4], [0.4, 0.4, 0.6]]);
    p = trimClip(p, p.tracks[0]!.clips[1]!.id, "end", 0.9, 1);
    expect(projectDuration(p)).toBeCloseTo(0.9);
    p = deleteRange(p, 0.2, 0.5);
    expect(projectDuration(p)).toBeCloseTo(0.6);
    expect(p.tracks[0]!.clips.map((c) => +c.offset.toFixed(3))).toEqual([0, 0.5]);
  });

  it("mixes tracks, honours mute, solo, gain and pan", () => {
    let p = emptyProject();
    p = { ...p, tracks: [...p.tracks, newTrack("Two")] };
    const [t1, t2] = p.tracks.map((t) => t.id) as [string, string];
    p = addClip(addClip(p, t1, "a", 1), t2, "a", 1);
    close(render(p, sources, rate).channels[0]![10]!, 0.5);
    p = updateTrack(p, t2, { mute: true });
    close(render(p, sources, rate).channels[0]![10]!, 0.25);
    p = updateTrack(updateTrack(p, t2, { mute: false, solo: true }), t2, { pan: 1, gainDb: -6 });
    const out = render(p, sources, rate);
    close(out.channels[0]![10]!, 0, 1e-6);
    close(out.channels[1]![10]!, 0.25 * Math.SQRT2 * 10 ** (-6 / 20), 1e-3);
  });

  it("applies clip fades and resamples sources at other rates", () => {
    let p = emptyProject();
    const t = p.tracks[0]!.id;
    p = addClip(p, t, "a", 1);
    p = { ...p, tracks: p.tracks.map((tr) => ({ ...tr, clips: tr.clips.map((c) => ({ ...c, fadeIn: 0.5 })) })) };
    const out = render(p, sources, 16000);
    expect(length(out)).toBe(16000);
    expect(out.channels[0]![0]).toBe(0);
    close(out.channels[0]![12000]!, 0.25, 0.01);
  });
});

describe("Ogg Opus", () => {
  it("computes Ogg's CRC", () => {
    // Known value: CRC of "OggS" with this polynomial.
    expect(oggCrc(new TextEncoder().encode("123456789"))).toBe(0x89a1897f);
  });

  it("writes valid pages with headers and an end granule that trims padding", () => {
    const packets = Array.from({ length: 120 }, (_, i) => ({ data: new Uint8Array(100 + (i % 7)).fill(i), samples48k: 960 }));
    const file = muxOggOpus(packets, 2, 44100, 120 * 960 - 500);
    const pages = readOggPages(file);
    expect(pages.every((p) => p.crcOk)).toBe(true);
    expect(new TextDecoder().decode(pages[0]!.packets[0]!.slice(0, 8))).toBe("OpusHead");
    expect(pages[0]!.headerType).toBe(2);
    expect(new TextDecoder().decode(pages[1]!.packets[0]!.slice(0, 8))).toBe("OpusTags");
    expect(pages.at(-1)!.headerType).toBe(4);
    expect(pages.at(-1)!.granule).toBe(BigInt(312 + 120 * 960 - 500));
    expect(pages.slice(2).flatMap((p) => p.packets)).toHaveLength(120);
    expect(pages.map((p) => p.sequence)).toEqual(pages.map((_, i) => i));
  });
});
