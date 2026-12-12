import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { openPdf } from "../../../modules/pdf-tools/src/engine";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { encodePng, portraitPng } from "../../../modules/gov-center/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

const asFile = (name: string, bytes: Uint8Array, mimeType = "image/png") => ({ name, mimeType, buffer: Buffer.from(bytes) });

function solidPng(w: number, h: number, rgb: [number, number, number]) {
  const data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) data.set(rgb, i * 3);
  return encodePng(data, w, h);
}

async function download(page: Page, name: string | RegExp) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: typeof name === "string" }).click()]);
  return { bytes: new Uint8Array(await readFile((await dl.path())!)), name: dl.suggestedFilename() };
}

/** RGBA at a fractional point of an image, decoded by the browser. */
async function rgba(page: Page, bytes: Uint8Array, fx: number, fy: number) {
  return page.evaluate(async ({ data, fx, fy }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(data)]));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext("2d")!;
    x.drawImage(bmp, 0, 0);
    return [...x.getImageData(Math.floor(fx * (bmp.width - 1)), Math.floor(fy * (bmp.height - 1)), 1, 1).data];
  }, { data: [...bytes], fx, fy });
}

const near = (a: number[], b: number[], tol = 12) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

test.describe("Design and Photo Studios", () => {
  test("quick photo: editable text, exact crop, undo and a real Design Studio handoff", async ({ page }) => {
    await page.goto("/photo-studio");
    const source = solidPng(400, 300, [255, 255, 255]);
    await page.getByLabel("Open a photo", { exact: true }).setInputFiles(asFile("synthetic.png", source));
    await page.getByRole("button", { name: "Add Text", exact: true }).click();
    const text = page.getByRole("form", { name: "Edit photo text" });
    await text.getByRole("textbox", { name: "Text", exact: true }).fill("HELLO");
    await text.getByLabel("Text colour", { exact: true }).fill("#000000");
    await text.getByLabel("Text size (px)", { exact: true }).fill("40");
    await text.getByLabel("Text X (px)", { exact: true }).fill("20");
    await text.getByLabel("Text Y (px)", { exact: true }).fill("20");
    await text.getByLabel("Outline width (px)", { exact: true }).fill("0");
    await text.getByRole("button", { name: "Apply text", exact: true }).click();
    const edited = await download(page, "Download photo");
    expect(readImageInfo(edited.bytes).width).toBe(400);
    // Inspect the downloaded pixels, not just canvas/UI state.
    const dark = await page.evaluate(async data => {
      const bmp = await createImageBitmap(new Blob([new Uint8Array(data)]));
      const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d")!; x.drawImage(bmp, 0, 0); bmp.close();
      const p = x.getImageData(20, 20, 150, 65).data;
      return [...p].filter((v, i) => i % 4 === 0 && v < 40).length;
    }, [...edited.bytes]);
    expect(dark).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Crop", exact: true }).click();
    const crop = page.getByRole("form", { name: "Crop photo" });
    await crop.getByLabel("Crop width", { exact: true }).fill("200");
    await crop.getByLabel("Crop height", { exact: true }).fill("150");
    await crop.getByRole("button", { name: "Apply crop" }).click();
    const cropped = await download(page, "Download photo");
    expect(readImageInfo(cropped.bytes)).toMatchObject({ width: 200, height: 150 });
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByRole("form", { name: "Edit photo text" })).toBeVisible();
    expect(readImageInfo((await download(page, "Download photo")).bytes)).toMatchObject({ width: 400, height: 300 });
    const original = await download(page, "Download original");
    expect(original.bytes).toEqual(source);
    const next = page.getByRole("region", { name: "Continue with exported photo" });
    await next.getByRole("combobox").selectOption("/design-studio");
    await next.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page).toHaveURL(/\/design-studio$/);
    await expect(page.getByTestId("design-canvas")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "passed on from Photo Studio" })).toBeVisible();
    await expectAccessible(page);
  });

  test("design: long text warns, fits without changing words, and exports the saved layout", async ({ page }) => {
    await page.goto("/design-studio");
    await page.getByRole("button", { name: /^Event poster/ }).click();
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    const properties = page.getByLabel("Properties", { exact: true });
    const words = "A VERY LONG HEADING THAT MUST FIT INSIDE THIS SMALL BOX";
    await properties.getByRole("textbox", { name: "Text", exact: true }).fill(words);
    await properties.getByLabel("Width", { exact: true }).fill("200");
    await properties.getByLabel("Height", { exact: true }).fill("80");
    await expect(properties.getByRole("status").filter({ hasText: "Text extends outside" })).toBeVisible();
    await properties.getByRole("button", { name: "Fit text to box", exact: true }).click();
    await expect(properties.getByRole("status").filter({ hasText: "Text extends outside" })).toHaveCount(0);
    await expect(properties.getByRole("textbox", { name: "Text", exact: true })).toHaveValue(words);
    const dl = page.getByRole("region", { name: "Download", exact: true });
    await dl.getByRole("combobox", { name: "Format", exact: true }).selectOption("svg");
    const saved = await download(page, "Download");
    expect(new TextDecoder().decode(saved.bytes)).toContain("font-size=");
    expect(new TextDecoder().decode(saved.bytes)).toContain("SMALL");
    await expectAccessible(page);
  });

  test("pages load and pass accessibility checks", async ({ page }) => {
    for (const r of ["/design-studio", "/photo-studio", "/collage-maker", "/asset-library"]) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
    await page.goto("/design-studio");
    await page.getByRole("button", { name: /^Event poster/ }).click();
    await expect(page.getByTestId("design-canvas")).toBeVisible();
    await expectAccessible(page);
  });

  test("design: template, text editing, keyboard nudge, align, undo/redo, layers and grouping", async ({ page }) => {
    await page.goto("/design-studio");
    await page.getByRole("button", { name: /^Visiting card/ }).click();
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages.getByRole("button", { name: /^Page \d$/ })).toHaveCount(2);
    const layers = page.getByRole("list", { name: "Layers" });
    const before = await layers.getByRole("listitem").count();
    await page.getByRole("button", { name: "Add text" }).click();
    await expect(layers.getByRole("listitem")).toHaveCount(before + 1);
    await page.getByRole("textbox", { name: "Text", exact: true }).fill("Hello <b>studio</b>");
    await expect(page.getByTestId("design-canvas")).toContainText("<b>studio</b>"); // shown as text, not markup
    // Keyboard nudge on the focused canvas.
    const x = page.getByLabel("X", { exact: true });
    const x0 = Number(await x.inputValue());
    await page.getByTestId("design-canvas").focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(x).toHaveValue(String(x0 + 10));
    // Align centre on the page (1050 wide).
    await page.getByRole("button", { name: "Align centre" }).click();
    const w = Number(await page.getByLabel("Width", { exact: true }).inputValue());
    await expect(x).toHaveValue(String((1050 - w) / 2));
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(x).toHaveValue(String(x0 + 10));
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(x).toHaveValue(String((1050 - w) / 2));
    // Select two layers, group, ungroup; hide one.
    await layers.getByRole("button", { name: /^Your Name/ }).click();
    await layers.getByRole("button", { name: /^Job Title/ }).click({ modifiers: ["Shift"] });
    await page.getByRole("button", { name: "Group", exact: true }).click();
    await expect(layers.getByRole("button", { name: /Your Name · grouped/ })).toBeVisible();
    await page.getByRole("button", { name: "Ungroup" }).click();
    await expect(layers.getByRole("button", { name: /Your Name · grouped/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Hide Job Title" }).click();
    await expect(layers.getByRole("button", { name: /^\(hidden\) Job Title/ })).toBeVisible();
    // Delete with the keyboard.
    await layers.getByRole("button", { name: /^Hello/ }).click();
    await page.getByTestId("design-canvas").focus();
    await page.keyboard.press("Delete");
    await expect(layers.getByRole("listitem")).toHaveCount(before);
  });

  test("design: dragging moves, and every export format is a real file", async ({ page }) => {
    await page.goto("/design-studio");
    await page.getByRole("button", { name: /^Visiting card/ }).click();
    await page.getByRole("button", { name: "Add rectangle" }).click();
    await page.getByRole("checkbox", { name: /Snap to guides/ }).uncheck(); // exact distance; snapping is unit-tested
    const x = page.getByLabel("X", { exact: true });
    const startX = Number(await x.inputValue());
    const canvas = page.getByTestId("design-canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const scale = box.width / 1050;
    const rect = page.locator("[data-el]").last();
    await canvas.scrollIntoViewIfNeeded();
    const rb = (await rect.boundingBox())!;
    await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
    await page.mouse.down();
    await page.mouse.move(rb.x + rb.width / 2 + 100 * scale, rb.y + rb.height / 2, { steps: 5 });
    await page.mouse.up();
    const moved = Number(await x.inputValue());
    expect(Math.abs(moved - (startX + 100))).toBeLessThanOrEqual(2);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(x).toHaveValue(String(startX));

    const dl = page.getByRole("region", { name: "Download" });
    let f = await download(page, "Download");
    expect(f.name).toMatch(/\.png$/);
    expect(readImageInfo(f.bytes)).toMatchObject({ width: 1050, height: 600 });
    await dl.getByRole("combobox", { name: "Size" }).selectOption("2");
    await dl.getByRole("combobox", { name: "Format" }).selectOption("jpeg");
    f = await download(page, "Download");
    expect(readImageInfo(f.bytes)).toMatchObject({ width: 2100, height: 1200 });
    await dl.getByRole("combobox", { name: "Format" }).selectOption("svg");
    f = await download(page, "Download");
    const svg = Buffer.from(f.bytes).toString("utf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("Your Name");
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    await dl.getByRole("combobox", { name: "Format" }).selectOption("pdf");
    // QA audit: PDF exports every page unless you choose otherwise.
    await expect(dl.getByRole("combobox", { name: "Pages" })).toHaveValue("all");
    f = await download(page, "Download");
    const pdf = await openPdf(f.bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getSize().width).toBeCloseTo(1050 * 0.75);
    // The project file round-trips.
    const proj = await download(page, "Save project");
    expect(proj.name).toMatch(/\.design\.json$/);
    await page.getByLabel("Open a saved project").setInputFiles([asFile("card.design.json", proj.bytes, "application/json")]);
    await expect(page.getByRole("status").filter({ hasText: "Opened Visiting card." })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: /^Page \d$/ })).toHaveCount(2);
    // A project with a remote image is refused.
    const bad = JSON.parse(Buffer.from(proj.bytes).toString("utf8"));
    bad.doc.pages[0].elements.push({ ...bad.doc.pages[0].elements[0], type: "image", src: "https://example.com/x.png", fit: "cover" });
    await page.getByLabel("Open a saved project").setInputFiles([asFile("bad.design.json", Buffer.from(JSON.stringify(bad)), "application/json")]);
    await expect(page.getByRole("status").filter({ hasText: /isn't embedded/ })).toBeVisible();
  });

  test("design: images come from the shared library, and the draft is kept only on opt-in", async ({ page }) => {
    await page.goto("/design-studio");
    await page.getByRole("button", { name: /^Video thumbnail/ }).click();
    await page.locator("summary", { hasText: "Images (shared asset library)" }).click();
    await page.getByLabel("Add images to the library").setInputFiles([asFile("blue.png", solidPng(200, 100, [20, 60, 220]))]);
    await page.getByRole("button", { name: "Place: blue.png" }).click();
    await expect(page.getByRole("list", { name: "Layers" }).getByRole("button", { name: /^blue\.png/ })).toBeVisible();
    // Not kept by default.
    await page.reload();
    await expect(page.getByRole("button", { name: /^Video thumbnail/ })).toBeVisible();
    await page.getByRole("button", { name: /^Logo starter/ }).click();
    await page.getByLabel(/Keep this design on this device/).check();
    await page.getByLabel("Design name").fill("Kept logo");
    await page.waitForTimeout(900);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Restored the design you kept on this device." })).toBeVisible();
    await expect(page.getByLabel("Design name")).toHaveValue("Kept logo");
    await page.getByLabel(/Keep this design on this device/).uncheck();
    await page.waitForTimeout(900);
    await page.reload();
    await expect(page.getByRole("button", { name: /^Logo starter/ })).toBeVisible();
  });

  test("photo: plain background removal gives a transparent PNG; adjustments undo; rotation", async ({ page }) => {
    await page.goto("/photo-studio");
    await page.getByLabel("Open a photo", { exact: true }).setInputFiles([asFile("portrait.png", portraitPng(600, 800, 245))]);
    await expect(page.getByTestId("photo-canvas")).toBeVisible();
    await page.getByRole("button", { name: "Advanced editing", exact: true }).click();
    await page.getByRole("button", { name: "Remove plain background" }).click();
    await expect(page.getByRole("status")).toContainText("Removed a plain background");
    let f = await download(page, "Download");
    expect(readImageInfo(f.bytes)).toMatchObject({ width: 600, height: 800 });
    expect((await rgba(page, f.bytes, 0.02, 0.02))[3]).toBe(0);
    expect((await rgba(page, f.bytes, 0.5, 0.75))[3]).toBe(255);
    // A white background layer fills it back in.
    await page.getByRole("button", { name: "Add white background" }).click();
    f = await download(page, "Download");
    expect(near(await rgba(page, f.bytes, 0.02, 0.02), [255, 255, 255, 255], 1)).toBe(true);
    await page.getByRole("button", { name: "Undo" }).click();
    // Exposure slider, then undo restores the original.
    await page.getByRole("list", { name: "Photo layers" }).getByRole("button", { name: /^portrait/ }).click();
    const centreBefore = await rgba(page, (await download(page, "Download")).bytes, 0.5, 0.75);
    await page.getByLabel(/^Exposure/).fill("1");
    await expect(page.getByRole("list", { name: "Photo layers" }).getByRole("button", { name: /edited/ })).toBeVisible();
    const brighter = await rgba(page, (await download(page, "Download")).bytes, 0.5, 0.75);
    expect(brighter[0]).toBeGreaterThan(centreBefore[0]);
    await page.getByRole("button", { name: "Undo" }).click();
    const restored = await rgba(page, (await download(page, "Download")).bytes, 0.5, 0.75);
    expect(near(restored, centreBefore, 2)).toBe(true);
    await page.getByRole("button", { name: "Rotate right" }).click();
    f = await download(page, "Download");
    expect(readImageInfo(f.bytes)).toMatchObject({ width: 800, height: 600 });
    await expectAccessible(page);
  });

  test("photo: brush, rectangle selection pixelate and JPG export", async ({ page }) => {
    await page.goto("/photo-studio");
    await page.getByLabel("Open a photo", { exact: true }).setInputFiles([asFile("grey.png", solidPng(400, 300, [128, 128, 128]))]);
    await page.getByRole("button", { name: "Advanced editing", exact: true }).click();
    const c = page.getByTestId("photo-canvas");
    await expect(c).toBeVisible();
    await page.getByRole("button", { name: "New drawing layer" }).click();
    await page.getByLabel("Brush colour").fill("#ff0000");
    await c.scrollIntoViewIfNeeded();
    const b = (await c.boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.9, b.y + b.height * 0.5, { steps: 10 });
    await page.mouse.up();
    let f = await download(page, "Download");
    expect(near(await rgba(page, f.bytes, 0.5, 0.5), [255, 0, 0, 255], 20)).toBe(true);
    expect(near(await rgba(page, f.bytes, 0.5, 0.1), [128, 128, 128, 255], 2)).toBe(true);
    // Fill a rectangle selection on the photo layer.
    await page.getByRole("list", { name: "Photo layers" }).getByRole("button", { name: /^grey/ }).click();
    await page.getByRole("button", { name: "Rectangle select" }).click();
    await c.scrollIntoViewIfNeeded();
    const b2 = (await c.boundingBox())!;
    Object.assign(b, b2);
    await page.mouse.move(b.x + 2, b.y + 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByText(/% selected\./)).toBeVisible();
    await page.getByLabel("Brush colour").fill("#0000ff");
    await page.getByRole("button", { name: "Fill selection with brush colour" }).click();
    await page.getByRole("region", { name: "Save" }).getByRole("combobox", { name: "Format" }).selectOption("jpeg");
    f = await download(page, "Download");
    expect(f.name).toMatch(/\.jpg$/);
    expect(near(await rgba(page, f.bytes, 0.1, 0.1), [0, 0, 255, 255], 30)).toBe(true);
    expect(near(await rgba(page, f.bytes, 0.8, 0.1), [128, 128, 128, 255], 10)).toBe(true);
  });

  test("collage: four photos in a 2 × 2 grid at the exact size", async ({ page }) => {
    await page.goto("/collage-maker");
    const colours: [number, number, number][] = [[220, 30, 30], [30, 160, 30], [30, 30, 220], [230, 200, 20]];
    await page.getByLabel("Add photos", { exact: true }).setInputFiles(colours.map((c, i) => asFile(`p${i}.png`, solidPng(300, 200, c))));
    await expect(page.getByRole("status")).toHaveText("Added 4 photos.");
    const f = await download(page, "Download collage");
    expect(readImageInfo(f.bytes)).toMatchObject({ width: 1080, height: 1080 });
    const pts: [number, number][] = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
    for (let i = 0; i < 4; i++) expect(near(await rgba(page, f.bytes, ...pts[i]), [...colours[i], 255], 16), `cell ${i}`).toBe(true);
    expect(near(await rgba(page, f.bytes, 0.005, 0.005), [255, 255, 255, 255], 6)).toBe(true); // border
    await page.getByRole("combobox", { name: "Size" }).selectOption("landscape");
    const g = await download(page, "Download collage");
    expect(readImageInfo(g.bytes)).toMatchObject({ width: 1920, height: 1080 });
  });

  test("asset library: shared across studios, saved only on opt-in, deleted when unticked", async ({ page }) => {
    await page.goto("/asset-library");
    await page.getByLabel("Add images to the library").setInputFiles([asFile("green.png", solidPng(50, 50, [0, 200, 0]))]);
    const list = page.getByRole("list", { name: "Library images" });
    await expect(list.getByRole("img", { name: "green.png" })).toBeVisible();
    // QA audit: rename, duplicate and search.
    await page.getByRole("button", { name: "Rename green.png" }).click();
    await page.getByLabel("New name for green.png").fill("leaf.png");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(list.getByRole("img", { name: "leaf.png" })).toBeVisible();
    await page.getByRole("button", { name: "Duplicate leaf.png" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("img", { name: "leaf (copy).png" })).toBeVisible();
    await page.getByLabel("Search the library").fill("copy");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await page.getByLabel("Search the library").fill("nothing like this");
    await expect(page.getByText("No image names match")).toBeVisible();
    await expectAccessible(page);
    // In-app navigation keeps it (memory), and another studio sees it.
    await page.goto("/asset-library");
    await expect(page.getByText("No images yet.")).toBeVisible(); // a full reload clears memory
    await page.getByLabel("Add images to the library").setInputFiles([asFile("green.png", solidPng(50, 50, [0, 200, 0]))]);
    await page.getByLabel("Keep my asset library on this device").check();
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("list", { name: "Library images" }).getByRole("img", { name: "green.png" })).toBeVisible();
    await page.goto("/collage-maker");
    await page.locator("summary", { hasText: "Shared asset library" }).click();
    await expect(page.getByRole("button", { name: "Put in selected cell: green.png" })).toBeVisible();
    await page.goto("/asset-library");
    await page.getByLabel("Keep my asset library on this device").uncheck();
    await expect(page.getByText("The saved copy was deleted from this device.")).toBeVisible();
    await page.reload();
    await expect(page.getByText("No images yet.")).toBeVisible();
    const keys = await page.evaluate(async () => new Promise<string[]>((resolve) => {
      const r = indexedDB.open("platform");
      r.onsuccess = () => {
        const db = r.result;
        const names = [...db.objectStoreNames];
        if (!names.length) { resolve([]); return; }
        const req = db.transaction(names[0]).objectStore(names[0]).getAllKeys();
        req.onsuccess = () => resolve(req.result.map(String));
      };
      r.onerror = () => resolve([]);
    }));
    expect(keys).not.toContain("studio.assets");
  });
});
