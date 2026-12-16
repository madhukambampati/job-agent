import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refresh, normalizeRemotive } from './refresh.mjs';
import { canadianTopic, collectHimalayas, himalayasSource as source, normalizeHimalayas } from './himalayas.mjs';
import { matchesJob, isExpired } from '../web/lib/jobs.mjs';

const now = '2026-12-13T12:00:00.000Z';
const timestamp = days => Date.parse(now)/1000 + days*86400;
const pause = async () => {};
const context = { now, source, normalize:normalizeRemotive, previous:new Map() };
function listing(id, fields = {}) {
  const guid = 'https://himalayas.app/companies/fixture/jobs/testing-' + id;
  return {
    guid, applicationLink:guid + '?utm_source=api', title:'Software Development Engineer in Test ' + id,
    companyName:'Fixture Co', description:'<p>Map quality risks. Use Selenium.</p>',
    locationRestrictions:['United States','Canada'], pubDate:timestamp(-45), expiryDate:timestamp(30),
    employmentType:'Full Time', minSalary:42,maxSalary:47,currency:'CAD',salaryPeriod:'hourly',
    seniority:['Mid-level'], ...fields,
  };
}
const page = (jobs, n=1) => ({ offset:20*(n-1), limit:20, totalCount:1, jobs });

test('Himalayas retains exact attribution, dates, salary period and locations across the life of an SDET posting', () => {
  const raw = listing(1);
  const job = normalizeHimalayas(raw,context);
  assert.equal(job.source,'Himalayas');
  assert.equal(job.applyUrl,raw.applicationLink);
  assert.equal(job.sourceId,raw.guid);
  assert.equal(job.type,'full-time');
  assert.equal(job.level,'experienced');
  assert.equal(job.salary.interval,'hour');
  assert.equal(job.posted,new Date(raw.pubDate*1000).toISOString());
  assert.deepEqual(job.countries,['canada','united-states']);
  assert.ok(job.skills.includes('Selenium'));
  assert.equal(job.remoteEligibility,'restricted');
  assert.ok(matchesJob(job,{query:'Sdet',days:''},Date.parse(now)));
  assert.ok(!matchesJob(job,{query:'Sdet',days:'30'},Date.parse(now)));
  assert.ok(!isExpired(job,Date.parse(now)));
  assert.ok(isExpired(job,raw.expiryDate*1000));
  const again = normalizeHimalayas(raw,{...context,now:new Date(timestamp(1)*1000).toISOString(),previous:new Map([[job.id,job]])});
  assert.equal(again.firstDiscovered,now);
  assert.equal(again.id,job.id);
  const undated = normalizeHimalayas(listing(2,{pubDate:null,minSalary:null}),context);
  assert.equal(undated.posted,undefined);
  assert.equal(undated.salary,undefined);
  assert.ok(matchesJob(undated,{query:'SDET'},Date.parse(now)));
  assert.ok(!matchesJob(undated,{query:'SDET',days:'7'},Date.parse(now)));
});

test('Himalayas rejects unsafe application destinations, invalid dates and absent country evidence', () => {
  for(const fields of [
    {applicationLink:listing(4).applicationLink}, {applicationLink:'https://himalayas.app.example/jobs/1'},
    {applicationLink:listing(1).guid+'?url=https://example.invalid/'},
    {guid:'https://example.invalid/'}, {expiryDate:null},{expiryDate:timestamp(-60)},
    {pubDate:'not a timestamp'}, {locationRestrictions:['United States'],description:'Canada'},
    {locationRestrictions:[]}, {description:null},
  ]) assert.equal(normalizeHimalayas(listing(1,fields),context),null);
});

test('Himalayas follows short pages to the end, de-duplicates across topics and rejects partial pages',async () => {
  const calls=[];
  const jobs = await collectHimalayas({...context,read:async url=>{
    calls.push(url);
    const params = new URL(url).searchParams;
    const n=Number(params.get('page')||1);
    return page(n===1 ? [listing(1)] : n===2 && params.get('q')==='sdet' ? [listing(2)] : [],n);
  }});
  assert.equal(jobs.length,2);
  assert.equal(calls[0],source.endpoint);
  assert.equal(calls[2],canadianTopic('sdet',3));
  assert.ok(calls.every(u=>u.startsWith('https://himalayas.app/jobs/api/search?country=CA&') && u.includes('exclude_worldwide=true')));
  await assert.rejects(collectHimalayas({...context,read:async ()=>page([listing(1)],2)}),/Invalid/);
  await assert.rejects(collectHimalayas({...context,read:async url=>page([listing(1)],+new URL(url).searchParams.get('page')||1)}),/Repeated/);
});

test('complete Canadian index includes SDET on later pages, removes expired listings and survives a failed refresh',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'careerkit-test-sdet-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const manifest=join(folder,'index.json');
  await writeFile(manifest,'{"segments":{}}');
  const options={folder,now,sourceSet:[source],pause};
  const rows=Array.from({length:44},(_,i)=>listing(i,{pubDate:timestamp(-i-1)}));
  rows.push(listing(50,{expiryDate:timestamp(-1)}),listing(51,{pubDate:timestamp(1)}));
  const fetcher=async(url,init)=>{
    assert.equal(init.redirect,'error');
    const params=new URL(url).searchParams;
    const p=Number(params.get('page')||1);
    return Response.json(page(params.get('q')==='sdet'?rows.slice((p-1)*20,p*20):[],p));
  };
  const {release}=await refresh({...options,fetcher});
  const initial=JSON.parse(await readFile(manifest));
  const index=JSON.parse(await readFile(join(folder,initial.indexes.canada)));
  assert.equal(index.length,44);
  assert.equal(index.at(-1).detailPath,release+'/canada-2.json');
  assert.equal(index.filter(job=>matchesJob(job,{query:'sdet',days:''},Date.parse(now))).length,44);
  assert.equal(index.filter(job=>matchesJob(job,{query:'sdet',days:'30'},Date.parse(now))).length,30);
  const limited=new Response(null,{status:429,headers:{'Retry-After':'3600'}});
  await refresh({...options,scheduled:true,now:new Date(timestamp(1)*1000).toISOString(),
    fetcher:(url,init)=>url===source.endpoint?fetcher(url,init):limited});
  const after=JSON.parse(await readFile(manifest));
  assert.equal(after.release,release);
  assert.deepEqual(after.failedSources,['Himalayas']);
  assert.equal(after.refreshed,now);
  assert.equal(Date.parse(after.retryAfter.Himalayas),timestamp(1)*1000+source.minMinutes*60_000);
  await assert.rejects(refresh({...options,sourceSet:[{...source,maxPages:1}],fetcher}),/budget/);
});
