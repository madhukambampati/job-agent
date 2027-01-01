/**
 * Search and install metadata generated at build time (Phase 17, D-116).
 *
 * - One HTML file per tool page (dist/<route>.html) with that page's own title, description and
 *   social tags, and a short plain-text summary inside #root that React replaces when it starts.
 *   Search engines and link previews read it without running scripts. Static hosts such as
 *   Cloudflare Pages serve /<route> from <route>.html. Known nested learning routes get
 *   real HTML files too; unmatched paths use the root 404.html.
 * - manifest.webmanifest, so browsers can install the site as an app.
 * - robots.txt and an XML sitemap. Sitemap URLs and canonical links are included only when
 *   VITE_SITE_URL sets the production origin. This project's preview gets a separate noindex map.
 */
import fs from "node:fs";
import { productFlags } from "../src/lib/products";
import { policyMetadata, reportRoutes } from "../src/lib/report-routes";
import { enabled, releaseFlags } from "../../../packages/core/src/release";
import path from "node:path";
import { runnerImport, type Plugin } from "vite";
import { buildPreviewOrigin, previewOrigin, previewDeployment } from "./preview";

export interface PageMeta {
  /** Route path, e.g. "/merge-pdf". "/" is the home page (index.html itself). */
  route: string;
  title: string;
  description: string;
}

export interface SiteOptions {
  brandName: string;
  /** Absolute site address without a trailing slash, e.g. "https://example.org". Optional. */
  siteUrl?: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Escape the brand where Vite inserts it into both title text and a quoted social tag. */
export function brandHomeHtml(html: string, brandName: string) {
  return html.replaceAll("%VITE_BRAND_NAME_OR_DEFAULT%", () => esc(brandName).replaceAll("%", "&#37;"));
}

/** Routes that can become a file name: one lowercase segment. */
export const prerenderable = (route: string) => /^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route);

/** Normalises VITE_SITE_URL: https only, no path, query or trailing slash. Anything else is ignored. */
export function siteUrlFrom(raw: string | undefined): string | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.pathname !== "/" || u.search || u.hash || u.username || u.password) return undefined;
    if (previewOrigin(raw)) return undefined;
    return u.origin;
  } catch {
    return undefined;
  }
}

const privatePages = new Set(["/my-data", "/settings", "/recent", "/404", "/redaction-status"]);

// A page can inherit the preview template. Only remove the tag this build owns.
const noIndexTag = '<meta name="robots" content="noindex" />';
function applyIndexing(html: string, indexable: boolean) {
  if (indexable) return html.replaceAll(noIndexTag, "");
  return html.includes(noIndexTag) ? html : html.replace("</head>", `  ${noIndexTag}\n</head>`);
}

/** Rewrites the built index.html for one page. Throws if the template lost a tag it relies on. */
export function renderPage(template: string, page: PageMeta, opts: SiteOptions): string {
  const title = `${page.title} · ${opts.brandName}`;
  const swaps: [RegExp, (...m: string[]) => string][] = [
    [/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`],
    // data-default keeps the site's own description for the app to restore when you leave this page.
    [/<meta name="description" content="([^"]*)" \/>/, (_m, site) => `<meta name="description" content="${esc(page.description)}" data-default="${site}" />`],
    [/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${esc(title)}" />`],
    [/<meta property="og:description" content="[^"]*" \/>/, () => `<meta property="og:description" content="${esc(page.description)}" />`],
    [/<div id="root"><\/div>/, () => {
      const summary = `<main class="prerender"><h1>${esc(page.title)}</h1><p>${esc(page.description)}</p><p><a href="/tools">All tools</a></p></main>`;
      // Keep the 404 readable across React's first, empty render. main.tsx
      // removes this sibling once the router has rendered the interactive page.
      return page.route === "/404" ? `${summary}<div id="root"></div>` : `<div id="root">${summary}</div>`;
    }],
  ];
  let out = template;
  for (const [re, to] of swaps) {
    if (!re.test(out)) throw new Error(`index.html is missing ${re.source}`);
    out = out.replace(re, (...m) => to(...(m as string[])));
  }
  if (!opts.siteUrl || privatePages.has(page.route)) {
    return applyIndexing(out.replace(/\s*<link rel="canonical"[^>]*>/g, "").replace(/\s*<meta property="og:url"[^>]*>/g, ""), false);
  }
  const url = opts.siteUrl + page.route;
  out = out.replace(/\s*<link rel="canonical" href="[^"]*" \/>/, "").replace(/\s*<meta property="og:url"[^>]*>/g, "");
  out = out.replace("</head>", () => `  <link rel="canonical" href="${esc(url)}" />\n    <meta property="og:url" content="${esc(url)}" />\n  </head>`);
  return applyIndexing(out, true);
}

export function robotsTxt(opts: SiteOptions): string {
  return `User-agent: *\nAllow: /\n${opts.siteUrl ? `\nSitemap: ${opts.siteUrl}/sitemap.xml\n` : ""}`;
}

export function sitemapXml(routes: string[], siteUrl?: string): string {
  const urls = siteUrl ? [...new Set(routes)].filter(r => !privatePages.has(r)).map((r) => `  <url><loc>${esc(siteUrl + r)}</loc></url>`).join("\n") : "  <!-- No production address configured; no URLs published. -->";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Actual files for each known nested route and its slash alias. Never proxy to index.html:
 * Cloudflare canonicalises that target to /, losing the requested learning route. */
export function dynamicRouteFiles(route: string): string[] {
  if (!/^\/(?:learn|techvisual)\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(route)) throw new Error(`Invalid static app route: ${route}`);
  return [`${route.slice(1)}.html`, `${route.slice(1)}/index.html`];
}

/** Keep Vite's entry and preload links together so the worker and budget
 * checks can still discover them. The browser starts them after native load. */
export function deferAppAssets(html: string): string {
  const hints: string[] = [];
  const stripped = html.replace(/<link rel="(?:preload|modulepreload)"[^>]*>/g, tag => {
    hints.push(tag);
    return "";
  });
  const entry = /<script type="module" (?:crossorigin )?src="[^"]+"><\/script>/g;
  if (stripped.match(entry)?.length !== 1) throw new Error("Expected one application entry");
  return stripped.replace(entry, script =>
    ['<template id="app-assets">', script, ...hints, '</template>', '<script defer src="/app-start.js"></script>'].join("\n    "));
}

export function notFoundHtml(template: string, brandName: string): string {
  const clean = template.replace(/\s*<link rel="canonical"[^>]*>/g, "").replace(/\s*<meta property="og:url"[^>]*>/g, "");
  // The static fallback must finish loading independently of the app. In
  // WebKit a rapid series of 404s could leave a rendered document interactive
  // indefinitely, without a native load event. Keep the stylesheet and link.
  const fallback = clean
    .replace(/\s*<link rel="(?:preload|modulepreload)"[^>]*>/g, "")
    .replace(/<script type="module" (?:crossorigin )?src="([^"]+)"><\/script>/,
      '<script defer src="/404-start.js" data-entry="$1"></script>');
  if (fallback === clean || !fallback.includes('src="/404-start.js"')) throw new Error("Missing 404 app entry");
  return renderPage(fallback, { route: "/404", title: "Page not found", description: "This address does not match a page. Browse all tools to find what you need." }, { brandName });
}

export function webManifest(opts: SiteOptions & { description: string }): string {
  return JSON.stringify(
    {
      name: opts.brandName,
      short_name: opts.brandName.length <= 12 ? opts.brandName : opts.brandName.slice(0, 12).trim(),
      description: opts.description,
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#F7FAFC",
      theme_color: "#0F2040",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/app-icon.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    2,
  ) + "\n";
}

/** Pages that are not in the tool registry, in English (the default language). */
export const staticPages = (brandName: string): PageMeta[] => [
  ...Object.entries(policyMetadata(brandName)).map(([topic, [title, description]]) => ({
    route: "/" + topic, title, description,
  })),
  { route: "/tools", title: "All tools", description: "Every tool works in your browser. Filter by group or search." },
  { route: "/recent", title: "Recently used tools", description: "Return to tools you opened on this device. Recent tools stay in this tab unless you choose to remember them." },
  { route: "/help", title: "Help & Guides", description: "Short answers about how this site works and how to get the best results." },
  { route: "/settings", title: "Settings and your data", description: "Everything here stays in this browser. This site has no server that stores your data, and no account." },
  { route: "/sponsors", title: "Sponsorship information", description: "How the site could be sponsored while staying free, private and fair. There are no sponsors yet." },
  { route: "/my-data", title: "My data on this device", description: "See and clear what this site keeps in your browser: favourites, recent tools and saved preferences." },
];

export const SITE_DESCRIPTION = "Free tools that run in your browser. No account, no uploads.";

// A preview edge can still return an older document after it disappears from dist.
// Match the former HTML files and all lab paths before the static host reads its cache.
export function pendingProductRedirects({ careerKitLive, techVisualLive }: ReturnType<typeof productFlags>): string[] {
  const paths = [
    ...(careerKitLive ? [] : ["/careers", "/careers/", "/careers.html"]),
    ...(techVisualLive ? [] : ["/techvisual", "/techvisual/", "/techvisual.html", "/techvisual/*"]),
  ];
  return paths.map(route => route + " /unavailable 302");
}

export function buildOrigins(rawSiteUrl?: string) {
  const preview = buildPreviewOrigin(process.env, rawSiteUrl);
  return { preview, siteUrl: preview ? undefined : siteUrlFrom(rawSiteUrl) };
}

export function sitePages(brandName: string, rawSiteUrl: string | undefined): Plugin {
  const { preview, siteUrl } = buildOrigins(rawSiteUrl);
  const opts: SiteOptions = { brandName, siteUrl };
  let root = process.cwd(), outDir = "dist", base = "/";
  return {
    name: "platform-site-pages",
    apply: "build",
    config() {
      // The status belongs to the build, even when navigating from a private noindex page.
      return { define: { "import.meta.env.TOOLKIT_PUBLIC_SITE": Boolean(opts.siteUrl) } };
    },
    configResolved(c) {
      root = c.root;
      base = c.base;
      outDir = path.resolve(c.root, c.build.outDir);
    },
    transformIndexHtml(html) {
      const tags = `    <link rel="manifest" href="/manifest.webmanifest" />\n    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />\n    <meta name="theme-color" content="#0F2040" />\n`;
      let out = html.replace("</head>", `${tags}  </head>`);
      if (siteUrl) out = out.replace("</head>", () => `  <link rel="canonical" href="${esc(siteUrl)}/" />\n    <meta property="og:url" content="${esc(siteUrl)}/" />\n    <meta property="og:image" content="${esc(siteUrl)}/images/share.png" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />\n    <meta property="og:image:alt" content="${esc(`${brandName}: free tools that run in your browser`)}" />\n  </head>`);
      return applyIndexing(out, Boolean(opts.siteUrl));
    },
    generateBundle() {
      const deployment = previewDeployment(process.env);
      if (deployment) this.emitFile({ type: "asset", fileName: "preview-build.json", source: JSON.stringify(deployment) });
      this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: webManifest({ ...opts, description: SITE_DESCRIPTION }) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(opts) });
    },
    async writeBundle(_, bundle) {
      const { module } = await runnerImport<{ registry: { route: string; name: string; description: string; status: string }[] }>(path.join(root, "src/lib/registry.ts"), { configFile: false, root });
      const tools: PageMeta[] = module.registry.filter((t) => t.status === "available").map((t) => ({ route: t.route, title: t.name, description: t.description }));
      const pages = [...tools, ...staticPages(brandName)];
      const built = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
      const template = deferAppAssets(built);
      fs.writeFileSync(path.join(outDir, "index.html"), template);
      // Overlap these commonly opened pages with entry startup on direct visits.
      // Keep the hints inert until native load (WebKit), scoped to the requested
      // route, and exclude dynamic imports such as file-processing engines.
      const directPages = new Set(["/settings", "/unit-converter", "/case-converter"]);
      const pageTemplate = (route: string) => {
        if (!directPages.has(route)) return template;
        const chunk = Object.values(bundle).find(c => c.type === "chunk" && c.isDynamicEntry && c.name === route.slice(1));
        if (chunk?.type !== "chunk") throw new Error(`Missing route chunk for ${route}`);
        const links = [chunk.fileName, ...chunk.imports]
          .filter(file => file.endsWith(".js") && !template.includes(`="${base}${file}"`))
          .map(file => `<link rel="modulepreload" crossorigin href="${esc(base + file)}">`)
          .join("\n    ");
        return template.replace("</template>", () => links + "\n    </template>");
      };
      const seen = new Set<string>();
      for (const p of pages) {
        if (!prerenderable(p.route)) throw new Error(`Route ${p.route} cannot be prerendered`);
        if (seen.has(p.route)) throw new Error(`Route ${p.route} is listed twice`);
        seen.add(p.route);
        const file = path.join(outDir, `${p.route.slice(1)}.html`);
        if (fs.existsSync(file) || fs.existsSync(path.join(outDir, p.route.slice(1)))) throw new Error(`Route ${p.route} collides with a built file`);
        fs.writeFileSync(file, renderPage(pageTemplate(p.route), p, opts));
      }
      fs.writeFileSync(path.join(outDir, "404.html"), notFoundHtml(built, brandName));
      const { module: extra } = await runnerImport<{ STATIC_APP_PAGES: PageMeta[] }>(path.join(root, "src/lib/static-routes.ts"), { configFile: false, root });
      const publicRoutes = ["/", ...pages.map(p => p.route), ...extra.STATIC_APP_PAGES.map(p => p.route)];
      fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemapXml(publicRoutes, preview ?? opts.siteUrl));
      for (const page of extra.STATIC_APP_PAGES) {
        const html = renderPage(template, page, opts);
        for (const relative of dynamicRouteFiles(page.route)) {
          const file = path.join(outDir, relative);
          if (fs.existsSync(file)) throw new Error(`Route ${page.route} collides with a built file`);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, html);
        }
      }
      if (!enabled("redact-pdf")) {
        const status = { route: "/redaction-status", title: "PDF redaction is temporarily unavailable", description: "Removal of hidden document content is under review. Keep sensitive originals private." };
        fs.writeFileSync(path.join(outDir, "redaction-status.html"), renderPage(template, status, opts));
      }
      // Explicit retirement rules take precedence over stale HTML at the edge.
      // The target is intentionally unregistered so Pages returns the real 404 document.
      const retired = ["image-watermark-remover", "pdf-watermark-remover", "video-watermark-remover", "card-number-checker", "aadhaar-validator", "pan-validator", "sin-validator", "totp-generator"];
      const closed = [...retired, ...Object.keys(releaseFlags).filter(id => !enabled(id))];
      const variants = ["", ".html", "/"];
      const aliases = reportRoutes.flatMap(([source, target]) => variants.map(suffix => source + suffix + " " + target + " 302"));
      const deny = closed.filter(id => !reportRoutes.some(([route]) => route === "/" + id))
        .flatMap(id => variants.map(suffix => "/" + id + suffix + " /unavailable 302"));
      fs.writeFileSync(path.join(outDir, "_redirects"), ["/sandbox/runner.html /sandbox/runner/ 301", ...aliases, ...deny, ...pendingProductRedirects(productFlags(process.env)), ""].join("\n"));
    },
  };
}
