// Verified Toolkit hosts only. Never construct a public URL from an arbitrary branch name.
export const pagesPreview = "https://toolkit-preview-7d5.pages.dev";
export const workerPreview = "https://claude-unified-platform-architecture-25jo08-job-agent.madhukambampatiqat.workers.dev";

export function previewOrigin(url?: string) {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return undefined;
    if (u.origin === workerPreview) return workerPreview;
    if (/^(?:[a-z0-9-]+\.)?toolkit-preview-7d5\.pages\.dev$/.test(u.hostname)) return pagesPreview;
  } catch { /* unconfigured or malformed address */ }
  return undefined;
}

export function buildPreviewOrigin(env: NodeJS.ProcessEnv, configuredUrl?: string) {
  if (env.WORKERS_CI === "1" && env.WORKERS_CI_BRANCH === "claude/unified-platform-architecture-25jo08") {
    return workerPreview;
  }
  return previewOrigin(env.CF_PAGES_URL) ?? previewOrigin(configuredUrl);
}
