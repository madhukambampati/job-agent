import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import type { Locator, Page } from "@playwright/test";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

const mark = (page: Page) => page.locator("[data-sign-mark]");
const sheet = (page: Page, n: number) => page.locator(`[data-sign-page="${n}"]`);
const scroll = (page: Page) => page.locator("[data-sign-scroll]");
const selection = (page: Page) => page.getByLabel("Page", { exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Save signed PDF" });
const edit = (page: Page) => page.getByRole("button", { name: "Edit signature", exact: true });
const download = (page: Page) => page.getByRole("button", { name: "Download sample-signed.pdf", exact: true });
const center = (locator: Locator) => locator.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));

test.beforeEach(async ({ page }) => {
  await page.goto("/sign-pdf");
  const buffer = Buffer.from(await samplePdf(2, { size: [300, 640] }));
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer });
  await page.getByLabel("Your name").fill("Jamie Example");
  await expect(save(page)).toBeEnabled();
});

// Go through Chromium's input pipeline so touch-action, scrolling and pointer capture are exercised.
type Point = { x: number; y: number };
async function drag(page: Page, touch: boolean, from: Point, to: Point, held?: () => Promise<void>) {
  const session = touch ? await page.context().newCDPSession(page) : null;
  if (session) {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    try {
      for (let i = 1; i <= 8; i++) {
        const x = from.x + (to.x - from.x) * i / 8;
        const y = from.y + (to.y - from.y) * i / 8;
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
      }
      await held?.();
    } finally {
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await session.detach();
    }
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await held?.();
    } finally { await page.mouse.up(); }
  }
}

test("dragging the signature keeps the grab offset and invalidates a previous download", async ({ page, isMobile }) => {
  await save(page).click();
  await expect(download(page)).toBeVisible();
  await edit(page).click();
  await expect(download(page)).toBeVisible();
  await center(mark(page));
  await center(scroll(page));
  await expect(mark(page)).toBeInViewport();
  const before = (await mark(page).boundingBox())!;
  const from = { x: before.x + before.width * 0.24, y: before.y + before.height * 0.5 };
  const dx = -before.width * 0.8;
  await drag(page, isMobile, from, { x: from.x + dx, y: from.y });
  await expect(download(page)).toHaveCount(0);
  const after = (await mark(page).boundingBox())!;
  expect(Math.abs(after.x - before.x - dx)).toBeLessThan(5);
  expect(Math.abs(after.y - before.y)).toBeLessThan(5);
  await expect(selection(page)).toHaveValue("0");
});

test("holding at the lower edge scrolls to page two and exports the mark only there", async ({ page, isMobile }) => {
  await center(mark(page));
  await center(scroll(page));
  await expect(mark(page)).toBeInViewport();
  const area = (await scroll(page).boundingBox())!;
  const box = (await mark(page).boundingBox())!;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const initial = await scroll(page).evaluate(el => el.scrollTop);
  await drag(page, isMobile, from, { x: from.x, y: area.y + area.height - 6 }, async () => {
    await expect(save(page)).toBeDisabled();
    await expect.poll(() => scroll(page).evaluate(el => el.scrollTop)).toBeGreaterThan(initial);
    await expect(sheet(page, 2).locator("[data-sign-mark]")).toBeVisible();
  });
  await expect(selection(page)).toHaveValue("1");
  await expect(mark(page)).toHaveCount(1);
  await save(page).click();
  await expectSignedPages(page, [0, 1]);
});

async function expectSignedPages(page: Page, images: number[]) {
  const [file] = await Promise.all([page.waitForEvent("download"), download(page).click()]);
  const bytes = new Uint8Array(await readFile((await file.path())!));
  expect(await pdfText(bytes)).toEqual(["PAGE-1", "PAGE-2"]);
  const pdf = await PDFDocument.load(bytes);
  // The text-only fixture has no XObjects. Only the target page should acquire one signature image.
  expect(pdf.getPages().map(p => p.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys().length ?? 0)).toEqual(images);
}

test("after saving, taps on the PDF leave a drawn signature and its download intact until an explicit edit", async ({ page, isMobile }) => {
  await page.getByRole("button", { name: "Draw signature", exact: true }).click();
  const pad = page.getByRole("img", { name: "Signature", exact: true });
  await center(pad);
  const r = (await pad.boundingBox())!;
  await drag(page, isMobile, { x: r.x + 20, y: r.y + 10 }, { x: r.x + r.width * 0.75, y: r.y + r.height * 0.7 });
  await selection(page).selectOption("1");
  await save(page).click();
  await expect(download(page)).toBeVisible();
  await expect(edit(page)).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await expect(selection(page)).toBeDisabled();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();

  // Hit blank paper with real pointer input, including where the placement button used to be.
  const tapPaper = async (n: number) => {
    await center(sheet(page, n));
    const box = (await sheet(page, n).boundingBox())!;
    const x = box.x + box.width * 0.3, y = box.y + box.height * 0.5;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const position = () => mark(page).evaluate(el => {
    const paper = el.closest("[data-sign-page]")!.getBoundingClientRect();
    const ink = el.getBoundingClientRect();
    return [Math.round(ink.x - paper.x), Math.round(ink.y - paper.y)];
  });
  const before = await position();
  await tapPaper(2);
  expect(await position()).toEqual(before);
  await tapPaper(1);
  await expect(sheet(page, 2).locator("[data-sign-mark]")).toHaveCount(1);
  await expect(selection(page)).toHaveValue("1");
  await expect(download(page)).toBeVisible();
  await expectSignedPages(page, [0, 1]);

  await edit(page).click();
  await expect(download(page)).toBeVisible();
  await center(sheet(page, 1));
  await expect(sheet(page, 1).getByRole("button", { name: "Move signature to page 1", exact: true })).toBeEnabled();
  await tapPaper(1);
  await expect(selection(page)).toHaveValue("0");
  await expect(download(page)).toHaveCount(0);
  await save(page).click();
  await expectSignedPages(page, [1, 0]);
});

test("scrolling the paper leaves the mark in place, while tap and keyboard can move it", async ({ page, isMobile }) => {
  await center(scroll(page));
  const area = (await scroll(page).boundingBox())!;
  const x = area.x + area.width * 0.25, y = area.y + area.height * 0.65;
  const horizontal = page.getByRole("slider", { name: /Horizontal position/ });
  const vertical = page.getByRole("slider", { name: /Vertical position/ });
  const before = [await horizontal.inputValue(), await vertical.inputValue()];
  const initial = await scroll(page).evaluate(el => el.scrollTop);
  if (isMobile) await drag(page, true, { x, y }, { x, y: y - 120 });
  else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 120);
  }
  await expect.poll(() => scroll(page).evaluate(el => el.scrollTop)).toBeGreaterThan(initial);
  await expect(selection(page)).toHaveValue("0");
  expect([await horizontal.inputValue(), await vertical.inputValue()]).toEqual(before);

  const second = sheet(page, 2).getByRole("button", { name: "Move signature to page 2", exact: true });
  await center(second);
  if (isMobile) await second.tap();
  else await second.click();
  await expect(selection(page)).toHaveValue("1");
  await expect(sheet(page, 2).locator("[data-sign-mark]")).toBeVisible();
  const first = sheet(page, 1).getByRole("button", { name: "Move signature to page 1", exact: true });
  await center(first);
  // Scrolling back can remount an offscreen canvas. Unlike click, press
  // sends the key even when the placement button is still disabled.
  await expect(first).toBeEnabled();
  await first.press("Enter");
  await expect(selection(page)).toHaveValue("0");
  await expect(sheet(page, 1).locator("[data-sign-mark]")).toBeVisible();
});

test("four typed styles render distinct ink and changing style clears the old result", async ({ page }) => {
  const styles = page.locator("[data-sign-style]");
  await expect(styles).toHaveCount(4);
  const ink = () => mark(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const samples = new Set([await ink()]);
  await save(page).click();
  await expect(download(page)).toBeVisible();
  await edit(page).click();
  await expect(download(page)).toBeVisible();
  for (let index = 1; index < 4; index++) {
    await expect(styles.nth(index)).toBeEnabled();
    await styles.nth(index).click();
    await expect(download(page)).toHaveCount(0);
    await expect.poll(async () => samples.has(await ink())).toBe(false);
    samples.add(await ink());
  }
  await styles.first().click();
  await expect.poll(async () => (await ink()) === [...samples][0]).toBe(true);
});

test("keyboard nudges keep the mark in view and oversized PDFs do not mount the page list", async ({ page }) => {
  const handle = page.getByRole("button", { name: "Move signature", exact: true });
  await center(handle);
  await handle.press("Shift+ArrowUp");
  await expect(page.getByRole("slider", {name: /Vertical position/})).toHaveValue("75");
  for (let i = 0; i < 14; i++) await handle.press("Shift+ArrowUp");
  await expect(handle).toBeInViewport({ratio: 0.85});
  const doc = await PDFDocument.create();
  for (let i = 0; i < 2001; i++) doc.addPage([200, 250]);
  await page.getByLabel("Choose a PDF", {exact: true}).setInputFiles({
    name: "oversize.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()),
  });
  await expect(page.getByText(/This PDF has 2,?001 pages/)).toBeVisible();
  await expect(scroll(page)).toHaveCount(0);
  await expect(save(page)).toHaveCount(0);
});
