import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { enabled } from "../../../packages/core/src/release";
import { reportDestination } from "../src/lib/report-routes";
import { brandHomeHtml, deferAppAssets, dynamicRouteFiles, notFoundHtml, pendingProductRedirects, prerenderable, renderPage, robotsTxt, siteUrlFrom, sitemapXml, buildOrigins, staticPages, webManifest } from "./pages";
import { buildPreviewOrigin, previewOrigin, previewDeployment } from "./preview";

const source = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
const template = brandHomeHtml(source, "Toolkit");
const page = { route: "/merge-pdf", title: "Merge PDF", description: 'Join PDFs "in order" <fast> & free, $1 $& kept.' };

it("has an indexable-route allowlist and a real noindex not-found document", () => {
  expect(dynamicRouteFiles("/learn/example")).toEqual(["learn/example.html", "learn/example/index.html"]);
  expect(dynamicRouteFiles("/learn/example/lesson")).toContain("learn/example/lesson/index.html");
  expect(dynamicRouteFiles("/techvisual/example")).toContain("techvisual/example.html");
  expect(() => dynamicRouteFiles("/learn/:course")).toThrow();
  expect(() => dynamicRouteFiles("/learn/../index")).toThrow();
  const html = notFoundHtml(template.replace("</head>", '<link rel="canonical" href="https://example.org/" /></head>'), "Toolkit");
  expect(html).toContain("Page not found · Toolkit");
  expect(html).toContain('<script defer src="/404-start.js" data-entry="/src/main.tsx"></script>');
  expect(html).not.toContain('rel="preload"');
  expect(html).toContain('<main class="prerender"><h1>Page not found</h1>');
  expect(html).toContain('</main><div id="root"></div>');
  expect(html).toContain('name="robots" content="noindex"');
  expect(html).not.toContain('rel="canonical"');
});

it("defers the app and speculative links together, preserving the static summary and offline asset paths", () => {
  const built = template.replace('<script type="module" src="/src/main.tsx"></script>',
    '<script type="module" crossorigin src="/assets/index-test.js"></script><link rel="modulepreload" crossorigin href="/assets/runtime.js">');
  const html = renderPage(deferAppAssets(built), page, { brandName: "Toolkit" });
  const assets = html.match(/<template id="app-assets">([\s\S]+?)<\/template>/)?.[1];
  expect(assets).toContain('src="/assets/index-test.js"');
  expect(assets).toContain('href="/assets/runtime.js"');
  expect(assets).toContain('as="font"');
  const initial = html.replace(/<template[\s\S]+?<\/template>/, "");
  expect(initial).not.toMatch(/rel="(?:preload|modulepreload)"|type="module"/);
  expect(initial).toContain('<script defer src="/app-start.js"></script>');
  expect(initial).toContain("<h1>Merge PDF</h1>");
  expect(() => deferAppAssets(initial)).toThrow("Expected one application entry");
});

it("keeps the dedicated 404 startup independent of the normal entry", () => {
  const built = template.replace('<script type="module" src="/src/main.tsx"></script>',
    '<script type="module" crossorigin src="/assets/index-test.js"></script><link rel="modulepreload" crossorigin href="/assets/runtime.js">');
  const fallback = notFoundHtml(built, "Toolkit");
  expect(fallback).toContain('data-entry="/assets/index-test.js"');
  expect(fallback).not.toContain('rel="modulepreload"');
  expect(fallback).not.toContain('type="module"');
  expect(renderPage(built, page, { brandName: "Toolkit" })).toContain('<script type="module" crossorigin src="/assets/index-test.js">');
  expect(() => notFoundHtml(built.replace('type="module"', 'type="other"'), "Toolkit")).toThrow("Missing 404 app entry");
});

it("retires old product documents on the edge only while their product is pending", () => {
  const careers = ["/careers", "/careers/", "/careers.html"].map(route => route + " /unavailable 302");
  const labs = ["/techvisual", "/techvisual/", "/techvisual.html", "/techvisual/*"].map(route => route + " /unavailable 302");
  expect(pendingProductRedirects({ careerKitLive: false, techVisualLive: false })).toEqual([...careers, ...labs]);
  expect(pendingProductRedirects({ careerKitLive: true, techVisualLive: false })).toEqual(labs);
  expect(pendingProductRedirects({ careerKitLive: false, techVisualLive: true })).toEqual(careers);
  expect(pendingProductRedirects({ careerKitLive: true, techVisualLive: true })).toEqual([]);
});

it("renders the configured brand literally in home and policy metadata", () => {
  const brandName = 'A $& "B" <Studio>';
  const escaped = "A $&amp; &quot;B&quot; &lt;Studio&gt;";
  const home = brandHomeHtml(source, brandName);
  expect(home).toContain(`<title>${escaped}: free tools`);
  expect(home).toContain(`<meta property="og:title" content="${escaped}"`);
  expect(home).not.toContain("%VITE_BRAND_NAME_OR_DEFAULT%");
  for (const route of ["/privacy", "/terms", "/acceptable-use", "/copyright", "/contact", "/cookies"]) {
    const policy = staticPages(brandName).find(p => p.route === route)!;
    expect(policy.description).toContain(brandName);
    const html = renderPage(home, policy, { brandName });
    expect(html).toContain(escaped);
    expect(html).not.toContain("<Studio>");
    expect(html).not.toContain("Toolkit");
  }
});

it("only hides the policy preview badge on a configured production build", () => {
  const publicBuild = (url?: string) => Boolean(buildOrigins(url).siteUrl);
  try {
    vi.stubEnv("CF_PAGES_URL", undefined);
    vi.stubEnv("WORKERS_CI", undefined);
    expect(publicBuild()).toBe(false);
    expect(publicBuild("http://example.org")).toBe(false);
    expect(publicBuild("https://toolkit-preview-7d5.pages.dev")).toBe(false);
    expect(publicBuild("https://example.org")).toBe(true);
    vi.stubEnv("CF_PAGES_URL", "https://abc.toolkit-preview-7d5.pages.dev");
    expect(publicBuild("https://example.org")).toBe(false);
    vi.stubEnv("CF_PAGES_URL", undefined);
    vi.stubEnv("WORKERS_CI", "1");
    vi.stubEnv("WORKERS_CI_BRANCH", "claude/unified-platform-architecture-25jo08");
    expect(publicBuild("https://example.org")).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("per-page HTML", () => {
  it("sets the title, description and social tags, escaped", () => {
    const html = renderPage(template, page, { brandName: "Toolkit" });
    expect(html).toContain("<title>Merge PDF · Toolkit</title>");
    expect(html).toContain('<meta name="description" content="Join PDFs &quot;in order&quot; &lt;fast&gt; &amp; free, $1 $&amp; kept." data-default="Free PDF, image');
    expect(html).toContain('<meta property="og:title" content="Merge PDF · Toolkit" />');
    expect(html).toContain('<main class="prerender"><h1>Merge PDF</h1>');
    expect(html).not.toContain("<fast>");
    expect(html).not.toContain("canonical");
  });

  it("adds one canonical link only when the site address is known", () => {
    const withHome = template.replace("</head>", '  <link rel="canonical" href="https://example.org/" />\n  </head>');
    const html = renderPage(withHome, page, { brandName: "Toolkit", siteUrl: "https://example.org" });
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="canonical" href="https://example.org/merge-pdf" />');
  });

  it("fails loudly if index.html changes shape", () => {
    expect(() => renderPage("<html></html>", page, { brandName: "Toolkit" })).toThrow(/missing/);
  });

  it("clears the preview robots tag only for public production pages", () => {
    const preview = template.replace("</head>", '<meta name="robots" content="noindex" /></head>');
    const production = { brandName: "Toolkit", siteUrl: "https://example.org" };
    expect(renderPage(preview, page, production)).not.toContain("noindex");
    expect(renderPage(preview, page, { brandName: "Toolkit" }).match(/name="robots"/g)).toHaveLength(1);
    for (const route of ["/settings", "/recent", "/my-data", "/404", "/redaction-status"]) {
      const html = renderPage(preview, { ...page, route }, production);
      expect(html.match(/name="robots" content="noindex"/g), route).toHaveLength(1);
      expect(html, route).not.toContain('rel="canonical"');
    }
  });
});

describe("site address", () => {
  it("accepts only a bare https origin", () => {
    expect(siteUrlFrom("https://example.org/")).toBe("https://example.org");
    expect(siteUrlFrom(" https://example.org ")).toBe("https://example.org");
    expect(siteUrlFrom("http://example.org")).toBeUndefined();
    expect(siteUrlFrom("https://example.org/app")).toBeUndefined();
    expect(siteUrlFrom("not a url")).toBeUndefined();
    expect(siteUrlFrom(undefined)).toBeUndefined();
  });
});

describe("robots, sitemap and manifest", () => {
  it("lists the sitemap only when there is an address for it", () => {
    expect(robotsTxt({ brandName: "T" })).toBe("User-agent: *\nAllow: /\n");
    expect(robotsTxt({ brandName: "T", siteUrl: "https://example.org" })).toContain("Sitemap: https://example.org/sitemap.xml");
  });

  it("writes absolute URLs in the sitemap", () => {
    const xml = sitemapXml(["/", "/merge-pdf"], "https://example.org");
    expect(xml).toContain("<loc>https://example.org/</loc>");
    expect(xml).toContain("<loc>https://example.org/merge-pdf</loc>");
  });
  it("serves an empty XML sitemap until the owner configures a production address", () => {
    const xml = sitemapXml(["/", "/merge-pdf"]);
    expect(xml).toContain('<?xml version="1.0"');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain("<loc>");
    expect(xml).not.toContain("<html");
  });

  it("describes an installable app", () => {
    const m = JSON.parse(webManifest({ brandName: "A very long brand name", description: "d" }));
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    for (const i of m.icons) expect(fs.existsSync(path.resolve(__dirname, "../public", i.src.slice(1)))).toBe(true);
  });

  it("only prerenders single-segment routes", () => {
    expect(prerenderable("/merge-pdf")).toBe(true);
    expect(prerenderable("/")).toBe(false);
    expect(prerenderable("/learn/x")).toBe(false);
    expect(prerenderable("/../x")).toBe(false);
    for (const p of staticPages("Toolkit")) expect(prerenderable(p.route)).toBe(true);
  });
});

it("excludes preview hosts and private workspace pages but includes public lessons once", () => {
  expect(siteUrlFrom("https://toolkit-preview-7d5.pages.dev")).toBeUndefined();
  expect(siteUrlFrom("https://preview.toolkit-preview-7d5.pages.dev")).toBeUndefined();
  expect(siteUrlFrom("https://test:example@example.org")).toBeUndefined();
  const opts = { brandName: "Toolkit", siteUrl: "https://example.org" };
  expect(renderPage(template, page, { brandName: "Toolkit" })).toContain('name="robots" content="noindex"');
  expect(renderPage(template, page, opts)).not.toContain("noindex");
  const hidden = renderPage(template, { ...page, route: "/settings" }, opts);
  expect(hidden).toContain("noindex");
  expect(hidden).not.toContain("canonical");
  const xml = sitemapXml(["/recent", "/settings", "/my-data", "/learn/a/b", "/learn/a/b"], opts.siteUrl);
  expect(xml.match(/<loc>/g)).toHaveLength(1);
  expect(xml).toContain("https://example.org/learn/a/b");
});

it("maps only verified Toolkit preview hosts to the stable noindex preview", () => {
  const host = "https://toolkit-preview-7d5.pages.dev";
  expect(previewOrigin("https://abcd1234.toolkit-preview-7d5.pages.dev")).toBe(host);
  expect(previewOrigin(host)).toBe(host);
  for (const bad of [undefined, "bad", host + ".example.org", "https://unrelated.pages.dev", "http://toolkit-preview-7d5.pages.dev"]) expect(previewOrigin(bad)).toBeUndefined();
  const xml = sitemapXml(["/", "/sign-pdf", "/settings", "/redaction-status", "/recent", "/my-data"], host);
  expect(xml.match(/<loc>/g)).toHaveLength(2);
  expect(xml).toContain(host + "/sign-pdf");
  expect(xml).not.toContain("redaction");
});

it("uses the verified Worker preview for its own sitemap without setting a production origin", () => {
  const env = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "claude/unified-platform-architecture-25jo08" };
  const host = "https://claude-unified-platform-architecture-25jo08-job-agent.madhukambampatiqat.workers.dev";
  expect(buildPreviewOrigin(env)).toBe(host);
  expect(previewOrigin(host)).toBe(host);
  expect(siteUrlFrom(host)).toBeUndefined();
  expect(sitemapXml(["/", "/merge-pdf", "/settings"], buildPreviewOrigin(env))).toContain(`<loc>${host}/merge-pdf</loc>`);
  expect(buildPreviewOrigin({ ...env, WORKERS_CI_BRANCH: "careerkit/migration" })).toBeUndefined();
  expect(buildPreviewOrigin({ WORKERS_CI_BRANCH: env.WORKERS_CI_BRANCH })).toBeUndefined();
  expect(buildPreviewOrigin({ CF_PAGES_URL: "https://abc.toolkit-preview-7d5.pages.dev" })).toBe("https://toolkit-preview-7d5.pages.dev");
  for (const bad of [host + ".example.org", host + ":1234", "https://job-agent.madhukambampatiqat.workers.dev"]) {
    expect(previewOrigin(bad)).toBeUndefined();
  }
});

it("keeps generated Workers preview versions out of production metadata", () => {
  const version = "https://e77f62a9-job-agent.madhukambampatiqat.workers.dev";
  expect(previewOrigin(version)).toBe("https://claude-unified-platform-architecture-25jo08-job-agent.madhukambampatiqat.workers.dev");
  expect(siteUrlFrom(version)).toBeUndefined();
  expect(previewOrigin(version + ".example.org")).toBeUndefined();
});

it("resolves reporting links and routes old redaction bookmarks in one direction", () => {
  for (const suffix of ["", "/", ".html"]) {
    expect(reportDestination("/dmca"+suffix)).toBe("/copyright");
    expect(reportDestination("/abuse"+suffix)).toBe("/contact");
    expect(reportDestination("/redact-pdf"+suffix)).toBe(enabled("redact-pdf") ? undefined : "/redaction-status");
    expect(reportDestination("/redaction-status"+suffix)).toBe(enabled("redact-pdf") ? "/redact-pdf" : undefined);
    expect(reportDestination("/card-number-checker"+suffix)).toBeUndefined();
  }
});

it("identifies the exact preview build without advertising a deployment subdomain", () => {
  const sha = "ab".repeat(20);
  const pages = { CF_PAGES_URL: "https://abcd1234.toolkit-preview-7d5.pages.dev", CF_PAGES_COMMIT_SHA: sha };
  const workers = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "claude/unified-platform-architecture-25jo08", WORKERS_CI_COMMIT_SHA: sha };
  expect(previewDeployment(pages)).toEqual({ origin: "https://toolkit-preview-7d5.pages.dev", revision: sha.slice(0, 12) });
  expect(previewDeployment(workers)).toEqual({ origin: "https://claude-unified-platform-architecture-25jo08-job-agent.madhukambampatiqat.workers.dev", revision: sha.slice(0, 12) });
  expect(previewDeployment({ ...pages, CF_PAGES_URL: "https://unrelated.pages.dev" })).toBeUndefined();
  expect(previewDeployment({ ...pages, CF_PAGES_COMMIT_SHA: "untrusted" })).toBeUndefined();
  expect(previewDeployment({ ...workers, WORKERS_CI_BRANCH: "main" })).toBeUndefined();
  expect(previewDeployment({})).toBeUndefined();
});

it("gives each page one address for sharing, replacing the home page's", () => {
  const home = brandHomeHtml(source, "Toolkit").replace("</head>", '<link rel="canonical" href="https://a.test/" />\n<meta property="og:url" content="https://a.test/" />\n</head>');
  const html = renderPage(home, { route: "/merge-pdf", title: "Merge PDF", description: "d" }, { brandName: "Toolkit", siteUrl: "https://a.test" });
  expect(html.match(/<meta property="og:url"[^>]*>/g)).toEqual(['<meta property="og:url" content="https://a.test/merge-pdf" />']);
  expect(html.match(/rel="canonical"/g)).toHaveLength(1);
});
