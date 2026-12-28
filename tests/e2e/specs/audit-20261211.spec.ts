import { invoicePrintMedia } from "./browser-controls";
import { releaseFlags } from "../../../packages/core/src/release";
import { createBackup } from "../../../packages/storage/src/backup";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFNumber, StandardFonts } from "@cantoo/pdf-lib";
import { pdfRegionPixels, pdfText } from "../../../modules/pdf-tools/test/samples";
import { encodeBmp } from "../../../modules/image-tools/src/engine/bmp";
import { fileURLToPath } from "node:url";
import { extractImages, openPdf } from "../../../modules/pdf-tools/src/engine";
import { expect, test } from "./fixtures";

// Independently reproduce the new audit before changing product behavior.
test("audit G-D2: a plain backup restores into a fresh browser after confirmation", async ({ page }) => {
  await page.goto("/settings");
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
  const text = await createBackup({ localStorage: { "site.favourites": '["word-counter"]' }, kv: {} });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose backup file", exact: true }).click();
  await (await chooser).setFiles({ name: "fresh.json", mimeType: "application/json", buffer: Buffer.from(text) });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
  await page.getByRole("checkbox", { name: "I understand this replaces the data currently saved by Toolkit on this device.", exact: true }).check();
  await page.getByRole("button", { name: "Restore backup now", exact: true }).click();
  await expect(page.getByText(/^Restored\./)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe('["word-counter"]');
});

test("audit G-D1/G-D4/G-D5: typo search, sorting and arrow-key navigation work", async ({ page }) => {
  await page.goto("/tools");
  const input = page.getByRole("searchbox", { name: "Search tools", exact: true });
  await input.fill("imge");
  await expect(page.locator("a[data-tool-result]").filter({ hasText: "Image Converter" }).first()).toBeVisible();
  await input.fill("");
  await page.getByRole("combobox", { name: "Sort tools", exact: true }).selectOption("name");
  await expect.poll(() => page.locator("a[data-tool-result]").count()).toBeGreaterThan(200);
  const names = await page.locator("a[data-tool-result]").evaluateAll((links) => links.map((link) => link.querySelector("[data-tool-name]")!.textContent!));
  expect(names.length).toBeGreaterThan(200);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  await input.fill("word");
  const first = page.locator("a[data-tool-result]").first();
  const destination = await first.getAttribute("href");
  await input.press("ArrowDown");
  await expect(first).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(input).toBeFocused();
  await input.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(destination!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"));
});

test("audit B-D2: a textless PDF links to the existing OCR tool", async ({ page }) => {
  const doc = await PDFDocument.create(); doc.addPage();
  await page.goto("/pdf-to-text");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  await page.getByRole("button", { name: "Extract text", exact: true }).click();
  await expect(page.getByRole("status").getByRole("link", { name: "Scanned PDF to Text (OCR)", exact: true })).toHaveAttribute("href", "/pdf-ocr");
  await expect(page.getByText(/isn't available yet/)).toHaveCount(0);
});

test("audit F-D3: declining model download makes no model requests and can be reconsidered", async ({ page, guard }) => {
  await page.goto("/image-to-text");
  await page.getByRole("button", { name: "Not now", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "No models were downloaded" })).toBeVisible();
  expect(guard.requests.some((url) => new URL(url).pathname.startsWith("/models/"))).toBe(false);
  await page.getByRole("button", { name: "Review download details", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Download .* and continue$/ })).toBeVisible();
});

test("audit F-D2/E-D2: rejected inputs have explicit media and certificate messages", async ({ page }) => {
  await page.goto("/trim-video");
  await page.getByLabel("Choose a video", { exact: true }).setInputFiles({ name: "corrupt.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture or video") });
  await expect(page.getByRole("alert")).toContainText("isn't a video or audio format");
  await page.goto("/certificate-decoder");
  await page.getByLabel("Certificate (PEM)", { exact: true }).fill("garbage not a cert");
  await expect(page.getByRole("alert")).toContainText("Not a valid PEM certificate");
});

test("audit A-D1: flat-colour palette retains source colours and dominant shares", async ({ page }) => {
  const width = 1200, height = 800, pixels = new Uint8Array(width * height * 4);
  const colours = [[744, [255, 255, 255]], [123, [0, 160, 220]], [61, [255, 180, 0]], [23, [0, 30, 70]], [21, [0, 0, 0]], [10, [0, 160, 0]], [18, [255, 0, 0]]] as const;
  let x0 = 0;
  for (const [span, rgb] of colours) {
    const x1 = x0 + Math.round(span * width / 1000);
    for (let y = 0; y < height; y++) for (let x = x0; x < Math.min(width, x1); x++) pixels.set([...rgb, 255], (y * width + x) * 4);
    x0 = x1;
  }
  await page.goto("/image-color-palette");
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "flat.bmp", mimeType: "image/bmp", buffer: Buffer.from(encodeBmp(pixels, width, height)) });
  await expect(page.getByRole("region", { name: "Result", exact: true })).toBeVisible();
  await page.getByRole("slider", { name: /Number of colours/ }).fill("7");
  const result = page.getByRole("region", { name: "Result", exact: true });
  for (const [hex, actual] of [["#ffffff", 74.4], ["#00a0dc", 12.3]] as const) {
    const swatch = result.getByRole("listitem").filter({ hasText: hex });
    await expect(swatch).toBeVisible();
    const displayed = Number((await swatch.innerText()).match(/(\d+)%/)![1]);
    expect(Math.abs(displayed - actual)).toBeLessThanOrEqual(1);
  }
  await expect(result).not.toContainText("#fdfdfe");
});

test("audit E-D1: a delayed tool chunk displays loading feedback", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/attendance-calculator-*.js", async (route) => { await gate; await route.continue(); });
  await page.goto("/attendance-calculator", { waitUntil: "domcontentloaded" });
  try { await expect(page.getByRole("status").filter({ hasText: "Loading this page" })).toBeVisible(); }
  finally { release(); }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attendance Calculator");
});

test("audit G-D6: the sandbox uses a direct directory URL and still runs isolated code", async ({ page }) => {
  await page.goto("/code-playground");
  await page.getByRole("textbox", { name: "JavaScript code", exact: true }).fill("console.log(2 + 3)");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator("iframe")).toHaveAttribute("src", "/sandbox/runner/");
  await expect(page.getByRole("log", { name: "Output", exact: true })).toContainText("5");
});

test("audit G-D2: fresh-profile encrypted restore reports wrong passphrase and restores correctly", async ({ page }) => {
  await page.goto("/settings");
  const text = await createBackup({ localStorage: { "site.favourites": '["word-counter"]' }, kv: {} }, "audit-river-42");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose backup file", exact: true }).click();
  await (await chooser).setFiles({ name: "encrypted.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await page.getByLabel("Backup passphrase", { exact: true }).fill("wrong-passphrase");
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
  await expect(page.getByText("The passphrase is wrong, or the file has been changed.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBeNull();
  await page.getByLabel("Backup passphrase", { exact: true }).fill("audit-river-42");
  await page.getByRole("button", { name: "Restore this backup", exact: true }).click();
  await page.getByRole("checkbox", { name: "I understand this replaces the data currently saved by Toolkit on this device.", exact: true }).check();
  await page.getByRole("button", { name: "Restore backup now", exact: true }).click();
  await expect(page.getByText(/^Restored\./)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe('["word-counter"]');
  await page.getByRole("button", { name: "Reload to finish", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings and your data");
  expect(await page.evaluate(() => localStorage.getItem("site.favourites"))).toBe('["word-counter"]');
});

test("audit D-D1: reversed random range still produces numbers within the two endpoints", async ({ page }) => {
  await page.goto("/random-number-generator");
  await page.getByLabel("From", { exact: true }).fill("10");
  await page.getByLabel("To", { exact: true }).fill("5");
  await page.getByLabel("How many", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Generate again", exact: true }).click();
  // Generation is debounced; a non-empty value can still be the previous range's result.
  await expect.poll(async () => (await page.getByLabel("Numbers", { exact: true }).inputValue()).split(/[,\s]+/).filter(Boolean).length).toBe(20);
  const values = (await page.getByLabel("Numbers", { exact: true }).inputValue()).split(/[,\s]+/).map(Number);
  expect(values).toHaveLength(20);
  expect(values.every((n) => Number.isInteger(n) && n >= 5 && n <= 10)).toBe(true);
});

test("audit D-D2: calculator domain errors remain visible and preserve the expression", async ({ page }) => {
  await page.goto("/scientific-calculator");
  for (const value of ["1/0", "sqrt(-1)", "log(-5)"]) {
    await page.getByLabel("Expression", { exact: true }).fill(value);
    await page.getByRole("button", { name: "equals", exact: true }).click();
    await expect(page.locator("#calc-result")).toContainText(/undefined|domain|large|zero/);
    await expect(page.getByLabel("Expression", { exact: true })).toHaveValue(value);
  }
});

test("audit COORD-D1: invoice is visible at narrow print widths without opening screen preview", async ({ page, browserName }, testInfo) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await page.goto("/invoice-generator");
  await page.getByLabel("Business or your name", { exact: true }).fill("Audit Print Studio");
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Description", { exact: true }).fill("Verified services");
  await page.getByRole("group", { name: "Item 1", exact: true }).getByLabel("Unit price", { exact: true }).fill("50");
  await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
  await page.emulateMedia({ media: "print" });
  for (const width of [816, 720, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.locator(".print-root")).toBeVisible();
    const box = (await page.locator(".print-root").boundingBox())!;
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
  }
  for (const format of ["A4", "Letter"] as const) {
    // Each PDF call dispatches afterprint and cleans up scoped printing, like closing a dialog.
    await page.emulateMedia({ media: "screen" });
    await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
    await page.emulateMedia({ media: "print" });
    let text: string;
    if (browserName === "webkit") {
      text = await invoicePrintMedia(page, format);
    } else {
      const bytes = await page.pdf({ format, path: testInfo.outputPath(`invoice-${format}.pdf`) });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
      text = (await pdfText(new Uint8Array(bytes))).join(" ");
    }
    expect(text).toContain("Audit Print Studio");
    // Linux print fonts can emit the fi ligature as its own text run.
    expect(text.replace(/\s+/g, "")).toContain("Verifiedservices");
    expect(text).toContain("50.00");
  }
});

test("audit B-D1: variable-width text matches leave no visible glyphs at the redaction edges", async ({ page }) => {
    test.skip(!releaseFlags["redact-pdf"], "Awaiting independent removal verification.");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const sheet = doc.addPage([612, 792]);
  const prefixes = ["Toolkit Text Layer PDF Invoice total ", "iiiiiiiiiiiiiiii "];
  prefixes.forEach((prefix, i) => sheet.drawText(`${prefix}1234.56`, { x: 40, y: 650 - i * 60, size: 18, font }));
  await page.goto("/redact-pdf");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "variable-width.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  await page.getByLabel("Word or phrase", { exact: true }).fill("1234.56");
  await page.getByRole("button", { name: "Find and mark", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked 2" })).toBeVisible();
  await page.getByRole("button", { name: "Redact and save", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download redacted.pdf", exact: true }).click();
  const bytes = new Uint8Array(await readFile((await (await download).path())!));
  expect((await pdfText(bytes)).join(" ")).not.toContain("1234.56");
  const regions = await pdfRegionPixels(bytes, prefixes.map((prefix, i) => ({ x: 40 + font.widthOfTextAtSize(prefix, 18), y: 792 - (650 - i * 60) - 16, width: font.widthOfTextAtSize("1234.56", 18), height: 18 })));
  for (const [i, pixels] of regions.entries()) {
    let exposed = 0;
    for (let k = 0; k < pixels.length; k += 4) if (pixels[k]! > 30 || pixels[k + 1]! > 30 || pixels[k + 2]! > 30) exposed++;
    expect(exposed, `Visible pixels in the true glyph bounds on line ${i + 1}`).toBe(0);
  }
});

test("redaction covers the full run on a PDF with non-default physical units", async ({ page }) => {
  test.skip(!releaseFlags["redact-pdf"], "Redaction is paused.");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const sheet = doc.addPage([300, 400]);
  sheet.node.set(PDFName.of("UserUnit"), PDFNumber.of(2));
  const secret = "PRIVATE-776622";
  sheet.drawText(secret, { x: 22, y: 310, size: 18, font });
  await page.goto("/redact-pdf");
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "units.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  await page.getByLabel("Word or phrase").fill(secret);
  await page.getByRole("button", { name: "Find and mark" }).click();
  await expect(page.getByText("Marked 1 match on page 1.")).toBeVisible();
  await page.getByLabel("Quality of redacted pages").selectOption("100");
  await page.getByRole("button", { name: "Redact and save" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download redacted.pdf", exact: true }).click();
  const bytes = new Uint8Array(await readFile((await (await download).path())!));
  const [pixels] = await pdfRegionPixels(bytes, [{ x: 44, y: 148, width: 2 * font.widthOfTextAtSize(secret, 18), height: 34 }]);
  for (let p = 0; p < pixels!.length; p += 4) {
    if (pixels![p]! > 16 || pixels![p+1]! > 16 || pixels![p+2]! > 16 || pixels![p+3] !== 255) throw new Error("Found an unmasked pixel in the scaled text run.");
  }
});

test("audit HEIC checkpoint: a real HEIC image decodes and is embedded in a valid PDF", async ({ page }) => {
  await page.goto("/heic-to-pdf");
  await page.getByLabel("Choose images", { exact: true }).setInputFiles(fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.heic", import.meta.url)));
  await page.getByRole("button", { name: /^Make PDF/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download .*\.pdf$/ }).click();
  const doc = await openPdf(new Uint8Array(await readFile((await (await download).path())!)));
  expect(doc.getPageCount()).toBe(1);
  const images = extractImages(doc).images;
  expect(images).toHaveLength(1);
  expect([images[0]!.width, images[0]!.height]).toEqual([80, 60]);
});
