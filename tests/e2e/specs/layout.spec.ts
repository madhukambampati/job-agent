import { careerKitLive, techVisualLive } from "../../../apps/web/src/lib/products";
import { enabled } from "../../../packages/core/src/release";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";

// TK-002 / TK-003: no page may scroll sideways on a 320 px wide screen (WCAG 1.4.10 reflow).
const dir = fileURLToPath(new URL("../../../apps/web/src/routes/", import.meta.url));
const ROUTES = [
  ...readdirSync(dir).filter((f) => f.endsWith(".tsx") && enabled(f.slice(0,-4)) && !f.startsWith("__") && !f.includes("$")).map((f) => (f === "index.tsx" ? "/" : `/${f.replace(/\.tsx$/, "").replace(/\.index$/, "")}`)),
  "/techvisual/web-request", "/learn/how-the-web-works", "/learn/how-the-web-works/urls-and-dns",
].filter(r => (careerKitLive || r !== "/careers") && (techVisualLive || !r.startsWith("/techvisual")));

test.skip(({ isMobile }) => isMobile, "Uses its own 320 px viewport.");
test.use({ viewport: { width: 320, height: 844 } });

// Short-lived browser contexts keep the 320 px sweep bounded on low-memory devices.
const groupSize = 32;
for (let start = 0; start < ROUTES.length; start += groupSize) test(`320 px reflow, routes ${start + 1}–${Math.min(start + groupSize, ROUTES.length)}`, async ({ page }) => {
  test.setTimeout(300_000);
  const wide: string[] = [];
  for (const r of ROUTES.slice(start, start + groupSize)) {
    await page.goto(r);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.locator("main.prerender")).toHaveCount(0);
    await expect(page.locator("#main h1").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    if (w > 320) wide.push(`${r}: ${w}px`);
  }
  expect(wide).toEqual([]);
});
