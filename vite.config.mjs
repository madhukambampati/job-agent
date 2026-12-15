import { readFileSync } from 'node:fs';
import { siteOrigin } from './scripts/origin.mjs';
import { defineConfig } from 'vite';

const headerLines = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split('\n');
const globalHeaders = Object.fromEntries(headerLines.slice(1, headerLines.findIndex(line => line === '/feed/*')).map(line => {
  const end = line.indexOf(':');
  return [line.slice(0, end).trim(), line.slice(end + 1).trim()];
}));
// The site owner can point all gap reports at one reviewed learning page.
// Never interpolate a skill, a query, profile data or a tracker ID.
const learn=process.env.CAREERKIT_LEARN_URL;
if (learn) {
  const target=new URL(learn);
  if (target.protocol!=='https:' || target.username || target.password || target.port || target.search || target.hash)
    throw new Error('Use a fixed public HTTPS learning page.');
}
export default defineConfig({ define:{ 'import.meta.env.CAREERKIT_LEARN_URL':JSON.stringify(learn||''), 'import.meta.env.CAREERKIT_SITE':JSON.stringify(siteOrigin) }, preview: { headers: globalHeaders } });
