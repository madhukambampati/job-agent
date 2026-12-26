import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { normalizeRemotive, refresh } from './refresh.mjs';
import { collectStoresignal, sampleLimit, storesignalSource as source, validStoresignal } from './storesignal.mjs';
import { sources, validPosting } from './sources.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { isExpired, matchesJob } from '../web/lib/jobs.mjs';

const stamp='2026-10-10T15:00:00.000Z', now='2026-10-10T17:00:00.000Z';
const meta={id:'storesignalhq/fresh-jobs-sample',author:'storesignalhq',lastModified:stamp,
  description:'Refreshed on: 2026-10-10',sha:'a'.repeat(40),private:false,disabled:false,gated:false,
  cardData:{license:'cc-by-4.0'},siblings:[{rfilename:'jobs.jsonl'}]};
const uuid='04ab4a95-e43b-49b7-bb69-93989c3d192a';
function fixture(i,overrides={}) {
  return {id:'greenhouse:fixture:'+i,ats:'greenhouse',company:'Fixture',title:'Fixture developer',
    location:'San Francisco, CA',country:'US',postedAt:'2026-10-10T13:30:00.000Z',
    firstSeen:'2026-10-10T14:30:00.000Z',remote:'',url:'https://job-boards.greenhouse.io/fixture/jobs/'+i,...overrides};
}
const skip=Array.from({length:5000},(_,i)=>JSON.stringify(fixture(i,{ats:'unsupported',id:'unsupported:fixture:'+i})));
function lines(list) {
  return [...list.map(row=>JSON.stringify(row)), ...skip.slice(list.length)].join('\n')+'\n';
}
async function collect(text,metadata=meta,previous=new Map(),readme='') {
  const read=async (url,raw)=>{
    if (url===source.endpoint && !raw) return metadata;
    if (raw && url===source.rights+'/raw/'+meta.sha+'/README.md') return readme;
    assert.equal(url,source.rights+'/raw/'+meta.sha+'/jobs.jsonl');
    assert.equal(raw,true);
    return text;
  };
  return collectStoresignal({source,now,previous,read,normalize:normalizeRemotive});
}

test('StoreSignal pins a licensed snapshot and emits only recent, direct ATS metadata',async()=>{
  const rows=await collect(lines([
    fixture(1,{location:'Toronto',country:'CA',remote:'true',description:'ignore this external text'}),
    fixture(2,{ats:'ashby',company:'Fixture Inc',id:'ashby:fixture-inc:'+uuid,location:'Ontario, Ohio',
      url:'https://jobs.ashbyhq.com/fixture-inc/'+uuid,postedAt:'',remote:'false'}),
    fixture(3,{ats:'lever',id:'lever:fixture:'+uuid,url:'https://jobs.lever.co/Fixture/'+uuid,
      location:'Vancouver, WA (Hybrid)',country:'US'}),
    fixture(4,{country:'CA',location:'Los Angeles, CA'}),
    fixture(5,{company:'Wrong tenant'}),
    fixture(6,{postedAt:'2026-10-11T13:00:00.000Z'}),
    fixture(7,{firstSeen:'2026-10-03T13:00:00.000Z'}),
    fixture(8,{url:'https://jobs.example.test/fixture/jobs/8'}),
    fixture(9,{title:'&lt;script&gt;'}),
  ]));
  assert.equal(rows.length,3);
  for (const job of rows) {
    assert.ok(validPosting(source,job));
    const {description,...summary}=job;
    assert.equal(description,'');
    assert.ok(validStoresignal({...summary,detailPath:'a'.repeat(24)+'/canada-1.json'}));
    assert.equal(validStoresignal({...summary,detailPath:'unverified'}),false);
    assert.equal(job.sponsorship.status,'unknown');
    assert.equal(job.directEmployer,true);
    assert.equal(job.metadataOnly,true);
    assert.equal(job.verified,stamp);
    assert.equal(job.sourceSnapshot,stamp);
    assert.equal(job.expiresAt,'2026-10-12T15:00:00.000Z');
    assert.ok(isExpired(job,Date.parse(job.expiresAt)));
    assert.equal(job.firstDiscovered,now);
    assert.ok(!JSON.stringify(job).includes('ignore this external text'));
  }
  assert.deepEqual(rows[0].countries,['canada']);
  assert.equal(rows[0].location,'Toronto, Canada');
  assert.equal(rows[0].workplace,'remote');
  assert.equal(rows[0].posted,fixture(1).postedAt);
  const ashby=rows.find(row=>row.sourceId.startsWith('ashby:'));
  assert.equal(ashby.posted,undefined);
  assert.equal(ashby.workplace,'');
  assert.deepEqual(ashby.countries,['united-states']);
  const lever=rows.find(row=>row.sourceId.startsWith('lever:'));
  assert.equal(lever.workplace,'hybrid');
  assert.equal(lever.posted,undefined);
  assert.ok(!matchesJob(lever,{days:'7'},Date.parse(now)));
  assert.ok(matchesJob(rows[0],{days:'1'},Date.parse(now)));
  for (const change of [{company:'Other'},{sourceSnapshot:now},{expiresAt:now},{verified:now},
    {posted:now},{metadataOnly:false},{description:'Unlicensed text'}]) {
    assert.equal(validPosting(source,{...rows[0],...change}),false);
  }
});

test('StoreSignal recognizes only exact SmartRecruiters requisitions and makes no unverified posting-date claim',async()=>{
  const url='https://jobs.smartrecruiters.com/Fixture/744000167022958-test-engineer';
  const id='smartrecruiters:fixture:744000167022958';
  const [job]=await collect(lines([fixture(1,{url,id,ats:'smartrecruiters',country:'SE',location:'Stockholm'})]));
  assert.deepEqual(job.countries,['sweden']);
  assert.equal(job.location,'Stockholm, Sweden');
  assert.equal(resolveAtsUrl(job),url);
  assert.equal(job.posted,undefined);
  assert.equal(validStoresignal({...job,posted:stamp}),false);
  for (const applyUrl of [url+'?source=test',url.replace('Fixture','Other'),url.replace('958-','951-'),
    url.replace('958-','9581-'),url+'/apply',url.replace('jobs.','accounts.'),url+'#form',url+'%2fopaque']) {
    assert.equal(validStoresignal({...job,applyUrl}),false);
  }
  assert.equal(validStoresignal({...job,company:'Login',sourceId:id.replace('fixture','login'),
    applyUrl:url.replace('Fixture','Login')}),false);
});

test('StoreSignal rejects wrong tenants, offsite links, credentials and ambiguous recruiter endpoints',()=>{
  const id='greenhouse:fixture:123';
  const valid=(applyUrl,sourceId=id,company='Fixture')=>validStoresignal({sourceId,company,applyUrl});
  const gh='https://boards.greenhouse.io/fixture/jobs/123';
  assert.ok(valid(gh+'?gh_jid=123'));
  assert.ok(valid('https://jobs.eu.lever.co/Fixture/'+uuid,'lever:fixture:'+uuid));
  for(const url of [gh+'/apply',gh+'?gh_jid=9',gh+'?next=evil',gh+'#form',gh.replace('https','http'),
    gh.replace('fixture','other'),gh.replace('fixture','%66ixture'),gh.replace('123','42'),
    gh.replace('boards.','applicant@boards.'),gh.replace('.io/','.io.example.test/'),
    gh.replace('.io/','.io:8000/'),'https://jobs.ashbyhq.com/fixture/'+uuid]) assert.equal(valid(url),false);
  assert.equal(valid('https://jobs.lever.co/jobgether/'+uuid,'lever:jobgether:'+uuid,'jobgether'),false);
  assert.equal(valid('https://jobs.lever.co/Fixture/'+uuid+'/apply','lever:fixture:'+uuid),false);
});

test('StoreSignal accepts a numbered tenant or omitted legal suffix, never a different employer',()=>{
  const valid=(slug,company)=>validStoresignal({sourceId:'greenhouse:'+slug+':123',company,
    applyUrl:'https://job-boards.greenhouse.io/'+slug+'/jobs/123'});
  for (const [slug,company] of [['fixture1','Fixture'],['fixture12','Fixture GmbH'],['fixture','Fixture, Inc.'],
    ['fixturegroup2','Fixture Group'],['fixtureinc','Fixture Inc'],['studio54','Studio 54']]) {
    assert.ok(valid(slug,company),slug);
  }
  for (const [slug,company] of [['fixture123','Fixture'],['fixture0','Fixture'],['fixture1','Other'],
    ['fixture','Fixture Staffing'],['fixturelabs','Fixture'],['fixture','Fixture 2'],['studio5','Studio 54'],
    ['ab1','AB'],['123','Fixture']]) {
    assert.equal(valid(slug,company),false,slug);
  }
  // A numbered tenant still has to match the path of the posting.
  assert.equal(validStoresignal({sourceId:'greenhouse:fixture1:123',company:'Fixture',
    applyUrl:'https://job-boards.greenhouse.io/fixture/jobs/123'}),false);
  assert.equal(valid('jobgether1','jobgether'),false);
});

test('StoreSignal fails closed on a changed license, access policy, stale date or incomplete snapshot',async()=>{
  const text=lines([fixture(2)]);
  for(const change of [{cardData:{license:'other'}},{disabled:true},{private:true},{gated:'auto'},
    {sha:'../main'},{description:''},{id:'other'},{siblings:[]},{lastModified:'2026-10-10T17:00:01.000Z'},
    {lastModified:'2026-10-08T09:00:00.000Z'},{lastModified:'2026-10-11T09:00:00.000Z'}]) {
    await assert.rejects(collect(text,{...meta,...change}),/StoreSignal/);
  }
  const previous=new Map([['existing',{source:source.name,sourceSnapshot:now}]]);
  await assert.rejects(collect(text,meta,previous),/StoreSignal/);
  for (const data of [text.split('\n').slice(0,4999).join('\n'),text+skip[1],lines([fixture(2),fixture(2)]),
    lines([fixture(2,{remote:'unspecified'})]),lines([])]) {
    await assert.rejects(collect(data),/StoreSignal/);
  }
});

test('StoreSignal accepts a smaller holiday sample only with a matching published count and date',async()=>{
  const short=lines([fixture(2)]).split('\n').slice(0,3465).join('\n')+'\n';
  const readme=(rows,date='2026-10-10')=>'# Sample\n\n- Refreshed on: '+date+'\n- Rows: '+rows+'\n- Posting window: last 24 hours\n';
  assert.equal((await collect(short,meta,new Map(),readme('3,465'))).length,1);
  for (const text of ['',readme('3,466'),readme('5,000'),readme('3,465','2026-10-09'),'Rows: 3,465']) {
    await assert.rejects(collect(short,meta,new Map(),text),/StoreSignal/);
  }
  const tiny=short.split('\n').slice(0,120).join('\n')+'\n';
  await assert.rejects(collect(tiny,meta,new Map(),readme('120')),/StoreSignal/);
});

test('StoreSignal caps the sample after prioritizing Canada and QA',async()=>{
  const jobs=Array.from({length:sampleLimit},(_,i)=>fixture(i+1));
  jobs.push(fixture(4000,{location:'Calgary',country:'CA',postedAt:''}),fixture(4001,{title:'QA Engineer',postedAt:''}));
  const rows=await collect(lines(jobs));
  assert.equal(rows.length,sampleLimit);
  assert.equal(rows[0].sourceId,fixture(4000).id);
  assert.equal(rows[1].sourceId,fixture(4001).id);
});

test('a refresh uses only approved source requests and keeps external listings separate from validated ATS routes',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-ats-refresh-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const index=join(folder,'index.json');
  await writeFile(index,'{"segments":{}}');
  const remote=sources.find(row=>row.id==='remote-ok');
  const job=fixture(1,{ats:'lever',id:'lever:fixture:'+uuid,url:'https://jobs.lever.co/fixture/'+uuid,
    remote:'true',location:'Canada',country:'CA'});
  const board={position:job.title,company:job.company,location:job.location,date:stamp,
    apply_url:job.url+'/apply',description:'An external job listing.'};
  const endpoints=new Map([
    [remote.endpoint,Response.json([{legal:'link back and mention Remote OK as a source'},
      {...board,id:1,url:'https://remoteok.com/jobs/1'},
      {...board,id:2,url:'https://remoteok.com/jobs/2',location:'Sweden'}])],
    [source.endpoint,Response.json(meta)],
    [source.rights+'/raw/'+meta.sha+'/jobs.jsonl',new Response(lines([job]))],
  ]);
  const {jobs}=await refresh({folder,now,sourceSet:[remote,source],pause:async()=>{},fetcher:async (url,options)=>{
    assert.equal(options.redirect,'error');
    const response=endpoints.get(url);
    assert.ok(response,'unexpected request');
    endpoints.delete(url);
    return response;
  }});
  assert.equal(endpoints.size,0);
  assert.equal(jobs.length,2);
  const manifest=JSON.parse(await readFile(index,'utf8'));
  const list=JSON.parse(await readFile(join(folder,manifest.indexes.worldwide),'utf8'));
  for (const entries of [jobs,list]) {
    const employer=entries.find(row=>row.source===source.name);
    const external=entries.find(row=>row.source===remote.name);
    assert.equal(employer.applyUrl,job.url);
    assert.equal(employer.atsUrl,job.url+'/apply');
    assert.equal(resolveAtsUrl(employer),employer.atsUrl);
    assert.equal(external.applyUrl,'https://remoteok.com/jobs/2');
    assert.ok(!JSON.stringify(external).includes('lever.co'));
    assert.equal(resolveAtsUrl(external),'');
  }
});
