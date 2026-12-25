import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { attachAtsUrl } from './ats-url.mjs';
import { restoreDeployed } from './deployed-feed.mjs';
import { jobtechSource } from './jobtech.mjs';
import { refresh, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';

const stamp = '2026-12-15T08:00:00.000Z';
const read = async (folder,path='index.json') => JSON.parse(await readFile(join(folder,path),'utf8'));
async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(),'ck-employer-pages-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  await writeFile(join(folder,'index.json'),'{"segments":{}}');
  return folder;
}

function posting(n, platform='greenhouse') {
  const reference = platform==='greenhouse' ? String(n) : '10000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const host = {greenhouse:'job-boards.greenhouse.io/sample/jobs/',ashby:'jobs.ashbyhq.com/sample/',lever:'jobs.lever.co/sample/'};
  return attachAtsUrl({
    id:String(n).padStart(24,'0'), source:'StoreSignal fresh jobs sample', sourceId:platform+':sample:'+reference,
    applyUrl:'https://'+host[platform]+reference, company:'Sample', title:'Fixture Engineer '+n,
    workplace:'remote', location:'Canada', countries:['canada'], sponsorship:{status:'unknown'},
    directEmployer:true, metadataOnly:true, description:'', availability:'active', verified:stamp,
    sourceSnapshot:stamp, expiresAt:'2026-12-17T08:00:00.000Z',
  });
}

test('employer pages interleave portals, retain full records and preserve canonical ordering and digest',async t=>{
  const folder = await fixture(t);
  const greenhouse = Array.from({length:41},(_,i)=>posting(i+1));
  const ashby = {...posting(42,'ashby'),countries:['canada','india'],location:'Canada, India'};
  const lever = posting(43,'lever');
  const rows = [...greenhouse,ashby,lever];
  const release = releaseId(stamp,rows);
  const files = await writeSegments(folder,release,rows);
  const {employerPages} = files;
  assert.deepEqual(Object.keys(employerPages).sort(),['canada','india','worldwide']);
  for (const key of ['worldwide','canada']) {
    assert.deepEqual(employerPages[key],[release+'/'+key+'-employers-1.json',release+'/'+key+'-employers-2.json']);
    const pages = await Promise.all(employerPages[key].map(path=>read(folder,path)));
    assert.deepEqual(pages.map(page=>page.length),[40,3]);
    assert.deepEqual(pages.flat(),[greenhouse[0],ashby,lever,...greenhouse.slice(1)]);
    const original = await Promise.all(files.segments[key].map(path=>read(folder,path)));
    assert.deepEqual(original.flat(),rows);
    assert.equal(releaseId(stamp,original.flat()),release);
  }
  assert.deepEqual(await read(folder,employerPages.india[0]),[ashby]);
  const first = await readFile(join(folder,employerPages.worldwide[0]),'utf8');
  assert.deepEqual(await writeSegments(folder,release,rows),files);
  assert.equal(await readFile(join(folder,employerPages.worldwide[0]),'utf8'),first);
});

test('board aliases, mismatched employers and unapproved intakes cannot create direct pages',async t=>{
  const folder = await fixture(t);
  const row = posting(11);
  const rows = [
    {...row,source:'Himalayas',applyUrl:'https://himalayas.app/companies/sample/jobs/fixture'},
    {...row,source:'Remote OK'}, {...row,company:'Different'}, {...row,availability:'closed'},
    {...row,atsUrl:posting(12,'lever').atsUrl}, {...row,sourceId:'greenhouse:sample:12'},
    {...row,atsUrl:undefined,source:'Sample via AspirantsForYou (sample)',applyUrl:'https://sample.example/jobs/11'},
  ];
  const files = await writeSegments(folder,releaseId(stamp,rows),rows);
  assert.deepEqual(files.employerPages,{});
  assert.deepEqual(await read(folder,files.segments.remote[0]),JSON.parse(JSON.stringify(rows)));
});

test('v6 supplement preserves the release and revalidates the original worldwide snapshot',async t=>{
  const folder = await fixture(t);
  const rows = [posting(1)];
  const release = releaseId(stamp,rows);
  const files = await writeSegments(folder,release,rows);
  for (const file of Object.values(files.employerPages).flat()) await rm(join(folder,file));
  delete files.employerPages;
  const legacy = {...files,discoveryVersion:6,release,refreshed:stamp};
  await writeFile(join(folder,'index.json'),JSON.stringify(legacy));
  const next = await reindexLegacy(folder);
  assert.deepEqual(next,{...legacy,employerPages:next.employerPages});
  assert.deepEqual(await read(folder,next.employerPages.canada[0]),rows);
  assert.deepEqual(await read(folder),next);
  await writeFile(join(folder,'index.json'),JSON.stringify(legacy));
  await writeFile(join(folder,files.segments.worldwide[0]),JSON.stringify([posting(2)]));
  await assert.rejects(reindexLegacy(folder),/Inconsistent legacy feed/);
});

test('refresh and restore generate verified Workday pages from permitted JobTech records only',async t=>{
  const folder = await fixture(t);
  const hit = {
    id:'91000000', headline:'Fixture Test Engineer', removed:false,
    employer:{name:'Hitachi Energy Sweden AB',organization_number:'5560297029'},
    workplace_address:{country:'Sverige',municipality:'Västerås'},
    application_details:{url:'https://hitachi.wd1.myworkdayjobs.com/hitachi/job/Sweden/Fixture-Tester_R0000000'},
    publication_date:'2026-12-14T10:00:00', application_deadline:'2026-12-25T23:59:59',
    description:{text:'About the role\nExperience in software testing and automation. Develop Playwright tests and document defects in the test environment.'},
  };
  const {jobs} = await refresh({folder,now:stamp,sourceSet:[jobtechSource],fetcher:async url=>{
    assert.equal(url,jobtechSource.endpoint);
    return Response.json({total:{value:1},hits:[hit]});
  }});
  const manifest = await read(folder);
  assert.deepEqual(Object.keys(manifest.employerPages).sort(),['sweden','worldwide']);
  const page = await read(folder,manifest.employerPages.sweden[0]);
  assert.deepEqual(page,JSON.parse(JSON.stringify(jobs)));
  assert.equal(page[0].description,hit.description.text);
  const copy = await fixture(t);
  const restored = await restoreDeployed({folder:copy,now:Date.parse(stamp),fetcher:async url=>{
    const path = new URL(url).pathname;
    if (path==='/feed/index.json') return Response.json({...manifest,employerPages:{canada:['../unexpected']}});
    assert.equal(path,'/feed/'+manifest.segments.worldwide[0]);
    return Response.json(jobs);
  }});
  assert.deepEqual(restored.employerPages,manifest.employerPages);
  assert.deepEqual(await read(copy,restored.employerPages.sweden[0]),page);
});
