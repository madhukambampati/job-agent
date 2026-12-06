import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";

// TK-002 / TK-003: no page may scroll sideways on a 320 px wide screen (WCAG 1.4.10 reflow).
const dir = fileURLToPath(new URL("../../../apps/web/src/routes/", import.meta.url));
const ROUTES = [
  ...readdirSync(dir).filter((f) => f.endsWith(".tsx") && !f.startsWith("__") && !f.includes("$")).map((f) => (f === "index.tsx" ? "/" : `/${f.replace(/\.tsx$/, "").replace(/\.index$/, "")}`)),
  "/techvisual/web-request", "/learn/how-the-web-works", "/learn/how-the-web-works/urls-and-dns",
];

test.skip(({ isMobile }) => isMobile, "Uses its own 320 px viewport.");
test.use({ viewport: { width: 320, height: 844 } });

test("no page overflows a 320 px viewport", async ({ page }) => {
  test.setTimeout(300_000);
  const wide: string[] = [];
  for (const r of ROUTES) {
    await page.goto(r);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    if (w > 320) wide.push(`${r}: ${w}px`);
  }
  expect(wide).toEqual([]);
});
