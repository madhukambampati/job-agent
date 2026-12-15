import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { siteOrigin } from './origin.mjs';
import { build } from 'vite';
import { zipSync } from 'fflate';
import { extensionChecksum } from './check-extension.mjs';

// Bundle the same parser and planner for offline MV3 use. No CDN, remote
// scripts, content scripts or runtime communication with the website.
await build({
  configFile:false,
  publicDir:false,
  base:'./',
  build:{
    outDir:'extension/generated',
    emptyOutDir:true,
    target:'es2023',
    rollupOptions:{
      input:'scripts/extension-kit.ts',
      preserveEntrySignatures:'strict',
      output:{ format:'es', entryFileNames:'kit.js' },
    },
  },
});
await writeFile('extension/generated/site.js', 'export const siteOrigin = ' + JSON.stringify(siteOrigin) + ';\n');
const files = {};
for (const path of await readdir('extension', {recursive:true,withFileTypes:true})) {
  if (!path.isFile()) continue;
  const relative = (path.parentPath + '/' + path.name).replace(/^extension\//, '');
  if (!/^(?:[a-z-]+\.(?:html|css|mjs)|manifest\.json|generated\/(?:assets\/)?[\w.-]+\.(?:js|mjs))$/.test(relative)) continue;
  files[relative] = new Uint8Array(await readFile('extension/' + relative));
}
for (const required of ['manifest.json','popup.html','options.html','prepare.html','posting.mjs','validation.mjs','generated/kit.js','generated/site.js']) {
  if (!(required in files)) throw new Error('Missing extension asset ' + required);
}
await mkdir('dist',{recursive:true});
const archive = zipSync(files,{level:6});
await writeFile('dist/careerkit-extension.zip',archive);
await writeFile('dist/careerkit-extension.zip.sha256',extensionChecksum(archive) + '  careerkit-extension.zip\n');
