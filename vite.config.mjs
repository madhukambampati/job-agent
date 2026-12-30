import { readFileSync } from 'node:fs';
import { siteOrigin } from './scripts/origin.mjs';
import { mailDefines } from './scripts/mail-provider-assets.mjs';
import { defineConfig } from 'vite';

const headerLines = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split('\n');
const globalHeaders = Object.fromEntries(headerLines.slice(1, headerLines.findIndex(line => line === '/feed/*')).map(line => {
  const end = line.indexOf(':');
  return [line.slice(0, end).trim(), line.slice(end + 1).trim()];
}));
export default defineConfig({
  define: {
    'import.meta.env.CAREERKIT_SITE': JSON.stringify(siteOrigin),
    ...mailDefines(process.env,siteOrigin),
  },
  preview: { headers: globalHeaders },
});
