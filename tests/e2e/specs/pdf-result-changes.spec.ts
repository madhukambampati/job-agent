import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { openPdf } from "../../../modules/pdf-tools/src/engine";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

async function pdf(name = "doc", count = 3) {
  const bytes = await samplePdf(count, { text: (i) => `${name}-${i + 1}` });
  return { name: `${name}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(bytes) };
}

async function choose(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles(await pdf());
  await expect(page.getByText(/· 3 pages/).first()).toBeVisible();
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const downloads = (page: Page) => page.locator("main").getByRole("button", { name: /^Download / });

async function produce(page: Page, action: string) {
  await button(page, action).click();
  await expect(downloads(page).first()).toBeVisible();
}

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent("download"), downloads(page).first().click()]);
  return new Uint8Array(await readFile((await file.path())!));
}

async function cleared(page: Page) {
  await expect(downloads(page)).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Results", exact: true })).toHaveCount(0);
  await expect(button(page, "Open")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Saved PDF preview" })).toHaveCount(0);
}

test("merging again after removing a document excludes its pages and clears all old actions", async ({ page }) => {
  await page.goto("/merge-pdf");
  const picker = page.getByLabel("Choose PDFs", { exact: true });
  await picker.setInputFiles([await pdf("first"), await pdf("middle", 2), await pdf("last", 1)]);
  await produce(page, "Merge 3 PDFs");
  await expect(button(page, "Open")).toBeVisible();
  await expect(page.getByRole("region", { name: "Saved PDF preview" })).toBeVisible();
  await button(page, "Remove middle.pdf").click();
  await cleared(page);
  await produce(page, "Merge 2 PDFs");
  expect(await pdfText(await download(page))).toEqual(["first-1", "first-2", "first-3", "last-1"]);
  await button(page, "Move last.pdf up").click();
  await cleared(page);
  await produce(page, "Merge 2 PDFs");
  expect(await pdfText(await download(page))).toEqual(["last-1", "first-1", "first-2", "first-3"]);
  await picker.setInputFiles(await pdf("extra", 1));
  await cleared(page);
});

test("a split edit invalidates the ZIP, individual files and handoff even if undone", async ({ page }) => {
  await choose(page, "/split-pdf");
  await produce(page, "Split into 3 PDFs");
  await expect(page.getByRole("button", { name: /Download all as ZIP/ })).toBeVisible();
  await page.getByLabel("Extract chosen pages into one PDF").check();
  await cleared(page);
  await page.getByLabel("Every page as its own PDF").check();
  await cleared(page);
  await produce(page, "Split into 3 PDFs");
  await button(page, "Remove doc.pdf").click();
  await cleared(page);
});

test("edits in Organize and Delete Pages retire the saved version", async ({ page }) => {
  await choose(page, "/organize-pdf");
  await button(page, "Remove page 2").click();
  await produce(page, "Save 2 pages");
  await button(page, "Remove page 3").click();
  await cleared(page);
  await produce(page, "Save 1 page");
  expect(await pdfText(await download(page))).toEqual(["doc-1"]);
  await choose(page, "/delete-pdf-pages");
  const field = page.getByLabel("Pages to delete");
  await field.fill("2");
  await produce(page, "Delete pages");
  await field.fill("3");
  await cleared(page);
  await produce(page, "Delete pages");
  expect(await pdfText(await download(page))).toEqual(["doc-1", "doc-2"]);
});

test("interleaving requires a fresh export after removing the backs", async ({ page }) => {
  await page.goto("/interleave-pdf");
  await page.getByLabel("Choose the fronts PDF, then the backs PDF", { exact: true }).setInputFiles([await pdf("front"), await pdf("back", 2)]);
  await produce(page, "Merge front and back scans");
  await button(page, "Remove back.pdf").click();
  await cleared(page);
});

for (const [path, ext] of [["images", "png"], ["jpg", "jpg"], ["png", "png"], ["heic", "heic"]]) {
  test(`${path} to PDF clears the export on source and layout changes`, async ({ page }) => {
    await page.goto(`/${path}-to-pdf`);
    const buffer = await readFile(new URL(`../../../modules/image-tools/test/fixtures/photo.${ext}`, import.meta.url));
    await page.getByLabel("Choose images", { exact: true }).setInputFiles(["a", "b"].map(n => ({
      name: `${n}.${ext}`, mimeType: ext === "jpg" ? "image/jpeg" : `image/${ext}`, buffer,
    })));
    await produce(page, "Make PDF (2 pages)");
    await button(page, `Remove b.${ext}`).click();
    await cleared(page);
    await produce(page, "Make PDF (1 page)");
    expect((await openPdf(await download(page))).getPageCount()).toBe(1);
    await page.getByLabel("Page size", { exact: true }).selectOption("letter");
    await cleared(page);
  });
}

test("PDF to images cannot show an old page after a range change", async ({ page }) => {
  await choose(page, "/pdf-to-images");
  const pages = page.getByLabel("Pages (optional)");
  await pages.fill("2");
  await produce(page, "Convert 1 page to JPG");
  await pages.fill("3");
  await cleared(page);
  await produce(page, "Convert 1 page to JPG");
  await expect(button(page, "Download doc-page-3.jpg")).toBeVisible();
});

test("clearing either text source removes the prior text and PDF", async ({ page }) => {
  await choose(page, "/pdf-to-text");
  await produce(page, "Extract text");
  const preview = page.getByRole("textbox", { name: "Preview", exact: true });
  await expect(preview).toHaveValue(/doc-3/);
  await button(page, "Remove doc.pdf").click();
  await cleared(page);
  await expect(preview).toHaveCount(0);
  await page.goto("/txt-to-pdf");
  const input = page.locator("main textarea");
  await input.fill("Fictional QA text");
  await produce(page, "Make PDF");
  await input.clear();
  await cleared(page);
});

test("a late PDF page render cannot restore a result after an edit and undo", async ({ page }) => {
  await choose(page, "/pdf-to-images");
  const pages = page.getByLabel("Pages (optional)");
  await pages.fill("1");
  // Delay delivery of the real JPEG until the user has changed the selection twice.
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (done, type, quality) {
      if (type !== "image/jpeg") return encode.call(this, done, type, quality);
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(this, blob => {
        document.addEventListener("deliver-page", () => done(blob), { once: true });
        document.body.dataset.pageReady = "yes";
      }, type, quality);
    };
  });
  const convert = button(page, "Convert 1 page to JPG");
  await convert.click();
  await expect(page.locator("body")).toHaveAttribute("data-page-ready", "yes");
  await pages.fill("2");
  await pages.fill("1");
  await page.evaluate(() => document.dispatchEvent(new Event("deliver-page")));
  await expect(convert).toBeEnabled();
  await cleared(page);
  await produce(page, "Convert 1 page to JPG");
});

test("an unreadable replacement PDF retires the prior export and permits retry", async ({ page }) => {
  await choose(page, "/split-pdf");
  await produce(page, "Split into 3 PDFs");
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      if (this.name === "unavailable.pdf") return Promise.reject(new DOMException("Read failed", "NotReadableError"));
      return read.call(this);
    };
  });
  const picker = page.getByLabel("Choose a PDF", { exact: true });
  await picker.setInputFiles(await pdf("unavailable"));
  await expect(page.getByText("Could not open this file.", { exact: true })).toBeVisible();
  await cleared(page);
  await picker.setInputFiles(await pdf("replacement", 1));
  await produce(page, "Split into 1 PDF");
  expect(await pdfText(await download(page))).toEqual(["replacement-1"]);
});
