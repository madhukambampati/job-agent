import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { expect, expectAccessible, test } from "./fixtures";

// Fixtures are made by modules/image-tools/test/fixtures/generate.py. The photos are 80 × 60 with
// four coloured quadrants: red top-left, green top-right, blue bottom-left, white bottom-right.
const fx = (name: string) => fileURLToPath(new URL(`../../../modules/image-tools/test/fixtures/${name}`, import.meta.url));

const COLOURS = { red: [220, 30, 30], green: [30, 180, 30], blue: [30, 30, 220], white: [255, 255, 255] } as const;
type Colour = keyof typeof COLOURS;

function nearest(rgb: number[]): Colour {
  let best: Colour = "red", dist = Infinity;
  for (const [name, c] of Object.entries(COLOURS) as [Colour, readonly number[]][]) {
    const d = c.reduce((s, v, i) => s + (v - rgb[i]!) ** 2, 0);
    if (d < dist) [best, dist] = [name, d];
  }
  return best;
}

/** Decodes an image in the browser and reports its size and the colour at the centre of each quadrant. */
async function quadrants(page: Page, bytes: Buffer, type: string) {
  const r = await page.evaluate(async ({ data, type }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(data)], { type }));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext("2d")!;
    x.drawImage(bmp, 0, 0);
    const at = (fx: number, fy: number) => [...x.getImageData(Math.floor(fx * bmp.width), Math.floor(fy * bmp.height), 1, 1).data].slice(0, 3);
    return { width: bmp.width, height: bmp.height, px: [at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)] };
  }, { data: [...bytes], type });
  return { width: r.width, height: r.height, colours: r.px.map(nearest) };
}

async function choose(page: Page, label: string, ...files: string[]) {
  await page.getByLabel(label, { exact: true }).setInputFiles(files.map(fx));
}

/** Clicks the per-file Download button and returns the file name and bytes. */
async function download(page: Page, name: RegExp) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeVisible({ timeout: 20_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: dl.suggestedFilename(), bytes: await readFile((await dl.path())!) };
}

const ORIGINAL: Colour[] = ["red", "green", "blue", "white"];

const PRESETS = [
  { path: "/heic-to-jpg", file: "photo.heic", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/heif-to-jpg", file: "photo.heif", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/heic-to-png", file: "photo.heic", out: "png", ext: "png", format: "image/png" },
  { path: "/jpg-to-png", file: "photo.jpg", out: "png", ext: "png", format: "image/png" },
  { path: "/png-to-jpg", file: "photo.png", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/webp-to-jpg", file: "photo.webp", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/avif-to-jpg", file: "photo.avif", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/svg-to-png", file: "drawing.svg", out: "png", ext: "png", format: "image/png" },
  { path: "/png-to-webp", file: "photo.png", out: "webp", ext: "webp", format: "image/webp" },
  { path: "/jpg-to-webp", file: "photo.jpg", out: "webp", ext: "webp", format: "image/webp" },
  { path: "/webp-to-png", file: "photo.webp", out: "png", ext: "png", format: "image/png" },
  { path: "/bmp-to-jpg", file: "photo.bmp", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/bmp-to-png", file: "photo.bmp", out: "png", ext: "png", format: "image/png" },
  { path: "/tiff-to-jpg", file: "photo.tiff", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/tiff-to-png", file: "photo.tiff", out: "png", ext: "png", format: "image/png" },
  { path: "/gif-to-jpg", file: "animated.gif", out: "jpeg", ext: "jpg", format: "image/jpeg" },
  { path: "/gif-to-png", file: "animated.gif", out: "png", ext: "png", format: "image/png" },
  { path: "/ico-to-png", file: "photo.ico", out: "png", ext: "png", format: "image/png" },
] as const;
/** Presets checked for their file type only: browsers can't decode TIFF output to compare pixels. */
const TIFF_PRESETS = ["/jpg-to-tiff", "/png-to-tiff"] as const;
const ALL_PRESETS = [...PRESETS.map((p) => p.path), ...TIFF_PRESETS];
const SIZE_PRESETS = [10, 20, 30, 40, 50, 100, 150, 200, 300, 500].map((kb) => `/compress-image-to-${kb}kb`);

test.describe("image converter presets", () => {
  for (const p of PRESETS) {
    test(`${p.path} converts ${p.file} with the right pixels`, async ({ page }) => {
      await page.goto(p.path);
      await expect(page.getByLabel("Output format")).toHaveValue(p.format);
      await choose(page, "Choose images", p.file);
      await page.getByRole("button", { name: /^Convert to/ }).click();
      const out = await download(page, new RegExp(`^Download (photo|drawing|animated)\\.${p.ext}$`));
      const info = readImageInfo(new Uint8Array(out.bytes))!;
      expect(info.kind).toBe(p.out);
      const q = await quadrants(page, out.bytes, p.format);
      // SVG output is drawn at the chosen size; photos keep 80 × 60.
      if (p.file !== "drawing.svg") expect([q.width, q.height]).toEqual([80, 60]);
      else expect(q.width / q.height).toBeCloseTo(80 / 60, 2);
      expect(q.colours).toEqual(ORIGINAL);
    });
  }

  test("PNG-only canvas still exports a real WebP with transparent pixels after the first offline reload", async ({ page, context }) => {
    // Exercise the WebKit path in Chromium CI as well. The browser may return
    // a valid PNG blob when asked to create WebP.
    await page.addInitScript(() => {
      const native = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        native.call(this, callback, type === "image/webp" ? "image/png" : type, quality);
      };
    });
    await page.goto("/png-to-webp");
    await expect(page.getByLabel("Output format")).toHaveValue("image/webp");
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20, timeout: 5000 });
    await context.setOffline(true);
    try {
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await expect(page.getByLabel("Output format")).toHaveValue("image/webp");
      await choose(page, "Choose images", "photo.png");
      await page.getByRole("button", { name: /^Convert to WebP/ }).click();
      const { bytes } = await download(page, /^Download photo\.webp$/);
      expect(readImageInfo(bytes)).toMatchObject({ kind: "webp", hasAlpha: true, width: 80, height: 60 });
      expect((await quadrants(page, bytes, "image/webp")).colours).toEqual(ORIGINAL);
      const alpha = await page.evaluate(async pixels => {
        const bmp = await createImageBitmap(new Blob([new Uint8Array(pixels)], { type: "image/webp" }));
        const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d")!;
        ctx.drawImage(bmp, 0, 0);
        return [4, 22].map(x => ctx.getImageData(x, 4, 1, 1).data[3]);
      }, [...bytes]);
      expect(alpha).toEqual([0, 255]);
    } finally {
      await context.setOffline(false);
    }
  });

  for (const path of TIFF_PRESETS) {
    test(`${path} makes a TIFF file`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByLabel("Output format")).toHaveValue("image/tiff");
      await choose(page, "Choose images", path === "/jpg-to-tiff" ? "photo.jpg" : "photo.png");
      await page.getByRole("button", { name: /^Convert to/ }).click();
      const out = await download(page, /^Download photo\.tif$/);
      expect(readImageInfo(new Uint8Array(out.bytes))!.kind).toBe("tiff");
    });
  }

  test("converts a batch, honours EXIF rotation, refuses non-images and offers a ZIP", async ({ page }) => {
    await page.goto("/image-converter");
    await choose(page, "Choose images", "rotated.jpg", "photo.tiff", "photo.bmp", "not-an-image.jpg", "huge-dimensions.png");
    const list = page.getByRole("list", { name: "Chosen files" });
    await expect(list.getByRole("alert")).toHaveCount(2);
    await expect(list).toContainText("not an image");
    await expect(list).toContainText("over the 100-megapixel limit");
    await page.getByLabel("Output format").selectOption("image/png");
    await page.getByRole("button", { name: /^Convert to PNG \(3 images\)/ }).click();
    await expect(page.getByRole("button", { name: /^Download all as ZIP \(3 files/ })).toBeVisible({ timeout: 20_000 });
    const rotated = await download(page, /^Download rotated\.png$/);
    const q = await quadrants(page, rotated.bytes, "image/png");
    // Orientation 6 is a quarter turn clockwise: the stored 80 × 60 shows as 60 × 80.
    expect([q.width, q.height]).toEqual([60, 80]);
    expect(q.colours).toEqual(["blue", "red", "white", "green"]);
    const tiff = await download(page, /^Download photo\.png$/);
    expect((await quadrants(page, tiff.bytes, "image/png")).colours).toEqual(ORIGINAL);
    await expectAccessible(page);
  });
});

test.describe("image tools", () => {
  test("compressor defaults to lossless cleanup and preserves pixels, orientation and GIF originals", async ({ page }) => {
    await page.goto("/image-compressor");
    await expect(page.getByRole("radio", { name: /^Preserve quality/ })).toBeChecked();
    await choose(page, "Choose images", "photo.jpg", "photo.png", "rotated.jpg", "animated.gif");
    await page.getByRole("button", { name: "Compress 4 images", exact: true }).click();
    for (const name of ["photo.jpg", "photo.png", "rotated.jpg"]) {
      const ext = name.endsWith("png") ? "png" : "jpg";
      const out = await download(page, new RegExp(`^Download ${name.replace(/\.[^.]+$/, "")}-optimized\\.${ext}$`));
      const original = await readFile(fx(name));
      expect(out.bytes.length).toBeLessThan(original.length);
      const type = ext === "png" ? "image/png" : "image/jpeg";
      expect(await quadrants(page, out.bytes, type)).toEqual(await quadrants(page, original, type));
      const equalPixels = await page.evaluate(async ({ before, after, type }) => {
        const pixels = async (bytes: number[]) => {
          const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }));
          const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d")!; x.drawImage(bmp, 0, 0); bmp.close();
          return x.getImageData(0, 0, c.width, c.height).data;
        };
        const a = await pixels(before), b = await pixels(after);
        return a.length === b.length && a.every((v, i) => v === b[i]);
      }, { before: [...original], after: [...out.bytes], type });
      expect(equalPixels).toBe(true);
      expect(readImageInfo(out.bytes)?.orientation).toBe(readImageInfo(original)?.orientation);
    }
    const gif = await download(page, /^Download original animated\.gif$/);
    expect(gif.bytes).toEqual(await readFile(fx("animated.gif")));
    expect(readImageInfo(gif.bytes)?.frames).toBe(2);
    await expectAccessible(page);
  });

  test("compressor passes selected files to the explicit size-limit workflow", async ({ page }) => {
    await page.goto("/image-compressor");
    await choose(page, "Choose images", "photo.png");
    await page.getByRole("link", { name: /^Fit a specific file-size limit/ }).click();
    await expect(page).toHaveURL(/\/compress-image-to-size$/);
    await expect(page.getByRole("list", { name: "Chosen files", exact: true })).toContainText("photo.png");
    await expect(page.getByRole("status").filter({ hasText: "passed on from Image Compressor" })).toBeVisible();
    await page.getByLabel("Maximum size (KB)", { exact: true }).fill("50");
    await page.getByRole("button", { name: /Compress.*50/ }).click();
    const out = await download(page, /^Download (?:original )?photo/);
    expect(out.bytes.length).toBeLessThanOrEqual(50_000);
    expect(readImageInfo(out.bytes)?.width).toBeGreaterThan(0);
  });

  test("compressor makes the original primary when the processed PNG is bigger", async ({ page }) => {
    await page.goto("/image-compressor");
    await choose(page, "Choose images", "photo.png");
    await page.getByRole("radio", { name: /^Make the file smaller/ }).check();
    await page.getByText("Advanced compression settings", { exact: true }).click();
    await page.getByLabel("Output format").selectOption("same");
    await page.getByRole("button", { name: "Compress" }).click();
    await expect(page.getByRole("heading", { name: /This made the file bigger|No size reduction/ })).toBeVisible();
    const out = await download(page, /^Download original photo\.png$/);
    expect(out.bytes).toEqual(await readFile(fx("photo.png")));
    await expectAccessible(page);
  });

  test("compressor requests CPU readback only for plain upright JPGs at original size", async ({ page }) => {
    await page.goto("/image-compressor");
    await page.getByRole("radio", { name: /^Make the file smaller/ }).check();
    await page.getByText("Advanced compression settings", { exact: true }).click();
    await page.getByLabel("Output format").selectOption("image/jpeg");

    // Watch requested settings even in browsers which ignore the optional hint.
    const hints = await page.evaluateHandle(() => {
      const calls: boolean[] = [];
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(target, canvas, args) {
          if (args[0] === "2d" && canvas.width > 2) calls.push(args[1]?.willReadFrequently === true);
          return Reflect.apply(target, canvas, args);
        },
      });
      return calls;
    });
    const photo = await readFile(fx("photo.jpg"));
    // An APP2 ICC marker alone must rule out the fast path, even if the profile payload is damaged.
    const marker = Buffer.from("\xff\xe2\x00\x10ICC_PROFILE\0\x01\x01", "latin1");
    const profiled = Buffer.concat([photo.subarray(0, 2), marker, photo.subarray(2)]);
    await page.getByLabel("Choose images", { exact: true }).setInputFiles([
      { name: "photo.jpg", mimeType: "image/jpeg", buffer: photo },
      { name: "rotated.jpg", mimeType: "image/jpeg", buffer: await readFile(fx("rotated.jpg")) },
      { name: "profiled.jpg", mimeType: "image/jpeg", buffer: profiled },
      { name: "transparent.png", mimeType: "image/png", buffer: await readFile(fx("photo.png")) },
    ]);
    const run = async () => {
      await page.getByRole("button", { name: "Compress 4 images", exact: true }).click();
      await expect(page.getByRole("button", { name: /^Download all as ZIP \(4 files/ })).toBeVisible();
      return download(page, /^Download (?:processed copy )?photo-compressed\.jpg$/);
    };
    const direct = await run();
    expect(await hints.jsonValue()).toEqual([true, false, false, false]);
    expect((await quadrants(page, direct.bytes, "image/jpeg")).colours).toEqual(ORIGINAL);

    // 640 px invokes the normal resize path without enlarging these 80 × 60 inputs.
    await page.getByLabel("Also shrink to").selectOption("640");
    const normal = await run();
    expect((await hints.jsonValue()).slice(4)).toEqual([false, false, false, false]);
    expect(direct.bytes).toEqual(normal.bytes);
  });

  test("compressor makes a JPEG smaller at low quality", async ({ page }) => {
    await page.goto("/image-compressor");
    await choose(page, "Choose images", "photo.jpg");
    await page.getByRole("radio", { name: /^Make the file smaller/ }).check();
    await page.getByText("Advanced compression settings", { exact: true }).click();
    await page.getByLabel("Output format").selectOption("image/jpeg");
    await page.getByLabel(/^Quality/).fill("30");
    await page.getByRole("button", { name: "Compress" }).click();
    const out = await download(page, /^Download photo/);
    expect(out.bytes.length).toBeLessThan((await readFile(fx("photo.jpg"))).length);
    expect(readImageInfo(new Uint8Array(out.bytes))?.kind).toBe("jpeg");
  });

  test("resizer sets the width and keeps proportions", async ({ page }) => {
    await page.goto("/image-resizer");
    await choose(page, "Choose images", "photo.jpg");
    await page.getByLabel("Resize method").selectOption("width");
    await page.getByLabel("Width (px)").fill("40");
    await page.getByRole("button", { name: "Resize" }).click();
    const out = await download(page, /^Download photo/);
    const q = await quadrants(page, out.bytes, "image/jpeg");
    expect([q.width, q.height]).toEqual([40, 30]);
    expect(q.colours).toEqual(ORIGINAL);
    await expectAccessible(page);
  });

  test("resizer rejects an invalid size", async ({ page }) => {
    await page.goto("/image-resizer");
    await choose(page, "Choose images", "photo.jpg");
    await page.getByLabel("Resize method").selectOption("width");
    await page.getByLabel("Width (px)").fill("0");
    await expect(page.getByRole("button", { name: "Resize" })).toBeDisabled();
  });

  test("cropper crops to the typed rectangle", async ({ page }) => {
    await page.goto("/image-cropper");
    await choose(page, "Choose an image", "rotated.jpg");
    await expect(page.getByText("Image: 60 × 80 px.")).toBeVisible();
    await page.getByLabel("Aspect ratio").selectOption({ label: "Free" });
    for (const [label, v] of [["Left (px)", "0"], ["Top (px)", "0"], ["Width (px)", "30"], ["Height (px)", "40"]] as const) {
      await page.getByLabel(label).fill(v);
    }
    await page.getByRole("button", { name: "Crop to 30 × 40" }).click();
    const out = await download(page, /^Download rotated-cropped\.jpg$/);
    const q = await quadrants(page, out.bytes, "image/jpeg");
    expect([q.width, q.height]).toEqual([30, 40]);
    // The top-left quarter of the upright image is all blue.
    expect(q.colours).toEqual(["blue", "blue", "blue", "blue"]);
    await expectAccessible(page);
  });

  test("PNG transparency survives conversion and rotation; JPG is flattened (QA audit)", async ({ page }) => {
    // Alpha at the four corners: photo.png's top-left 10 × 10 corner is transparent.
    const corners = (bytes: Buffer) => page.evaluate(async (data) => {
      const bmp = await createImageBitmap(new Blob([new Uint8Array(data)], { type: "image/png" }), { premultiplyAlpha: "none" });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const x = c.getContext("2d")!;
      x.drawImage(bmp, 0, 0);
      const a = (px: number, py: number) => x.getImageData(px, py, 1, 1).data[3];
      return [a(0, 0), a(bmp.width - 1, 0), a(0, bmp.height - 1), a(bmp.width - 1, bmp.height - 1)];
    }, [...bytes]);

    await page.goto("/image-converter");
    await choose(page, "Choose images", "photo.png");
    await page.getByLabel("Output format").selectOption("image/png");
    await page.getByRole("button", { name: /^Convert to PNG/ }).click();
    expect(await corners((await download(page, /^Download photo\.png$/)).bytes)).toEqual([0, 255, 255, 255]);

    await page.goto("/rotate-flip-image");
    await choose(page, "Choose images", "photo.png");
    await page.getByRole("button", { name: "↻ Rotate right" }).click();
    await page.getByRole("button", { name: /^Apply/ }).click();
    // A quarter turn clockwise moves the transparent top-left corner to the top right.
    expect(await corners((await download(page, /^Download photo/)).bytes)).toEqual([255, 0, 255, 255]);
  });

  test("rotate right turns the picture a quarter clockwise", async ({ page }) => {
    await page.goto("/rotate-flip-image");
    await choose(page, "Choose images", "photo.png");
    await page.getByRole("button", { name: "↻ Rotate right" }).click();
    await page.getByRole("button", { name: /^Apply/ }).click();
    const out = await download(page, /^Download photo/);
    const q = await quadrants(page, out.bytes, "image/png");
    expect([q.width, q.height]).toEqual([60, 80]);
    expect(q.colours).toEqual(["blue", "red", "white", "green"]);
    await expectAccessible(page);
  });

  test("quarter-turn flips match the displayed horizontal and vertical axes", async ({ page }) => {
    await page.goto("/rotate-flip-image");
    await choose(page, "Choose images", "photo.png");
    for (const [label, expected] of [
      ["Flip horizontal", ["red", "blue", "green", "white"]],
      ["Flip vertical", ["white", "green", "blue", "red"]],
    ] as const) {
      await page.getByRole("button", { name: "Reset", exact: true }).click();
      await page.getByRole("button", { name: "↻ Rotate right" }).click();
      await page.getByRole("button", { name: new RegExp(label) }).click();
      await page.getByRole("button", { name: /^Apply/ }).click();
      const out = await download(page, /^Download photo/);
      expect((await quadrants(page, out.bytes, "image/png")).colours).toEqual(expected);
    }
  });

  test("rejects multi-page TIFFs before converting and still accepts single-page scans", async ({ page }) => {
    await page.goto("/tiff-to-png");
    await choose(page, "Choose images", "scan.tiff");
    await expect(page.getByText(/This TIFF has 3 pages/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Convert to PNG/ })).toBeDisabled();
    await choose(page, "Choose images", "photo.tiff");
    await expect(page.getByRole("button", { name: /^Convert to PNG/ })).toBeEnabled();
  });

  test("flip horizontal mirrors the picture", async ({ page }) => {
    await page.goto("/rotate-flip-image");
    await choose(page, "Choose images", "photo.png");
    await page.getByRole("button", { name: "⇋ Flip horizontal" }).click();
    await page.getByRole("button", { name: /^Apply/ }).click();
    const out = await download(page, /^Download photo/);
    expect((await quadrants(page, out.bytes, "image/png")).colours).toEqual(["green", "red", "white", "blue"]);
  });

  test("metadata remover shows the location and removes it without re-compressing", async ({ page }) => {
    await page.goto("/image-metadata");
    await choose(page, "Choose images", "photo.jpg", "photo.heic");
    const card = page.getByRole("article", { name: "Metadata in photo.jpg" });
    await expect(card).toContainText("location where it was taken");
    await card.getByText(/^Show the \d+ EXIF fields$/).click();
    await expect(card).toContainText("ExampleCam");
    await page.getByRole("button", { name: "Remove metadata from 2 images" }).click();

    const jpg = await download(page, /^Download photo-clean\.jpg$/);
    const info = readImageInfo(new Uint8Array(jpg.bytes))!;
    expect(info.exif?.gps ?? null).toBeNull();
    expect(info.exif?.tags.Make).toBeUndefined();
    expect(info.metadata).not.toContain("GPS location");
    expect(info.metadata).not.toContain("Comment");
    // Same picture, untouched: the compressed image data is identical, only metadata went.
    expect((await quadrants(page, jpg.bytes, "image/jpeg")).colours).toEqual(ORIGINAL);

    // HEIC can't be edited in place, so it is re-saved; the result must still carry no EXIF.
    // Both inputs map to photo-clean.jpg, so the second result is numbered.
    const heic = await download(page, /^Download photo-clean \(2\)\.jpg$/);
    const hInfo = readImageInfo(new Uint8Array(heic.bytes))!;
    expect(hInfo.exif ?? null).toBeNull();
    expect(hInfo.metadata.filter(tag => tag !== "ICC colour profile")).toEqual([]);
    expect((await quadrants(page, heic.bytes, "image/jpeg")).colours).toEqual(ORIGINAL);
    await expectAccessible(page);
  });

  test("HEIC cleaning removes tags added by the canvas encoder", async ({ page }) => {
    await page.addInitScript(() => {
      const native = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        native.call(this, blob => {
          if (!blob || blob.type !== "image/jpeg") return callback(blob);
          // An extra APP13 segment directly after the JPEG start marker.
          const tag = new Uint8Array([0xff, 0xed, 0, 6, 73, 80, 84, 67]);
          callback(new Blob([blob.slice(0, 2), tag, blob.slice(2)], { type: blob.type }));
        }, type, quality);
      };
    });
    await page.goto("/image-metadata");
    await choose(page, "Choose images", "photo.heic");
    await page.getByLabel(/Keep the colour profile/).uncheck();
    await page.getByLabel(/Keep the orientation/).uncheck();
    await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
    const { bytes } = await download(page, /^Download photo-clean\.jpg$/);
    expect(readImageInfo(bytes)).toMatchObject({ kind: "jpeg", metadata: [], exif: null });
    expect((await quadrants(page, bytes, "image/jpeg")).colours).toEqual(ORIGINAL);
  });

  test("DPI checker reports DPI and print size, and changes DPI losslessly", async ({ page }) => {
    await page.goto("/image-dimensions-dpi");
    await choose(page, "Choose images", "photo.jpg", "photo.png");
    const table = page.getByRole("table", { name: "Dimensions and resolution" });
    await expect(table.getByRole("row", { name: /photo\.jpg/ })).toContainText("300");
    await expect(table.getByRole("row", { name: /photo\.png/ })).toContainText("72");
    await page.getByLabel("New DPI").fill("150");
    await page.getByRole("button", { name: "Set 150 DPI on 2 images" }).click();
    const png = await download(page, /^Download photo.*\.png$/);
    expect(readImageInfo(new Uint8Array(png.bytes))?.dpi?.x).toBe(150);
    const jpg = await download(page, /^Download photo.*\.jpg$/);
    expect(readImageInfo(new Uint8Array(jpg.bytes))?.dpi?.x).toBe(150);
    expect((await quadrants(page, jpg.bytes, "image/jpeg")).colours).toEqual(ORIGINAL);
    await expectAccessible(page);
  });

  test("DPI checker adds resolution to a TIFF that has none (QA audit)", async ({ page }) => {
    await page.goto("/image-dimensions-dpi");
    await choose(page, "Choose images", "untagged.tiff");
    await page.getByLabel("New DPI").fill("300");
    await page.getByRole("button", { name: "Set 300 DPI", exact: true }).click();
    const out = await download(page, /^Download untagged.*\.tiff?$/);
    expect(readImageInfo(new Uint8Array(out.bytes))).toMatchObject({ kind: "tiff", width: 4, height: 4, dpi: { x: 300, y: 300 } });
  });

  test("file inspector spots a renamed file, lists a ZIP and computes SHA-256", async ({ page }) => {
    await page.goto("/file-inspector");
    await choose(page, "Choose files", "not-an-image.jpg", "sample.zip");
    const files = page.getByRole("list", { name: "Inspected files" });
    await expect(files).toContainText("content is plain text");
    await expect(files).toContainText("2 entries");
    const sha = createHash("sha256").update(await readFile(fx("sample.zip"))).digest("hex");
    await expect(files).toContainText(sha);
    await expectAccessible(page);
  });

  test("every image tool page is accessible before a file is chosen", async ({ page }) => {
    test.setTimeout(240_000);
    for (const path of ["/image-converter", "/image-compressor", "/image-resizer", "/image-cropper", "/rotate-flip-image", "/image-metadata", "/image-dimensions-dpi", "/file-inspector", ...ALL_PRESETS, ...SIZE_PRESETS]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("the general size compressor asks for a limit; shortcut pages link back to it (QA audit)", async ({ page }) => {
    await page.goto("/compress-image-to-size");
    await expect(page.getByLabel("Maximum size (KB)")).toHaveValue("");
    await choose(page, "Choose images", "photo.jpg");
    await expect(page.getByRole("button", { name: /^Compress/ })).toBeDisabled();
    await page.getByRole("group", { name: "Common limits" }).getByRole("button", { name: "50 KB" }).click();
    await expect(page.getByLabel("Maximum size (KB)")).toHaveValue("50");
    await expect(page.getByRole("button", { name: /^Compress/ })).toBeEnabled();

    await page.goto("/compress-image-to-100kb");
    await expect(page.getByLabel("Maximum size (KB)")).toHaveValue("100");
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Compress Image to a Size" }).click();
    await expect(page).toHaveURL(/\/compress-image-to-size$/);
  });

  test("All tools lists converter shortcuts under the converter", async ({ page }) => {
    await page.goto("/tools");
    const shortcuts = page.getByRole("list", { name: "Image Converter shortcuts" });
    await expect(shortcuts.getByRole("link")).toHaveCount(ALL_PRESETS.length);
    await shortcuts.getByRole("link", { name: "HEIC to JPG" }).click();
    await expect(page).toHaveURL(/\/heic-to-jpg$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("HEIC to JPG");
  });
});
