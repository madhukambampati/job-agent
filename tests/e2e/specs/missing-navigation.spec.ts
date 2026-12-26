import { expect, test } from "./fixtures";

test("missing pages defer offline registration until the first valid in-app navigation", async ({ page, baseURL, guard }) => {
  // Observe calls even if WebKit cancels the script fetch before a registration exists.
  await page.addInitScript(() => {
    const register = ServiceWorkerContainer.prototype.register;
    ServiceWorkerContainer.prototype.register = function (...args) {
      performance.mark("worker-registration");
      return register.apply(this, args);
    };
  });
  const calls = () => page.evaluate(() => performance.getEntriesByName("worker-registration").length);
  const missing = async (path: string) => {
    guard.expectedNotFound.add(new URL(path, baseURL).href);
    const response = await page.goto(path);
    if (baseURL!.startsWith("https:")) expect(response?.status()).toBe(404);
    // Wait for the interactive fallback, not just the prerendered title.
    await expect(page.locator("#main h1")).toHaveText("Page not found");
    await expect(page.getByRole("link", { name: "Go to all tools" })).toBeVisible();
    expect(await calls()).toBe(0);
  };
  await missing("/rent-receipt-generator");
  await missing("/certificate-maker");
  await missing("/id-card-maker");

  await page.evaluate(() => performance.mark("before-link"));
  await page.getByRole("link", { name: "Go to all tools" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "All tools" })).toBeVisible();
  expect(await page.evaluate(() => performance.getEntriesByName("before-link").length)).toBe(1);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
  expect(await calls()).toBe(1);

  await missing("/id-card-maker");
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
});

test("the static 404 heading stays until its interactive replacement is ready", async ({ page }) => {
  await page.addInitScript(() => {
    let seen = false;
    const observer = new MutationObserver(() => {
      const summary = document.querySelector("main.prerender h1");
      if (summary && !seen) {
        seen = true;
        performance.mark("static-heading");
      }
      if (document.querySelector("#main h1")) observer.disconnect();
      else if (seen && !summary) performance.mark("missing-heading");
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto("/404");
  await expect(page.locator("#main h1")).toHaveText("Page not found");
  await expect(page.locator("main.prerender")).toHaveCount(0);
  expect(await page.evaluate(() => performance.getEntriesByName("static-heading").length)).toBe(1);
  expect(await page.evaluate(() => performance.getEntriesByName("missing-heading").length)).toBe(0);
});
