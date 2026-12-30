import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";

// Findings of the owner's complete site test of 25 December 2026.
const picture = async (page: Page) => Buffer.from(await page.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 800; c.height = 600; const x = c.getContext("2d")!; x.fillStyle = "#38a"; x.fillRect(0, 0, 800, 600);
  return [...new Uint8Array(await (await new Promise<Blob>(r => c.toBlob(b => r(b!)))).arrayBuffer())];
}));

test("dragging inside the crop box moves it", async ({ page }) => {
  await page.goto("/image-cropper");
  await page.locator("input[type=file]").first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await picture(page) });
  const box = page.getByRole("group", { name: /^Crop area 640 by 480 pixels at 80, 60/ }); await box.scrollIntoViewIfNeeded();
  const r = (await box.boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y + 10, { steps: 4 }); await page.mouse.up();
  const at = /640 by 480 pixels at (\d+), (\d+)/.exec((await page.getByRole("group", { name: /^Crop area/ }).getAttribute("aria-label"))!)!;
  expect(Number(at[1])).toBeGreaterThan(80); expect(Number(at[2])).toBeGreaterThan(60);
});

test("the first visit follows the device's dark setting, and a choice wins", async ({ page }) => {
  const root = page.locator("html");
  await page.emulateMedia({ colorScheme: "dark" }); await page.goto("/tools"); await expect(root).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" }); await expect(root).not.toHaveClass(/dark/);
  await expect(page.locator("#main h1")).toHaveText("All tools");
  await page.evaluate(() => localStorage.setItem("vite-ui-theme", "light"));
  await page.emulateMedia({ colorScheme: "dark" }); await page.reload(); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); await expect(root).not.toHaveClass(/dark/);
});

test.describe("without the offline copy", () => {
test.use({ serviceWorkers: "block" });
test("a page that was never saved explains itself offline", async ({ page }) => {
  await page.goto("/tools"); await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The static heading appears before the directory loads. Only interrupt
  // the next tool's imports, once the interactive directory is ready.
  await expect(page.locator("#tool-search")).toBeEditable();
  await page.route("**/assets/**", r => r.abort()); await page.evaluate(() => Object.defineProperty(navigator, "onLine", { get: () => false }));
  await page.evaluate(() => { history.pushState({}, "", "/word-to-pdf"); dispatchEvent(new PopStateEvent("popstate")); });
  await expect(page.getByRole("alert")).toContainText("hasn't been saved on your device yet"); await expect(page.getByText(/dynamically imported/)).toHaveCount(0);
});
});

test("the Wi-Fi password is hidden until asked for", async ({ page }) => {
  await page.goto("/wifi-qr-code"); const pass = page.getByLabel("Password", { exact: true });
  await expect(pass).toHaveAttribute("type", "password"); await page.getByLabel("Show password").check(); await expect(pass).toHaveAttribute("type", "text");
});

test("damaged and empty files are explained, not turned into empty PDFs", async ({ page }) => {
  const input = page.locator("input[type=file]").first();
  for (const [name, text, words] of [["book.epub", "not a book", "isn't really a .epub file"], ["page.html", "<div> </div>", "There is no text to convert"], ["notes.md", "\u0000\u0001\u0002\u0003\u0004", "isn't a plain text file"]] as const) {
    await page.goto("/file-to-pdf");
    await input.setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(text) });
    const make = page.getByRole("button", { name: /^(Convert|Make)/ }).first(); if (await make.count()) await make.click();
    await expect(page.getByRole("alert").filter({ hasText: words })).toBeVisible();
  }
});

test("the closed checkers left nothing in the served scripts", () => {
  const dir = new URL("../../../apps/web/dist/assets/", import.meta.url); test.skip(!existsSync(dir) || !!process.env.HOSTED_URL, "Needs a local build.");
  for (const f of readdirSync(dir).filter(f => f.endsWith(".js"))) expect(/Aadhaar Number Checker|aadhaar-validator|sin-validator|pan-validator|totp-generator/.test(readFileSync(new URL(f, dir), "utf8")), f).toBe(false);
});

// Moves can still be waiting to render when the pointer is released. The mark must be kept.
test("a quick stroke is kept when the pointer is released before the moves are drawn", async ({ page }) => {
  const doc = await PDFDocument.create(); doc.addPage([300, 400]);
  await page.goto("/annotate-pdf"); await page.locator("main input[type=file]").first().setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  const area = page.getByTestId("annotate-page"); await expect(area).toBeVisible();
  for (const [i, name] of ["Pen", "Box", "Arrow"].entries()) {
    await page.getByRole("button", { name, exact: true }).click();
    await area.evaluate(e => {
      e.setPointerCapture = () => {}; const r = e.getBoundingClientRect();
      const send = (type: string, x: number, y: number) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, clientX: r.left + x, clientY: r.top + y }));
      send("pointerdown", 50, 50); send("pointermove", 90, 70); send("pointermove", 150, 100); send("pointerup", 150, 100);
    });
    await expect(page.getByRole("button", { name: /^Remove (Pen|Box|Arrow) / })).toHaveCount(i + 1);
  }
});
