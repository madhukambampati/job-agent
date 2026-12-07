import { describe, expect, it } from "vitest";
import * as X from "../src/engine/effects";

/** A w × h image from a pixel function. */
function img(w: number, h: number, f: (x: number, y: number) => [number, number, number, number]): X.Img {
  const i = X.blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) i.data.set(f(x, y), (y * w + x) * 4);
  return i;
}
const at = (i: X.Img, x: number, y: number) => Array.from(i.data.subarray((y * i.width + x) * 4, (y * i.width + x) * 4 + 4));
const solid = (w: number, h: number, c: [number, number, number, number]) => img(w, h, () => c);

describe("colour helpers", () => {
  it("parses and writes hex colours", () => {
    expect(X.parseHex("#f80")).toEqual([255, 136, 0, 255]);
    expect(X.parseHex("00000080")).toEqual([0, 0, 0, 128]);
    expect(() => X.parseHex("red")).toThrow();
    expect(X.toHex(255, 136, 0)).toBe("#ff8800");
  });
});

describe("tone effects", () => {
  const src = img(3, 1, (x) => (x === 0 ? [255, 0, 0, 255] : x === 1 ? [0, 255, 0, 200] : [10, 20, 30, 0]));
  it("grayscale uses Rec. 709 weights and keeps alpha", () => {
    const g = X.grayscale(src);
    expect(at(g, 0, 0)).toEqual([54, 54, 54, 255]);
    expect(at(g, 1, 0)).toEqual([182, 182, 182, 200]);
    expect(at(g, 2, 0)[3]).toBe(0);
  });
  it("threshold makes two tones", () => {
    expect(at(X.threshold(src, 100), 0, 0)).toEqual([0, 0, 0, 255]);
    expect(at(X.threshold(src, 100), 1, 0)).toEqual([255, 255, 255, 200]);
  });
  it("invert twice gives the original; sepia 0 changes nothing", () => {
    expect(X.invert(X.invert(src)).data).toEqual(src.data);
    expect(at(X.invert(src), 0, 0)).toEqual([0, 255, 255, 255]);
    expect(X.sepia(src, 0).data).toEqual(src.data);
    expect(at(X.sepia(solid(1, 1, [100, 100, 100, 255])), 0, 0)).toEqual([135, 120, 94, 255]);
  });
  it("adjust: zero is identity, brightness raises every channel, saturation -100 is grey", () => {
    expect(X.adjust(src, {}).data).toEqual(src.data);
    expect(at(X.adjust(solid(1, 1, [100, 100, 100, 255]), { brightness: 10 }), 0, 0)).toEqual([126, 126, 126, 255]);
    const grey = at(X.adjust(solid(1, 1, [200, 50, 50, 255]), { saturation: -100 }), 0, 0);
    expect(grey[0]).toBe(grey[1]);
    expect(grey[1]).toBe(grey[2]);
  });
});

describe("neighbourhood effects", () => {
  it("blur keeps a flat image flat and spreads an edge", () => {
    const flat = solid(9, 9, [40, 80, 120, 255]);
    expect(X.blur(flat, 3).data).toEqual(flat.data);
    const edge = img(20, 1, (x) => (x < 10 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
    const b = X.blur(edge, 2);
    expect(at(b, 9, 0)[0]).toBeGreaterThan(0);
    expect(at(b, 10, 0)[0]).toBeLessThan(255);
    expect(at(b, 0, 0)[0]).toBe(0);
  });
  it("blur doesn't darken transparent edges (premultiplied alpha)", () => {
    const i = img(10, 1, (x) => (x < 5 ? [255, 255, 255, 255] : [0, 0, 0, 0]));
    const b = X.blur(i, 2);
    const p = at(b, 5, 0);
    expect(p[3]).toBeGreaterThan(0);
    expect(p[0]).toBe(255);
  });
  it("sharpen increases contrast at an edge and leaves flat areas alone", () => {
    const edge = img(20, 1, (x) => (x < 10 ? [100, 100, 100, 255] : [150, 150, 150, 255]));
    const s = X.sharpen(edge, 1, 1);
    expect(at(s, 9, 0)[0]).toBeLessThan(100);
    expect(at(s, 10, 0)[0]).toBeGreaterThan(150);
    expect(at(s, 0, 0)[0]).toBe(100);
  });
  it("pixelate averages each block, and only inside a region", () => {
    const i = img(4, 2, (x) => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const p = X.pixelate(i, 2);
    expect(at(p, 0, 0)).toEqual([128, 128, 128, 255]);
    expect(at(p, 3, 1)).toEqual([128, 128, 128, 255]);
    const r = X.pixelate(i, 2, { x: 2, y: 0, width: 2, height: 2 });
    expect(at(r, 0, 0)).toEqual([0, 0, 0, 255]);
    expect(at(r, 2, 0)).toEqual([128, 128, 128, 255]);
  });
});

describe("geometry", () => {
  it("pad adds a coloured border around the original", () => {
    const p = X.pad(solid(2, 1, [1, 2, 3, 255]), { top: 1, right: 2, bottom: 3, left: 4, color: "#ff0000" });
    expect([p.width, p.height]).toEqual([8, 5]);
    expect(at(p, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(p, 4, 1)).toEqual([1, 2, 3, 255]);
    expect(at(p, 5, 1)).toEqual([1, 2, 3, 255]);
    expect(at(p, 6, 1)).toEqual([255, 0, 0, 255]);
  });
  it("squarePadding centres the image", () => {
    expect(X.squarePadding(10, 4)).toEqual({ top: 3, bottom: 3, left: 0, right: 0 });
    expect(X.squarePadding(3, 6)).toEqual({ top: 0, bottom: 0, left: 1, right: 2 });
  });
  it("roundCorners makes corners transparent and leaves the centre", () => {
    const r = X.roundCorners(solid(20, 20, [9, 9, 9, 255]), 4);
    expect(at(r, 0, 0)[3]).toBe(0);
    expect(at(r, 10, 10)[3]).toBe(255);
    expect(at(r, 10, 0)[3]).toBe(255);
  });
  it("colorToAlpha removes the chosen colour, with a soft edge", () => {
    const i = img(3, 1, (x) => (x === 0 ? [255, 255, 255, 255] : x === 1 ? [250, 250, 250, 255] : [0, 0, 0, 255]));
    const t = X.colorToAlpha(i, "#ffffff", 0, 10);
    expect(at(t, 0, 0)[3]).toBe(0);
    expect(at(t, 1, 0)[3]).toBeGreaterThan(0);
    expect(at(t, 1, 0)[3]).toBeLessThan(255);
    expect(at(t, 2, 0)[3]).toBe(255);
  });
  it("crop copies the rectangle", () => {
    const i = img(4, 4, (x, y) => [x, y, 0, 255]);
    const c = X.crop(i, 1, 2, 2, 2);
    expect([c.width, c.height]).toEqual([2, 2]);
    expect(at(c, 0, 0)).toEqual([1, 2, 0, 255]);
    expect(at(c, 1, 1)).toEqual([2, 3, 0, 255]);
  });
  it("gridTiles covers the image exactly, edge tiles taking the remainder", () => {
    const t = X.gridTiles(10, 7, 3, 2);
    expect(t).toHaveLength(6);
    expect(t.reduce((a, x) => a + x.width * x.height, 0)).toBe(70);
    expect(t[0]).toMatchObject({ x: 0, y: 0, row: 1, col: 1 });
    expect(t[5]).toMatchObject({ row: 2, col: 3 });
    expect(t[5]!.x + t[5]!.width).toBe(10);
    expect(t[5]!.y + t[5]!.height).toBe(7);
  });
});

describe("palette and ICO", () => {
  it("finds the main colours with their shares", () => {
    const i = img(10, 10, (x) => (x < 7 ? [200, 30, 30, 255] : [20, 20, 220, 255]));
    const p = X.palette(i, 2);
    expect(p.map((c) => c.hex)).toEqual(["#c81e1e", "#1414dc"]);
    expect(p[0]!.share).toBeCloseTo(0.7);
    expect(() => X.palette(solid(2, 2, [0, 0, 0, 0]))).toThrow(/transparent/);
    // Three flat colours in unequal amounts come back exactly, never mixed.
    const three = img(20, 5, (x) => (x < 12 ? [10, 10, 10, 255] : x < 17 ? [250, 250, 0, 255] : [0, 120, 240, 255]));
    expect(X.palette(three, 3).map((c) => [c.hex, c.share])).toEqual([["#0a0a0a", 0.6], ["#fafa00", 0.25], ["#0078f0", 0.15]]);
    expect(X.palette(three, 8)).toHaveLength(3);
  });
  it("writes a valid ICO directory around PNGs", () => {
    const a = new Uint8Array([1, 2, 3]), b = new Uint8Array([4, 5]);
    const ico = X.encodeIco([{ size: 16, bytes: a }, { size: 256, bytes: b }]);
    const v = new DataView(ico.buffer);
    expect([v.getUint16(0, true), v.getUint16(2, true), v.getUint16(4, true)]).toEqual([0, 1, 2]);
    expect(ico[6]).toBe(16);
    expect(ico[22]).toBe(0); // 256 is written as 0
    expect(v.getUint32(6 + 8, true)).toBe(3);
    expect(v.getUint32(6 + 12, true)).toBe(38);
    expect(Array.from(ico.subarray(38, 41))).toEqual([1, 2, 3]);
    expect(Array.from(ico.subarray(41))).toEqual([4, 5]);
  });
});
