import { pagesPreview, previewOrigin } from "../../apps/web/build/preview";

const production = "https://toolkit-ondevice.pages.dev";

export function liveOrigin({ TOOLKIT_PRODUCTION_URL: prod, TOOLKIT_PREVIEW_URL: preview }: NodeJS.ProcessEnv) {
  if (prod && preview) throw new Error("Choose one Toolkit origin per live run.");
  const target = new URL(prod || preview || pagesPreview);
  const allowed = prod ? target.origin === production : previewOrigin(target.origin);
  if (!allowed || target.username || target.password || target.pathname !== "/" || target.search || target.hash) {
    throw new Error("Use an approved Toolkit origin without credentials, path, query or fragment.");
  }
  return target.origin;
}

// Deployment aliases serve a sitemap for the stable preview and have no canonical tags.
// Local builds use their build configuration, even when the test server is on localhost.
export function hostedOrigins(baseURL?: string) {
  if (!baseURL) return;
  const preview = previewOrigin(baseURL);
  if (preview) return { preview, siteUrl: undefined };
  if (new URL(baseURL).origin === production) return { preview: undefined, siteUrl: production };
}

export async function indexingOrigins(baseURL?: string) {
  const hosted = hostedOrigins(baseURL);
  if (hosted) return hosted;
  // A hosted QA checkout needs neither Vite nor the local build's environment.
  const { buildOrigins } = await import("../../apps/web/build/pages");
  return buildOrigins(process.env.VITE_SITE_URL);
}

export function sitemapPaths(xml: string, origin?: string) {
  if (!xml.includes("<urlset")) throw new Error("Missing sitemap urlset.");
  return Array.from(xml.matchAll(/<loc>([^<]*)<\/loc>/g), ([, value]) => {
    const url = new URL(value!);
    // Only relative, single-leading-slash paths may be passed to page.goto on a live host.
    if (!origin || url.origin !== origin || value !== origin + url.pathname || !/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(url.pathname)) {
      throw new Error(`Unexpected sitemap URL: ${value}`);
    }
    return url.pathname;
  });
}
