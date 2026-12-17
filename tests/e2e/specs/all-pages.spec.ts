import fs from "node:fs";
import path from "node:path";
import { releaseFlags } from "../../../packages/core/src/release";
import { hostedOrigins, sitemapPaths } from "../site-target";
import { expect, seriousViolations, test } from "./fixtures";

function localRoutes() {
  const dist = path.resolve(import.meta.dirname, "../../../apps/web/dist");
  return ["/", ...fs.readdirSync(dist).filter((f) => f.endsWith(".html") && f !== "index.html").map((f) => `/${f.slice(0, -5)}`).sort()];
}

// Phase 17: every page the build writes (one per tool, D-116) starts, replaces its summary with the
// app, and has no serious axe violations. The fixture also fails on console errors and any
// cross-origin request. Desktop only: about 3–4 minutes for 300+ pages.
test("every built page starts and passes axe", async ({ page, isMobile, baseURL }) => {
  test.skip(isMobile, "Run once; layout at small sizes is covered by layout.spec.ts.");
  test.setTimeout(30 * 60_000);
  const hosted = hostedOrigins(baseURL);
  let routes: string[];
  if (hosted) {
    // A local dist can be absent or from another release. Use the live inventory, including nested lessons.
    const sitemap = await page.request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    routes = sitemapPaths(await sitemap.text(), hosted.preview ?? hosted.siteUrl);
    routes.push("/404", "/my-data", "/settings", "/recent");
    if (!releaseFlags["redact-pdf"]) routes.push("/redaction-status");
    expect(new Set(routes).size).toBe(routes.length);
  } else {
    routes = localRoutes();
  }
  expect(routes.length).toBeGreaterThan(300);
  const problems: string[] = [];
  for (const route of routes) {
    const response = await page.goto(route);
    if (hosted) {
      expect(response?.status(), route).toBe(200);
      expect(new URL(page.url()).pathname.replace(/\/$/, "") || "/", route).toBe(route);
    }
    await expect(page.locator("main.prerender"), route).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 }).first(), route).toBeVisible();
    for (const v of await seriousViolations(page)) problems.push(`${route} ${v}`);
  }
  expect(problems).toEqual([]);
});
