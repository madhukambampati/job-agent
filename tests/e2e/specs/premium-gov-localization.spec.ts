import { readFile, writeFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { portraitPng, signaturePng } from "../../../modules/gov-center/test/samples";
import { readImageInfo } from "../../../modules/image-tools/src/engine";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import te from "../../../apps/web/src/i18n/content/te.json" with { type: "json" };
import hi from "../../../apps/web/src/i18n/content/hi.json" with { type: "json" };
import es from "../../../apps/web/src/i18n/content/es.json" with { type: "json" };
import ar from "../../../apps/web/src/i18n/content/ar.json" with { type: "json" };
import { formatMessage } from "../../../packages/i18n/src/index";
import { expect, expectAccessible, test } from "./fixtures";

const languages = ["en", "te", "hi", "es", "ar"] as const;
const catalogues: Record<string, Record<string, string>> = { te, hi, es, ar };
const file = (name: string, bytes: Uint8Array, mimeType: string) => ({ name, mimeType, buffer: Buffer.from(bytes) });
const native140 = { en: "140", te: "౧౪౦", hi: "१४०", es: "140", ar: "١٤٠" };
const native60 = { en: "60", te: "౬౦", hi: "६०", es: "60", ar: "٦٠" };

async function saved(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  const download = await pending;
  return { name: download.suggestedFilename(), bytes: new Uint8Array(await readFile((await download.path())!)) };
}

test("government follow-up: language switch preserves saved photo and hands actual bytes to converter", async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem("ui.locale")) localStorage.setItem("ui.locale", "en"); });
  await page.goto("/passport-photo");
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles(file("Synthetic-language-switch.png", portraitPng(), "image/png"));
  await page.getByRole("button", { name: "Make photo", exact: true }).click();
  const before = await saved(page, "Download Synthetic-language-switch-413x531.jpg");
  await page.getByLabel("Language", { exact: true }).selectOption("ar");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ar["Passport and Application Photo Maker"]);
  const checks = page.getByRole("list", { name: ar["File checks"], exact: true });
  await expect(checks).toContainText("عرض 413 بكسل وارتفاع 531 بكسل");
  const after = await saved(page, `${ar["Download"]} Synthetic-language-switch-413x531.jpg`);
  expect(Buffer.from(after.bytes)).toEqual(Buffer.from(before.bytes));
  const result = page.getByRole("list", { name: ar["Results"], exact: true }).locator(":scope > li").filter({ hasText: "Synthetic-language-switch-413x531.jpg" });
  await result.getByLabel(ar["Use this result in another tool"], { exact: true }).selectOption("/image-converter");
  await result.getByRole("button", { name: ar["Open"], exact: true }).click();
  await expect(page).toHaveURL(/\/image-converter$/);
  await expect(page.getByText("Synthetic-language-switch-413x531.jpg", { exact: true })).toBeVisible();
  await page.getByLabel(ar["Output format"], { exact: true }).selectOption("image/png");
  await page.getByRole("button", { name: ar["Convert to {format}"].replace("{format}", "PNG"), exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: new RegExp(`^${ar["Download"]} .*\\.png$`) }).click();
  const converted = new Uint8Array(await readFile((await (await pending).path())!));
  const image = readImageInfo(converted)!;
  expect([image.kind, image.width, image.height]).toEqual(["png", 413, 531]);
});

test("government follow-up: Spanish fractional size limit has actionable failure and no output", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ui.locale", "es"));
  await page.goto("/signature-resizer");
  await page.getByLabel(es["Choose a signature photo or scan"], { exact: true }).setInputFiles(file("Synthetic-small-limit.png", signaturePng(), "image/png"));
  await page.getByLabel(es["Width (pixels)"], { exact: true }).fill("140");
  await page.getByLabel(es["Height (pixels)"], { exact: true }).fill("60");
  await page.getByLabel(es["Maximum size (KB)"], { exact: true }).fill("0,1");
  await page.getByRole("button", { name: es["Prepare signature"], exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("supera el límite de 0,1 KB");
  await expect(page.getByRole("img", { name: es["Prepared signature"], exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Descargar Synthetic-small-limit/ })).toHaveCount(0);
  await expectAccessible(page);
});

for (const locale of languages) {
  const tx = (source: string, vars?: Record<string, string | number>) => formatMessage(catalogues[locale]?.[source] ?? source, locale, vars);
  test(`government localization ${locale}: sourced passport guidance and actual checked JPEG/print sheet`, async ({ page }, info) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    const transmissions: string[] = [];
    page.on("request", r => { if (!["GET", "HEAD"].includes(r.method()) || r.postDataBuffer()) transmissions.push(r.url()); });
    await page.goto("/passport-photo");
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tx("Passport and Application Photo Maker"));
    await expect(page.getByText(tx("Official photo requirements"), { exact: true })).toBeVisible();
    const original = portraitPng();
    await page.getByLabel(tx("Choose a photo"), { exact: true }).setInputFiles(file("Private-synthetic-portrait.png", original, "image/png"));
    const crop = page.getByRole("slider", { name: tx("Crop position"), exact: true });
    await expect(crop).toBeVisible();
    const before = await crop.getAttribute("aria-valuetext");
    await crop.focus(); await page.keyboard.press("ArrowDown");
    await expect(crop).not.toHaveAttribute("aria-valuetext", before!);
    await page.getByRole("button", { name: tx("Make photo"), exact: true }).click();
    const output = await saved(page, `${tx("Download")} Private-synthetic-portrait-413x531.jpg`);
    const image = readImageInfo(output.bytes)!;
    expect([image.kind, image.width, image.height, Math.round(image.dpi!.x)]).toEqual(["jpeg", 413, 531, 300]);
    const sheet = await saved(page, `${tx("Download")} Private-synthetic-portrait-sheet-4x6.jpg`);
    const sheetInfo = readImageInfo(sheet.bytes)!;
    expect([sheetInfo.kind, sheetInfo.width, sheetInfo.height]).toEqual(["jpeg", 1200, 1800]);
    await expect(page.getByRole("heading", { name: tx("Checks: meets the stated file requirements"), exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: tx("File checks"), exact: true })).toContainText(tx("Dimensions"));
    await expect(page.locator("#check-heading").locator("..")).toContainText(tx("It looks plain and light."));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    expect(transmissions).toEqual([]);
    expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain("Private-synthetic-portrait");
    await writeFile(`/private/tmp/toolkit-premium-20261211/gov-photo-${locale}-${info.project.name}.jpg`, output.bytes);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/passport-${locale}-${info.project.name}.png`, fullPage: true });
  });

  test(`government localization ${locale}: native numeric signature settings and real saved pixels`, async ({ page }, info) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/signature-resizer");
    await page.getByLabel(tx("Choose a signature photo or scan"), { exact: true }).setInputFiles(file("Private-synthetic-sign.png", signaturePng(), "image/png"));
    await page.getByRole("checkbox", { name: tx("Make the paper white and the ink solid") }).check();
    await page.getByLabel(tx("Width (pixels)"), { exact: true }).fill(native140[locale]);
    await page.getByLabel(tx("Height (pixels)"), { exact: true }).fill(native60[locale]);
    await page.getByLabel(tx("Minimum size (KB)"), { exact: true }).fill("10");
    await page.getByLabel(tx("Maximum size (KB)"), { exact: true }).fill("20");
    await page.getByRole("button", { name: tx("Prepare signature"), exact: true }).click();
    const output = await saved(page, `${tx("Download")} Private-synthetic-sign-140x60.jpg`);
    const image = readImageInfo(output.bytes)!;
    expect([image.kind, image.width, image.height]).toEqual(["jpeg", 140, 60]);
    expect(output.bytes.length).toBeGreaterThanOrEqual(10 * 1024); expect(output.bytes.length).toBeLessThanOrEqual(20_000);
    const pixels = await page.evaluate(async data => {
      const image = await createImageBitmap(new Blob([new Uint8Array(data)]));
      const canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0); image.close();
      const bg = [...ctx.getImageData(0, 0, 1, 1).data], all = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let dark = 0; for (let i = 0; i < all.length; i += 4) if (all[i]! < 100 && all[i + 1]! < 100 && all[i + 2]! < 100) dark++;
      return { bg, dark };
    }, [...output.bytes]);
    expect(pixels.bg.slice(0, 3).every(n => n > 245)).toBe(true); expect(pixels.dark).toBeGreaterThan(10);
    await expect(page.getByText(tx("Meets every requirement you entered."), { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    await writeFile(`/private/tmp/toolkit-premium-20261211/gov-signature-${locale}-${info.project.name}.jpg`, output.bytes);
    await page.getByLabel(tx("Width (pixels)"), { exact: true }).fill("invalid");
    await expect(page.getByLabel(tx("Width (pixels)"), { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("button", { name: tx("Prepare signature"), exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: `${tx("Download")} Private-synthetic-sign-140x60.jpg`, exact: true })).toHaveCount(0);
  });

  test(`government localization ${locale}: PDF/image requirement checks and sourced country filtering`, async ({ page }, info) => {
    await page.addInitScript(l => localStorage.setItem("ui.locale", l), locale);
    await page.goto("/document-checker");
    await page.getByLabel("JPG", { exact: true }).check(); await page.getByLabel("PDF", { exact: true }).check();
    await page.getByLabel(tx("Most pages"), { exact: true }).fill("2");
    await page.getByLabel(tx("Choose files to check"), { exact: true }).setInputFiles([
      file("Private-mismatch.png", portraitPng(400, 400), "image/png"),
      file("Private-three.pdf", await samplePdf(3), "application/pdf"),
      file("Private-one.pdf", await samplePdf(1), "application/pdf"),
    ]);
    const list = page.getByRole("list", { name: tx("Checked files"), exact: true });
    await expect(list.locator(":scope > li")).toHaveCount(3);
    await expect(page.getByRole("list", { name: tx("Checks for {name}", { name: "Private-mismatch.png" }), exact: true })).toContainText(tx("{actual}; needs {required}", { actual: "PNG", required: "JPG, PDF" }));
    await expect(page.getByRole("list", { name: tx("Checks for {name}", { name: "Private-three.pdf" }), exact: true })).toContainText(tx("{actual} pages; at most {max}", { actual: 3, max: 2 }));
    await expect(list.locator(":scope > li").filter({ hasText: "Private-one.pdf" })).toContainText(tx("Meets the requirement"));
    await expectAccessible(page);
    await page.goto("/government-standards");
    await page.getByLabel(tx("Country"), { exact: true }).selectOption("Canada");
    const standards = page.getByRole("list", { name: tx("Standards"), exact: true }).locator(":scope > li");
    await expect(standards).toHaveCount(1);
    await expect(standards.getByRole("heading")).toHaveText(tx("Canadian passport photo (printed)"));
    if (locale === "en") await expect(standards).toContainText("Dec 12, 2026");
    if (locale === "ar") await expect(standards).toContainText(/(?:12|١٢) ديسمبر (?:2026|٢٠٢٦)/);
    await expect(standards.locator('a[href^="https://www.canada.ca/"]')).toBeVisible();
    await expect(standards).toContainText(tx("50 mm wide by 70 mm high; face 31–36 mm from chin to crown."));
    await standards.getByRole("link", { name: tx("Check a photo for this"), exact: true }).click();
    await expect(page.getByLabel(tx("Requirement"), { exact: true })).toHaveValue("canada-passport-print");
    await expect(page.getByRole("button", { name: tx("Make photo"), exact: true })).toHaveCount(0);
    await expect(page.getByText(tx("This authority crops the photo itself, or doesn't allow it to be changed, so this tool only checks your file. Use the original photo straight from the camera."), { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    await page.screenshot({ path: `/private/tmp/toolkit-premium-20261211/screenshots-progress/passport-check-${locale}-${info.project.name}.png`, fullPage: true });
  });
}
