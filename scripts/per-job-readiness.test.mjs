import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {zipSync} from 'fflate';
import {extensionChecksum} from './check-extension.mjs';
import {workerOrigin} from './origin.mjs';
import {employerSites} from '../extension/laptop-target.mjs';
import {inspectIntegrations,auditArtifact} from './per-job-readiness.mjs';
import {mailPolicies} from './mail-provider-assets.mjs';

const headers=await readFile('public/_headers','utf8');
const worker='mail-provider-worker-local.js';
const baseline={sources:[],intakes:[],grants:[],headers,workers:[worker],callback:false};
const audit=patch=>inspectIntegrations({...baseline,...patch});

test('offline release check separates disabled providers from partial or misplaced mail permissions',()=>{
  assert.deepEqual(audit({}),{published:0,activeWebsiteGrants:0,matchingEmployers:0,outlook:false,failures:[]});
  const enabled=mailPolicies(headers,worker);
  assert.equal(audit({headers:enabled,callback:true}).outlook,true);
  for (const patch of [{headers:enabled},{callback:true},{headers:enabled,callback:true,workers:[]},
    {headers:headers.replace("connect-src 'self'","connect-src 'self' https://graph.microsoft.com")}])
    assert.ok(audit(patch).failures.length);
});

test('a website grant without both additional release permissions does not count as supported',()=>{
  const grant={origin:'https://hiring.example.test',company:'Test Workshop',approval:'TEST-WEB',expires:'2099-01-01T00:00:00.000Z'};
  const report=audit({grants:[grant],intakes:[{...grant,approval:'TEST-INTAKE'}]});
  assert.equal(report.matchingEmployers,0);
  assert.equal(report.failures.length,1);
});

test('expired grants, shadow policies, wildcard connections and mismatched callback policy block readiness',()=>{
  const expires='2025-01-01T00:00:00.000Z';
  const enabled=mailPolicies(headers,worker);
  for (const patch of [
    {grants:[{expires}],now:Date.parse(expires)},
    {intakes:[{expires:'invalid'}]},
    {headers:headers.replace("connect-src 'self'","connect-src 'self' *")},
    {headers:headers+'/apply/*\n  ! Content-Security-Policy\n'},
    {headers:headers.replace('no-referrer','origin')},
    {headers:enabled.replace("connect-src 'none'","connect-src 'self'"),callback:true},
    {headers:enabled.replace('connect-src https://login','connect-src * https://login'),callback:true},
    {headers:enabled,callback:true,workers:[worker,worker]},
  ]) {
    const report=audit(patch);
    assert.ok(report.failures.length);
    assert.equal(report.outlook,false);
  }
});

// A tiny inert archive exercises the generated metadata without building,
// installing an extension, requesting permissions or contacting a provider.
async function sample(t,{production=false,mutate=()=>{}}={}) {
  const folder=await mkdtemp(join(tmpdir(),'afy-artifact-'));
  t.after(()=>rm(folder,{force:true,recursive:true}));
  const write=(file,bytes)=>writeFile(join(folder,file),bytes);
  const origin=production?workerOrigin:'http://127.0.0.1:4173';
  const host=origin.replace(':4173','');
  const manifest=JSON.parse(await readFile('extension/manifest.json','utf8'));
  manifest.content_security_policy.extension_pages=manifest.content_security_policy.extension_pages.replace("connect-src 'none'",'connect-src '+origin);
  manifest.permissions.push('alarms');
  manifest.optional_host_permissions=[...employerSites,host+'/*'];
  manifest.content_scripts=[{matches:['/','/jobs/*','/autopilot/','/apply/'].map(p=>host+p),js:['generated/bridge.js'],run_at:'document_start'}];
  manifest.background={service_worker:'bridge-worker.mjs',type:'module'};
  mutate(manifest);
  const zip=zipSync({
    'manifest.json':Buffer.from(JSON.stringify(manifest)),
    'partners.mjs':await readFile('extension/partners.mjs'),
    'generated/site.js':Buffer.from('export const siteOrigin = "'+origin+'";\n'),
    'generated/bridge.js':Buffer.from('(()=>{\n'+await readFile('extension/bridge.js','utf8')+'\nattachCareerKit("'+origin+'");})();'),
  });
  const name='aspirantsforyou-extension.zip';
  const checksum=extensionChecksum(zip);
  await write(name,zip);
  await write(name+'.sha256',checksum+'  '+name+'\n');
  for (const file of ['alerts.js','app-icon-192.png','app-icon-512.png','app.webmanifest'])
    await write(file,await readFile('public/'+file));
  await mkdir(join(folder,'assets'));
  const reader='greenhouse-worker-sample.js';
  await write('_headers',headers.replace('greenhouse-worker-*.js',reader));
  for (const file of [worker,reader,'index-sample.js']) await write('assets/'+file,'/* sample */');
  for (const route of ['','apply/','jobs/','help/','profile/','application-tracker/']) {
    if (route) await mkdir(join(folder,route));
    await write(route+'index.html','<link rel="canonical" href="'+workerOrigin+'/'+route+'">'+
      '<script type="module" crossorigin src="/assets/index-sample.js"></script>'+
      '<meta name="careerkit-extension-sha256" content="'+checksum+'">');
  }
  return {folder,write};
}

test('artifact digest permits an exact rollback comparison, excludes details and rejects loopback releases',async t=>{
  const {folder,write}=await sample(t);
  const report=await auditArtifact(folder);
  assert.equal(report.pairing,'loopback');
  assert.equal(report.scope,'offline-static-only');
  assert.equal(report.outlook,false);
  assert.equal(report.matchingEmployers,0);
  assert.match(report.artifactSha256,/^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(report),/test\.js|\/assets|http|sample|127\.0/);
  await assert.rejects(auditArtifact(folder,{release:true}),/loopback/);
  const expected=report.artifactSha256;
  assert.deepEqual(await auditArtifact(folder,{expected}),report);
  await write('assets/index-sample.js','/* modified */');
  await assert.rejects(auditArtifact(folder,{expected}),/baseline/);
  await write('assets/index-sample.js','/* sample */');
  assert.deepEqual(await auditArtifact(folder,{expected}),report);
  const pilot=await sample(t,{production:true});
  assert.equal((await auditArtifact(pilot.folder,{release:true})).pairing,'production');
});

test('static review blocks stale extension metadata, page references and mixed worker policies',async t=>{
  for (const mutate of [m=>m.version='0.0.0',m=>m.optional_host_permissions.push('https://jobs.example.test/*')]) {
    const {folder}=await sample(t,{mutate});
    await assert.rejects(auditArtifact(folder),/version, permissions/);
  }
  const {folder,write}=await sample(t);
  const change=async (path,text,pattern)=>{
    const before=await readFile(join(folder,path),'utf8');
    await write(path,text(before));
    await assert.rejects(auditArtifact(folder),pattern);
    await write(path,before);
  };
  await change('alerts.js',s=>s+'/* modified */',/notification or install asset/);
  await change('app.webmanifest',s=>s+' ',/notification or install asset/);
  await change('assets/index-sample.js',s=>s+'document.getElementById("offline-auto-apply-v1")',/simulation/);
  await change('apply/index.html',s=>s+'<main id="offline-auto-apply-v1"></main>',/simulation/);
  await change('_headers',s=>s.replace('greenhouse-worker-sample','greenhouse-worker-wrong'),/public reader/);
  await change('assets/index-sample.js',()=>'import("./apply-missing.js")',/referenced script/);
  await change('apply/index.html',s=>s.replace('index-sample.js','index-missing.js'),/referenced script/);
  await change('help/index.html',s=>s.replace('careerkit-extension','old-extension'),/stale/);
  await change('aspirantsforyou-extension.zip.sha256',s=>'0'+s,/checksum/);
  await change('assets/'+worker,()=>['0'.repeat(8),'0000','0000','0000','0'.repeat(12)].join('-'),/Outlook worker/);
  await write('assets/mail-provider-worker-old.js','/* stale */');
  await assert.rejects(auditArtifact(folder),/one compiled Outlook worker/);
});

test('disabled static release refuses mailbox callback leftovers, unrecognized files and symlinks',async t=>{
  const {folder,write}=await sample(t);
  await mkdir(join(folder,'mail-provider-return'));
  await assert.rejects(auditArtifact(folder),/mailbox callback/);
  await rm(join(folder,'mail-provider-return'),{recursive:true});
  await write('example.eml','synthetic fixture');
  await assert.rejects(auditArtifact(folder),/Unexpected file/);
  await rm(join(folder,'example.eml'));
  await symlink(join(folder,'index.html'),join(folder,'404.html'));
  await assert.rejects(auditArtifact(folder),/Unexpected link/);
});
