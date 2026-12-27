import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { siteOrigin, workerOrigin } from './origin.mjs';
import { partners, fixture } from '../extension/partners.mjs';
import { validatePartners } from '../extension/employer-target.mjs';
import { build } from 'vite';
import { zipSync } from 'fflate';
import { employerSites } from '../extension/laptop-target.mjs';
import { extensionChecksum } from './check-extension.mjs';

// Bundle the same parser and planner for offline MV3 use. No CDN, remote
// scripts or required employer permissions. Only the paired ZIP has the Jobs
// bridge and the owner's optional laptop queue.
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
  if (!/^(?:[a-z-]+\.(?:html|css|mjs)|manifest\.json|notification\.png|generated\/(?:assets\/)?[\w.-]+\.(?:js|mjs))$/.test(relative)) continue;
  files[relative] = new Uint8Array(await readFile('extension/' + relative));
}
// Only ship dedicated, reviewed employer endpoints. CORS is still required.
// A packet, toolbar grant or site message can never extend this list.
if (fixture !== false) throw new Error('Test destinations cannot ship.');
const registry = validatePartners(partners);
if (registry.length) {
  const origins = registry.map(row => row.origin);
  if (origins.includes(siteOrigin) || origins.includes(workerOrigin)) throw new Error('A paired site cannot receive applications.');
  const manifest=JSON.parse(new TextDecoder().decode(files['manifest.json']));
  const policy = manifest.content_security_policy;
  if (!policy.extension_pages.includes("connect-src 'none'")) throw new Error('Check the default connection policy.');
  policy.extension_pages=policy.extension_pages.replace("connect-src 'none'",'connect-src '+origins.join(' '));
  files['manifest.json']=new TextEncoder().encode(JSON.stringify(manifest,null,2));
}
if (siteOrigin) {
  const paired=new URL(siteOrigin);
  // Match patterns cannot restrict ports. Check the complete origin at
  // runtime as well as in the worker, including in the loopback ZIP.
  const manifest=JSON.parse(new TextDecoder().decode(files['manifest.json']));
  const host=paired.protocol+'//'+paired.hostname;
  manifest.content_scripts=[{matches:[host+'/',host+'/jobs/*',host+'/autopilot/',host+'/apply/'],js:['generated/bridge.js'],run_at:'document_start'}];
  // Optional: Chrome asks the owner when the laptop queue is turned on.
  manifest.permissions.push('alarms');
  manifest.optional_host_permissions=[...employerSites,host+'/*'];
  const policy=manifest.content_security_policy;
  policy.extension_pages=policy.extension_pages.includes("connect-src 'none'") ? policy.extension_pages.replace("connect-src 'none'",'connect-src '+siteOrigin)
    : policy.extension_pages.replace('connect-src ','connect-src '+siteOrigin+' ');
  manifest.background={service_worker:'bridge-worker.mjs',type:'module'};
  const code=await readFile('extension/bridge.js','utf8');
  files['generated/bridge.js']=new TextEncoder().encode('(()=>{\n'+code+'\nattachCareerKit('+JSON.stringify(siteOrigin)+');})();');
  files['manifest.json']=new TextEncoder().encode(JSON.stringify(manifest,null,2));
}
for (const required of ['practice.html','practice.mjs','practice.css','dispatch.html','dispatch.mjs','delivery.mjs','partners.mjs','employer.mjs','employer-target.mjs','bridge-worker.mjs','laptop.mjs','laptop-form.mjs','laptop-target.mjs','form-reader.mjs','direct.mjs','attempts.mjs','manifest.json','alerts.mjs','notification.png','popup.html','options.html','prepare.html','posting.mjs','validation.mjs','generated/kit.js','generated/site.js']) {
  if (!(required in files)) throw new Error('Missing extension asset ' + required);
}
await mkdir('dist',{recursive:true});
const archive = zipSync(files,{level:6});
await writeFile('dist/aspirantsforyou-extension.zip',archive);
await writeFile('dist/aspirantsforyou-extension.zip.sha256',extensionChecksum(archive) + '  aspirantsforyou-extension.zip\n');
