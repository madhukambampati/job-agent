import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { attachAtsUrl, directAtsUrl, pastedAtsLink, resolveAtsUrl } from './ats-url.mjs';
import { restoreDeployed } from './deployed-feed.mjs';
import { deduplicate, normalizeRemoteOk, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';

const timestamp='2026-10-10T15:00:00.000Z', now=Date.parse(timestamp);
const uuid='10000000-0000-4000-8000-000000000000';
const lever='https://jobs.lever.co/sample/'+uuid;
const ashby='https://jobs.ashbyhq.com/sample/'+uuid;
const greenhouse='https://job-boards.greenhouse.io/sample/jobs/133';
const smart='https://jobs.smartrecruiters.com/Sample/744000167022958-QA-Engineer';
const workday='https://sample.wd5.myworkdayjobs.com/en-CA/External/job/Toronto/Engineer_R-1011';
const icims='https://careers-sample.icims.com/jobs/1042/qa-engineer/job';
const sample={
  id:'a'.repeat(24), source:'StoreSignal fresh jobs sample', company:'Sample', title:'QA Engineer',
  sourceId:'lever:sample:'+uuid, applyUrl:lever, directEmployer:true, metadataOnly:true, description:'',
  location:'Canada', countries:['canada'], workplace:'remote', availability:'active', sponsorship:{status:'unknown'},
  skills:[], verified:timestamp, sourceSnapshot:timestamp, expiresAt:'2026-10-12T15:00:00.000Z',
};
const remoteSource=sources.find(item=>item.id==='remote-ok');
const boardUrl='https://remoteok.com/remote-jobs/qa-engineer-233';
const remoteRow=(apply_url,changes={})=>normalizeRemoteOk({
  id:233,position:sample.title,company:sample.company,location:sample.location,date:timestamp,
  url:boardUrl, apply_url,description:'A separately published job description.',...changes,
},remoteSource,timestamp);

test('manual URLs only resolve supported posting routes, never grant feed trust',()=>{
  for (const [input,url] of [[lever,lever+'/apply'],[ashby,ashby+'/application'],[greenhouse+'?gh_jid=133',greenhouse],
    [smart,smart],[workday,workday],[icims,icims]]) {
    assert.equal(directAtsUrl(input),url);
    assert.equal(directAtsUrl(url),url);
    assert.equal(resolveAtsUrl({applyUrl:input,directEmployer:true,atsUrl:url}),'');
  }
  for (const url of [boardUrl,'https://himalayas.app/companies/sample/jobs/qa',greenhouse+'?gh_jid=134',
    workday+'?destination='+lever,icims+'#apply',lever.replace('.co','.co.example.test'),ashby.replace('https:','http:'),
    smart.replace('//','//fake@'),lever+'/application',ashby+'/apply',smart.replace('Sample','login'),{},null]) {
    assert.equal(directAtsUrl(url),'');
  }
});

test('full and compact direct destinations require one verified publisher, tenant and requisition',()=>{
  for (const [sourceId,applyUrl,destination] of [[sample.sourceId,lever,lever+'/apply'],
    ['greenhouse:sample:133',greenhouse+'?gh_jid=133',greenhouse],['ashby:sample:'+uuid,ashby,ashby+'/application'],
    ['smartrecruiters:sample:744000167022958',smart,smart]]) {
    const job={...sample,sourceId,applyUrl};
    const published=attachAtsUrl(job);
    assert.equal(published.atsUrl,destination);
    assert.equal(published.applyUrl,applyUrl);
    const {description,...index}=published;
    assert.equal(resolveAtsUrl({...index,detailPath:'b'.repeat(24)+'/canada-1.json'}),destination);
    for (const changed of [{source:'Remote OK'},{source:'Himalayas'},{sourceId:sourceId+'0'},{company:'Other'},
      {directEmployer:false},{metadataOnly:false},{availability:'closed'},{verified:undefined,id:undefined},
      {sourceSnapshot:'2026-10-10T16:00:00Z'},{atsUrl:icims},{applyUrl:boardUrl}]) {
      assert.equal(resolveAtsUrl({...published,...changed}),'');
    }
  }
  // Legacy rows may include attacker-controlled secondary fields.
  const board=remoteRow(lever);
  assert.deepEqual(attachAtsUrl({...board,atsUrl:lever}),board);
  assert.equal(attachAtsUrl({...sample,atsUrl:ashby}).atsUrl,lever+'/apply');
});

test('Remote OK can corroborate an independently published direct record, never supply an application link',()=>{
  const board=remoteRow(lever+'/apply');
  assert.equal(board.applyUrl,boardUrl);
  assert.ok(!JSON.stringify(board).includes('lever.co'));
  assert.equal(resolveAtsUrl(board),'');
  assert.deepEqual(deduplicate([board,sample],now),[sample]);
  assert.deepEqual(deduplicate([sample,board],now),[sample]);
  assert.deepEqual(deduplicate([board],now),[board]);
  assert.deepEqual(deduplicate([board,sample],Date.parse(sample.expiresAt)),[board]);
  for (const other of [remoteRow(boardUrl),remoteRow(ashby),remoteRow(lever+'?next=offsite'),
    remoteRow(lever,{company:'Other'}),remoteRow(lever,{location:'Toronto, Canada'}),
    remoteRow(lever,{position:'QA Analyst'}),remoteRow(undefined,{description:'Apply at '+lever})]) {
    assert.equal(deduplicate([other,sample],now).length,2);
  }
  for (const changed of [{workplace:'onsite'},{atsUrl:ashby},{verified:undefined}]) {
    assert.equal(deduplicate([board,{...sample,...changed}],now).length,2);
  }
  assert.ok(deduplicate([board,sample,{...sample,id:'b'.repeat(24)}],now).includes(board));
});

test('reindex writes trusted URLs into pages and regional indexes, restore rejects altered destinations',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-direct-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const rows=[sample,remoteRow(boardUrl)];
  const release=releaseId(timestamp,rows);
  const pages=await writeSegments(folder,release,rows);
  await writeFile(join(folder,'index.json'),JSON.stringify({...pages,discoveryVersion:5,release,refreshed:timestamp}));
  const next=await reindexLegacy(folder,now);
  for(const key of ['worldwide','canada','remote']) {
    for (const path of [next.segments[key][0],next.indexes[key]]) {
      const entries=JSON.parse(await readFile(join(folder,path),'utf8'));
      assert.equal(entries.length,2);
      for(const row of entries) {
        assert.equal(row.atsUrl,row.id===sample.id ? lever+'/apply' : undefined);
        assert.equal(resolveAtsUrl(row),row.atsUrl ?? '');
      }
    }
  }
  const altered=[{...sample,atsUrl:ashby}];
  const malicious=releaseId(timestamp,altered);
  const payload={release:malicious,refreshed:timestamp,segments:{worldwide:[malicious+'/worldwide-1.json']}};
  await assert.rejects(restoreDeployed({folder,now,fetcher:async url=>Response.json(
    url.endsWith('index.json') ? payload : altered,
  )}),/Invalid public listings/);
});

test('a pasted employer link keeps only a recognized posting identity', () => {
  const lever='https://jobs.lever.co/sample/10000000-0000-4000-8000-000000000000';
  assert.equal(pastedAtsLink(' '+lever+'/apply?utm_source=board#form '),lever);
  assert.equal(pastedAtsLink(lever+'/'),lever);
  assert.equal(pastedAtsLink('https://job-boards.greenhouse.io/sample/jobs/987654321?gh_src=abc'),'https://job-boards.greenhouse.io/sample/jobs/987654321');
  assert.equal(pastedAtsLink('https://jobs.ashbyhq.com/sample/20000000-0000-4000-8000-000000000000/application?x=1'),'https://jobs.ashbyhq.com/sample/20000000-0000-4000-8000-000000000000');
  for (const text of ['',null,'javascript:alert(1)',lever.replace('https','http'),lever.replace('jobs.','user:pass@jobs.'),
    'https://jobs.lever.co/sample','https://jobs.lever.co.example.com/sample/10000000-0000-4000-8000-000000000000','https://jobicy.com/jobs/1-a'])
    assert.equal(pastedAtsLink(text),'');
});
