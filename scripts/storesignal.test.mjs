import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRemotive } from './refresh.mjs';
import { collectStoresignal, storesignalSource as source, validStoresignal } from './storesignal.mjs';
import { validPosting } from './sources.mjs';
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
async function collect(text,metadata=meta,previous=new Map()) {
  const read=async (url,raw)=>{
    if (url===source.endpoint && !raw) return metadata;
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

test('StoreSignal caps the sample after prioritizing Canada and QA',async()=>{
  const jobs=Array.from({length:650},(_,i)=>fixture(i+1));
  jobs.push(fixture(700,{location:'Calgary',country:'CA',postedAt:''}),fixture(701,{title:'QA Engineer',postedAt:''}));
  const rows=await collect(lines(jobs));
  assert.equal(rows.length,650);
  assert.equal(rows[0].sourceId,fixture(700).id);
  assert.equal(rows[1].sourceId,fixture(701).id);
});
