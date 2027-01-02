import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeRemoteOk, refresh, deduplicate, publishManifest } from './refresh.mjs';
import { sources } from './sources.mjs';
import { restoreDeployed } from './deployed-feed.mjs';
import { workerOrigin } from './origin.mjs';
import { latestSourceAttempt, sourceHealthRows } from '../web/lib/source-health.mjs';

const [remotive,remote] = sources;
const iso = h => new Date(Date.UTC(2026,10,1,h)).toISOString();
const ts = h => Date.parse(iso(h));
const posting = {id:233, url:'https://remoteOK.com/remote-jobs/qa-engineer-233',
  company:'Fixture', position:'QA Engineer', location:'Canada', date:iso(0), expires_at:iso(12)};
const success = async url => url === remote.endpoint ? Response.json([
  {legal:'Please link back and mention Remote OK as a source'}, posting,
]) : Response.json({jobs:[
  {id:1,url:'https://remotive.com/jobs/1',title:'Designer',company_name:'Example',publication_date:iso(0)},
]});
const limited = () => new Response(null,{status:429,headers:{'Retry-After':'21600'}});
const down = () => new Response(null,{status:503});
const setup = async t => {
  const folder=await mkdtemp(join(tmpdir(),'ck-health-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const path=join(folder,'index.json');
  await writeFile(path,'{"segments":{}}');
  return {folder,path,read:async()=>JSON.parse(await readFile(path)),
    run:(hour,fetcher=success)=>refresh({folder,sourceSet:[remotive,remote],now:iso(hour),scheduled:true,fetcher})};
};

test('Remote OK canonicalizes only its API host and preserves the attributed path',()=>{
  const normalize=url=>normalizeRemoteOk({...posting,url,apply_url:'https://example.org'},remote,iso(1));
  assert.equal(normalize(posting.url).applyUrl,'https://remoteok.com/remote-jobs/qa-engineer-233');
  for (const unsafe of [undefined,posting.url+'?next=other',posting.url+'#abc',
    posting.url.replace('remoteOK','me@remoteOK'),posting.url.replace('.com','.com.example.org'),
    posting.url.replace('remote-jobs','remote-jobs/../jobs'),posting.url.replace('https','http')]) {
    assert.equal(normalize(unsafe),null);
  }
});

test('per-source health distinguishes cooldown, rate limits, stale checks, empty caches and recovery',async t=>{
  const {run,read}=await setup(t);
  await run(1);
  const start=await read();
  assert.deepEqual(start.sourceHealth[remote.name],{
    lastAttempt:iso(1),lastSuccess:iso(1),availability:'available',cached:false,count:1,expiries:{[ts(12)]:1},
  });
  await run(3);
  const cooldown=await read();
  assert.equal(cooldown.sourceHealth[remotive.name].cached,true);
  assert.equal(cooldown.sourceHealth[remotive.name].lastAttempt,iso(1));
  assert.equal(cooldown.sourceHealth[remote.name].cached,false);
  await run(8,url=>url===remote.endpoint?limited():success(url));
  const partial=await read();
  assert.deepEqual(partial.sourceHealth[remote.name],{
    lastAttempt:iso(8),lastSuccess:iso(3),availability:'unavailable',reason:'rate-limit',
    cached:true,count:1,expiries:{[ts(12)]:1},
  });
  assert.equal(partial.retryAfter[remote.name],iso(14));
  const before=sourceHealthRows(partial,ts(11)).find(r=>r.name===remote.name);
  assert.equal(before.reason,'Request limit reached');
  assert.equal(before.retryAfter,iso(14));
  assert.equal(sourceHealthRows(partial,ts(14)).find(r=>r.name===remote.name).retryAfter,undefined);
  assert.equal(before.count,1);
  const expired=sourceHealthRows(partial,ts(12)).find(r=>r.name===remote.name);
  assert.equal(expired.count,0);
  assert.equal(expired.cached,false);
  const calls=[];
  await run(13,async url=>{calls.push(url);return success(url)});
  assert.deepEqual(calls,[]);
  await run(16);
  const after=await read();
  assert.equal(after.sourceHealth[remote.name].availability,'available');
  assert.equal(after.sourceHealth[remote.name].lastAttempt,iso(16));
  assert.equal(after.sourceHealth[remote.name].lastSuccess,iso(16));
  assert.equal(after.sourceHealth[remote.name].count,0);
  assert.equal(after.sourceHealth[remote.name].reason,undefined);
  assert.deepEqual(after.failedSources,[]);
  assert.equal(sourceHealthRows(after,ts(40))[0].status,'Stale');
});

test('full outages update attempts without advancing the release, including clean and same-release restores',async t=>{
  const {run,read,folder}=await setup(t);
  await run(1);
  const initial=await read();
  const target=await setup(t);
  const restore=hour=>restoreDeployed({folder:target.folder,now:ts(hour),fetcher:async url=>{
    assert.ok(url.startsWith(workerOrigin+'/feed/'));
    return new Response(await readFile(join(folder,url.slice(workerOrigin.length+6))));
  }});
  const copy=await restore(2);
  assert.equal(copy.sourceHealth[remote.name].count,1);
  await run(8,async url=>url===remote.endpoint?limited():down());
  const outage=await read();
  assert.equal(outage.release,initial.release);
  assert.equal(outage.refreshed,initial.refreshed);
  assert.equal(latestSourceAttempt(outage),ts(8));
  assert.equal(outage.sourceHealth[remote.name].reason,'rate-limit');
  assert.equal(outage.sourceHealth[remote.name].cached,true);
  assert.equal(outage.sourceHealth[remotive.name].reason,'http');
  assert.equal(outage.sourceHealth[remotive.name].lastSuccess,iso(1));
  const restored=await restore(9);
  assert.equal(restored.release,initial.release);
  assert.deepEqual(restored.sourceHealth[remote.name],outage.sourceHealth[remote.name]);
  assert.equal(restored.retryAfter[remote.name],iso(14));
});

test('a failed check retains cached healthy sources on cooldown without inventing new attempts',async t=>{
  const {run,read}=await setup(t);
  await run(1);
  await run(3,down);
  const report=await read();
  const daily=report.sourceHealth[remotive.name];
  assert.equal(daily.availability,'available');
  assert.equal(daily.lastSuccess,iso(1));
  assert.equal(daily.lastAttempt,iso(1));
  assert.equal(daily.cached,true);
  assert.equal(report.refreshed,iso(1));
});

test('first-time failures never fabricate prior success or publish provider exception details',async t=>{
  const {run,read}=await setup(t);
  await run(1,async url=>{
    if(url===remote.endpoint) throw new TypeError('PRIVATE_MARKER');
    return success(url);
  });
  const feed=await read();
  assert.equal(JSON.stringify(feed).includes('PRIVATE_MARKER'),false);
  const row=sourceHealthRows(feed,ts(1)).find(item=>item.name===remote.name);
  assert.deepEqual(row,{name:remote.name,lastAttempt:iso(1),lastSuccess:null,status:'Unavailable',
    retryAfter:new Date(ts(1)+remote.minMinutes*60_000).toISOString(),
    count:0,cached:false,reason:'Connection failed',legacy:false});
});

test('older and malformed source summaries can be read without fetching or inventing totals',()=>{
  assert.deepEqual(sourceHealthRows(null),[]);
  assert.equal(latestSourceAttempt({sourceAttempts:{x:'invalid'}}),0);
  const old={sourceChecks:{Jobicy:iso(2),'Remote OK':iso(1)},failedSources:['Remote OK','<script>']};
  const [checked,failed]=sourceHealthRows(old,ts(3));
  assert.equal(checked.lastSuccess,iso(2));
  assert.equal(checked.lastAttempt,iso(2));
  assert.equal(checked.legacy,true);
  assert.equal(checked.count,null);
  assert.equal(failed.lastAttempt,null);
  assert.equal(failed.cached,null);
  const invalid=sourceHealthRows({sourceHealth:{a:{count:2,expiries:{[ts(4)]:3}},b:{count:999999}},sources:7});
  assert.ok(invalid.every(row=>row.count===null));
});

test('deduplication drops expired copies and collapses Lever tenant case variants within a region',()=>{
  const fixture={id:'1',applyUrl:'https://jobs.lever.co/Example/11111111-1111-1111-1111-111111111111',
    directEmployer:true,metadataOnly:true,verified:iso(1)};
  const other={...fixture,id:'2',verified:iso(2),applyUrl:fixture.applyUrl.replace('Example','example')};
  const eu={...other,id:'3',applyUrl:other.applyUrl.replace('jobs.','jobs.eu.')};
  assert.deepEqual(deduplicate([fixture,other,eu],ts(3)),[other,eu]);
  assert.deepEqual(deduplicate([{...fixture,expiresAt:iso(3)},fixture,{...other,expiresAt:'invalid'}],ts(3)),[fixture]);
});

test('oversized source state leaves the previous manifest readable',async t=>{
  const {read,path}=await setup(t);
  await assert.rejects(publishManifest(path,{large:'x'.repeat(160000)}),/restore budget/);
  assert.deepEqual(await read(),{segments:{}});
});

test('Remote OK isolates a single malformed listing, reports it through an outage and clears the warning on recovery',async t=>{
  const {run,read}=await setup(t);
  const rows=Array.from({length:20},(_,index)=>({...posting,id:index+1,position:'Engineer '+index,
    url:'https://remoteOK.com/remote-jobs/fixture-'+(index+1)}));
  const bad={...posting,url:'https://untrusted.invalid/private',description:'PRIVATE_MARKER'};
  const load=(n,stamp)=>async url=>url===remote.endpoint?Response.json([
    {legal:'Please link back and mention Remote OK as a source',last_updated:ts(stamp)/1000},
    ...rows.slice(n),...Array(n).fill(bad),
  ]):success(url);
  const first=await run(1,load(1,0));
  assert.equal(first.jobs.filter(x=>x.source===remote.name).length,19);
  assert.ok(first.jobs.filter(x=>x.source===remote.name).every(job=>job.verified===iso(0)));
  const initial=await read();
  assert.equal(initial.sourceHealth[remote.name].rejected,1);
  assert.equal(sourceHealthRows(initial,ts(1)).find(x=>x.name===remote.name).rejected,1);
  assert.ok(!JSON.stringify([initial,first.jobs]).includes('PRIVATE_MARKER'));
  await run(3,load(2,2));
  const outage=await read();
  assert.equal(outage.release,initial.release);
  assert.equal(outage.sourceHealth[remote.name].rejected,1);
  assert.equal(outage.sourceHealth[remote.name].reason,'validation');
  assert.equal(outage.sourceHealth[remote.name].detail,"invalid-rows");
  assert.equal(outage.sourceHealth[remote.name].oldestVerified,iso(0));
  assert.equal(outage.retryAfter[remote.name],new Date(ts(3)+remote.minMinutes*60_000).toISOString());
  const during=await run(4,async()=>assert.fail('must wait until allowed'));
  assert.ok(during.unchanged);
  await run(5,load(0,4));
  const recovered=await read();
  assert.equal(recovered.sourceHealth[remote.name].rejected,undefined);
  assert.equal(recovered.sourceHealth[remote.name].count,20);
  assert.equal(recovered.retryAfter[remote.name],undefined);
});

test('Remote OK does not treat old, future or rolled-back public snapshots as new verifications',async t=>{
  const {run,read}=await setup(t);
  const load=stamp=>url=>url===remote.endpoint?Response.json([
    {legal:'link back and mention Remote OK as a source',last_updated:stamp},posting,
  ]):success(url);
  await run(1,load(ts(1)/1000));
  const prior=await read();
  for (const [hour,stamp] of [[3,ts(0)/1000],[5,ts(6)/1000],[7,ts(-24)/1000],[9,'bad']]) {
    await run(hour,load(stamp));
    const report=await read();
    assert.equal(report.sourceHealth[remote.name].reason,'validation');
    assert.equal(report.sourceChecks[remote.name],prior.sourceChecks[remote.name]);
  }
});

test('one Hub 429 pauses the other datasets without claiming they were requested',async t=>{
  const {folder,read}=await setup(t);
  const hubs=sources.filter(s=>['cleanfeeds','storesignal','open-apply'].includes(s.id));
  assert.equal(hubs.length,3);
  let requests=0;
  const run=hour=>refresh({folder,sourceSet:[remotive,...hubs],scheduled:true,now:iso(hour),
    fetcher:async url=>url===remotive.endpoint?success(url):(++requests,limited())});
  await run(1);
  await run(3);
  const manifest=await read();
  assert.equal(requests,1);
  assert.equal(manifest.sourceHealth[hubs[1].name].reason,'hub-pause');
  assert.equal(manifest.sourceHealth[hubs[1].name].lastAttempt,null);
  assert.equal(manifest.retryAfter[hubs[1].name],manifest.retryAfter[hubs[0].name]);
});

test('Remote OK snapshot received after a long collection starts uses the response clock, never a future timestamp',async t=>{
  const {folder,read}=await setup(t);
  const run=(hour,seconds)=>refresh({folder,now:iso(hour),receivedAt:()=>ts(hour)+32000,scheduled:true,
    sourceSet:[remotive,remote],fetcher:url=>url===remote.endpoint ? Response.json([
      {legal:'link back and mention Remote OK as a source',last_updated:ts(hour)/1000+seconds},posting,
    ]) : success(url)});
  const result=await run(1,30);
  const verified=new Date(ts(1)+30000).toISOString();
  assert.equal(result.jobs.find(job=>job.source===remote.name).verified,verified);
  const initial=await read();
  assert.equal(initial.sourceChecks[remote.name],new Date(ts(1)+32000).toISOString());
  assert.equal(initial.refreshed,initial.sourceChecks[remote.name]);
  const late=await run(3,33);
  assert.equal((await read()).sourceHealth[remote.name].detail,'snapshot-time');
  assert.equal(late.jobs.find(job=>job.source===remote.name).verified,verified);
});
