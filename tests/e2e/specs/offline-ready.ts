import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

/** Network idle alone misses the service worker's background cache writes. */
export async function expectOfflineCopy(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect.poll(() => page.evaluate(async () => {
    if (navigator.serviceWorker.controller?.state !== "activated") return ["no active worker"];
    const assets = performance.getEntriesByType("resource").map(entry => new URL(entry.name))
      .filter(url => url.origin === location.origin && !url.search && url.pathname.startsWith("/assets/"))
      .map(url => url.pathname);
    if (!assets.length) return ["no assets"];
    const paths = [...new Set(["/", ...assets])];
    const cached = await Promise.all(paths.map(path => caches.match(path, { ignoreVary: true })));
    return paths.filter((_, i) => !cached[i]?.ok);
  }), { timeout: 15_000, message: "Waiting for the offline shell and all assets of the opened tool" }).toEqual([]);
}
