import { readFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import { samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

test("Sign PDF defers document fonts but keeps all four styles on the first offline reload", async ({ page, context }) => {
  const fonts: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (request.resourceType() === "font" && /\/(great-vibes|caveat|pacifico)-/.test(path)) fonts.push(path);
  });
  await page.goto("/sign-pdf");
  const input = page.getByLabel("Choose a PDF", { exact: true });
  await expect(input).toBeAttached();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated", null, { polling: 20 });
  expect(fonts).toEqual([]);
  await context.setOffline(true);
  try {
    expect((await page.reload())?.fromServiceWorker()).toBe(true);
    await input.setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(1)) });
    await page.getByLabel("Your name").fill("Jamie Example");
    const styles = page.locator("[data-sign-style]");
    await expect(styles).toHaveCount(4);
    for (const style of await styles.all()) await expect(style).toBeEnabled();
    const samples = await styles.locator("canvas").evaluateAll(nodes => nodes.map(node => (node as HTMLCanvasElement).toDataURL()));
    expect(new Set(samples).size).toBe(4);
    await styles.last().click();
    await page.getByRole("button", { name: "Save signed PDF", exact: true }).click();
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download sample-signed.pdf", exact: true }).click();
    const pdf = await PDFDocument.load(await readFile((await (await pending).path())!));
    expect(pdf.getPageCount()).toBe(1);
  } finally {
    await context.setOffline(false);
  }
});

test("resetting a generated PDF immediately avoids starting the preview reader", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    // Ignore the tiny .js wrapper that only exports the worker URL.
    if (/\/pdf(?:-[\w-]{8}\.js|\.worker\.min-[\w-]+\.mjs)$/.test(path)) requests.push(path);
  });
  await page.goto("/file-to-pdf");
  const input = page.getByLabel("Choose files", { exact: true });
  const convert = page.getByRole("button", { name: "Convert to PDF", exact: true });
  const file = { name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("Ready to read") };
  await input.setInputFiles(file);
  // Reset on the first frame that presents the new result, without a
  // round trip to the test runner during this short interaction.
  await convert.evaluate(button => new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      const clear = Array.from(document.querySelectorAll("main button")).find(el => el.textContent === "Process another file");
      if (!(clear instanceof HTMLButtonElement)) return;
      observer.disconnect();
      requestAnimationFrame(() => { clear.click(); resolve(); });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    (button as HTMLButtonElement).click();
  }));
  await expect(convert).toBeDisabled();
  await expectOfflineCopy(page);
  expect(requests).toEqual([]);
  await input.setInputFiles(file);
  await convert.click();
  const preview = page.getByRole("region", { name: "Saved PDF preview" });
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.getByRole("img")).toBeVisible({ timeout: 15_000 });
  expect(requests.length).toBeGreaterThan(0);
});
