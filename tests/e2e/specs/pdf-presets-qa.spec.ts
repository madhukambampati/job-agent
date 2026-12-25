import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { extractImages, openPdf, readMetadata } from "../../../modules/pdf-tools/src/engine";
import { pdfRegionPixels, pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test, unexpectedTransfer } from "./fixtures";

test.setTimeout(90_000);

test.afterEach(async ({ page, context }) => {
  expect((await page.requests()).filter(unexpectedTransfer).map(request => request.method())).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

async function choosePdf(page: Page, route: string, bytes: Uint8Array) {
  await page.goto(route);
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({
    name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes),
  });
}

async function download(page: Page, filename: string) {
  const button = page.getByRole("button", { name: `Download ${filename}`, exact: true });
  await expect(button).toBeVisible({ timeout: 45_000 });
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(file.suggestedFilename()).toBe(filename);
  return new Uint8Array(await readFile(await file.path()));
}

for (const route of ["/pdf-color-check", "/pdf-fonts", "/pdf-page-counter", "/pdf-page-size", "/pdf-size-analyzer", "/pdf-version-checker"]) {
  test(`${route} reports the properties of the selected file`, async ({ page }) => {
    // Two pages share the same RGB image and built-in font.
    const source = await samplePdf(2, { size: [612, 792], rotate: [0, 90], noise: 16 });
    await choosePdf(page, route, source);
    const report = page.getByRole("region", { name: "Report", exact: true });
    await expect(report).toBeVisible({ timeout: 20_000 });
    switch (route) {
      case "/pdf-color-check":
        await expect(report.getByRole("table", { name: "Image colour spaces" }).getByRole("cell")).toHaveText(["RGB", "1"]);
        break;
      case "/pdf-fonts":
        await expect(report.getByRole("table", { name: "Fonts (1)" }).getByRole("cell")).toHaveText(["Helvetica", "Type1", "No", "1-2"]);
        break;
      case "/pdf-page-counter":
        await expect(report.getByTestId("page-count")).toHaveText("2");
        break;
      case "/pdf-page-size":
        await expect(report.getByRole("table", { name: "Page sizes" }).getByRole("cell")).toHaveText([
          /Letter portrait.*612 × 792 pt/, "1 (1)", /Letter landscape.*792 × 612 pt.*rotated 90°/, "2 (1)",
        ]);
        break;
      case "/pdf-size-analyzer": {
        await expect(report.getByText("Images (1)", { exact: true })).toBeVisible();
        const parts = await report.locator("span[title$=' bytes']").evaluateAll(nodes => nodes.map(node => parseInt(node.title)));
        expect(parts[0]).toBeGreaterThan(source.byteLength / 2);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(source.byteLength);
        break;
      }
      case "/pdf-version-checker":
        await expect(report.getByTestId("pdf-version")).toHaveText(Buffer.from(source.subarray(5, 8)).toString());
        await expect(report).toContainText("Password or restrictionsNo");
        break;
    }
  });
}

test("/pdf-margins grows both dimensions by twice the chosen margin and preserves the text", async ({ page }) => {
  await choosePdf(page, "/pdf-margins", await samplePdf(2));
  await page.getByLabel("Margin to add (mm, each side)").selectOption("10");
  await page.getByRole("button", { name: "Add margins" }).click();
  const bytes = await download(page, "sample-margins.pdf");
  expect(await pdfText(bytes)).toEqual(["PAGE-1", "PAGE-2"]);
  for (const sheet of (await openPdf(bytes)).getPages()) {
    expect(sheet.getWidth()).toBeCloseTo(300 + 20 * 72 / 25.4);
    expect(sheet.getHeight()).toBeCloseTo(400 + 20 * 72 / 25.4);
  }
});

test("/remove-pdf-metadata removes the known details from the saved copy", async ({ page }) => {
  await choosePdf(page, "/remove-pdf-metadata", await samplePdf(2, { title: "Fictional report" }));
  await expect(page.getByText("Fictional report", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Remove document details" }).click();
  const bytes = await download(page, "sample-clean.pdf");
  const metadata = readMetadata(await openPdf(bytes));
  expect(metadata.info).toEqual({});
  expect(metadata.hasXmp).toBe(false);
  expect(await pdfText(bytes)).toEqual(["PAGE-1", "PAGE-2"]);
});

test("/compress-pdf-to-1mb compresses an oversized document to the advertised limit", async ({ page }) => {
  const source = await samplePdf(2, { noise: 1800 });
  expect(source.byteLength).toBeGreaterThan(1_000_000);
  await choosePdf(page, "/compress-pdf-to-1mb", source);
  await expect(page.getByLabel("Maximum size (KB)")).toHaveValue("1000");
  await page.getByRole("button", { name: /Compress to under 1,?000 KB/ }).click();
  const bytes = await download(page, "sample-1000kb.pdf");
  expect(bytes.byteLength).toBeLessThanOrEqual(1_000_000);
  const pdf = await openPdf(bytes);
  expect(pdf.getPageCount()).toBe(2);
  expect(extractImages(pdf).images).toHaveLength(2);
});

for (const ext of ["png", "heic"]) {
  test(`/${ext}-to-pdf saves the fixture's colour quadrants in the correct orientation`, async ({ page }) => {
    await page.goto(`/${ext}-to-pdf`);
    const file = fileURLToPath(new URL(`../../../modules/image-tools/test/fixtures/photo.${ext}`, import.meta.url));
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(file);
    await page.getByRole("button", { name: "Make PDF (1 page)" }).click();
    const bytes = await download(page, "photo.pdf");
    const pdf = await openPdf(bytes);
    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect(width).toBeGreaterThan(height);
    const pixels = await pdfRegionPixels(bytes, [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7]].map(([x, y]) =>
      ({ x: width * x, y: height * y, width: 2, height: 2 })), 1);
    pixels.forEach((pixel, channel) => {
      expect(pixel[channel]).toBeGreaterThan(130);
      expect(pixel[(channel + 1) % 3]).toBeLessThan(90);
      expect(pixel[(channel + 2) % 3]).toBeLessThan(90);
    });
  });
}

test("/pdf-to-jpg saves decodable JPEGs at the selected resolution and respects rotation", async ({ page }) => {
  await choosePdf(page, "/pdf-to-jpg", await samplePdf(2, { rotate: [0, 90] }));
  await expect(page.getByLabel("Format")).toHaveValue("image/jpeg");
  await page.getByLabel("Resolution").selectOption("72");
  await page.getByRole("button", { name: "Convert 2 pages to JPG" }).click();
  for (const n of [1, 2]) {
    const bytes = await download(page, `sample-page-${n}.jpg`);
    expect([...bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
    const size = await page.evaluate(async data => {
      const image = await createImageBitmap(new Blob([new Uint8Array(data)], { type: "image/jpeg" }));
      try { return [image.width, image.height]; } finally { image.close(); }
    }, [...bytes]);
    expect(size).toEqual(n === 1 ? [300, 400] : [400, 300]);
  }
});
