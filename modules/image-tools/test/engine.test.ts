import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  aspectLabel, applyMatrix, centredAspectRect, clampRect, encodeBmp, extensionMismatch, formatBytes, outputName,
  looksComplete, planResize, printSize, quarterTurn, readImageInfo, rotateBy, exportDpi, setDpi, sizeChange, sniff, stripMetadata, svgSize, transformMatrix,
  uniqueNames, withAspect, listZip, ppmToDpi, maxKbToBytes, minKbToBytes, searchQuality, nextScale, padJpeg,
} from "../src/engine";

const fx = (name: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", name)));

describe("sniff", () => {
  test.each([
    ["photo.jpg", "jpeg"], ["photo.png", "png"], ["animated.gif", "gif"], ["photo.webp", "webp"], ["photo.avif", "avif"],
    ["photo.heic", "heic"], ["photo.bmp", "bmp"], ["photo.tiff", "tiff"], ["drawing.svg", "svg"], ["sample.zip", "zip"],
    ["not-an-image.jpg", "text"],
  ])("%s is %s", (file, kind) => expect(sniff(fx(file)).kind).toBe(kind));

  test("flags an extension that doesn't match the content", () => {
    expect(extensionMismatch("not-an-image.jpg", sniff(fx("not-an-image.jpg")))).toBe(true);
    expect(extensionMismatch("photo.jpeg", sniff(fx("photo.jpg")))).toBe(false);
    expect(extensionMismatch("photo.png", sniff(fx("photo.jpg")))).toBe(true);
    expect(extensionMismatch("photo.heif", sniff(fx("photo.heic")))).toBe(false);
  });

  test("empty and random bytes are unknown", () => {
    expect(sniff(new Uint8Array()).kind).toBe("unknown");
    expect(sniff(new Uint8Array([0, 1, 2, 3, 0, 9, 8])).kind).toBe("unknown");
  });
});

describe("readImageInfo", () => {
  test("counts TIFF pages and never assumes a broken or cyclic directory is a single page", () => {
    expect(readImageInfo(fx("photo.tiff"))?.frames).toBe(1);
    const scan = fx("scan.tiff");
    expect(readImageInfo(scan)?.frames).toBe(3);
    const view = new DataView(scan.buffer);
    const first = view.getUint32(4, true);
    const next = first + 2 + 12 * view.getUint16(first, true);
    expect(readImageInfo(scan.subarray(0, next))?.frames).toBeNull();
    view.setUint32(next, first, true);
    expect(readImageInfo(scan)?.frames).toBeNull();
  });

  test("JPEG: size, JFIF DPI, EXIF camera and GPS", () => {
    const i = readImageInfo(fx("photo.jpg"))!;
    expect([i.width, i.height, i.displayWidth, i.displayHeight]).toEqual([80, 60, 80, 60]);
    expect(i.dpi).toEqual({ x: 300, y: 300, source: "JFIF" });
    expect(i.exif?.tags.Make).toBe("ExampleCam");
    expect(i.exif?.tags.DateTimeOriginal).toBe("2024:01:02 03:04:05");
    expect(i.exif?.gps).toEqual({ latitude: 0.5, longitude: 0.5 });
    expect(i.metadata).toEqual(expect.arrayContaining(["EXIF", "GPS location", "Comment"]));
    expect(i.hasAlpha).toBe(false);
  });

  test("JPEG component count is confined to the frame header", () => {
    expect(readImageInfo(fx("photo.jpg"))?.jpegComponents).toBe(3);
    // Complete grayscale and CMYK frame headers, then one truncated after the width.
    for (const count of [1, 4, undefined]) {
      const components = count ? [count, ...new Uint8Array(3 * count)] : [];
      const header = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 7 + components.length, 8, 0, 2, 0, 3, ...components, 0xff, 0xd9]);
      const info = readImageInfo(header);
      expect(info?.width).toBe(3);
      expect(info?.jpegComponents).toBe(count);
    }
  });

  test("JPEG orientation 6 swaps the displayed size", () => {
    const i = readImageInfo(fx("rotated.jpg"))!;
    expect(i.orientation).toBe(6);
    expect([i.width, i.height, i.displayWidth, i.displayHeight]).toEqual([80, 60, 60, 80]);
    expect(i.metadata).not.toContain("GPS location");
  });

  test("PNG: alpha, pHYs DPI, text chunks", () => {
    const i = readImageInfo(fx("photo.png"))!;
    expect([i.width, i.height]).toEqual([80, 60]);
    expect(i.hasAlpha).toBe(true);
    expect(i.dpi?.x).toBe(72);
    expect(i.metadata).toEqual(expect.arrayContaining(["Text: Author", "Text: Comment"]));
  });

  test("GIF: frame count and animation", () => {
    const i = readImageInfo(fx("animated.gif"))!;
    expect([i.width, i.height, i.frames, i.animated]).toEqual([80, 60, 2, true]);
  });

  test("WebP with EXIF", () => {
    const i = readImageInfo(fx("photo.webp"))!;
    expect([i.width, i.height]).toEqual([80, 60]);
    expect(i.exif?.tags.Model).toBe("Test Model 1");
    expect(i.metadata).toContain("GPS location");
  });

  test("HEIC: size from ispe, EXIF item located through iloc", () => {
    const i = readImageInfo(fx("photo.heic"))!;
    expect(i.kind).toBe("heic");
    expect([i.width, i.height]).toEqual([80, 60]);
    expect(i.exif?.tags.Make).toBe("ExampleCam");
    expect(i.exif?.gps?.latitude).toBeCloseTo(0.5);
  });

  test("AVIF, BMP and TIFF", () => {
    const a = readImageInfo(fx("photo.avif"))!;
    expect([a.kind, a.width, a.height]).toEqual(["avif", 80, 60]);
    const b = readImageInfo(fx("photo.bmp"))!;
    expect([b.width, b.height, b.bitDepth]).toEqual([80, 60, 24]);
    const t = readImageInfo(fx("photo.tiff"))!;
    expect([t.width, t.height]).toEqual([80, 60]);
    expect(t.dpi).toMatchObject({ x: 200, y: 200, source: "TIFF tags" });
  });

  test("SVG size from attributes or viewBox", () => {
    expect(readImageInfo(fx("drawing.svg"))).toMatchObject({ width: 80, height: 60 });
    expect(readImageInfo(fx("viewbox-only.svg"))).toMatchObject({ width: 400, height: 300 });
    expect(svgSize('<svg width="2in" height="1in">')).toEqual({ width: 192, height: 96, fromViewBox: false });
    expect(svgSize('<svg width="100%" height="100%" viewBox="0 0 10 5">')).toEqual({ width: 10, height: 5, fromViewBox: true });
    expect(svgSize("<svg>").width).toBe(0);
  });

  test("reports huge claimed dimensions without decoding", () => {
    expect(readImageInfo(fx("huge-dimensions.png"))).toMatchObject({ width: 50000, height: 50000 });
  });

  test("garbage and truncated files return null instead of throwing", () => {
    expect(readImageInfo(fx("not-an-image.jpg"))).toBeNull();
    const jpg = fx("photo.jpg");
    for (let n = 0; n < jpg.length; n += 37) expect(() => readImageInfo(jpg.subarray(0, n))).not.toThrow();
    const heic = fx("photo.heic");
    for (let n = 0; n < heic.length; n += 41) expect(() => readImageInfo(heic.subarray(0, n))).not.toThrow();
    // Random corruption must not throw or hang.
    let seed = 7;
    for (const name of ["photo.jpg", "photo.png", "photo.webp", "photo.heic", "animated.gif", "photo.tiff"]) {
      for (let k = 0; k < 40; k++) {
        const b = fx(name);
        for (let j = 0; j < 8; j++) {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          b[seed % b.length] = seed & 255;
        }
        expect(() => readImageInfo(b)).not.toThrow();
        expect(() => stripMetadata(b)).not.toThrow();
      }
    }
  });
});

describe("stripMetadata", () => {
  test("JPEG: removes comments and EXIF that follow compressed scan data", () => {
    const src = fx("photo.jpg");
    const tagged = new Uint8Array([
      ...src.slice(0, -2),
      0xff, 0xfe, 0, 5, 65, 66, 67,
      0xff, 0xe1, 0, 10, 69, 120, 105, 102, 0, 0, 0xff, 0xd9,
      0xff, 0xd9,
    ]);
    expect(stripMetadata(tagged)?.bytes).toEqual(stripMetadata(src)?.bytes);
  });

  test("JPEG: removes EXIF, GPS and comments, keeps image data byte for byte", () => {
    const src = fx("photo.jpg");
    const r = stripMetadata(src)!;
    const after = readImageInfo(r.bytes)!;
    expect(after.exif).toBeNull();
    expect(after.metadata).toEqual([]);
    expect([after.width, after.height]).toEqual([80, 60]);
    expect(after.dpi?.x).toBe(300); // JFIF density is kept: it is not personal
    expect(r.removed).toEqual(expect.arrayContaining(["EXIF (camera, dates, location, thumbnail)", "Comment"]));
    // The scan data at the end is identical.
    const tail = src.subarray(src.length - 200);
    expect(r.bytes.subarray(r.bytes.length - 200)).toEqual(tail);
    expect(r.bytes.length).toBeLessThan(src.length);
  });

  test("JPEG: keeps a minimal orientation so the photo stays upright, or drops it on request", () => {
    const keep = readImageInfo(stripMetadata(fx("rotated.jpg"))!.bytes)!;
    expect(keep.orientation).toBe(6);
    expect(keep.exif?.tags.Make).toBeUndefined();
    const drop = readImageInfo(stripMetadata(fx("rotated.jpg"), { keepOrientation: false })!.bytes)!;
    expect(drop.orientation).toBe(1);
  });

  test("PNG: removes text chunks, keeps pixels and pHYs", () => {
    const r = stripMetadata(fx("photo.png"))!;
    const after = readImageInfo(r.bytes)!;
    expect(after.metadata).toEqual([]);
    expect(after.hasAlpha).toBe(true);
    expect(after.dpi?.x).toBeCloseTo(72, 0);
    expect(r.removed).toEqual(expect.arrayContaining(["Text: Author", "Text: Comment"]));
  });

  test("WebP: removes EXIF and fixes the RIFF size", () => {
    const r = stripMetadata(fx("photo.webp"))!;
    const after = readImageInfo(r.bytes)!;
    expect(after.exif).toBeNull();
    expect([after.width, after.height]).toEqual([80, 60]);
    const riff = new DataView(r.bytes.buffer, r.bytes.byteOffset).getUint32(4, true);
    expect(riff).toBe(r.bytes.length - 8);
  });

  test("GIF keeps both frames", () => {
    const r = stripMetadata(fx("animated.gif"))!;
    expect(readImageInfo(r.bytes)).toMatchObject({ frames: 2, animated: true });
  });

  test("formats that can't be stripped losslessly return null", () => {
    expect(stripMetadata(fx("photo.heic"))).toBeNull();
    expect(stripMetadata(fx("photo.tiff"))).toBeNull();
  });
});

describe("setDpi", () => {
  test("DPI tool strips location data while keeping compressed image bytes and rotation", () => {
    const src = fx("photo.jpg");
    const out = exportDpi(src, 150)!;
    expect(readImageInfo(src)?.exif?.gps).toBeTruthy();
    expect(readImageInfo(out)?.exif).toBeNull();
    expect(readImageInfo(out)?.dpi?.x).toBe(150);
    expect(out.subarray(-200)).toEqual(src.subarray(-200));
    expect(readImageInfo(exportDpi(fx("rotated.jpg"), 150)!)?.orientation).toBe(6);
    expect(readImageInfo(exportDpi(fx("photo.png"), 150)!)?.exif?.hasGpsIfd).toBeFalsy();
  });

  test("JPEG: updates JFIF and EXIF resolution", () => {
    const out = setDpi(fx("photo.jpg"), 600)!;
    const i = readImageInfo(out)!;
    expect(i.dpi).toEqual({ x: 600, y: 600, source: "JFIF" });
    expect(i.exif?.dpi).toEqual({ x: 600, y: 600 });
    expect(out.length).toBe(fx("photo.jpg").length);
  });

  test("JPEG without JFIF gets one inserted", () => {
    const stripped = stripMetadata(fx("rotated.jpg"))!.bytes; // has JFIF? remove it to test insertion
    const noJfif = new Uint8Array([...stripped.subarray(0, 2), ...stripped.subarray(20)]);
    expect(readImageInfo(noJfif)?.dpi ?? null).toBeNull();
    expect(readImageInfo(setDpi(noJfif, 300)!)?.dpi).toEqual({ x: 300, y: 300, source: "JFIF" });
  });

  test("PNG, BMP and TIFF", () => {
    expect(readImageInfo(setDpi(fx("photo.png"), 300)!)?.dpi?.x).toBeCloseTo(300, 0);
    expect(readImageInfo(setDpi(fx("photo.bmp"), 150)!)?.dpi?.x).toBeCloseTo(150, 0);
    expect(readImageInfo(setDpi(fx("photo.tiff"), 600)!)?.dpi).toMatchObject({ x: 600, y: 600 });
  });

  test("adds resolution tags to a TIFF that has none, leaving the pixels alone (QA audit)", () => {
    const src = fx("untagged.tiff");
    expect(readImageInfo(src)?.dpi ?? null).toBeNull();
    const out = setDpi(src, 300)!;
    expect(out).not.toBeNull();
    const info = readImageInfo(out)!;
    expect(info).toMatchObject({ kind: "tiff", width: 4, height: 4, dpi: { x: 300, y: 300 } });
    // The original bytes, pixel strip included, are unchanged; only the header's IFD offset moves.
    expect([...out.subarray(8, src.length)]).toEqual([...src.subarray(8)]);
    // Setting it again patches the tags now present instead of appending another IFD.
    const again = setDpi(out, 72)!;
    expect(again.length).toBe(out.length);
    expect(readImageInfo(again)?.dpi).toMatchObject({ x: 72, y: 72 });
  });

  test("unsupported formats and bad values return null", () => {
    expect(setDpi(fx("photo.webp"), 300)).toBeNull();
    expect(setDpi(fx("photo.jpg"), 0)).toBeNull();
    expect(setDpi(fx("photo.jpg"), Number.NaN)).toBeNull();
  });
});

describe("geometry", () => {
  const src = { width: 4000, height: 3000 };
  test("resize modes", () => {
    expect(planResize(src, { mode: "fit", width: 800, height: 800 }).output).toEqual({ width: 800, height: 600 });
    expect(planResize(src, { mode: "width", width: 1000 }).output).toEqual({ width: 1000, height: 750 });
    expect(planResize(src, { mode: "height", height: 300 }).output).toEqual({ width: 400, height: 300 });
    expect(planResize(src, { mode: "percent", percent: 25 }).output).toEqual({ width: 1000, height: 750 });
    expect(planResize(src, { mode: "long-edge", size: 2000 }).output).toEqual({ width: 2000, height: 1500 });
    expect(planResize(src, { mode: "exact", width: 500, height: 500 }).output).toEqual({ width: 500, height: 500 });
    const fill = planResize(src, { mode: "fill", width: 500, height: 500 });
    expect(fill.output).toEqual({ width: 500, height: 500 });
    expect(fill.source).toEqual({ x: 500, y: 0, width: 3000, height: 3000 });
  });

  test("never enlarges unless allowed, and respects the canvas limit", () => {
    const p = planResize({ width: 100, height: 50 }, { mode: "width", width: 400 });
    expect(p.output).toEqual({ width: 100, height: 50 });
    expect(p.limitedByNoUpscale).toBe(true);
    expect(planResize({ width: 100, height: 50 }, { mode: "width", width: 400 }, false).output).toEqual({ width: 400, height: 200 });
    const big = planResize({ width: 10000, height: 5000 }, { mode: "percent", percent: 300 }, false);
    expect(big.output).toEqual({ width: 16384, height: 8192 });
    expect(big.limitedByMaxSide).toBe(true);
  });

  test("crop rectangles", () => {
    expect(clampRect({ x: -10, y: 5.4, width: 50.6, height: 999 }, { width: 80, height: 60 })).toEqual({ x: 0, y: 0, width: 51, height: 60 });
    expect(centredAspectRect({ width: 80, height: 60 }, 1)).toEqual({ x: 10, y: 0, width: 60, height: 60 });
    expect(withAspect({ x: 0, y: 0, width: 80, height: 60 }, 16 / 9, { width: 80, height: 60 })).toEqual({ x: 0, y: 8, width: 80, height: 45 });
  });

  test("transform matrices map corners correctly", () => {
    const s = { width: 80, height: 60 };
    const m90 = transformMatrix(s, { rotate: 90, flipHorizontal: false, flipVertical: false });
    expect(applyMatrix(m90, 0, 0)).toEqual({ x: 60, y: 0 }); // top-left goes to top-right
    const mh = transformMatrix(s, { rotate: 0, flipHorizontal: true, flipVertical: false });
    expect(applyMatrix(mh, 0, 0)).toEqual({ x: 80, y: 0 });
    const m270 = transformMatrix(s, { rotate: 270, flipHorizontal: false, flipVertical: false });
    expect(applyMatrix(m270, 0, 0)).toEqual({ x: 0, y: 80 });
    expect(rotateBy(270, 90)).toBe(0);
    expect(rotateBy(0, -90)).toBe(270);
  });

  test("flips use the displayed axes and a later turn rotates the current result", () => {
    const s = { width: 80, height: 60 };
    for (const rotate of [90, 270] as const) {
      const t = { rotate, flipHorizontal: false, flipVertical: false };
      const point = applyMatrix(transformMatrix(s, t), 8, 9);
      const horizontal = { ...t, flipHorizontal: true };
      const vertical = { ...t, flipVertical: true };
      expect(applyMatrix(transformMatrix(s, horizontal), 8, 9)).toEqual({ x: 60 - point.x, y: point.y });
      expect(applyMatrix(transformMatrix(s, vertical), 8, 9)).toEqual({ x: point.x, y: 80 - point.y });
      expect(applyMatrix(transformMatrix(s, quarterTurn(horizontal, 90)), 8, 9)).toEqual({ x: 80 - point.y, y: 60 - point.x });
    }
  });

  test("print size and aspect labels", () => {
    expect(printSize({ width: 600, height: 300 }, 300).inches).toEqual({ width: 2, height: 1 });
    expect(printSize({ width: 600, height: 300 }, 300).cm.width).toBeCloseTo(5.08);
    expect(aspectLabel({ width: 1920, height: 1080 })).toBe("16:9");
    expect(aspectLabel({ width: 1001, height: 997 })).toBe("1.00:1");
  });
});

describe("names and sizes", () => {
  test("output names", () => {
    expect(outputName("IMG_0001.HEIC", "jpg")).toBe("IMG_0001.jpg");
    expect(outputName("a/b/c.tar.png", "webp", "-small")).toBe("c.tar-small.webp");
    expect(outputName(".hidden", "png")).toBe(".hidden.png");
    expect(outputName('bad:na*me?.jpg', "jpg")).toBe("bad_na_me_.jpg");
  });
  test("unique names in a batch", () => {
    expect(uniqueNames(["a.jpg", "b.jpg", "A.jpg", "a.jpg", "a (2).jpg"])).toEqual(["a.jpg", "b.jpg", "A (2).jpg", "a (3).jpg", "a (2) (2).jpg"]);
  });
  test("byte formatting", () => {
    expect(formatBytes(999)).toBe("999 bytes");
    expect(formatBytes(1474)).toBe("1.4 KB");
    expect(formatBytes(20 * 1024)).toBe("20 KB");
    expect(formatBytes(5.5 * 1024 * 1024)).toBe("5.5 MB");
    expect(sizeChange(1000, 580)).toBe("−42%");
    expect(sizeChange(1000, 1000)).toBe("same size");
  });
});

describe("BMP encoder", () => {
  test("round-trips through the BMP reader", () => {
    const px = new Uint8ClampedArray(3 * 2 * 4).fill(255);
    const out = encodeBmp(px, 3, 2, 300);
    expect(readImageInfo(out)).toMatchObject({ kind: "bmp", width: 3, height: 2, bitDepth: 24 });
    expect(readImageInfo(out)?.dpi?.x).toBeCloseTo(300, 0);
    expect(out.length).toBe(54 + 12 * 2); // rows padded to 4 bytes
    expect(readImageInfo(encodeBmp(px, 3, 2, 72, true))).toMatchObject({ bitDepth: 32, hasAlpha: true });
  });
});

describe("listZip", () => {
  test("lists entries from the central directory", () => {
    const z = listZip(fx("sample.zip"))!;
    expect(z.entries.map((e) => [e.name, e.size])).toEqual([["readme.txt", 6], ["folder/data.csv", 8]]);
    expect(z.totalEntries).toBe(2);
    expect(z.warnings).toEqual([]);
  });

  test("flags zip bombs, unsafe paths and encryption, from crafted headers", async () => {
    const { zipSync } = await import("fflate");
    const big = zipSync({ "zeros.bin": new Uint8Array(5_000_000), "../escape.txt": new TextEncoder().encode("x") });
    const z = listZip(big)!;
    expect(z.warnings.join(" ")).toMatch(/expand .*× when extracted/);
    expect(z.warnings.join(" ")).toMatch(/outside the archive folder/);
    expect(z.entries.find((e) => e.name === "../escape.txt")?.unsafePath).toBe(true);
    const enc = big.slice();
    // Set the "encrypted" flag on the first central-directory entry.
    for (let i = enc.length - 22; i > 0; i--) if (enc[i] === 0x50 && enc[i + 1] === 0x4b && enc[i + 2] === 1 && enc[i + 3] === 2) { enc[i + 8] |= 1; break; }
    expect(listZip(enc)!.warnings.join(" ")).toMatch(/password-protected/);
  });

  test("non-zip and truncated input", () => {
    expect(listZip(fx("photo.jpg"))).toBeNull();
    const z = fx("sample.zip");
    for (let n = 0; n < z.length; n += 13) expect(() => listZip(z.subarray(0, n))).not.toThrow();
  });
});

describe("ppmToDpi", () => {
  test("snaps values within one storage step of a whole number", () => {
    expect(ppmToDpi(2835)).toBe(72); // 72.009
    expect(ppmToDpi(11811)).toBe(300); // 299.9994
    expect(ppmToDpi(3780)).toBe(96); // 96.012
  });
  test("keeps genuine fractions to two decimals", () => {
    expect(ppmToDpi(2850)).toBe(72.39);
  });
});

describe("target size", () => {
  test("KB limits are safe whichever KB a form means", () => {
    expect(maxKbToBytes(50)).toBe(50_000);
    expect(minKbToBytes(20)).toBe(20_480);
  });

  test("searchQuality finds the highest quality under the limit", async () => {
    const sizeAt = async (q: number) => Math.round(1000 + q * 100_000); // monotonic model
    const { hit } = await searchQuality(sizeAt, 50_000);
    expect(hit!.size).toBeLessThanOrEqual(50_000);
    expect(hit!.quality).toBeGreaterThan(0.45);
    expect(hit!.quality).toBeLessThan(0.5);
  });

  test("searchQuality returns the top quality at once when it fits, and null when nothing fits", async () => {
    let calls = 0;
    expect((await searchQuality(async () => (calls++, 10), 50)).hit).toEqual({ quality: 0.95, size: 10 });
    expect(calls).toBe(1);
    const none = await searchQuality(async (q) => 1000 + q, 50);
    expect(none.hit).toBeNull();
    expect(none.sizeAtLowest).toBeCloseTo(1000.05);
  });

  test("nextScale shrinks by the square root of the overshoot, at most by half", () => {
    expect(nextScale(1, 400_000, 100_000)).toBe(0.5);
    expect(nextScale(1, 110_000, 100_000)).toBeCloseTo(Math.sqrt(100 / 110) * 0.92);
  });

  test("padJpeg reaches the minimum exactly, after APP0, and the file still parses", () => {
    const src = fx("photo.jpg");
    for (const min of [src.length + 1, src.length + 5, src.length + 65_538, src.length + 65_540, src.length + 70_000, src.length + 200_000]) {
      const out = padJpeg(src, min)!;
      if (min - src.length >= 5) expect(out.length).toBe(min);
      else expect(out.length).toBe(src.length + 5);
      const i = readImageInfo(out)!;
      expect([i.width, i.height]).toEqual([80, 60]);
      expect(out[2]).toBe(0xff);
      expect(out[3]).toBe(0xe0); // JFIF APP0 still first
    }
    expect(padJpeg(src, 10)).toBe(src);
    expect(padJpeg(fx("photo.png"), 99_999)).toBeNull();
  });
});

describe("looksComplete (QA audit: truncated files)", () => {
  test("complete files pass; a file cut short fails; padding after the end is fine", () => {
    for (const [name, kind] of [["photo.jpg", "jpeg"], ["photo.png", "png"], ["animated.gif", "gif"]] as const) {
      const b = fx(name);
      expect(looksComplete(b, kind), name).toBe(true);
      expect(looksComplete(b.subarray(0, Math.floor(b.length * 0.7)), kind), `${name} cut`).toBe(false);
    }
    const padded = new Uint8Array([...fx("photo.jpg"), 0, 0, 0]);
    expect(looksComplete(padded, "jpeg")).toBe(true);
    expect(looksComplete(fx("photo.webp"), "webp")).toBeNull();
  });
});

