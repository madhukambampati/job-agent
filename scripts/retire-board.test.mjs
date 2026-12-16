import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { restoreDeployed } from './deployed-feed.mjs';
import { employerSource } from './employer-source.mjs';
import { normalizeRemotive, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';
import { workerOrigin } from './origin.mjs';

// Synthetic publisher. Even its public catalog is never requested.
const origin = 'https://hiring.synthetic-test-employer.ca';
const grant = {company:'Synthetic Employer',origin,rights:origin+'/rights',enabled:true,commercialReuse:true,
  staticSnapshots:true,platform:'careerkit',board:'sample',reviewed:'2025-01-01',expires:'2099-01-01T00:00:00.000Z',minMinutes:120};
const board = employerSource(grant);
const refreshed = '2026-12-14T03:00:00.000Z';
const listing = normalizeRemotive({id:'QA-11',url:origin+'/jobs/QA-11',title:'Quality Engineer',company_name:grant.company,
  publication_date:refreshed,description:'Withdrawn description',candidate_required_location:'Toronto, Canada'},board,refreshed);
const retained = normalizeRemotive({id:3,title:'Designer',company_name:'Example',url:'https://remotive.com/jobs/3',
  publication_date:'2026-12-14T01:00:00.000Z',description:'Retained public text',candidate_required_location:'Germany'},sources[0],refreshed);
const read = async (folder,name) => JSON.parse(await readFile(join(folder,name),'utf8'));
async function fixture(t,rows=[listing,retained]) {
  const folder = await mkdtemp(join(tmpdir(),'ck-retire-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  await writeFile(join(folder,'index.json'),'{"segments":{}}');
  const release = releaseId(refreshed,rows);
  const path = release+'/worldwide-1.json';
  const sourceChecks = {[listing.source]:refreshed,Remotive:refreshed};
  const live = {release,refreshed,segments:{worldwide:[path]},newestPosted:refreshed,sources:Object.keys(sourceChecks),
    sourceChecks,sourceAttempts:sourceChecks,staleSources:[listing.source],failedSources:[listing.source],
    retryAfter:{[listing.source]:grant.expires},sourceHealth:{[listing.source]:{count:1}}};
  const fetcher = async url=>{
    if (url===workerOrigin+'/feed/index.json') return Response.json(live);
    assert.equal(url,workerOrigin+'/feed/'+path);
    return Response.json(rows);
  };
  const restore = ()=>restoreDeployed({folder,fetcher,now:Date.parse(refreshed)+60_000});
  return {folder,live,restore};
}

test('withdrawn publication leaves no rows, assets or source status in the verified replacement',async t=>{
  const {folder,live,restore} = await fixture(t);
  const clean = await restore();
  assert.equal(clean.release,releaseId(refreshed,[retained]));
  assert.equal(clean.refreshed,refreshed);
  assert.equal(clean.newestPosted,retained.posted);
  assert.deepEqual(clean.sources,['Remotive']);
  assert.equal(clean.sourceHealth.Remotive.count,1);
  assert.equal(clean.indexes.canada,undefined);
  assert.deepEqual(await read(folder,clean.segments.worldwide[0]),JSON.parse(JSON.stringify([retained])));
  assert.equal((await read(folder,clean.indexes.germany)).length,1);
  assert.doesNotMatch(JSON.stringify(await read(folder,'index.json')),/Synthetic Employer/);
  assert.ok(!(await readdir(folder)).includes(live.release));
});

test('expired grant cannot leave an old release in the same checkout or advance freshness',async t=>{
  const expired = employerSource({...grant,expires:'2026-12-14T03:01:00.000Z'});
  sources.push(expired);
  t.after(()=>sources.splice(sources.indexOf(expired),1));
  const {folder,live,restore} = await fixture(t);
  const paths = await writeSegments(folder,live.release,[listing,retained]);
  await writeFile(join(folder,'index.json'),JSON.stringify({...live,...paths}));
  const clean = await restore();
  assert.equal(clean.previousRelease,undefined);
  assert.equal(clean.refreshed,refreshed);
  assert.deepEqual((await readdir(folder)).sort(),[clean.release,'index.json'].sort());
  assert.equal(clean.sourceHealth[board.name],undefined);

  // A newer local snapshot must also lose withdrawn jobs, even if the
  // deployed Worker has rolled back to an older unrelated release.
  const local = await fixture(t);
  const files = await writeSegments(local.folder,local.live.release,[listing,retained]);
  await writeFile(join(local.folder,'index.json'),JSON.stringify({...local.live,...files}));
  local.live.refreshed = '2026-12-13T00:00:00.000Z';
  local.live.release = 'c'.repeat(24);
  const newer = await local.restore();
  assert.equal(newer.release,clean.release);
  assert.equal(newer.refreshed,refreshed);
  assert.equal(newer.previousRelease,undefined);
  assert.deepEqual((await readdir(local.folder)).sort(),[clean.release,'index.json'].sort());
});

test('current board keeps its listing and existing release hash',async t=>{
  sources.push(board);
  t.after(()=>sources.splice(sources.indexOf(board),1));
  const {folder,live,restore} = await fixture(t);
  const result=await restore();
  assert.equal(result.release,live.release);
  assert.equal((await read(folder,result.indexes.canada))[0].applyUrl,listing.applyUrl);
});

test('verify every row, including retiring rows, before filtering and publishing',async t=>{
  const entries = [listing,retained];
  const changed = await fixture(t,entries);
  entries[0] = {...listing,title:'Tampered title'};
  await assert.rejects(changed.restore(),/inconsistent/);
  for (const changes of [
    {applyUrl:'https://jobs.lever.co/jobs/QA-11'},{applyUrl:origin+'/jobs/QA-12'},{sourceId:'QA-12'},
    {id:retained.id},{directEmployer:false},{company:'Unexpected'},{source:'Unknown'},{metadataOnly:true},
  ]) {
    const {folder,restore} = await fixture(t,[{...listing,...changes},retained]);
    await assert.rejects(restore(),/Invalid public listings/);
    assert.deepEqual(await read(folder,'index.json'),{segments:{}});
  }
  const empty = await fixture(t,[listing]);
  await assert.rejects(empty.restore(),/No permitted listings/);
});
