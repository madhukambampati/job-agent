import { expect, it } from "vitest";
import { noise, noteOf, tapTempo, tone } from "../src/audio/tones";
it("makes tones of the right pitch and level", () => {
  const d = tone("sine", 440, 1, 0.5).channels[0]!; let up = 0;
  for (let i = 1; i < d.length; i++) if (d[i - 1]! < 0 && d[i]! >= 0) up++;
  expect(Math.abs(up - 440)).toBeLessThanOrEqual(1); expect(Math.max(...d)).toBeCloseTo(0.5, 2); expect(d[0]).toBeCloseTo(0);
});
it("noise stays inside its volume; brown is deeper than white", () => {
  const rough = (k: "white" | "pink" | "brown") => { const d = noise(k, 1, 0.3).channels[0]!; let s = 0, e = 0, top = 0; for (let i = 1; i < d.length; i++) { s += (d[i]! - d[i - 1]!) ** 2; e += d[i]! ** 2; top = Math.max(top, Math.abs(d[i]!)); } expect(top).toBeLessThanOrEqual(0.3001); return s / e; };
  const [w, p, b] = [rough("white"), rough("pink"), rough("brown")]; expect(w).toBeGreaterThan(p); expect(p).toBeGreaterThan(b);
});
it("names notes and reads taps", () => {
  expect(noteOf(440)).toEqual({ name: "A4", cents: 0 }); expect(noteOf(261.63).name).toBe("C4");
  expect(tapTempo([0, 500, 1000])).toBe(120); expect(tapTempo([0, 9000, 9600])).toBe(100); expect(tapTempo([5])).toBeNull();
});
