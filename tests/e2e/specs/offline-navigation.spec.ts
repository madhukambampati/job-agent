import { expect, test } from "./fixtures";
import { expectOfflineCopy } from "./offline-ready";

// Exercise the browser's offline switch, with no route mocks or synthetic responses.
// A page already in memory can work even when a new document cannot reach the worker.
for (const [path, title] of [["/tools", "All tools"], ["/id-card-maker", "Page not found"]] as const) {
  test(`a controlled navigation to ${path} loads from the worker while offline`, async ({ context, page }) => {
    await page.goto("/tools");
    // A visible input can precede the lazy keyword index. Exercise a keyword
    // absent from tool titles and descriptions on both sides of the reload.
    const search = async () => {
      await page.locator("#tool-search").fill("invigilator");
      const results = page.locator("a[data-tool-result]");
      await expect(results).toHaveCount(1);
      await expect(results).toHaveAttribute("href", "/exam-seating-plan");
    };
    await search();
    await expectOfflineCopy(page);
    const background = await page.locator("main header").evaluate(header =>
      getComputedStyle(header).backgroundImage.match(/url\("([^"]+)"\)/)?.[1],
    );
    expect(background).toBeTruthy();
    await expect.poll(() => page.evaluate(async src => !!(await caches.match(src, { ignoreVary: true }))?.ok, background!)).toBe(true);

    await context.setOffline(true);
    try {
      await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
      const response = await page.goto(path);
      expect(response?.fromServiceWorker()).toBe(true);
      expect(response?.status()).toBe(200); // The worker returns the cached shell even for an unknown route.
      await expect(page).toHaveURL(path);
      await expect(page.locator("#main h1")).toHaveText(title);
      expect(await page.evaluate(() => navigator.onLine)).toBe(false);
      if (path === "/id-card-maker") await page.getByRole("link", { name: "Go to all tools" }).click();
      await expect(page.getByRole("searchbox").first()).toBeEnabled();
      await search();
      await page.evaluate(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
      }, background!);
    } finally {
      await context.setOffline(false);
    }
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
    const online = await page.goto("/tools");
    expect(online?.ok()).toBe(true);
    await expect(page.getByRole("searchbox").first()).toBeVisible();
  });
}
