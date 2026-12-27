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

// Chromium supports continuous touch input via CDP. Playwright's WebKit driver
// supports taps, so use mouse input for continuous pointer drags there.
type Point = { x: number; y: number };
async function drag(page: Page, touch: boolean, from: Point, to: Point, held?: () => Promise<void>) {
  const chromiumTouch = touch && page.context().browser()?.browserType().name() === "chromium";
  const session = chromiumTouch ? await page.context().newCDPSession(page) : null;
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
  await expect(download(page)).toHaveCount(0);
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
  await expect(download(page)).toHaveCount(0);
  await center(sheet(page, 1));
  await expect(sheet(page, 1).getByRole("button", { name: "Move signature to page 1", exact: true })).toBeEnabled();
  await tapPaper(1);
  await expect(selection(page)).toHaveValue("0");
  await expect(download(page)).toHaveCount(0);
  await save(page).click();
  await expectSignedPages(page, [1, 0]);
});

test("scrolling the paper leaves the mark in place, while tap and keyboard can move it", async ({ page, isMobile, browserName }) => {
  await center(scroll(page));
  const area = (await scroll(page).boundingBox())!;
  const x = area.x + area.width * 0.25, y = area.y + area.height * 0.65;
  const horizontal = page.getByRole("slider", { name: /Horizontal position/ });
  const vertical = page.getByRole("slider", { name: /Vertical position/ });
  const before = [await horizontal.inputValue(), await vertical.inputValue()];
  const initial = await scroll(page).evaluate(el => el.scrollTop);
  // Mobile WebKit has no wheel input. Scroll the focusable PDF region by keyboard.
  if (isMobile && browserName === "webkit") await scroll(page).press("PageDown");
  else if (isMobile) await drag(page, true, { x, y }, { x, y: y - 120 });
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
  await expect(download(page)).toHaveCount(0);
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

test("page switches preserve a custom placement and size for pointer, keyboard and select", async ({ page, isMobile }) => {
  const sliders = page.getByRole("slider");
  await sliders.nth(0).press("Home");
  await sliders.nth(1).press("ArrowLeft");
  await sliders.nth(2).press("ArrowLeft");
  const check = async (n: number) => {
    await expect(selection(page)).toHaveValue(String(n - 1));
    await expect(sheet(page, n).locator("[data-sign-mark]")).toBeVisible();
    const placement = await mark(page).evaluate(el => {
      const r = el.getBoundingClientRect(), s = el.closest("[data-sign-page]")!.getBoundingClientRect();
      return [100 * (r.x + r.width / 2 - s.x) / s.width, 100 * (r.y + r.height / 2 - s.y) / s.height, 100 * r.width / s.width].map(Math.round);
    });
    expect(placement).toEqual([69, 79, 8]);
    const target = (await page.getByRole("button", { name: "Move signature", exact: true }).boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
  };
  await check(1);
  const second = sheet(page, 2).getByRole("button", { name: "Move signature to page 2" });
  await center(second);
  await expect(second).toBeEnabled();
  await second.press("Enter");
  await check(2);
  await selection(page).selectOption("0");
  await check(1);
  await center(second);
  if (isMobile) await second.tap();
  else await second.click();
  await check(2);
  await save(page).click();
  await expectSignedPages(page, [0, 1]);
});

test("unsaved signature prompts before reload, saving clears the prompt and editing restores it", async ({ page, browserName }) => {
  await page.getByLabel("Your name").press("End");
  const guarded = () => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable:true })));
  await expect.poll(guarded).toBe(true);
  const dialog = page.waitForEvent("dialog", { timeout: 8000 });
  const session = browserName === "chromium" ? await page.context().newCDPSession(page) : null;
  // Start the reload without waiting for a navigation that the dialog will cancel.
  const reload = session ? session.send("Page.reload")
    : page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  const prompt = await dialog;
  expect(prompt.type()).toBe("beforeunload");
  await prompt.dismiss();
  await reload;
  await session?.detach();
  await expect(mark(page)).toHaveCount(1);
  await save(page).click();
  await expect(download(page)).toBeVisible();
  await expect.poll(guarded).toBe(false);
  await edit(page).click();
  await expect(download(page)).toHaveCount(0);
  await expect.poll(guarded).toBe(true);
  await save(page).click();
  await expect(download(page)).toBeVisible();
  await expect.poll(guarded).toBe(false);
});

test("dragging into opposite corners keeps the full signature on the paper", async ({ page, isMobile }) => {
  for (const n of [1, 2]) {
    await selection(page).selectOption(String(n - 1));
    await page.getByRole("button", { name: "Show signature" }).click();
    await center(scroll(page));
    const canvas = sheet(page, n).locator("[data-sign-mark]");
    await expect(canvas).toBeInViewport();
    const r = (await canvas.boundingBox())!, area = (await scroll(page).boundingBox())!;
    const end = n === 1 ? { x: area.x + 2, y: area.y + 2 }
      : { x: area.x + area.width - 2, y: area.y + area.height - 2 };
    await drag(page, isMobile, { x: r.x + r.width / 2, y: r.y + r.height / 2 }, end, async () => {
      await expect.poll(() => scroll(page).evaluate((el, first) =>
        first ? el.scrollTop : el.scrollHeight - el.clientHeight - el.scrollTop, n === 1)).toBeLessThan(2);
    });
    await expect(canvas).toBeVisible();
    const edges = await canvas.evaluate(el => {
      const ink = el.getBoundingClientRect(), paper = el.closest("[data-sign-page]")!.getBoundingClientRect();
      return [ink.left - paper.left, ink.top - paper.top, paper.right - ink.right, paper.bottom - ink.bottom];
    });
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(-0.1);
    expect(Math.max(...(n === 1 ? edges.slice(0, 2) : edges.slice(2)))).toBeLessThan(1);
  }
  await save(page).click();
  await expectSignedPages(page, [0, 1]);
});
