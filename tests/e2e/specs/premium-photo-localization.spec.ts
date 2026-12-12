import { readFile, writeFile } from "node:fs/promises";
import { encodePng } from "../../../modules/gov-center/test/samples";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import type { Page } from "@playwright/test";
import te from "../../../apps/web/src/i18n/content/te.json" with { type: "json" };
import hi from "../../../apps/web/src/i18n/content/hi.json" with { type: "json" };
import es from "../../../apps/web/src/i18n/content/es.json" with { type: "json" };
import ar from "../../../apps/web/src/i18n/content/ar.json" with { type: "json" };
import { expect, expectAccessible, test } from "./fixtures";

const catalogues: Record<string, Record<string, string>> = { te, hi, es, ar };
const locales = ["en", "te", "hi", "es", "ar"] as const;
const script = { en: "SAMPLE TEXT", te: "తెలుగు వచనం", hi: "मूल पाठ", es: "TEXTO ORIGINAL", ar: "نص أصلي" };
const forty = { en: "40", te: "౪౦", hi: "४०", es: "40", ar: "٤٠" };
const twoHundred = { en: "200", te: "౨౦౦", hi: "२००", es: "200", ar: "٢٠٠" };
const solid = () => encodePng(new Uint8Array(400 * 300 * 3).fill(255), 400, 300);
async function download(page: Page, name: string) {
  const pending = page.waitForEvent("download"); await page.getByRole("button", { name, exact: true }).click();
  const file = await pending; return { name: file.suggestedFilename(), bytes: new Uint8Array(await readFile((await file.path())!)) };
}

for (const locale of locales) {
  const tx = (s: string) => catalogues[locale]?.[s] ?? s;
  test(`photo localization ${locale}: native text/crop, actual pixels, undo and unchanged original`, async ({ page }, info) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    const uploads: string[] = []; page.on("request", r => { if (!["GET", "HEAD"].includes(r.method()) || r.postDataBuffer()) uploads.push(r.url()); });
    await page.goto("/photo-studio");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Photo Studio"));
    const original = solid();
    await page.getByLabel(tx("Open a photo"), { exact: true }).setInputFiles({ name: "Private-synthetic.png", mimeType: "image/png", buffer: Buffer.from(original) });
    await page.getByRole("button", { name: tx("Add Text"), exact: true }).click();
    const form = page.getByRole("form", { name: tx("Edit photo text"), exact: true });
    await form.getByRole("textbox", { name: tx("Text"), exact: true }).fill(script[locale]);
    await form.getByLabel(tx("Text size (px)"), { exact: true }).fill(forty[locale]);
    for (const label of ["Text X (px)", "Text Y (px)"]) await form.getByLabel(tx(label), { exact: true }).fill("20");
    await form.getByLabel(tx("Outline width (px)"), { exact: true }).fill("0");
    await form.getByLabel(tx("Text colour"), { exact: true }).fill("#000000");
    await form.getByRole("button", { name: tx("Apply text"), exact: true }).click();
    const output = await download(page, tx("Download photo"));
    expect(readImageInfo(output.bytes)).toMatchObject({ kind: "png", width: 400, height: 300 });
    const dark = await page.evaluate(async data => {
      const image = await createImageBitmap(new Blob([new Uint8Array(data)])), c = new OffscreenCanvas(image.width, image.height), x = c.getContext("2d")!;
      x.drawImage(image, 0, 0); image.close(); const p = x.getImageData(20, 20, 380, 75).data;
      let dark = 0; for (let i = 0; i < p.length; i += 4) if (p[i]! < 100 && p[i + 1]! < 100 && p[i + 2]! < 100) dark++;
      return dark;
    }, [...output.bytes]);
    expect(dark).toBeGreaterThan(100);
    await expect(form.getByRole("textbox", { name: tx("Text"), exact: true })).toHaveValue(script[locale]);
    await page.getByRole("button", { name: tx("Crop"), exact: true }).click();
    const crop = page.getByRole("form", { name: tx("Crop photo"), exact: true });
    await crop.getByLabel(tx("Crop width"), { exact: true }).fill("-1");
    await crop.getByRole("button", { name: tx("Apply crop"), exact: true }).click();
    await expect(crop.getByRole("alert")).toBeVisible();
    await crop.getByLabel(tx("Crop width"), { exact: true }).fill(twoHundred[locale]);
    await crop.getByLabel(tx("Crop height"), { exact: true }).fill("150");
    await crop.getByRole("button", { name: tx("Apply crop"), exact: true }).click();
    expect(readImageInfo((await download(page, tx("Download photo"))).bytes)).toMatchObject({ width: 200, height: 150 });
    await page.getByRole("button", { name: tx("Undo"), exact: true }).click();
    await expect(page.getByRole("form", { name: tx("Edit photo text"), exact: true }).getByRole("textbox", { name: tx("Text"), exact: true })).toHaveValue(script[locale]);
    expect((await download(page, tx("Download original"))).bytes).toEqual(original);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page); expect(uploads).toEqual([]);
    expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain(script[locale]);
    await writeFile(`/private/tmp/toolkit-premium-20261211/photo-native-${locale}-${info.project.name}.png`, output.bytes);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/photo-native-${locale}-${info.project.name}.png`, fullPage: true });
  });

  test(`asset localization ${locale}: preserved names, opt-in and actual deletion`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/asset-library");
    await page.getByLabel(tx("Add images to the library"), { exact: true }).setInputFiles({ name: "Original-English-name.png", mimeType: "image/png", buffer: Buffer.from(solid()) });
    await expect(page.getByRole("list", { name: tx("Library images"), exact: true })).toContainText("Original-English-name.png");
    const remember = page.getByRole("checkbox", { name: new RegExp(tx("Keep my asset library on this device")) });
    await expect(remember).not.toBeChecked(); await remember.check();
    await expect(page.getByText(tx("Saved on this device."), { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("list", { name: tx("Library images"), exact: true })).toContainText("Original-English-name.png");
    await page.getByRole("button", { name: tx("Rename {name}").replace("{name}", "Original-English-name.png"), exact: true }).click();
    await page.getByRole("textbox", { name: tx("New name for {name}").replace("{name}", "Original-English-name.png"), exact: true }).fill("User name: తెలుగు हिन्दी العربية");
    await page.getByRole("button", { name: tx("Save"), exact: true }).click();
    await expect(page.getByRole("list", { name: tx("Library images"), exact: true })).toContainText("User name: తెలుగు हिन्दी العربية");
    await remember.uncheck(); await expect(page.getByText(tx("The saved copy was deleted from this device."), { exact: true })).toBeVisible();
    await expectAccessible(page); await page.reload();
    await expect(page.getByText(tx("No images yet."), { exact: true })).toBeVisible();
  });
}

test("photo language switch keeps artwork bytes and user text unchanged", async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem("ui.locale")) localStorage.setItem("ui.locale", "en"); });
  await page.goto("/photo-studio");
  await page.getByLabel("Open a photo", { exact: true }).setInputFiles({ name: "Synthetic-switch.png", mimeType: "image/png", buffer: Buffer.from(solid()) });
  await page.getByRole("button", { name: "Add Text", exact: true }).click();
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("KEEP THIS USER TEXT");
  await page.getByRole("button", { name: "Apply text", exact: true }).click();
  const before = await download(page, "Download photo");
  await page.getByLabel("Language", { exact: true }).selectOption("ar");
  await expect(page.getByRole("textbox", { name: ar["Text"], exact: true })).toHaveValue("KEEP THIS USER TEXT");
  const after = await download(page, ar["Download photo"]);
  expect(after.name).toBe(before.name); expect(after.bytes).toEqual(before.bytes);
});

for (const locale of ["en", "es"] as const) test(`unsupported WebP export ${locale} never downloads a PNG with a WebP name`, async ({ page }, info) => {
  const tx = (s: string) => catalogues[locale]?.[s] ?? s;
  await page.addInitScript(locale => {
    localStorage.setItem("ui.locale", locale);
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) { return original.call(this, callback, type === "image/webp" ? "image/png" : type, quality); };
  }, locale);
  await page.goto("/photo-studio");
  await page.getByLabel(tx("Open a photo"), { exact: true }).setInputFiles({ name: "Synthetic-codec.png", mimeType: "image/png", buffer: Buffer.from(solid()) });
  await page.getByRole("region", { name: tx("Save"), exact: true }).getByRole("combobox").selectOption("webp");
  const pending = page.waitForEvent("download", { timeout: 1500 }).catch(() => null);
  await page.getByRole("button", { name: tx("Download photo"), exact: true }).click();
  const file = await pending;
  if (file) { const bytes = new Uint8Array(await readFile((await file.path())!)); await writeFile(`/private/tmp/toolkit-premium-20261211/photo-fallback-before-${info.project.name}.json`, JSON.stringify({ name: file.suggestedFilename(), actual: readImageInfo(bytes).kind })); }
  expect(file, "Unsupported encoding must not mislabel the fallback PNG").toBeNull();
  await expect(page.getByRole("status").filter({ hasText: locale === "en" ? "Choose PNG" : "Elige PNG" })).toBeVisible();
});

test("animated photo input discloses still output and preserves the original GIF", async ({ page }) => {
  const original = new Uint8Array(await readFile(new URL("../../../modules/image-tools/test/fixtures/animated.gif", import.meta.url)));
  const input = readImageInfo(original);
  expect(input.animated).toBe(true); expect(input.frames).toBe(2);
  await page.addInitScript(() => localStorage.setItem("ui.locale", "es"));
  await page.goto("/photo-studio");
  const notice = page.getByRole("note").filter({ hasText: es["Animated inputs are edited as a still image; animation is not preserved."] });
  await expect(notice).toBeVisible();
  await page.getByLabel(es["Open a photo"], { exact: true }).setInputFiles({ name: "Synthetic-animation.gif", mimeType: "image/gif", buffer: Buffer.from(original) });
  await expect(page.getByRole("button", { name: es["Download photo"], exact: true })).toBeVisible();
  await expect(notice).toBeVisible();
  const output = await download(page, es["Download photo"]);
  expect(readImageInfo(output.bytes)).toMatchObject({ kind: "png", width: input.width, height: input.height, animated: false });
  expect((await download(page, es["Download original"])).bytes).toEqual(original);
});
