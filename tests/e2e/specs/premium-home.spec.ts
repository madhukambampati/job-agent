import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import { PDFDocument } from "@cantoo/pdf-lib";
import { samplePdf, pdfText } from "../../../modules/pdf-tools/test/samples";
import { unexpectedTransfer, expect, expectAccessible, test } from "./fixtures";
import { confirmMp4Fallback } from "./mp4-audio";

const photo = fileURLToPath(new URL("../../../modules/image-tools/test/fixtures/photo.jpg", import.meta.url));
const clip = fileURLToPath(new URL("../fixtures/clip.webm", import.meta.url));

test("task-first home exposes real quick actions before sponsorship without loading studio engines", async ({ page, guard }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your files. Your tools. Your device.");
  await expect(page.getByText(/tools and .* pages in all, counting shortcut pages/)).toBeVisible();
  const unique = await page.locator("#quick-heading + p").innerText();
  expect(unique).toMatch(/^\d+ unique tools and \d+ shortcuts\. Some appear in more than one category\.$/);
  const [tools, shortcuts] = unique.match(/\d+/g)!.map(Number);
  await expect(page.getByText(new RegExp(`${tools} tools and ${tools! + shortcuts!} pages in all`))).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/working tools|only once it works|has been tested/i);
  await expect(page.getByRole("heading", { name: "Start with your file", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your favourite tools", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Recently used", exact: true })).toHaveCount(0);
  const actions = page.getByRole("region", { name: "Recommended quick actions", exact: true });
  for (const route of ["merge-pdf", "compress-pdf", "image-converter", "photo-studio", "invoice-generator", "passport-photo", "bill-splitter"]) await expect(actions.locator(`a[href="/${route}"]`)).toBeVisible();
  const y = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  expect(await y("#file-drop-heading")).toBeLessThan(await y("#recommended-heading"));
  expect(await y("#recommended-heading")).toBeLessThan(await y("#sponsor-heading"));
  expect(guard.requests.filter(u => /\/models\/|mediabunny-|pdf\.worker|tesseract/.test(u))).toEqual([]);
  await expectAccessible(page);
});

test("a file drop over search leads to actions, then back to the picker", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("#tool-search");
  await input.fill("merge");
  const suggestions = page.getByRole("region", { name: "Search suggestions" });
  await expect(suggestions).toBeVisible();
  const dataTransfer = await page.evaluateHandle(() => {
    const drop = new DataTransfer();
    drop.items.add(new File(['{"demo":true}'], "local-sample.json", { type: "application/json" }));
    return drop;
  });
  await input.dispatchEvent("dragover", { dataTransfer });
  await input.dispatchEvent("drop", { dataTransfer });
  await dataTransfer.dispose();
  await expect(page.locator("#file-actions-heading")).toBeFocused();
  await expect(suggestions).toBeHidden();
  await expect(page.getByText(/local-sample.json/).first()).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(page.getByRole("button", { name: "Choose files", exact: true })).toBeFocused();
  await expect(input).toHaveValue("merge");
});

test("the entire studio illustration opens its named workspace", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Open Design Studio" }) }).first();
  await card.click({ position: { x: 48, y: 32 } });
  await expect(page).toHaveURL(/\/design-studio$/);
  await expect(page.locator("main h1")).toHaveText("Design Studio");
});

test("home PDF selection hands every file directly to Merge PDF and saves the correct document", async ({ page }) => {
  const transmissions: string[] = [];
  page.on("request", r => { if (unexpectedTransfer(r)) transmissions.push(`${r.method()} ${r.url()}`); });
  await page.goto("/");
  const first = Buffer.from(await samplePdf(1, { text: () => "FIRST SYNTHETIC PAGE" })), second = Buffer.from(await samplePdf(1, { text: () => "SECOND SYNTHETIC PAGE" }));
  await page.getByLabel("Choose files", { exact: true }).setInputFiles([{ name: "synthetic-private-a.pdf", mimeType: "application/pdf", buffer: first }, { name: "synthetic-private-b.pdf", mimeType: "application/pdf", buffer: second }]);
  const region = page.getByRole("region", { name: "PDF documents", exact: true });
  await expect(region).toContainText("synthetic-private-b.pdf");
  // The combined selection only offers actions that accept the whole batch.
  await expect(region.getByRole("button", { name: "Compress PDF", exact: true })).toBeHidden();
  await region.getByRole("button", { name: "Merge PDF", exact: true }).first().click();
  await expect(page).toHaveURL(/\/merge-pdf$/);
  await expect(page.getByRole("status").filter({ hasText: "passed on from Homepage file drop" })).toBeVisible();
  await page.getByRole("button", { name: "Merge 2 PDFs", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download .*merged\.pdf$/ }).click();
  const saved = await readFile((await (await pending).path())!);
  expect((await PDFDocument.load(saved)).getPageCount()).toBe(2);
  expect(await pdfText(new Uint8Array(saved))).toEqual(["FIRST SYNTHETIC PAGE", "SECOND SYNTHETIC PAGE"]);
  expect(await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]))).not.toContain("synthetic-private");
  expect(transmissions).toEqual([]);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Merge.*PDFs$/ })).toBeDisabled();
});

test("mixed file actions keep formats separate and pass an image without asking for it again", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Choose files", { exact: true }).setInputFiles([{ name: "actually-a-photo.pdf", mimeType: "application/pdf", buffer: await readFile(photo) }, { name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1)) }]);
  const images = page.getByRole("region", { name: "Images", exact: true });
  await expect(images).toContainText("detected format differs");
  await expect(images.getByRole("button", { name: "Merge PDF", exact: true })).toHaveCount(0);
  await images.getByRole("button", { name: "Image Converter", exact: true }).click();
  await expect(page).toHaveURL(/\/image-converter$/);
  await expect(page.getByRole("list", { name: "Chosen files", exact: true })).toContainText("actually-a-photo.pdf");
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("image/png");
  await page.getByRole("button", { name: "Convert to PNG", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download actually-a-photo.png", exact: true }).click();
  const bytes = await readFile((await (await pending).path())!);
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  await page.getByRole("button", { name: "Process another file", exact: true }).click();
  await expect(page.getByRole("list", { name: "Chosen files", exact: true })).toHaveCount(0);
  await expect(page.locator("button").filter({ hasText: /^Choose images$/ })).toBeVisible();
  await expectAccessible(page);
});

test("video chosen on home reaches a real trim export without a second file selection", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Choose files", { exact: true }).setInputFiles(clip);
  await page.getByRole("region", { name: "Video", exact: true }).getByRole("button", { name: "Trim Video", exact: true }).click();
  await expect(page).toHaveURL(/\/trim-video$/);
  await expect(page.getByRole("status").filter({ hasText: "passed on from Homepage file drop" })).toBeVisible();
  await page.getByRole("combobox", { name: "Save as", exact: true }).selectOption("mp4");
  await page.getByRole("button", { name: "Trim video", exact: true }).click();
  await confirmMp4Fallback(page);
  const pending = page.waitForEvent("download");
  await page.getByRole("region", { name: "Results", exact: true }).getByRole("button", { name: /^Download/ }).click();
  const saved = await readFile((await (await pending).path())!);
  const input = new Input({ source: new BufferSource(new Uint8Array(saved)), formats: ALL_FORMATS });
  try { expect((await input.getPrimaryVideoTrack())?.codec).toBe("avc"); expect(await input.computeDuration()).toBeGreaterThan(0); } finally { input.dispose(); }
});

test("home data and archive suggestions open working local tools with the selected contents", async ({ page, context }) => {
  const failures: string[] = [];
  context.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/sw.js") failures.push(request.failure()?.errorText ?? "unknown");
  });
  await page.addInitScript(() => {
    window.addEventListener("toolkit:offline-use", () => performance.mark("handoff-start"));
  });
  const starts = () => page.evaluate(() => performance.getEntriesByName("handoff-start").length);
  await page.goto("/");
  const json = '[{"name":"Synthetic","number":42}]';
  await page.getByLabel("Choose files", { exact: true }).setInputFiles({ name: "synthetic.json", mimeType: "application/json", buffer: Buffer.from(json) });
  const data = page.getByRole("region", { name: "Text and data", exact: true });
  await expect(data).toBeVisible();
  expect(await starts()).toBe(0);
  await data.getByRole("button", { name: "JSON Formatter and Validator", exact: true }).click();
  await expect(page).toHaveURL(/\/json-formatter$/);
  await expect(page.locator("textarea").first()).toHaveValue(json);
  expect(await starts()).toBe(1);
  await expect(page.getByRole("status").filter({ hasText: "passed on from Homepage file drop" })).toBeVisible();
  await expectAccessible(page);
  await page.goto("/");
  const zip = Buffer.alloc(22); zip.writeUInt32LE(0x06054b50, 0);
  await page.getByLabel("Choose files", { exact: true }).setInputFiles({ name: "empty.zip", mimeType: "application/zip", buffer: zip });
  await page.getByRole("region", { name: "Archives", exact: true }).getByRole("button", { name: "File Inspector", exact: true }).click();
  await expect(page).toHaveURL(/\/file-inspector$/);
  await expect(page.getByRole("list", { name: "Inspected files", exact: true })).toContainText("empty.zip");
  await expect(page.getByRole("list", { name: "Inspected files", exact: true })).toContainText("0 entries");
  expect(await starts()).toBe(1);
  expect(failures).toEqual([]);
});
