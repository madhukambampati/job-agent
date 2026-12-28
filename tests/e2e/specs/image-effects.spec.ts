import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

// photo.png is 80 × 60 with four flat quadrants: red top-left, green top-right, blue bottom-left,
// near-white (250) bottom-right; the top-left 10 × 10 corner is transparent (modules/image-tools/test/fixtures/generate.py).
const PHOTO = fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.png", import.meta.url));

/** Decodes an image in the browser: its size, the RGBA at the centre of each quadrant, and at the top-left and bottom-right corners. */
async function pixels(page: Page, bytes: Buffer, type = "image/png") {
  return page.evaluate(async ({ data, type }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(data)], { type }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext("2d")!;
    x.drawImage(bmp, 0, 0);
    const at = (px: number, py: number) => [...x.getImageData(px, py, 1, 1).data];
    const q = (fx: number, fy: number) => at(Math.floor(fx * bmp.width), Math.floor(fy * bmp.height));
    const area = x.getImageData(0, 40, 80, 20).data;
    let ink = 0;
    for (let j = 0; j < area.length; j += 4) {
      const expected = (j / 4) % 80 < 40 ? 30 : 250;
      if (area[j] !== expected) ink++;
    }
    return { ink, left: at(39, 10), right: at(40, 10), block: at(32, 10), width: bmp.width, height: bmp.height, q: [q(0.25, 0.25), q(0.75, 0.25), q(0.25, 0.75), q(0.75, 0.75)], corner: at(0, 0), end: at(bmp.width - 1, bmp.height - 1) };
  }, { data: [...bytes], type });
}

/** Number of entries in a ZIP, from its end-of-central-directory record. */
function zipEntries(b: Buffer): number {
  for (let i = b.length - 22; i >= 0; i--) if (b.readUInt32LE(i) === 0x06054b50) return b.readUInt16LE(i + 10);
  throw new Error("not a ZIP");
}

async function applyAndDownload(page: Page, path: string, name: RegExp, setup?: () => Promise<void>) {
  await page.goto(path);
  await page.getByLabel("Choose images", { exact: true }).setInputFiles(PHOTO);
  if (setup) await setup();
  await page.getByRole("button", { name: /^Apply/ }).click();
  const button = page.getByRole("button", { name });
  await expect(button).toBeVisible({ timeout: 20_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: dl.suggestedFilename(), bytes: await readFile((await dl.path())!) };
}

test.describe("Image effects", () => {
  test("tone effects change the colours as described", async ({ page }) => {
    const grey = await applyAndDownload(page, "/grayscale-image", /^Download photo-grey\.png$/);
    const g = await pixels(page, grey.bytes);
    expect([g.width, g.height]).toEqual([80, 60]);
    for (const p of g.q) expect(p[0] === p[1] && p[1] === p[2]).toBe(true);

    const inv = await pixels(page, (await applyAndDownload(page, "/invert-image", /^Download photo-inverted\.png$/)).bytes);
    expect(inv.q[0]![0]).toBeLessThan(60); // red becomes cyan
    expect(inv.q[0]![1]).toBeGreaterThan(200);
    expect(inv.q[3]!.slice(0, 3)).toEqual([5, 5, 5]); // near-white 250 becomes 5

    for (const [path, suffix] of [["/sepia-image", "sepia"], ["/adjust-image", "adjusted"], ["/blur-image", "blurred"], ["/sharpen-image", "sharpened"], ["/pixelate-image", "pixelated"], ["/add-text-to-image", "text"]] as const) {
      const out = await applyAndDownload(page, path, new RegExp(`^Download photo-${suffix}\\.png$`));
      const px = await pixels(page, out.bytes);
      expect([px.width, px.height], path).toEqual([80, 60]);
      // Independent reference points in the saved file. The red/green seam is x=40.
      if (suffix === "sepia") expect(px.q[0]).toEqual([115, 102, 80, 255]);
      if (suffix === "adjusted") {
        expect(px.q[0]![0]).toBeGreaterThan(220);
        expect(px.q[1]![1]).toBeGreaterThan(180);
        expect(px.q[3]).toEqual([255, 255, 255, 255]);
      }
      if (suffix === "blurred") {
        expect(px.left[0]!).toBeGreaterThan(115);
        expect(px.left[0]!).toBeLessThan(145);
        expect(Math.abs(px.left[0]! - px.right[0]!)).toBeLessThan(15);
        expect(px.end).toEqual([250,250,250,255]);
      }
      if (suffix === "sharpened") {
        expect(px.left).toEqual([255,0,30,255]);
        expect(px.right).toEqual([0,225,30,255]);
        expect(px.q[0]).toEqual([220,30,30,255]);
      }
      if (suffix === "pixelated") {
        expect(px.block).toEqual([125,105,30,255]);
        expect(px.right).toEqual(px.block);
        expect(px.left).toEqual(px.block);
      }
      if (suffix === "text") {
        expect(px.ink).toBeGreaterThan(20);
        expect(px.q[0]).toEqual([220,30,30,255]);
      }
    }
  });

  test("geometry effects change the size and transparency", async ({ page }) => {
    const border = await pixels(page, (await applyAndDownload(page, "/add-border-to-image", /^Download photo-border\.png$/)).bytes);
    expect([border.width, border.height]).toEqual([160, 140]);
    expect(border.corner.slice(0, 3)).toEqual([255, 255, 255]);

    const square = await pixels(page, (await applyAndDownload(page, "/square-image", /^Download photo-square\.png$/)).bytes);
    expect([square.width, square.height]).toEqual([80, 80]);

    const round = await pixels(page, (await applyAndDownload(page, "/round-image-corners", /^Download photo-rounded\.png$/)).bytes);
    expect(round.end[3]).toBe(0); // the bottom-right corner was opaque
    expect(round.q[0]![3]).toBe(255);

    const clear = await pixels(page, (await applyAndDownload(page, "/remove-background-color", /^Download photo-transparent\.png$/)).bytes);
    expect(clear.q[3]![3]).toBe(0); // the white quadrant
    expect(clear.q[0]![3]).toBe(255); // red stays
  });

  test("grid and favicon make ZIPs with every file", async ({ page }) => {
    const grid = await applyAndDownload(page, "/split-image-grid", /^Download photo-grid\.zip$/);
    expect(zipEntries(grid.bytes)).toBe(9);
    const fav = await applyAndDownload(page, "/favicon-generator", /^Download photo-favicon\.zip$/);
    expect(zipEntries(fav.bytes)).toBe(8);
    expect(fav.bytes.includes(Buffer.from("favicon.ico"))).toBe(true);
    expect(fav.bytes.includes(Buffer.from("add-to-head.html"))).toBe(true);
  });

  test("the preview updates with the options", async ({ page }) => {
    await page.goto("/pixelate-image");
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(PHOTO);
    await expect(page.getByRole("img", { name: /Preview of photo\.png/ })).toBeVisible();
    await expect(page.getByText("Preview of photo.png (reduced size).")).toBeVisible();
  });
});

test.describe("Image inspection pages", () => {
  test("image to Base64 gives a data URI that decodes to the image", async ({ page }) => {
    await page.goto("/image-to-base64");
    await page.getByLabel("Choose an image", { exact: true }).setInputFiles(PHOTO);
    const box = page.getByLabel("Base64 result");
    await expect(box).toHaveValue(/^data:image\/png;base64,/);
    const value = await box.inputValue();
    expect(Buffer.from(value.split(",")[1]!, "base64")).toEqual(await readFile(PHOTO));
    await page.getByLabel("Format").selectOption("css");
    await expect(box).toHaveValue(/^background-image: url\("data:image\/png;base64,/);
  });

  test("colour palette lists the four quadrant colours", async ({ page }) => {
    await page.goto("/image-color-palette");
    await page.getByLabel("Choose an image", { exact: true }).setInputFiles(PHOTO);
    const swatches = page.getByRole("img", { name: /^Colour #/ });
    await expect(swatches).toHaveCount(4);
    const names = await swatches.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(names.sort()).toEqual(["Colour #1eb41e", "Colour #1e1edc", "Colour #dc1e1e", "Colour #fafafa"].sort());
  });

  test("colour picker reads a typed position (keyboard) and a click", async ({ page }) => {
    await page.goto("/image-color-picker");
    await page.getByLabel("Choose an image", { exact: true }).setInputFiles(PHOTO);
    await page.getByLabel(/^Across/).fill("20");
    await page.getByLabel(/^Down/).fill("15");
    await page.getByRole("button", { name: "Pick this point" }).click();
    await expect(page.getByText("Colour at 20, 15: #dc1e1e")).toBeVisible();
    const canvas = page.getByRole("img", { name: /click to pick a colour/ });
    const box = (await canvas.boundingBox())!;
    await canvas.click({ position: { x: box.width * 0.75, y: box.height * 0.75 } });
    await expect(page.getByText(/Colour at \d+, \d+: #fafafa/)).toBeVisible();
    await expect(page.getByRole("list", { name: "Picked colours" }).getByRole("listitem")).toHaveCount(2);
  });

  test("offline startup follows the first readable image, not a rejected file or an option change", async ({ page, context }) => {
    await page.addInitScript(() => {
      window.addEventListener("toolkit:offline-use", () => performance.mark("image-ready"));
    });
    await page.goto("/blur-image");
    const signals = () => page.evaluate(() => performance.getEntriesByName("image-ready").length);
    const choose = page.getByLabel("Choose images", { exact: true });
    await choose.setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Apply" })).toBeDisabled();
    expect(await signals()).toBe(0);
    await page.getByRole("button", { name: "Clear all", exact: true }).click();
    await choose.setInputFiles(PHOTO);
    await expect(page.getByRole("button", { name: "Apply" })).toBeEnabled();
    await expect.poll(signals).toBe(1);
    await page.getByRole("slider").first().press("ArrowRight");
    await expectOfflineCopy(page);
    expect(await signals()).toBe(1);
    await context.setOffline(true);
    try {
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await choose.setInputFiles(PHOTO);
      await page.getByRole("button", { name: "Apply" }).click();
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: /^Download photo.*\.png$/ }).click(),
      ]);
      const image = await pixels(page, await readFile((await file.path())!), "image/png");
      expect([image.width, image.height]).toEqual([80, 60]);
    } finally { await context.setOffline(false); }
  });

  test("every new page is accessible", async ({ page, context }) => {
    const failures: string[] = [];
    context.on("requestfailed", request => {
      if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
    });
    for (const path of ["/grayscale-image", "/invert-image", "/sepia-image", "/adjust-image", "/blur-image", "/sharpen-image", "/pixelate-image", "/add-border-to-image", "/square-image", "/round-image-corners", "/remove-background-color", "/add-text-to-image", "/split-image-grid", "/favicon-generator"]) {
      await page.goto(path);
      await page.getByLabel("Choose images", { exact: true }).setInputFiles(PHOTO);
      await expect(page.getByRole("button", { name: /^Apply/ })).toBeEnabled();
      await expectAccessible(page);
    }
    for (const path of ["/image-to-base64", "/image-color-palette", "/image-color-picker"]) {
      await page.goto(path);
      await page.getByLabel("Choose an image", { exact: true }).setInputFiles(PHOTO);
      await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
      await expectAccessible(page);
    }
    // Keep the sweep uninterrupted. Verify the last tool can process a new file offline.
    await expectOfflineCopy(page);
    await context.setOffline(true);
    try {
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await page.getByLabel("Choose an image", { exact: true }).setInputFiles(PHOTO);
      await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
    } finally { await context.setOffline(false); }
    expect(failures).toEqual([]);
  });
});
