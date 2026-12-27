import { expect, test } from "vitest";
import { cropError, rangeError } from "../src/engine/quick";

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
