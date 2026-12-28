import { expect, test, type Page } from "@playwright/test";

/** WebKit has no Playwright permission for clipboard-read or clipboard-write.
 * Keep its copy assertions local to the page. Chromium tests the OS clipboard. */
export async function setupCopy(page: Page, browserName: string) {
  if (browserName !== "webkit") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    return;
  }
  test.info().annotations.push({ type: "simulated", description: "Page-local clipboard on WebKit." });
  await page.addInitScript(() => {
    let text = "";
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async (value: string) => { text = value; },
      readText: async () => text,
    } });
  });
}

/** Playwright only implements page.pdf() for Chromium. For WebKit, check
 * actual print CSS at paper widths and return its visible text, including the
 * blocked-print message. Direct PDF downloads are checked in both engines. */
export async function invoicePrintMedia(page: Page, format: "A4" | "Letter") {
  const viewport = page.viewportSize()!;
  const paper = format === "A4" ? { width: 794, height: 1123 } : { width: 816, height: 1056 };
  test.info().annotations.push({ type: "print media", description: format + " layout and text on WebKit. Native PDF printing unavailable." });
  try {
    await page.setViewportSize(paper);
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const sheet = page.locator(".invoice-sheet");
    await expect(sheet).toBeVisible();
    await expect(page.locator("input:visible, textarea:visible, button:visible")).toHaveCount(0);
    const box = (await sheet.boundingBox())!;
    expect(box.height).toBeGreaterThan(0);
    expect(box.y + box.height).toBeLessThanOrEqual(paper.height + 1);
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(paper.width + 1);
    expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    if (await sheet.getAttribute("data-print-error")) {
      await expect(sheet.locator(":scope > :visible")).toHaveCount(0);
      return await sheet.evaluate(el => getComputedStyle(el, "::before").content.replace(/^"|"$/g, ""));
    }
    await expect(sheet.locator("tbody tr").first()).toHaveCSS("break-inside", "avoid");
    return await sheet.innerText();
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.emulateMedia({ media: "screen" });
    await page.setViewportSize(viewport);
  }
}
