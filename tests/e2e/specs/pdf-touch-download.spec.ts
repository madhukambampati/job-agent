import { readFile } from "node:fs/promises";
import type { Download, Locator, Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { pdfText, samplePdf } from "../../../modules/pdf-tools/test/samples";
import { expect, test } from "./fixtures";

async function open(page: Page, route: string) {
  await page.goto(route);
  await page.getByLabel("Choose a PDF", { exact: true }).setInputFiles({
    name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(await samplePdf(2)),
  });
}

// A download event only signals the start. path() waits for the completed
// file and rejects a cancellation before the browser context is torn down.
async function saved(download: Download) {
  return test.step(`Read ${download.suggestedFilename()}`, async () => new Uint8Array(await readFile(await download.path())));
}

// Two taps need not share the browser's click count. Go through the touch pipeline.
async function doubleActivate(page: Page, button: Locator, mobile: boolean) {
  if (!mobile) return button.dblclick();
  await button.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const r = (await button.boundingBox())!;
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
}

test("rapid download actions save one copy per PDF or ZIP and allow an intentional retry", async ({ page, isMobile }) => {
  await open(page, "/split-pdf");
  await page.getByRole("button", { name: "Split into 2 PDFs" }).click();
  const downloads: string[] = [];
  page.on("download", d => downloads.push(d.suggestedFilename()));
  const first = page.getByRole("button", { name: "Download sample-pages-1.pdf", exact: true });
  const second = page.getByRole("button", { name: "Download sample-pages-2.pdf", exact: true });
  const zip = page.getByRole("button", { name: /Download all as ZIP/ });
  await expect(first).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), doubleActivate(page, first, isMobile)]);
  const [other] = await Promise.all([page.waitForEvent("download"), second.click()]);
  const [bundle] = await Promise.all([page.waitForEvent("download"), doubleActivate(page, zip, isMobile)]);
  // Keep all three actions rapid. Validate the files during the one-second
  // duplicate guard, then retry only after the guard has elapsed.
  const retryAt = await page.evaluate(() => performance.now() + 1000);
  const [one, two, archive] = await Promise.all([saved(file), saved(other), saved(bundle)]);
  expect(await pdfText(one)).toEqual(["PAGE-1"]);
  expect(await pdfText(two)).toEqual(["PAGE-2"]);
  expect(Buffer.from(archive.subarray(0, 2)).toString()).toBe("PK");
  const entries = unzipSync(archive);
  const names = ["sample-pages-1.pdf", "sample-pages-2.pdf", "sample-split.zip"];
  expect(Object.keys(entries)).toEqual(names.slice(0, 2));
  expect(entries["sample-pages-1.pdf"]).toEqual(one);
  expect(entries["sample-pages-2.pdf"]).toEqual(two);

  await page.waitForFunction(at => performance.now() >= at, retryAt);
  expect(downloads).toEqual(names);
  const [retry] = await Promise.all([page.waitForEvent("download"), first.click()]);
  expect(await saved(retry)).toEqual(one);
  expect(downloads).toEqual([...names, "sample-pages-1.pdf"]);
});

test("signing, splitting and page controls have 44px touch targets at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  for (const route of ["/sign-pdf", "/split-pdf", "/organize-pdf"]) {
    await open(page, route);
    if (route === "/sign-pdf") {
      await page.getByLabel("Your name").fill("Example");
      await expect(page.getByRole("button", { name: "Move signature", exact: true })).toBeVisible();
    } else if (route === "/split-pdf") {
      await page.getByLabel("Every N pages").check();
      await expect(page.getByLabel("Pages per file")).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: "Rotate page 2 right" })).toBeVisible();
    }
    const controls = page.locator("[data-pdf-tool] :is(a[href],button,summary,input:not([type=file],[type=hidden]),select,textarea):visible");
    const small = await controls.evaluateAll(nodes => nodes.filter(n => {
      const r = n.getBoundingClientRect();
      return r.width < 44 || r.height < 44;
    }).map(n => n.getAttribute("aria-label") || n.textContent?.slice(0, 30) || n.tagName));
    expect(small, route).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBe(320);
  }
});
