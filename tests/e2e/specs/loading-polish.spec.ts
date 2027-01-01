import { expect, test } from "./fixtures";

const pages = [
  ["settings", "Settings and your data"],
  ["unit-converter", "Unit Converter"],
  ["case-converter", "Case Converter"],
] as const;

test("the requested page starts alongside the entry without loading other tools", async ({ page, guard }) => {
  for (const [slug, title] of pages) {
    const start = guard.requests.length;
    // Hold the app entry. The page script must already be fetching before
    // the router can run. This checks the waterfall without a timing cutoff.
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/assets/index-*.js", async route => {
      await gate;
      await route.continue();
    });
    try {
      await page.goto("/" + slug);
      await expect(page.locator("main.prerender h1")).toHaveText(title);
      const started = (id: string) => guard.requests.slice(start).some(url => new URL(url).pathname.startsWith("/assets/" + id + "-"));
      await expect.poll(() => started(slug)).toBe(true);
      for (const [other] of pages) if (other !== slug) expect(started(other)).toBe(false);
    } finally {
      release();
    }
    await expect(page.locator("#main h1")).toHaveText(title);
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await page.unroute("**/assets/index-*.js");
  }
});

test("a delayed converter moves from summary to loading feedback to editor without a blank frame", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("load", () => {
      const check = () => {
        if (document.querySelector("#main h1")) return;
        if (!document.querySelector("main.prerender h1, [role=status]")) performance.mark("empty-frame");
        requestAnimationFrame(check);
      };
      check();
    }, { once: true });
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/assets/case-converter-*.js", async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/case-converter");
    await expect(page.getByRole("status").filter({ hasText: "Loading this page" })).toBeVisible();
    await expect(page.locator("main.prerender")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator("#main h1")).toHaveText("Case Converter");
  await expect(page.locator("#main textarea").first()).toBeEditable();
  expect(await page.evaluate(() => performance.getEntriesByName("empty-frame").length)).toBe(0);
});
