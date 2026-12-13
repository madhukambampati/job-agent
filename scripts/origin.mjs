const configured = process.env.CAREERKIT_ORIGIN ? new URL(process.env.CAREERKIT_ORIGIN) : null;
if (configured && (configured.protocol !== 'https:' || configured.username || configured.password || configured.port || configured.pathname !== '/' || configured.search || configured.hash)) {
  throw new Error('CAREERKIT_ORIGIN must be a public HTTPS origin without credentials or a path.');
}
export const origin = configured?.origin ?? '';
// The local QA bundle only pairs with the loopback preview. A hosted
// extension must be explicitly built for the exact approved HTTPS origin.
export const siteOrigin = origin || (process.env.CF_PAGES ? '' : 'http://127.0.0.1:4173');
