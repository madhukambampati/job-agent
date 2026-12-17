import { pagesPreview, workerPreview } from "../../../apps/web/build/preview";
import { STATIC_APP_PAGES } from "../../../apps/web/src/lib/static-routes";
import { hostedOrigins, indexingOrigins, liveOrigin, sitemapPaths } from "../site-target";
import { expect, expectAccessible, test } from "./fixtures";

test.describe("site", () => {
  test("unknown addresses show a not-found page inside the site", async ({ page, baseURL, guard }) => {
    guard.expectedNotFound.add(new URL("/no-such-page", baseURL).href);
    const response = await page.goto("/no-such-page");
    if (new URL(baseURL!).protocol === "https:") expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page).toHaveTitle(/^Page not found · /);
    await expect(page.getByRole("banner")).toBeVisible();
    await page.getByRole("link", { name: "Go to all tools" }).click();
    await expect(page).toHaveURL(/\/tools$/);
    await expect(page.getByRole("heading", { level: 1, name: "All tools" })).toBeVisible();
  });

  test("not-found page is accessible", async ({ page, baseURL, guard }) => {
    guard.expectedNotFound.add(new URL("/no-such-page", baseURL).href);
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });

  test("the home page links to AppDoctor in a new tab", async ({ page }) => {
    await page.goto("/");
    const link = page.getByRole("link", { name: /AppDoctor/ });
    await expect(link).toHaveAttribute("href", "https://appdoctor.pages.dev");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});

test("live indexing expectations distinguish production, preview aliases and local builds", () => {
  const production = "https://toolkit-ondevice.pages.dev";
  expect(liveOrigin({})).toBe(pagesPreview);
  expect(hostedOrigins(liveOrigin({ TOOLKIT_PRODUCTION_URL: production }))).toEqual({ siteUrl: production, preview: undefined });
  expect(hostedOrigins("http://localhost:4317")).toBeUndefined();
  for (const [alias, stable] of [
    ["https://abc12345.toolkit-preview-7d5.pages.dev", pagesPreview],
    ["https://abc12345-job-agent.madhukambampatiqat.workers.dev", workerPreview],
  ] as const) {
    expect(hostedOrigins(liveOrigin({ TOOLKIT_PREVIEW_URL: alias }))).toEqual({ preview: stable, siteUrl: undefined });
  }
  expect(() => liveOrigin({ TOOLKIT_PREVIEW_URL: production })).toThrow();
  expect(() => liveOrigin({ TOOLKIT_PRODUCTION_URL: production + ".example.org" })).toThrow();
  expect(() => liveOrigin({ TOOLKIT_PRODUCTION_URL: production, TOOLKIT_PREVIEW_URL: pagesPreview })).toThrow();
  for (const target of [pagesPreview + "/", production + "//example.org", production + "/tools?bad=yes"]) {
    expect(() => sitemapPaths(`<urlset><url><loc>${target}</loc></url></urlset>`, production)).toThrow();
  }
});

// Checks raw hosted responses before React can hide a homepage redirect or a missing file.
test("known course, lesson and lab links return their own static page with both slash forms", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const { siteUrl: origin } = await indexingOrigins(baseURL);
  for (const meta of STATIC_APP_PAGES) for (const route of [meta.route, `${meta.route}/`]) {
    const response = await page.request.get(route);
    expect(response.status(), route).toBe(200);
    expect(new URL(response.url()).pathname.replace(/\/$/, ""), route).toBe(meta.route);
    const html = await response.text();
    const escaped = meta.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    expect(html, route).toContain(`<h1>${escaped}</h1>`);
    if (origin) {
      expect(response.headers()["x-robots-tag"] ?? "", route).not.toMatch(/\b(noindex|none)\b/i);
      expect(html, route).not.toContain('name="robots" content="noindex"');
      expect(html, route).toContain(`rel="canonical" href="${origin}${meta.route}"`);
    } else {
      expect(html, route).toContain('name="robots" content="noindex"');
      expect(html, route).not.toContain('rel="canonical"');
    }
  }
});
