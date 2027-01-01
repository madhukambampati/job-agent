import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isExpired, matchesJob } from '../web/lib/jobs.mjs';
import { withinPublicationWindow } from '../web/lib/publication-window.mjs';
import { sourceHealthRows } from '../web/lib/source-health.mjs';
import { refresh, releaseId, reindexLegacy, writeSegments, normalizeRemotive } from './refresh.mjs';
import { sources } from './sources.mjs';

const [remotive,remote] = sources;
const day=86_400_000, now=Date.parse('2026-12-16T00:00:00.000Z');
const iso=(days=0,ms=0)=>new Date(now+days*day+ms).toISOString();
const base={posted:iso(-1),verified:iso(),description:'Test software.'};

test('publication windows agree for full descriptions and compact records, with a shorter window for links',()=>{
  const fresh=(item,delta=0)=>withinPublicationWindow(item,now+delta);
  for(const fields of [{description:'...'},{description:undefined,detailPath:'canada-1.json'}]) {
    const job={...base,...fields,posted:iso(-90,1)};
    assert.equal(fresh(job),true);
    assert.equal(fresh(job,1),false);
    assert.equal(isExpired(job,now+1),false,'age does not establish closure');
    assert.equal(fresh({...job,posted:iso(-30),verified:iso(-7)}),false);
    assert.equal(fresh({...job,posted:iso(-30),verified:iso(-7,1)}),true);
  }
  for(const fields of [{description:''},{description:' \n '},{metadataOnly:true},
    {description:undefined,detailPath:'canada-1.json',hasDescription:false}]) {
    const job={...base,...fields,posted:iso(-30,1)};
    assert.equal(fresh(job),true);
    assert.equal(fresh(job,1),false);
    assert.equal(fresh({...job,verified:iso(-2)}),false);
  }
  // Only the daily board snapshot keeps an older link, and only while it is checked.
  const board={...base,description:'',metadataOnly:true,source:'Open-Apply Jobs',posted:iso(-180,1)};
  assert.equal(fresh(board),true);
  assert.equal(fresh(board,1),false);
  assert.equal(fresh({...board,source:'CleanFeeds'}),false);
  assert.equal(fresh({...board,posted:iso(-60),verified:iso(-2)}),false);
  const dateOnly={postedDay:iso(-30).slice(0,10),metadataOnly:true,verified:iso()};
  assert.equal(fresh(dateOnly),false);
  const recentDay={...dateOnly,postedDay:iso().slice(0,10)};
  assert.equal(fresh(recentDay),true);
  assert.equal(matchesJob(recentDay,{days:'1'},now),false,'calendar-only date still cannot satisfy a 24-hour filter');
});

test('an undated listing needs a recent check, and malformed or future stamps cannot bypass aging',()=>{
  const unknown={description:'Test software.',verified:iso(-2,1),firstDiscovered:iso(-1)};
  assert.equal(withinPublicationWindow(unknown,now),true);
  assert.equal(withinPublicationWindow(unknown,now+1),false);
  assert.equal(unknown.posted,undefined);
  for(const changes of [{verified:undefined},{verified:iso(1)},{verified:'yesterday'},{posted:'invalid'},
    {posted:iso(-1)},{postedDay:'2026-02-31'},{postedDay:{}}]) {
    assert.equal(withinPublicationWindow({...unknown,...changes},now),false);
  }
});

async function folderFor(t) {
  const folder = await mkdtemp(join(tmpdir(),'ck-window-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const write=manifest=>writeFile(join(folder,'index.json'),JSON.stringify(manifest));
  const read=async (name='index.json')=>JSON.parse(await readFile(join(folder,name),'utf8'));
  await write({segments:{}});
  return {folder,read,write};
}
const row=(id,posted,description='QA, Python and SQL.')=>({
  id,title:'Fixture '+id,company_name:'Example',url:'https://remotive.com/jobs/'+id,
  candidate_required_location:'Canada',description,publication_date:posted,
});
test('legacy migration removes aged openings from detail pages, indexes and counts, preserving historical files and dates',async t=>{
  const {folder,read,write}=await folderFor(t);
  const rows=[row(1,iso(-1024)),row(2,iso(-40),''),row(3,iso(-40)),row(4,undefined,'')]
    .map(raw=>normalizeRemotive(raw,remotive,iso()));
  const release=releaseId(iso(),rows);
  const files=await writeSegments(folder,release,rows);
  await write({...files,release,discoveryVersion:5,refreshed:iso(),sourceChecks:{Remotive:iso()}});
  const next=await reindexLegacy(folder,now+1);
  assert.equal(next.discoveryVersion,6);
  assert.equal(next.refreshed,iso());
  assert.equal(next.previousRelease,release);
  assert.equal((await read(files.indexes.canada)).length,4);
  for(const key of ['canada','worldwide','remote']) {
    for(const path of [next.indexes[key],next.segments[key][0]]) {
      const entries=await read(path);
      assert.deepEqual(entries.map(item=>item.sourceId),['3','4']);
      assert.ok(entries.every(r=>r.verified===iso() && !r.expiresAt));
      assert.equal(entries[1].posted,undefined);
    }
  }
  const visible=days=>sourceHealthRows(next,now+days*day).find(row=>row.name==='Remotive').count;
  assert.equal(visible(1),2);
  assert.equal(visible(2),1);
  assert.equal(visible(7),0);
  assert.equal((await reindexLegacy(folder,now+day)).release,next.release);
});

test('retention applies to new and cached listings, while a total outage keeps the last successful files',async t=>{
  const {folder,read}=await folderFor(t);
  const failure=async()=>new Response('',{status:503});
  const fresh=async url=>url===remotive.endpoint
    ? Response.json({jobs:[row(1,iso(-1024)),row(2,iso(-40),''),row(3,iso(-39)),row(4,undefined,'')]})
    : Response.json([{legal:'link back and mention Remote OK as a source'},
      {id:5,position:'QA',company:'Example',url:'https://remoteok.com/jobs/5',date:iso(),description:'Test software.'}]);
  const run=(days,fetcher)=>refresh({folder,scheduled:true,sourceSet:[remotive,remote],fetcher,now:iso(days)});
  const initial=await run(0,fresh);
  assert.deepEqual(initial.jobs.map(r=>r.sourceId),['5','3','4']);
  const partial=await run(2,url=>url===remotive.endpoint?failure():fresh(url));
  assert.deepEqual(partial.jobs.map(r=>r.sourceId),['5','3']);
  assert.equal(partial.jobs[1].verified,iso());
  const prior=await read();
  const outage=await run(10,failure);
  assert.equal(outage.unchanged,true);
  const retained=await read();
  assert.equal(retained.release,prior.release);
  assert.equal(retained.refreshed,prior.refreshed);
  assert.deepEqual(retained.segments,prior.segments);
  assert.ok(sourceHealthRows(retained,now+10*day).every(row=>row.count===0));
  assert.equal((await read(retained.indexes.worldwide)).length,2);
});
