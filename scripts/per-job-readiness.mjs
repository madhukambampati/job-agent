// Offline inspection of static release files only. A clean artifact does
// not establish employer permission, mailbox consent or provider delivery.
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {unzipSync} from 'fflate';
import {partners,fixture} from '../extension/partners.mjs';
import {employerSites} from '../extension/laptop-target.mjs';
import {approvedSource,employerSources} from './employer-source.mjs';
import {leverLinks} from '../web/lib/lever-links.mjs';
import {singleGrants} from '../web/lib/single-grants.mjs';
import {employerForms} from '../web/lib/employer-forms.mjs';
import {callbackPath} from '../web/lib/mail-provider.mjs';
import {mailPolicies} from './mail-provider-assets.mjs';
import {workerOrigin} from './origin.mjs';

const source=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const template=await source('public/_headers');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const zipName='aspirantsforyou-extension.zip';
const localOrigin='http://127.0.0.1:4173';
const digest=/^[0-9a-f]{64}$/;
const current=(row,now)=>Date.parse(row.expires)>now;
const publishedAssets=new Set(['alerts.js','app-icon-192.png','app-icon-512.png','app.webmanifest']);
const allowedFiles=[
  /^(?:[a-z0-9-]+\/)*index\.html$/,
  /^(?:404\.html|_headers|_redirects|robots\.txt|sitemap\.xml)$/,
  /^(?:(?:anek|liberation-font)-license\.txt|favicon\.svg|aspirantsforyou-share\.png)$/,
  /^aspirantsforyou-extension\.zip(?:\.sha256)?$/,
  /^assets\/[\w.-]+\.(?:m?js|css|webp|woff2)$/,
  /^feed\/(?:index|[a-f0-9]{24}\/[a-z0-9-]+)\.json$/,
];

// Compare all connection policies, including more-specific route overrides.
// Stale grants and extra destinations are both reasons to halt a release.
export function inspectIntegrations({sources,intakes,grants,headers,workers,callback,now=Date.now()}) {
  const failures=[];
  const authorized=grants.filter(row=>current(row,now));
  const dedicated=sources.filter(row=>row.platform==='careerkit');
  const published=dedicated.filter(row=>approvedSource(row,now));
  if (grants.length!==authorized.length || intakes.some(row=>!current(row,now)) || published.length!==dedicated.length)
    failures.push('Review expired or inactive approvals.');
  const targets=headers.split('\n')[1]?.match(/connect-src ([^;]+)/)?.[1].split(' ')??[];
  const enabled=authorized.filter(row=>
    intakes.some(p=>p.origin===row.origin && p.company===row.company && p.approval!==row.approval && p.expires>=row.expires) &&
    published.some(p=>p.origin===row.origin && p.company===row.company && p.expires>=row.expires) &&
    targets.includes(row.origin+'/jobs/'));
  if (enabled.length!==authorized.length)
    failures.push('A website grant lacks matching publication, intake or network permission.');
  let expected=template.replace('greenhouse-worker-*.js',
    headers.match(/^\/assets\/(greenhouse-worker-[\w-]+\.js)$/m)?.[1]??'greenhouse-worker-*.js');
  if (enabled.length) expected=expected.replace("connect-src 'self';","connect-src 'self' "+enabled.map(row=>row.origin+'/jobs/').join(' ')+';');
  if (workers.length!==1 || !/^mail-provider-worker-[\w-]+\.js$/.test(workers[0]))
    failures.push('Expected one compiled Outlook worker.');
  else if (callback) expected=mailPolicies(expected,workers[0]);
  if (headers!==expected) failures.push('Unexpected network, privacy or cache policy.');
  const outlook=callback && !failures.length;
  return {published:published.length,activeWebsiteGrants:authorized.length,matchingEmployers:enabled.length,outlook,failures};
}

// Only fixed, non-sensitive messages escape the CLI. Never echo arguments,
// file content, arbitrary filenames, provider URLs, or parser exceptions.
class AuditError extends Error {}
function requireCheck(ok,reason) {
  if (!ok) throw new AuditError(reason);
}

async function checkExtension(bytes,release) {
  const read=new Set(['manifest.json','generated/site.js','generated/bridge.js','partners.mjs']);
  const seen=new Set();
  const selected=unzipSync(bytes,{filter:file=>{
    requireCheck(!seen.has(file.name),'Duplicate extension entry.');
    seen.add(file.name);
    if (!read.has(file.name)) return false;
    requireCheck(file.originalSize<=256*1024,'Extension metadata is too large.');
    read.delete(file.name);
    return true;
  }});
  const text=name=>Buffer.from(selected[name]).toString('utf8');
  requireCheck(!read.size && text('partners.mjs')===await source('extension/partners.mjs'),'Extension registry or pairing assets differ.');
  const origin=[workerOrigin,...(release?[]:[localOrigin])].find(site=>
    text('generated/site.js')==='export const siteOrigin = '+JSON.stringify(site)+';\n');
  requireCheck(origin,'Extension pairing origin does not match this audit. Keep loopback ZIPs local.');
  const host=new URL(origin).protocol+'//'+new URL(origin).hostname;
  const expected=JSON.parse(await source('extension/manifest.json'));
  expected.permissions.push('alarms');
  expected.content_scripts=[{matches:[host+'/',host+'/jobs/*',host+'/autopilot/',host+'/apply/'],js:['generated/bridge.js'],run_at:'document_start'}];
  expected.optional_host_permissions=[...employerSites,host+'/*'];
  expected.background={service_worker:'bridge-worker.mjs',type:'module'};
  const policy=expected.content_security_policy;
  policy.extension_pages=policy.extension_pages.replace("connect-src 'none'",'connect-src '+origin);
  const bridge='(()=>{\n'+await source('extension/bridge.js')+'\nattachCareerKit('+JSON.stringify(origin)+');})();';
  requireCheck(isDeepStrictEqual(JSON.parse(text('manifest.json')),expected) && text('generated/bridge.js')===bridge,
    'Rebuild after checking the extension version, permissions and site bridge.');
  return {version:expected.version,pairing:origin===workerOrigin?'production':'loopback'};
}

// Hash an already built, quiescent tree. Include names and content digests in
// stable order. Never follow a symlink or inspect the applicant's storage.
async function inventory(folder) {
  requireCheck((await lstat(folder)).isDirectory(),'Expected a static build directory.');
  const entries=await readdir(folder,{recursive:true,withFileTypes:true});
  const files=[];
  for (const entry of entries) {
    const path=relative(folder,join(entry.parentPath,entry.name)).replaceAll('\\','/');
    requireCheck(!entry.name.includes('\\'),'Unexpected static filename.');
    requireCheck(!entry.isSymbolicLink() && !path.startsWith(callbackPath.slice(1,-1)),
      'Unexpected link or mailbox callback. Check the disabled release.');
    if (entry.isDirectory()) continue;
    requireCheck(entry.isFile() && (publishedAssets.has(path) || allowedFiles.some(rule=>rule.test(path))),
      'Unexpected file in the static artifact.');
    files.push(path);
  }
  const sha=createHash('sha256');
  requireCheck(files.length<=20000,'Too many files in the static artifact.');
  const inventory=new Set(files);
  for(const filename of publishedAssets)
    requireCheck(inventory.has(filename),'Missing notification or install asset.');
  for (const path of files.sort()) {
    const file=join(folder,path);
    const info=await lstat(file);
    requireCheck(info.isFile() && info.size>0 && info.size<=25*1024*1024,'Missing, empty or oversized static asset.');
    const bytes=await readFile(file);
    if(publishedAssets.has(path))
      requireCheck(bytes.equals(await readFile(new URL('../public/'+path,import.meta.url))),
        'Unexpected notification or install asset content.');
    sha.update(path+'\0'+hash(bytes)+'\n');
    if (/^assets\/.+\.m?js$/.test(path) || path.endsWith('.html')) {
      requireCheck(!bytes.includes('offline-auto-apply-v1'),'Offline Auto Apply simulation must stay outside release assets.');
      // A successful entry response can still hide a missing lazy Apply,
      // Tracker, or document module. Check Vite's hashed local references.
      for (const [,asset] of bytes.toString('utf8').matchAll(/["'](?:\.\/|\/?assets\/)([\w.-]+-[\w-]{6,}\.(?:m?js|css|woff2|webp))["']/g)) {
        requireCheck(inventory.has('assets/'+asset),'A referenced script, stylesheet or asset is missing.');
      }
    }
  }
  return {files,artifactSha256:sha.digest('hex')};
}

// This release has zero public delivery grants and no mailbox integration.
// Even mutually consistent new permissions need a separate audited policy.
export async function auditArtifact(folder,{release=false,expected}={}) {
  requireCheck(fixture===false && ![leverLinks,singleGrants,employerForms,partners,employerSources].some(rows=>rows.length),
    'A registry changed. Review the default-disabled release policy.');
  const {files,artifactSha256}=await inventory(folder);
  if (expected!==undefined) requireCheck(digest.test(expected) && expected===artifactSha256,'Artifact does not match the reviewed baseline.');
  const load=name=>readFile(join(folder,name),'utf8');
  const assets=files.filter(path=>path.startsWith('assets/')).map(path=>path.slice(7));
  const readers=assets.filter(path=>/^greenhouse-worker-[\w-]+\.js$/.test(path));
  const workers=assets.filter(path=>/^mail-provider-worker-[\w-]+\.js$/.test(path));
  const headers=await load('_headers');
  const report=inspectIntegrations({headers,workers,callback:false,sources:employerSources,intakes:partners,grants:singleGrants});
  requireCheck(!report.failures.length,report.failures.join(' '));
  requireCheck(readers.length===1 && headers===template.replace('greenhouse-worker-*.js',readers[0]),
    'The public reader policy must match one compiled worker.');
  requireCheck(!/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i.test(await load('assets/'+workers[0])),
    'Review unexpected Outlook worker configuration.');
  const zip=await readFile(join(folder,zipName));
  const checksum=hash(zip);
  requireCheck((await load(zipName+'.sha256')).trim()===checksum+'  '+zipName,'Extension checksum mismatch.');
  const extension=await checkExtension(zip,release);
  let entry;
  for (const route of ['','jobs/','apply/','profile/','application-tracker/','help/']) {
    const html=await load(route+'index.html');
    const src=html.match(/<script type="module" crossorigin src="\/assets\/(index-[\w-]+\.js)"><\/script>/)?.[1];
    requireCheck(src && assets.includes(src) && (!entry || entry===src) &&
      html.includes('<link rel="canonical" href="'+workerOrigin+'/'+route+'">'),'Critical page missing or built for a different release.');
    entry=src;
    if (route==='apply/' || route==='help/') requireCheck(html.includes('<meta name="careerkit-extension-sha256" content="'+checksum+'">'),
      'The extension checksum on the website is stale.');
  }
  return {scope:'offline-static-only',...extension,artifactSha256,files:files.length,...report};
}

async function main(args) {
  const json=args.includes('--json');
  try {
    const baseline=args.filter(arg=>arg.startsWith('--expect-sha256='));
    requireCheck(baseline.length<=1 && args.every(arg=>['--release','--json',...baseline].includes(arg)) &&
      (!baseline.length || /^--expect-sha256=[0-9a-f]{64}$/.test(baseline[0])),
    'Use --release, --json or --expect-sha256=<64 lowercase hex digits>.');
    const result=await auditArtifact('dist',{release:args.includes('--release'),expected:baseline[0]?.split('=')[1]});
    if (json) console.log(JSON.stringify(result));
    else {
      console.log('Offline static checks passed. No account, network, provider or delivery check.');
      console.log('Version',result.version,'· Extension pairing',result.pairing,'· Files',result.files);
      console.log('Matching employers',result.matchingEmployers,'· Outlook off');
      console.log('Artifact SHA-256',result.artifactSha256);
    }
  } catch (error) {
    const reason=error instanceof AuditError ? error.message : 'Build is missing, incomplete or unreadable. Check a clean local artifact.';
    if (json) console.log(JSON.stringify({scope:'offline-static-only',failures:[reason]}));
    else console.error('Offline audit stopped.',reason);
    process.exitCode=1;
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
