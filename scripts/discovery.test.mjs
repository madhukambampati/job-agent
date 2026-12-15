import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoveryMetadata, discoveryDefaults, matchesDiscovery, staleVerification } from '../web/lib/discovery.mjs';
import { matchesJob } from '../web/lib/jobs.mjs';
import { deduplicate, normalizeRemotive, refresh, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources, validPosting } from './sources.mjs';
import { restoreDeployed } from './deployed-feed.mjs';

const now = '2026-12-15T03:00:00.000Z', current = Date.parse(now);
const example = {
  id:12, title:'Platform Engineer', company_name:'Example', candidate_required_location:'Canada',
  url:'https://remotive.com/remote-jobs/example-12', publication_date:'2026-12-14T11:00:00.000Z',
  description:'We are a software company with 120 employees. We recently raised a Series A.\n'+
    'This role is hybrid. Employment type: permanent. Minimum 3+ years of engineering experience. 7 years is preferred.\n'+
    'Fluency in English and French is required. LMIA support is available. Work permit support may be considered.',
};
const listing = (fields={})=>normalizeRemotive({...example,...fields},sources[0],now);
async function directory(t) {
  const path = await mkdtemp(join(tmpdir(),'ck-discovery-'));
  t.after(()=>rm(path,{recursive:true,force:true}));
  await writeFile(join(path,'index.json'), '{"segments":{}}');
  return path;
}
const read = async (dir,path='index.json')=>JSON.parse(await readFile(join(dir,path)));
const criteria = {...discoveryDefaults, workplace:'hybrid', industry:'software', commitment:'permanent', experience:'3',
  companySize:'51-200',companyStage:'series-a', language:'french', bilingual:'required',lmia:'available',permit:'conditional'};

test('granular filters require evidence in both index and details, and preserve exclusions', () => {
  const job = listing();
  assert.ok(matchesJob(job,criteria,current));
  for(const [name,value] of Object.entries({workplace:'remote',industry:'retail',experience:'2',commitment:'contract',companySize:'11-50',
    companyStage:'public',language:'spanish',bilingual:'exclude',lmia:'conditional',permit:'unavailable'}))
    assert.ok(!matchesJob(job,{...criteria,[name]:value},current),name);
  assert.match(job.discoveryEvidence.lmia,/LMIA support is available/);
  assert.match(job.discoveryEvidence.experience,/3\+/);
  assert.equal(listing({description:'This is a full-time on-site position.'}).workplace,'onsite');
  assert.equal(listing({description:'Build hybrid cloud networks. Expect occasional onsite meetings.'}).workplace,'remote');
  assert.ok(matchesDiscovery(listing({description:'No previous experience required.'}),{experience:'0'}));
  assert.ok(!matchesDiscovery(listing({description:'Earn a bonus for 5 years of service with us.'}),{experience:'6'}));
  assert.ok(matchesDiscovery(listing({title:'QA Analyst (12 month contract)',description:''}),{commitment:'fixed-term'}));
});

test('evidence distinguishes permit support, agency recruitment and open-ended hiring from unrelated wording', () => {
  for (const text of ['No LMIA required.', 'LMIA-exempt. Bonus available.', 'Must hold a valid work permit.',
    'Is LMIA support required?', 'Employer has sponsor accreditation. Relocation available.']) {
    const data = discoveryMetadata({description:text}).discovery;
    assert.equal(data.lmia,undefined,text);
    assert.equal(data.permit,undefined,text);
    assert.equal(listing({description:text}).sponsorship.status,'unknown',text);
  }
  assert.ok(matchesDiscovery(listing({description:'We cannot provide LMIA support. We do not offer work permit sponsorship.'}),
    {lmia:'unavailable',permit:'unavailable'}));
  assert.ok(matchesDiscovery(listing({description:'Bilingualism is an asset.'}),{bilingual:'preferred'}));
  assert.ok(!matchesDiscovery(listing({description:'Our client is hiring a QA lead.'}),{excludeAgencies:'yes'}));
  const regular = listing({description:'No agencies. We may keep in touch for future opportunities.'});
  assert.ok(matchesDiscovery(regular,{excludeAgencies:'yes',excludeGhosts:'yes'},current));
  assert.ok(!matchesDiscovery(listing({description:'Join our talent pool.'}),{excludeGhosts:'yes'},current));
  assert.equal(staleVerification(regular,current+86_400_000),true);
  assert.ok(!matchesDiscovery(regular,{excludeGhosts:'yes'},current+86_400_000));
  assert.ok(matchesDiscovery(regular,{},current+86_400_000));
});

test('pay overlap checks require structured bounds, exact currency and compatible periods', () => {
  const salary={currency:'CAD',min:8000,max:10000,interval:'month'};
  const filters={currency:'cad',minSalary:'99000',maxSalary:'120000'};
  assert.ok(matchesDiscovery({salary},filters));
  assert.ok(matchesDiscovery({salary},{currency:'CAD',maxSalary:'8000',payPeriod:'month'}));
  assert.ok(!matchesDiscovery({salary},{currency:'CAD',maxSalary:'7999',payPeriod:'month'}));
  for (const change of [{minSalary:'120001'},{currency:'USD'},{currency:''},{payPeriod:'hour'},{maxSalary:'100'}])
    assert.ok(!matchesDiscovery({salary},{...filters,...change}));
  assert.ok(!matchesDiscovery({salary:{...salary,interval:'hour'}},filters));
  assert.ok(!matchesDiscovery({salaryText:'CAD 100,000 / year'},filters));
});

test('country aliases collapse equivalent roles without hiding other markets or distinct offers', () => {
  const job = listing({candidate_required_location:'United States'});
  const other = {...job,id:'2',source:'Remote OK',location:'USA Only',applyUrl:'https://remoteok.com/jobs/2'};
  assert.equal(deduplicate([job,other],current).length,1);
  assert.equal(deduplicate([job,{...other,location:'Ontario, USA'}],current).length,2);
  assert.equal(deduplicate([job,{...other,type:'contract'},{...other,id:'3'}],current).length,2);
  assert.equal(deduplicate([{...job,verified:'2025-01-01T00:00:00Z'},other],current)[0].id,other.id);
});

test('legacy build indexes new evidence and work styles without changing the source timestamp or immutable pages', async t=>{
  const folder = await directory(t);
  const {discovery,discoveryEvidence,...legacy} = listing();
  legacy.workplace='remote';
  const rows=[legacy], release=releaseId(now,rows);
  const files=await writeSegments(folder,release,rows);
  const old={...files,release,refreshed:now,sourceChecks:{Remotive:now}};
  await writeFile(join(folder,'index.json'),JSON.stringify(old));
  const manifest=await reindexLegacy(folder,current);
  assert.notEqual(manifest.release,release);
  assert.equal(manifest.refreshed,now);
  assert.deepEqual(manifest.workplaces.canada,['hybrid']);
  assert.deepEqual(manifest.segments.remote,[]);
  assert.equal((await read(folder,old.segments.worldwide[0]))[0].workplace,'remote');
  const [detail]=await read(folder,manifest.segments.worldwide[0]);
  const [summary]=await read(folder,manifest.indexes.canada);
  assert.equal(detail.verified,now);
  assert.equal(releaseId(now,[detail]),manifest.release);
  assert.ok(matchesJob(summary,criteria,current) && matchesJob(detail,criteria,current));
  assert.equal(summary.discoveryEvidence,undefined);
  assert.ok(detail.discoveryEvidence.lmia);
  assert.equal((await reindexLegacy(folder,current)).release,manifest.release);
});

test('expired and closed rows retire, stale providers stay visible and unsafe restored links fail validation', async t=>{
  const folder=await directory(t);
  const mirror = {id:3,company:'Another',position:'Another role',location:'Canada',url:'https://remoteok.com/jobs/3'};
  const options={folder,now,sourceSet:sources.slice(0,2),scheduled:true};
  const fetcher=async url=>url===sources[0].endpoint ? Response.json({jobs:[example]}) :
    Response.json([{legal:'link back and mention Remote OK as a source'},mirror]);
  await refresh({...options,fetcher});
  await refresh({...options,now:'2026-12-16T04:00:00.000Z',fetcher:async url=>url===sources[1].endpoint
    ? new Response(null,{status:503}) : Response.json({jobs:[example,{...example,id:13,expires_at:now},{...example,id:14,status:'closed'}]})});
  const manifest=await read(folder);
  assert.deepEqual(manifest.staleSources,['Remote OK']);
  const rows=await read(folder,manifest.segments.worldwide[0]);
  assert.equal(rows.length,2);
  assert.equal(rows.find(job=>job.source==='Remote OK').verified,now);
  rows[0].applyUrl='https://remotive.com/remote-jobs/test?redirect=example.invalid';
  assert.equal(validPosting(sources[0],rows[0]),false);
  const target=await directory(t);
  await assert.rejects(restoreDeployed({folder:target,now:current+2*86_400_000,
    fetcher:async url=>Response.json(url.endsWith('index.json') ? manifest : rows)}),/Invalid public listings/);
});

test('workplace and schedule unknowns require a separate opt-in and never admit conflicting contracts',()=>{
  const listing={title:'Software Engineer in Test',company:'Test Employer',metadataOnly:true,detailPath:'public.json',workplace:'',type:''};
  const filter={query:'SDET',workplace:'remote',type:'full-time'};
  assert.equal(Boolean(matchesJob(listing,filter)),false);
  const broaden={...filter,includeUnknown:'yes'};
  assert.equal(matchesJob(listing,broaden),true);
  for(const extra of [{type:'contract'},{workplace:'onsite'},{type:'mixed'},{workplace:'hybrid'}])
    assert.equal(matchesJob({...listing,...extra},broaden),false);
  assert.equal(matchesJob(listing,{hasDescription:'yes'}),false);
  assert.equal(matchesJob({...listing,metadataOnly:false},{hasDescription:'yes'}),true);
  assert.equal(matchesJob({...listing,metadataOnly:false,description:' '},{hasDescription:'yes'}),false);
});
test('company and all skill filters combine with keyword exclusions',()=>{
  const listing={title:'Developer',company:'Sample Employer',skills:['SQL','JavaScript'],description:'Build applications.'};
  assert.equal(matchesJob(listing,{company:'sample',skills:'SQL, JavaScript'}),true);
  assert.equal(matchesJob(listing,{company:'sample',skills:'SQL, Java'}),false);
  assert.equal(matchesJob(listing,{company:'sample',mustExclude:'QA, applications'}),false);
});
