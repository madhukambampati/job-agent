const releaseBranch = 'careerkit/migration';
// Public URL confirmed on the job-agent Worker. Never derive the extension's
// trust boundary from a preview hostname or from a page being visited.
export const workerOrigin = 'https://job-agent.madhukambampatiqat.workers.dev';

export function checkReleaseBranch(env) {
  if ((env.CF_PAGES && env.CF_PAGES_BRANCH !== releaseBranch) ||
      (env.WORKERS_CI && env.WORKERS_CI_BRANCH !== releaseBranch)) {
    throw new Error('Set the Cloudflare production branch to careerkit/migration and disable preview builds.');
  }
}

export function buildOrigins(env) {
  const configured = env.CAREERKIT_ORIGIN ? new URL(env.CAREERKIT_ORIGIN) : null;
  if (configured && (configured.protocol !== 'https:' || configured.username || configured.password || configured.port || configured.pathname !== '/' || configured.search || configured.hash)) {
    throw new Error('CAREERKIT_ORIGIN must be a public HTTPS origin without credentials or a path.');
  }
  // Only a local QA bundle may pair with the loopback preview by default.
  const release = env.WORKERS_CI === '1' && env.WORKERS_CI_BRANCH === releaseBranch && !env.CF_PAGES;
  const origin = configured?.origin ?? (release ? workerOrigin : '');
  const hosted = env.CF_PAGES || env.WORKERS_CI;
  return { origin, siteOrigin:origin || (hosted ? '' : 'http://127.0.0.1:4173') };
}

export const { origin, siteOrigin } = buildOrigins(process.env);
