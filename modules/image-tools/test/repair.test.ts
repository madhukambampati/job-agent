import { expect, test } from "vitest";
import { areaError, pixelRect, repairRegion, validateRepair } from "../src/engine/repair";
const image = (w: number, h: number, at: (x: number, y: number) => number[]) => {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixels.set(at(x, y), (y * w + x) * 4);
  return pixels;
};
test("removes a flat opaque mark without changing the source or pixels outside it", () => {
  const w = 80, h = 60, base = image(w, h, () => [20, 160, 220, 255]), dirty = base.slice();
  const box = { x: 20, y: 20, width: 20, height: 10 };
  for (let y = 20; y < 30; y++) for (let x = 20; x < 40; x++) dirty.set([0, 0, 0, 255], (y * w + x) * 4);
  const before = dirty.slice(); expect(repairRegion(dirty, w, h, box)).toEqual(base); expect(dirty).toEqual(before);
});
test("recovers a planar colour gradient from clean edges", () => {
  const w = 50, h = 40, base = image(w, h, (x, y) => [2 * x + y, x + 2 * y, 80, 255]), dirty = base.slice();
  const box = { x: 10, y: 10, width: 20, height: 15 };
  for (let y = 10; y < 25; y++) for (let x = 10; x < 30; x++) dirty.set([255, 255, 255, 255], (y * w + x) * 4);
  const result = repairRegion(dirty, w, h, box);
  expect(result.every((v, i) => Math.abs(v - base[i]!) <= 1)).toBe(true);
});
test("repairs a corner on a plain background and keeps alpha", () => {
  for (const colour of [[240, 120, 30, 255], [0, 0, 0, 0]]) {
    const base = image(40, 30, () => colour), dirty = base.slice();
    for (let y = 20; y < 30; y++) for (let x = 30; x < 40; x++) dirty.set([255, 255, 255, 255], (y * 40 + x) * 4);
    expect(repairRegion(dirty, 40, 30, { x: 30, y: 20, width: 10, height: 10 })).toEqual(base);
  }
});
test("copies exactly the selected donor patch while keeping other pixels", () => {
  const pixels = image(40, 30, (x, y) => [x * 4, y * 4, 100, 255]);
  const result = repairRegion(pixels, 40, 30, { x: 20, y: 10, width: 10, height: 10 }, { x: 0, y: 0 });
  for (let y = 0; y < 30; y++) for (let x = 0; x < 40; x++) {
    const inside = x >= 20 && x < 30 && y >= 10 && y < 20;
    expect([...result.subarray((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)]).toEqual(inside ? [(x - 20) * 4, (y - 10) * 4, 100, 255] : [x * 4, y * 4, 100, 255]);
  }
});
test("rejects unbounded, empty, overlapping, outside and oversized areas", () => {
  expect(() => validateRepair(20, 20, { x: 0, y: 0, width: 20, height: 20 })).toThrow(/clean background/);
  expect(() => validateRepair(20, 20, { x: 5, y: 5, width: 0, height: 2 })).toThrow(/inside/);
  expect(() => validateRepair(20, 20, { x: 5, y: 5, width: 10, height: 10 }, { x: 6, y: 6 })).toThrow(/outside/);
  expect(() => validateRepair(20, 20, { x: 5, y: 5, width: 10, height: 10 }, { x: 19, y: 0 })).toThrow(/fit/);
  expect(() => validateRepair(4000, 3000, { x: 1, y: 1, width: 2000, height: 2000 })).toThrow(/2 million/);
  expect(areaError({ x: NaN, y: 1, width: 2, height: 3 })).not.toBeNull();
  expect(() => pixelRect({ x: -1, y: 1, width: 2, height: 3 }, 50, 50)).toThrow(/inside/);
  expect(pixelRect({ x: 65, y: 75, width: 30, height: 20 }, 80, 60)).toEqual({ x: 52, y: 45, width: 24, height: 12 });
});
