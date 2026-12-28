import { expect, test } from "vitest";
import { aacCut, cropError, packetPadding, rangeError } from "../src/engine/quick";

test("rejects invalid cuts without moving either end", () => {
  for (const [start, end] of [[2, 1], [1, 1], [0, 0.05], [-1, 2], [0, 4], [1, NaN], [NaN, 2]] as const) {
    expect(rangeError(start, end, 3)).toBeTruthy();
  }
  expect(rangeError(1.1, 1.2, 3)).toBe("");
  expect(rangeError(0.5, 2, 3)).toBe("");
});

test("rejects impossible crops instead of rounding to another size", () => {
  const box = { left: 0, top: 0, width: 320, height: 240 };
  for (const invalid of [{ width: 0 }, { height: 15 }, { width: 161 }, { left: 2 }, { left: -1 }, { top: NaN }]) {
    expect(cropError({ ...box, ...invalid }, 320, 240)).toBeTruthy();
  }
  expect(cropError({ ...box, width: 160 }, 320, 240)).toBe("");
});

test("AAC packet boundaries distinguish a safe copy, partial sound and a real gap", () => {
  const a = { timestamp: 0, duration: 0.128 };
  const b = { timestamp: 0.128, duration: 0.128 };
  expect(aacCut(0, 0.128, a, a)).toBe("copy");
  expect(aacCut(0.11, 0.256, a, b)).toBe("copy");
  expect(aacCut(0.11, 0.21, a, b)).toBe("encode");
  expect(aacCut(0.01, 0.11, { ...a, duration: 0.064 }, { timestamp: 0.064, duration: 0.064 })).toBe("encode");
  expect(aacCut(0, 0.15, null, b)).toBe("encode");
  expect(aacCut(0.10, 0.30, a, null)).toBe("encode");
  expect(aacCut(0, 0.128, null, b)).toBe("gap");
  expect(aacCut(0.128, 0.40, a, null)).toBe("gap");
  expect(aacCut(0.10, 0.30, null, null)).toBe("invalid");
  expect(aacCut(0.10, 0.30, { ...a, duration: 0 }, null)).toBe("invalid");
});

test("aligns the selected PCM with whole AAC or Opus packets and removes trailing flush packets", () => {
  const rate = 48000;
  for (const [delay, size, prefix, count] of [[2112, 1024, 256, 7], [3136, 1024, 256, 8], [312, 960, 648, 6]] as const) {
    const packets = (pad: number) => Array.from({ length: 10 }, (_, i) => ({
      timestamp: (i * size - delay - pad) / rate, duration: size / rate,
    }));
    expect(packetPadding(packets(0), 0.21 - 0.11, rate)).toEqual({ prefix, count });
    expect(packetPadding(packets(prefix), 0.1, rate)).toEqual({ prefix: 0, count });
    expect(packetPadding(packets(prefix).slice(0, count - 1), 0.1, rate)).toBeNull();
  }
  expect(packetPadding([{ timestamp: 0, duration: 1e10 }], 0.1, rate)).toBeNull();
});
