import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { unzipSync, zipSync } from "fflate";
import { expect, expectAccessible, test, unexpectedTransfer } from "./fixtures";

const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;
const picker = (page: Page) => page.locator('main input[type="file"]').first();
const choose = (page: Page, name: string, body: string | Buffer, mimeType = "text/plain") => picker(page).setInputFiles({ name, mimeType, buffer: Buffer.from(body) });
const convert = async (page: Page) => {
  await page.getByRole("button", { name: "Convert to PDF" }).click();
  await expect(page.getByRole("button", { name: "Convert to PDF" })).toBeEnabled({ timeout: 60_000 });
};
async function saved(page: Page) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("main").getByRole("button", { name: /^Download/ }).first().click()]);
  const bytes = await readFile((await dl.path())!);
  return { name: dl.suggestedFilename(), bytes, pdf: await PDFDocument.load(bytes) };
}
/** Text of each page, as another PDF reader sees it. */
async function pageTexts(bytes: Buffer): Promise<string[]> {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise, out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map(x => "str" in x ? x.str + (x.hasEOL ? " " : "") : "").join("").replace(/\s+/g, " "));
  return out;
}

test("an immediate reload opens the converter once and still produces a PDF", async ({ page }) => {
  let navigations = 0;
  page.on("request", r => {
    if (r.isNavigationRequest() && new URL(r.url()).pathname === "/file-to-pdf") navigations++;
  });
  // Reload before the file controls have mounted. A cancelled import on the old
  // page must not compete with this navigation by triggering a second reload.
  await page.goto("/file-to-pdf");
  await page.reload();
  await choose(page, "after-reload.txt", "Ready after reload");
  await convert(page);
  expect((await pageTexts((await saved(page)).bytes))[0]).toContain("Ready after reload");
  expect(navigations).toBe(2);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
});

const ROUTES = ["file-to-pdf", "epub-to-pdf", "html-to-pdf", "markdown-to-pdf", "odt-to-pdf", "rtf-to-pdf", "excel-to-pdf", "cbz-to-pdf"];
test("the pages open, are accessible and fit a 320 px screen", async ({ page }) => {
  test.slow();
  for (const r of ROUTES) {
    await page.goto(`/${r}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Known limitations")).toBeVisible();
    await expectAccessible(page);
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.setViewportSize(size);
  }
});

test("an EPUB keeps its chapters, cover, bookmarks and inner links, and nothing leaves the device", async ({ page }) => {
  const away: string[] = [];
  await page.goto("/epub-to-pdf");
  page.on("request", r => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(page.url()).origin) away.push(r.url()); if (unexpectedTransfer(r)) away.push(r.url()); });
  await picker(page).setInputFiles(fixture("novel.epub"));
  await page.getByLabel("Page size").selectOption("a4");
  await convert(page);
  await expect(page.getByRole("heading", { name: "What to check" })).toBeVisible();
  const preview = page.getByRole("region", { name: "Saved PDF preview" });
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.getByRole("img")).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page);
  const { name, bytes, pdf } = await saved(page);
  expect(name).toBe("novel.pdf");
  expect(pdf.getTitle()).toBe("The Lamp & the River");
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 0);
  const texts = await pageTexts(bytes), one = texts.findIndex(t => t.startsWith("Chapter One It was")), two = texts.findIndex(t => t.startsWith("Chapter Two Name"));
  expect(one).toBeGreaterThan(0);
  expect(two).toBe(one + 1);
  expect(texts[one]).toContain("1. First");
  expect(texts[two]).toContain("long grain, from the village shop near the river");
  const doc = await getDocument({ data: new Uint8Array(bytes) }).promise, outline = await doc.getOutline();
  const flat = (o: typeof outline): string[] => o.flatMap(x => [x.title, ...flat(x.items)]);
  expect(flat(outline)).toEqual(expect.arrayContaining(["Chapter One", "A section", "Chapter Two"]));
  const links = pdf.getPage(one).node.Annots()!.asArray().map(r => pdf.context.lookup(r, PDFDict));
  expect(links.some(l => String(l.get(PDFName.of("Dest"))).includes(String(pdf.getPage(two).ref)))).toBe(true);
  expect(String(links.map(l => l.toString()).join())).toContain("https://example.com/page");
  expect(away).toEqual([]);
});

test("protected books and unsupported files are refused with a reason; good files still convert", async ({ page }) => {
  await page.goto("/file-to-pdf");
  const epub = await readFile(fixture("novel.epub"));
  await picker(page).setInputFiles([
    { name: "kindle.azw3", mimeType: "application/octet-stream", buffer: Buffer.concat([Buffer.alloc(60), Buffer.from("BOOKMOBI"), Buffer.alloc(40)]) },
    { name: "old.doc", mimeType: "application/msword", buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]) },
    { name: "broken.epub", mimeType: "application/epub+zip", buffer: epub.subarray(0, 2000) },
    { name: "locked.epub", mimeType: "application/epub+zip", buffer: Buffer.from(zipSync({ ...unzipSync(epub), "META-INF/license.lcpl": new Uint8Array([123, 125]) })) },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Plain line\n  indented") },
  ]);
  await convert(page);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Kindle books aren't supported");
  await expect(alert).toContainText("locked.epub: This book is copy-protected (DRM)");
  await expect(alert).toContainText("save it as .docx, .xlsx or .pptx first");
  await expect(alert).toContainText("broken.epub: This file is damaged");
  const { name, bytes } = await saved(page);
  expect(name).toBe("notes.pdf");
  expect((await pageTexts(bytes))[0]).toContain("Plain line indented");
});

for (const file of ["note.odt", "note.rtf"]) test(`${file.slice(5).toUpperCase()} keeps headings, lists, tables and links`, async ({ page }) => {
  await page.goto(`/${file.slice(5)}-to-pdf`);
  await picker(page).setInputFiles(fixture(file));
  await convert(page);
  const { bytes, pdf } = await saved(page), all = (await pageTexts(bytes)).join(" ");
  for (const t of ["Chapter One", "ran low. “Come,” she said", "1. First", "2. Second", "inner bullet", "long grain", "A footnote about lamps."]) expect(all).toContain(t);
  expect(pdf.getPages().some(p => p.node.Annots()?.asArray().some(r => String(pdf.context.lookup(r)).includes("https://example.com/page")))).toBe(true);
});

test("specialized converters reject plain text and check the actual document format", async ({ page }) => {
  for (const kind of ["excel", "powerpoint", "epub", "html", "markdown", "odt", "rtf", "cbz"]) {
    await page.goto(`/${kind}-to-pdf`);
    await choose(page, "notes.txt", "Plain text");
    await expect(page.getByRole("alert")).toContainText("Skipped notes.txt");
    await expect(page.getByRole("button", { name: "Convert to PDF" })).toBeDisabled();
  }
  await choose(page, "renamed.cbz", await readFile(fixture("novel.epub")));
  await convert(page);
  await expect(page.getByRole("alert")).toContainText("contents do not match");
  await expect(page.getByRole("button", { name: /^Download/ })).toHaveCount(0);
});

test("Markdown and HTML become readable pages without fetching anything", async ({ page }) => {
  await page.goto("/markdown-to-pdf");
  await choose(page, "readme.md", "# Title\n\nHello **world**\n\n| Item | Count |\n|---|---|\n| Pens | 12 |\n\n- [x] done\n\n![x](https://example.com/a.png)");
  await convert(page);
  await expect(page.getByText(/1 picture is linked/)).toBeVisible();
  const md = (await pageTexts((await saved(page)).bytes))[0]!;
  for (const t of ["Title", "Hello world", "Pens", "[x] done"]) expect(md).toContain(t);
  await page.goto("/html-to-pdf");
  await choose(page, "page.html", '<title>My page</title><style>.hide{display:none}</style><h1>తెలుగు Heading</h1><p>Shown</p><p class="hide">Secret</p><script>document.body.innerHTML="Hacked"</script><img src=x onerror="document.title=\'Hacked\'">', "text/html");
  await convert(page);
  const { bytes, pdf } = await saved(page), text = (await pageTexts(bytes))[0]!;
  expect(pdf.getTitle()).toBe("My page");
  expect(text).toContain("Heading Shown");
  expect(text).not.toMatch(/Secret|Hacked/);
  await expect(page).not.toHaveTitle(/Hacked/);
});

test("spreadsheets repeat their heading row and turn sideways when wide", async ({ page }) => {
  await page.goto("/excel-to-pdf");
  await picker(page).setInputFiles(fixture("book.xlsx"));
  await convert(page);
  expect((await pageTexts((await saved(page)).bytes)).length).toBeGreaterThan(0);
  await page.goto("/excel-to-pdf");
  const row = (r: string) => Array.from({ length: 12 }, (_, i) => `${r}${i} value`).join(",");
  await choose(page, "wide.csv", [row("Head"), ...Array.from({ length: 70 }, (_, i) => row(`r${i}c`))].join("\n"), "text/csv");
  await convert(page);
  const { bytes, pdf } = await saved(page), texts = await pageTexts(bytes);
  expect(pdf.getPage(0).getWidth()).toBeGreaterThan(pdf.getPage(0).getHeight());
  expect(texts.length).toBeGreaterThan(1);
  for (const t of texts) expect(t).toContain("Head0 value");
  expect(texts.at(-1)).toContain("r69c11 value");
});

test("a comic becomes one page per picture in reading order", async ({ page }) => {
  await page.goto("/cbz-to-pdf");
  await picker(page).setInputFiles(fixture("comic.cbz"));
  await convert(page);
  const { pdf } = await saved(page);
  expect(pdf.getPages().map(p => p.getHeight() > p.getWidth())).toEqual([true, false, true]);
});

test("a book dropped on the home page offers EPUB to PDF", async ({ page }) => {
  await page.goto("/");
  await page.locator('main input[type="file"]').first().setInputFiles(fixture("novel.epub"));
  await page.getByRole("button", { name: /EPUB to PDF/ }).or(page.getByRole("link", { name: /EPUB to PDF/ })).first().click();
  await expect(page).toHaveURL(/\/epub-to-pdf/);
  await expect(page.getByText("1 file chosen")).toBeVisible();
});

test("an immediate mobile press stays on Download as the PDF preview opens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/file-to-pdf");
  await page.reload();
  await choose(page, "receipt.txt", "Receipt number 713");
  const make = page.getByRole("button", { name: "Convert to PDF" });
  await make.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await make.click();

  // Use the coordinates the user sees. A locator click would wait for the
  // target to stop moving and could hide a lost press during smooth scroll.
  const save = page.getByRole("button", { name: "Download receipt.pdf", exact: true });
  const { x, y } = await save.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15_000 }),
    page.mouse.click(x, y, { delay: 125 }),
  ]);
  expect(download.suggestedFilename()).toBe("receipt.pdf");
  expect((await pageTexts(await readFile((await download.path())!)))[0]).toContain("Receipt number 713");
});
