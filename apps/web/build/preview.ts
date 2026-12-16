// Verified Toolkit hosts only. Never construct a public URL from an arbitrary branch name.
export const pagesPreview = "https://toolkit-preview-7d5.pages.dev";
export const workerPreview = "https://claude-unified-platform-architecture-25jo08-job-agent.madhukambampatiqat.workers.dev";

export function previewOrigin(url?: string) {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return undefined;
    if (u.origin === workerPreview || /^[a-f0-9]{8}-job-agent\.madhukambampatiqat\.workers\.dev$/.test(u.hostname)) return workerPreview;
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

// Cloudflare owns TLS on each deployment subdomain. Only advertise the stable
// HTTPS origins, and only after the current deployment has been verified.
export function previewDeployment(env: NodeJS.ProcessEnv) {
  const origin = buildPreviewOrigin(env);
  if (!origin) return;
  const sha = origin === pagesPreview ? env.CF_PAGES_COMMIT_SHA : env.WORKERS_CI_COMMIT_SHA;
  if (!sha || !/^[0-9a-f]{40}$/i.test(sha)) return;
  return { origin, revision: sha.toLowerCase().slice(0, 12) };
}
