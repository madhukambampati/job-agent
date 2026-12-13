import type { Page } from "@playwright/test";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

// TK-001: a tool that was loaded once keeps working, and reopens, without a connection.
test.skip(({ isMobile }) => isMobile, "Service worker behaviour doesn't depend on the viewport.");

/** Waits until the service worker reports every file of this build cached. */
async function waitOfflineReady(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect.poll(async () => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return new Promise<string>((resolve) => {
      const ch = (e: MessageEvent) => { if (e.data?.type === "status") { navigator.serviceWorker.removeEventListener("message", ch); resolve(`${e.data.cached}/${e.data.total}`); } };
      navigator.serviceWorker.addEventListener("message", ch);
      reg.active!.postMessage({ type: "status" });
    });
  }), { timeout: 60_000, intervals: [500] }).toMatch(/^(\d+)\/\1$/);
}

test("a loaded PDF tool works and the site reopens while offline", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto("/merge-pdf");
  await page.goto("/settings");
  await page.getByRole("button", {name:/Download everything for offline use/}).click();
  await waitOfflineReady(page);
  await page.goto("/merge-pdf");
  // Hosting may redirect /index.html to /. A redirected cached response cannot be replayed
  // as a Chrome navigation, even though in-page tools can still use their cached scripts.
  expect(await page.evaluate(async () => {
    const shell = await caches.match(new URL("/", location.origin).href);
    return shell ? { redirected: shell.redirected, status: shell.status } : null;
  })).toEqual({ redirected: false, status: 200 });
  await context.setOffline(true);

  // First use of the PDF reader happens only now, offline.
  const asFile = (name: string, bytes: Uint8Array) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(bytes) });
  await page.getByLabel("Choose PDFs", { exact: true }).setInputFiles([asFile("a.pdf", await samplePdf(1, { text: () => "ALPHA" })), asFile("b.pdf", await samplePdf(1, { text: () => "BETA" }))]);
  await page.getByRole("button", { name: "Merge 2 PDFs" }).click();
  const button = page.getByRole("button", { name: /^Download .*\.pdf$/ });
  await expect(button).toBeVisible({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const { readFile } = await import("node:fs/promises");
  expect(await pdfText(new Uint8Array(await readFile((await dl.path())!)))).toEqual(["ALPHA", "BETA"]);

  // Reloading, and opening another tool for the first time, both work offline.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Merge PDF" })).toBeVisible();
  await page.goto("/percentage-calculator");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByText(/Ready offline: (\d+) of \1 files/)).toBeVisible();
  await context.setOffline(false);
});
