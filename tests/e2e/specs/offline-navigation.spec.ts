import { expect, test } from "./fixtures";

// Exercise the browser's offline switch, with no route mocks or synthetic responses.
// A page already in memory can work even when a new document cannot reach the worker.
for (const [path, title] of [["/tools", "All tools"], ["/id-card-maker", "Page not found"]] as const) {
  test(`a controlled navigation to ${path} loads from the worker while offline`, async ({ context, page }) => {
    await page.goto("/tools");
    await expect(page.getByRole("searchbox").first()).toBeVisible();
    await expect.poll(() => page.evaluate(async () => {
      if (navigator.serviceWorker.controller?.state !== "activated") return false;
      const scripts = performance.getEntriesByType("resource").map(entry => new URL(entry.name))
        .filter(url => url.origin === location.origin && url.pathname.startsWith("/assets/") && url.pathname.endsWith(".js"));
      const cached = await Promise.all(["/", ...scripts.map(url => url.href)].map(url => caches.match(url, { ignoreVary: true })));
      return cached.every(response => response?.ok);
    }), { timeout: 15_000 }).toBe(true);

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
    } finally {
      await context.setOffline(false);
    }
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
    const online = await page.goto("/tools");
    expect(online?.ok()).toBe(true);
    await expect(page.getByRole("searchbox").first()).toBeVisible();
  });
}
