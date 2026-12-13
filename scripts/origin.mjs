export function checkReleaseBranch(env) {
  const branch = 'careerkit/migration';
  if ((env.CF_PAGES && env.CF_PAGES_BRANCH !== branch) ||
      (env.WORKERS_CI && env.WORKERS_CI_BRANCH !== branch)) {
    throw new Error('Set the Cloudflare production branch to careerkit/migration and disable preview builds.');
  }
}

export function buildOrigins(env) {
  const configured = env.CAREERKIT_ORIGIN ? new URL(env.CAREERKIT_ORIGIN) : null;
  if (configured && (configured.protocol !== 'https:' || configured.username || configured.password || configured.port || configured.pathname !== '/' || configured.search || configured.hash)) {
    throw new Error('CAREERKIT_ORIGIN must be a public HTTPS origin without credentials or a path.');
  }
  // Only a local QA bundle may pair with the loopback preview by default.
  const origin = configured?.origin ?? '';
  const hosted = env.CF_PAGES || env.WORKERS_CI;
  return { origin, siteOrigin:origin || (hosted ? '' : 'http://127.0.0.1:4173') };
}

export const { origin, siteOrigin } = buildOrigins(process.env);
