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

test("long words stay within the frequency list without losing text", async ({ page }) => {
  await page.goto("/word-counter");
  for (const [width, repeats] of [[320, 4], [390, 4], [1280, 125]]) {
    await page.setViewportSize({ width, height: 844 });
    const word = "e9d9c671701bfa18".repeat(repeats);
    await page.locator("main textarea").fill(word);
    const list = page.getByRole("region", { name: "Most used words" });
    await expect(list.locator("p")).toHaveText(word + " (1)");
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

for (const locale of ["en", "te", "es", "hi", "ar"]) {
  test(`larger text keeps the header and bottom navigation in reach in ${locale}`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem("ui.locale", lang), locale);
    for (const path of ["/", "/settings", "/invoice-generator", "/word-counter", "/merge-pdf"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("#main h1").first()).toBeVisible();
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const size of [150, 200]) {
          await page.evaluate(scale => { document.documentElement.style.fontSize = scale + "%"; }, size);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const controls = page.locator(".mast-controls :is(button,a,select):visible, .toolkit-dock :is(button,a):visible");
          const label = `${path} at ${width}px, ${size}%`;
          expect(await controls.count(), label).toBe(8);
          expect(await controls.evaluateAll(nodes => nodes.every(el => {
            const r = el.getBoundingClientRect();
            return r.left >= -0.5 && r.right <= document.documentElement.clientWidth + 0.5 && r.width > 0;
          })), label).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBe(width);
        }
      }
    }
  });
}
