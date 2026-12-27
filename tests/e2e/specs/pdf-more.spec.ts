import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { openPdf, shownSize } from "../../../modules/pdf-tools/src/engine";
import { noisePng, pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, expectAccessible, test } from "./fixtures";

// The second batch of PDF tools. Inputs are generated (samples.ts); outputs are read back in Node
// with pdf-lib and pdf.js, independently of the page that made them.

const asFile = (name: string, bytes: Uint8Array) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(bytes) });
const readyPdf = (page: Page, pages: number) => expect(page.getByText(new RegExp(`· ${pages} pages?`)).first()).toBeVisible({ timeout: 20_000 });

async function open(page: Page, route: string, bytes: Uint8Array, pages: number, name = "doc.pdf") {
  await page.goto(route);
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(asFile(name, bytes));
  await readyPdf(page, pages);
}

async function run(page: Page, action: string, file: string) {
  await page.getByRole("button", { name: action, exact: true }).click();
  const button = page.getByRole("button", { name: `Download ${file}`, exact: true });
  await expect(button).toBeVisible({ timeout: 60_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return new Uint8Array(await readFile((await dl.path())!));
}

const ROUTES = [
  "/delete-pdf-pages", "/rotate-pdf", "/reverse-pdf", "/duplicate-pdf-pages", "/extract-odd-even-pages", "/interleave-pdf", "/watermark-pdf", "/pdf-header-footer",
  "/add-date-to-pdf", "/bates-numbering", "/n-up-pdf", "/pdf-booklet", "/resize-pdf", "/pdf-margins", "/crop-pdf", "/inspect-pdf", "/pdf-page-counter", "/pdf-page-size",
  "/pdf-version-checker", "/pdf-fonts", "/pdf-attachments", "/pdf-color-check", "/pdf-size-analyzer", "/pdf-to-text", "/pdf-word-counter", "/pdf-to-html", "/flatten-pdf",
  "/extract-pdf-images", "/pdf-viewer", "/remove-pdf-metadata",
];

test.describe("More PDF tools", () => {
  test.setTimeout(120_000);

  test("every page loads, has its heading and passes accessibility checks", async ({ page }) => {
    test.setTimeout(240_000);
    for (const r of ROUTES) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("page edits: delete, rotate, reverse, duplicate, odd pages", async ({ page }) => {
    await open(page, "/delete-pdf-pages", await samplePdf(5), 5);
    await page.getByLabel("Pages to delete").fill("2, 4-5");
    expect(await pdfText(await run(page, "Delete pages", "doc-pages-removed.pdf"))).toEqual(["PAGE-1", "PAGE-3"]);
    await expectAccessible(page);

    await open(page, "/rotate-pdf", await samplePdf(2), 2);
    await page.getByLabel("Pages (empty for all)").fill("2");
    const rotated = await openPdf(await run(page, "Rotate pages", "doc-rotated.pdf"));
    expect(shownSize(rotated.getPage(0))).toEqual([300, 400]);
    expect(shownSize(rotated.getPage(1))).toEqual([400, 300]);

    await open(page, "/reverse-pdf", await samplePdf(3), 3);
    expect(await pdfText(await run(page, "Reverse page order", "doc-reversed.pdf"))).toEqual(["PAGE-3", "PAGE-2", "PAGE-1"]);

    await open(page, "/duplicate-pdf-pages", await samplePdf(2), 2);
    await page.getByLabel("Pages to duplicate").fill("1");
    expect(await pdfText(await run(page, "Duplicate pages", "doc-duplicated.pdf"))).toEqual(["PAGE-1", "PAGE-1", "PAGE-2"]);

    await open(page, "/extract-odd-even-pages", await samplePdf(5), 5);
    expect(await pdfText(await run(page, "Extract pages", "doc-odd-pages.pdf"))).toEqual(["PAGE-1", "PAGE-3", "PAGE-5"]);
  });

  test("front and back scans are interleaved", async ({ page }) => {
    await page.goto("/interleave-pdf");
    await page.getByLabel("Choose the fronts PDF, then the backs PDF", { exact: true }).setInputFiles([
      asFile("fronts.pdf", await samplePdf(2, { text: (i) => `FRONT-${i + 1}` })),
      asFile("backs.pdf", await samplePdf(2, { text: (i) => `BACK-${2 - i}` })),
    ]);
    await expect(page.getByText(/· 2 pages/)).toHaveCount(2, { timeout: 20_000 });
    await page.getByLabel(/The backs were scanned/).check();
    expect(await pdfText(await run(page, "Merge front and back scans", "fronts-interleaved.pdf"))).toEqual(["FRONT-1", "BACK-1", "FRONT-2", "BACK-2"]);
    await expectAccessible(page);
  });

  test("stamps: watermark, header and footer, Bates numbers", async ({ page }) => {
    await open(page, "/watermark-pdf", await samplePdf(2), 2);
    await page.getByLabel("Watermark text").fill("CONFIDENTIAL");
    let text = await pdfText(await run(page, "Add watermark", "doc-watermark.pdf"));
    expect(text.every((t) => t.includes("CONFIDENTIAL"))).toBe(true);
    await expectAccessible(page);

    await open(page, "/pdf-header-footer", await samplePdf(3), 3, "report.pdf");
    text = await pdfText(await run(page, "Add header and footer", "report-header-footer.pdf"));
    expect(text[0]).toContain("report.pdf");
    expect(text[2]).toContain("Page 3 of 3");

    await open(page, "/bates-numbering", await samplePdf(3), 3);
    await page.getByLabel("Prefix").fill("CASE-");
    text = await pdfText(await run(page, "Add Bates numbers", "doc-bates.pdf"));
    expect(text[0]).toMatch(/CASE-0*1\b/);
    expect(text[2]).toMatch(/CASE-0*3\b/);
  });

  for (const [zone, instant, localDay] of [
    ["America/Toronto", "2027-01-01T01:15:00Z", "2026-12-31"],
    ["Asia/Kolkata", "2026-12-31T21:15:00Z", "2027-01-01"],
  ] as const) {
    test.describe(`PDF calendar date in ${zone}`, () => {
      test.use({ timezoneId: zone });
      for (const [route, action, filename] of [
        ["/pdf-header-footer", "Add header and footer", "doc-header-footer.pdf"],
        ["/add-date-to-pdf", "Add date", "doc-date.pdf"],
      ] as const) {
        test(`${action} uses the local day and respects a manual date on every page`, async ({ page }) => {
          await page.clock.setFixedTime(new Date(instant));
          await open(page, route, await samplePdf(2), 2);
          const input = page.locator('input[type="date"]');
          for (const day of [localDay, "2024-02-29"]) {
            if (day !== localDay) await input.fill(day);
            await expect(input).toHaveValue(day);
            const pages = await pdfText(await run(page, action, filename));
            expect(pages.map(text => text.match(/\d{4}-\d{2}-\d{2}/g))).toEqual([[day], [day]]);
          }
          await input.clear();
          await expect(input).toHaveValue(localDay);
        });
      }
    });
  }

  test("layout: 4-up, booklet, resize to A4, crop", async ({ page }) => {
    await open(page, "/n-up-pdf", await samplePdf(6), 6);
    await page.getByLabel("Pages per sheet").selectOption("4");
    const nup = await run(page, "Make N-up PDF", "doc-4-up.pdf");
    expect((await openPdf(nup)).getPageCount()).toBe(2);
    expect((await pdfText(nup))[0]).toMatch(/PAGE-1.*PAGE-2.*PAGE-3.*PAGE-4/);
    await expectAccessible(page);

    await open(page, "/pdf-booklet", await samplePdf(4), 4);
    const booklet = await pdfText(await run(page, "Make booklet", "doc-booklet.pdf"));
    expect(booklet).toHaveLength(2);
    expect(booklet[0]).toMatch(/PAGE-4.*PAGE-1|PAGE-1.*PAGE-4/);

    await open(page, "/resize-pdf", await samplePdf(1), 1);
    const a4 = await openPdf(await run(page, "Resize to A4", "doc-a4.pdf"));
    expect(a4.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });

    await open(page, "/crop-pdf", await samplePdf(1), 1);
    await page.getByLabel("Top", { exact: true }).fill("10");
    await page.getByLabel("Left", { exact: true }).fill("10");
    const cropped = await openPdf(await run(page, "Crop PDF", "doc-cropped.pdf"));
    const [w, h] = shownSize(cropped.getPage(0));
    expect(w).toBeCloseTo(300 - 10 * 72 / 25.4, 0);
    expect(h).toBeCloseTo(400 - 10 * 72 / 25.4, 0);
  });

  test("inspector, attachments and size analyser read the file without changing it", async ({ page }) => {
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]).drawText("Hello", { x: 50, y: 700, font: await doc.embedFont(StandardFonts.Helvetica) });
    doc.addPage([612, 792]);
    await doc.attach(new TextEncoder().encode("a,b\n1,2\n"), "numbers.csv", { mimeType: "text/csv" });
    const bytes = new Uint8Array(await doc.save());

    await open(page, "/inspect-pdf", bytes, 2);
    const report = page.getByRole("region", { name: "Report" });
    await expect(report.getByTestId("page-count")).toHaveText("2");
    await expect(report).toContainText("A4 portrait");
    await expect(report).toContainText("Letter portrait");
    await expect(report).toContainText("Helvetica");
    await expect(report).toContainText("What takes up space");
    await expectAccessible(page);

    await open(page, "/pdf-attachments", bytes, 2);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save numbers.csv" }).click()]);
    expect(await readFile((await dl.path())!, "utf8")).toBe("a,b\n1,2\n");
  });

  test("text: PDF to text, word counter, PDF to HTML", async ({ page }) => {
    const bytes = await samplePdf(2, { text: (i) => (i ? "three more words" : "one two") });
    await open(page, "/pdf-to-text", bytes, 2);
    const txt = new TextDecoder().decode(await run(page, "Extract text", "doc.txt"));
    expect(txt).toContain("--- Page 1 ---\none two");
    expect(txt).toContain("three more words");

    await open(page, "/pdf-word-counter", bytes, 2);
    await page.getByRole("button", { name: "Count words" }).click();
    await expect(page.getByTestId("word-count")).toHaveText("5");
    await expectAccessible(page);

    await open(page, "/pdf-to-html", bytes, 2);
    const html = new TextDecoder().decode(await run(page, "Convert to HTML", "doc.html"));
    expect(html).toMatch(/<h2>Page 2<\/h2>\s*<p>three more words<\/p>/);
  });

  test("flatten a form and extract images", async ({ page }) => {
    const form = await PDFDocument.create();
    const p = form.addPage([300, 200]);
    const f = form.getForm().createTextField("name");
    f.setText("Jane Example");
    f.addToPage(p, { x: 20, y: 100, width: 200, height: 24, font: await form.embedFont(StandardFonts.Helvetica) });
    await page.goto("/flatten-pdf");
    await page.getByLabel("Choose a filled-in PDF form", { exact: true }).setInputFiles(asFile("doc.pdf", new Uint8Array(await form.save())));
    await readyPdf(page, 1);
    const flat = await run(page, "Flatten form", "doc-flattened.pdf");
    expect((await PDFDocument.load(flat)).getForm().getFields()).toHaveLength(0);
    expect((await pdfText(flat))[0]).toContain("Jane Example");
    await page.getByLabel("Choose a filled-in PDF form", { exact: true }).setInputFiles(asFile("plain.pdf", flat));
    await expect(page.getByRole("alert")).toContainText("no form fields to flatten");
    await expect(page.getByRole("button", { name: "Flatten form" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Download doc-flattened.pdf" })).toHaveCount(0);

    const pics = await PDFDocument.create();
    const page1 = pics.addPage();
    page1.drawImage(await pics.embedPng(noisePng(8)), { x: 0, y: 0 });
    await open(page, "/extract-pdf-images", new Uint8Array(await pics.save()), 1);
    const png = await run(page, "Extract images", "doc-image-001.png");
    expect(Buffer.from(png.subarray(1, 4)).toString()).toBe("PNG");
    await expectAccessible(page);
  });

  test("viewer: pages, search with highlights", async ({ page }) => {
    await open(page, "/pdf-viewer", await samplePdf(3, { text: (i) => `Chapter ${i + 1} needle` }), 3);
    await page.getByLabel("Find").fill("Chapter");
    await page.getByRole("button", { name: "Present full screen" }).click();
    await expect(page.getByRole("button", { name: "Exit", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Exit", exact: true })).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(page.getByLabel("Find")).toHaveValue("Chapter");
    await expect(page.getByRole("img", { name: "Page 3" })).toBeAttached();
    await page.getByLabel("Find").fill("needle");
    await expect(page.getByLabel("Find")).toHaveValue("needle");
    await expect(page.getByRole("main").getByRole("button", { name: "Search", exact: true })).toBeEnabled();
    await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "3 matches on 3 pages" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Page 1" }).locator("canvas")).toBeAttached({ timeout: 20_000 });
    await expectAccessible(page);
  });
});
