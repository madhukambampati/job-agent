import fs from "node:fs";
import path from "node:path";
import { expect, seriousViolations, test } from "./fixtures";

// Phase 17: every page the build writes (one per tool, D-116) starts, replaces its summary with the
// app, and has no serious axe violations. The fixture also fails on console errors and any
// cross-origin request. Desktop only: about 3–4 minutes for 300+ pages.
const dist = path.resolve(import.meta.dirname, "../../../apps/web/dist");
const routes = ["/", ...fs.readdirSync(dist).filter((f) => f.endsWith(".html") && f !== "index.html").map((f) => `/${f.slice(0, -5)}`).sort()];

test("every built page starts and passes axe", async ({ page, isMobile }) => {
  test.skip(isMobile, "Run once; layout at small sizes is covered by layout.spec.ts.");
  test.setTimeout(30 * 60_000);
  expect(routes.length).toBeGreaterThan(300);
  const problems: string[] = [];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("main.prerender"), route).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 }).first(), route).toBeVisible();
    for (const v of await seriousViolations(page)) problems.push(`${route} ${v}`);
  }
  expect(problems).toEqual([]);
});
