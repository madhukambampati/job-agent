import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectJobtech, jobtechSource as source, validJobtech } from './jobtech.mjs';
import { deduplicate, normalizeRemotive } from './refresh.mjs';
import { validPosting } from './sources.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { isExpired } from '../web/lib/jobs.mjs';

const now = '2026-12-15T08:00:00.000Z';
const url = 'https://hitachi.wd1.myworkdayjobs.com/hitachi/job/Sweden/Fixture-Tester_R0000000';
const requirements = 'How you’ll make an impact\nDevelop Playwright tests and document defects in the test environment.\nYour background\nExperience in software testing and automation.';
const fixture = {
  id:'91000000', headline:'Fixture Test Engineer', removed:false,
  employer:{name:'Hitachi Energy Sweden AB',organization_number:'5560297029'},
  workplace_address:{country:'Sverige',municipality:'Västerås'},
  working_hours_type:{label:'Heltid'},
  application_details:{url,email:'private@example.test'},
  publication_date:'2026-12-14T10:00:00', last_publication_date:'2026-12-30T23:59:59',
  application_deadline:'2026-12-25T23:59:59',
  description:{text:'Intro omitted\n'+requirements+'\nMore about us\nRecruiter private@example.test, +46 000 00 00'},
};
const run = (hits,options={})=>collectJobtech({source,now,normalize:normalizeRemotive,read:async endpoint=>{
  assert.equal(endpoint,source.endpoint);
  return {total:{value:hits.length},hits};
},...options});

test('JobTech uses a bounded public search, direct Workday links, real hours and role excerpts only',async()=>{
  assert.equal(new URL(source.endpoint).hostname,'jobsearch.api.jobtechdev.se');
  assert.ok(source.direct && source.siteOnly && source.maxPages===1 && source.minMinutes>=300);
  assert.doesNotMatch(source.fields,/contact|email|phone|logo|formatted/);
  const [job] = await run([fixture]);
  assert.ok(validPosting(source,job));
  assert.equal(job.applyUrl,url);
  assert.equal(resolveAtsUrl(job),url);
  assert.equal(job.sourceId,fixture.id);
  assert.equal(job.company,fixture.employer.name);
  assert.equal(job.description,requirements);
  assert.doesNotMatch(JSON.stringify(job),/private@example|\+46|000 00 00|Intro omitted/);
  assert.ok(job.directEmployer && job.descriptionTruncated);
  assert.equal(job.workplace,'');
  assert.equal(job.location,'Västerås, Sweden');
  assert.deepEqual(job.countries,['sweden']);
  assert.equal(job.type,'full-time');
  assert.equal(job.posted,'2026-12-14T09:00:00.000Z');
  assert.ok(!isExpired(job,Date.parse(now)+86_399_999));
  assert.ok(isExpired(job,Date.parse(now)+86_400_000));
  const later = '2026-12-15T16:00:00.000Z';
  const [again] = await run([fixture],{now:later,previous:new Map([[job.id,job]])});
  assert.equal(again.id,job.id);
  assert.equal(again.firstDiscovered,now);
  assert.equal(again.verified,later);
});

test('JobTech respects Swedish daylight time and the earliest deadline, drops removed, unsafe or stale postings',async()=>{
  const [summer] = await run([{...fixture, publication_date:'2026-07-01T11:30:00', working_hours_type:{label:'Deltid'},
    last_publication_date:'2026-12-15T12:00:00',application_deadline:'2026-12-15T14:00:00'}]);
  assert.equal(summer.posted,'2026-07-01T09:30:00.000Z');
  assert.equal(summer.expiresAt,'2026-12-15T11:00:00.000Z');
  assert.equal(summer.type,'part-time');
  const [early] = await run([{...fixture,application_deadline:'2026-12-15T10:00:00'}]);
  assert.equal(early.expiresAt,'2026-12-15T09:00:00.000Z');
  assert.deepEqual(await run([]),[]);
  for (const change of [{removed:true}, {application_deadline:'2026-12-15T09:00:00'}, {publication_date:'2026-12-17T00:00:00'},
    {publication_date:'2026-03-29T02:30:00'}, {publication_date:'2026-10-25T02:15:00'}, {last_publication_date:'2026-02-30T12:00:00'},
    {workplace_address:{country:'Other'}}, {employer:{...fixture.employer,organization_number:'other'}}, {description:{text:'Unknown layout'}},
    {headline:'<img>'}, ...['private@example.test','+46 888 99 77','Recruiter Example','<script>','https://example.test']
      .map(value=>({description:{text:requirements+'\n'+value}}))]) {
    assert.deepEqual(await run([{...fixture,...change}]),[]);
  }
});

test('JobTech restore verifies tenant, public requisition path, bounded lifetime, and role excerpt',async()=>{
  const [job] = await run([fixture]);
  const {description,...index} = job;
  assert.equal(resolveAtsUrl({...index,detailPath:'a'.repeat(24)+'/sweden-1.json'}),url);
  assert.ok(validJobtech({...index,detailPath:'a'.repeat(24)+'/sweden-1.json'}));
  assert.ok(!validJobtech(index));
  for (const change of [{company:'Other'},{company:'Lyten AB'}, {sourceId:'wrong'}, {directEmployer:false},
    {description:description+'\nprivate@example.test'}, {expiresAt:'2026-12-16T08:00:01Z'}, {location:'Canada'},
    {sourceSnapshot:'2026-12-16T08:00:00Z'}, {posted:'2026-12-16T08:00:01Z'}]) {
    assert.equal(validPosting(source,{...job,...change}),false);
  }
  for (const applyUrl of [url+'?token=other',url+'/apply',url+'#login',url.replace('.com','.com.example.test'),
    url.replace('https:','http:'),url.replace('wd1','wd2'),url.replace('/job/','/login/'),url.replace('Sweden','%2F..'),
    url.replace('Sweden','..'),url.replace('R0000000','other')]) {
    assert.equal(validPosting(source,{...job,applyUrl}),false);
    assert.deepEqual(await run([{...fixture,application_details:{url:applyUrl}}]),[]);
  }
});

test('JobTech rejects incomplete responses, repeated IDs, and changes to the fixed request',async()=>{
  for (const response of [{},null,{total:{value:1},hits:[]},{total:{value:101},hits:Array(101).fill(fixture)}])
    await assert.rejects(run([],{read:async()=>response}),/Incomplete/);
  await assert.rejects(run([fixture,fixture]),/Invalid/);
  for (const option of [{endpoint:url},{fields:'*'}])
    await assert.rejects(run([],{source:{...source,...option},read:async()=>assert.fail('unexpected fetch')}),/Unapproved/);
});

test('Swedish SmartRecruiters excerpts are bound to the confirmed company and tenant, excluding contact and tracking data',async()=>{
  const suffix='?oga=true&trid=aaaaaaaa-0000-1111-2222-cccccccccccc';
  const targets = [
    {company:'H & M Hennes & Mauritz GBC AB',number:'5560701715',tenant:'HMGroup',heading:'About the Role',stop:'WHY JOIN US'},
    {company:'AFRY AB',number:'5561206474',tenant:'AFRY',heading:'Your responsibilities',stop:'Additional Information'},
  ];
  for (const {company,number,tenant,heading,stop} of targets) {
    const url='https://jobs.smartrecruiters.com/'+tenant+'/744000000000001-fixture-software-engineer';
    const text=requirements.replace('How you’ll make an impact',heading);
    const input={...fixture,employer:{name:company,organization_number:number},
      application_details:{url:url+(tenant==='AFRY'?suffix:'')},
      description:{text:'Company intro\n'+text+'\n'+stop+'\nContact jobs@example.test'}};
    assert.ok(new URL(source.endpoint).searchParams.getAll('employer').includes(number));
    const [job]=await run([input]);
    assert.equal(job.description,text);
    assert.equal(job.applyUrl,url);
    assert.equal(resolveAtsUrl(job),url);
    const {description,...index}=job;
    assert.equal(resolveAtsUrl({...index,detailPath:'a'.repeat(24)+'/sweden-1.json'}),url);
    assert.doesNotMatch(JSON.stringify(job),/jobs@example|trid|Company intro/);
    assert.equal(validJobtech({...job,applyUrl:url+suffix}),false);
    assert.deepEqual(await run([{...input,employer:{...input.employer,organization_number:'5560297029'}}]),[]);
    for (const unsafe of [url+'/apply', url.replace(tenant,'Other'),url.replace('com/','com.invalid/'),
      url+'?next=example.org',url+suffix+'&next=external',url+'#form',url.replace('744000000000001','id')]) {
      assert.equal(validJobtech({...job,applyUrl:unsafe}),false);
      assert.deepEqual(await run([{...input,application_details:{url:unsafe}}]),[]);
    }
  }
});

test('when two validated publishers agree on the requisition, prefer the intact permitted excerpt',async()=>{
  const url='https://jobs.smartrecruiters.com/AFRY/744000000000001-fixture-software-engineer';
  const [job]=await run([{...fixture,employer:{name:'AFRY AB',organization_number:'5561206474'},application_details:{url}}]);
  const summary={...job,id:'b'.repeat(24),source:'StoreSignal fresh jobs sample',sourceId:'smartrecruiters:afry:744000000000001',
    metadataOnly:true,description:'',descriptionTruncated:false,posted:undefined,expiresAt:'2026-12-17T08:00:00.000Z'};
  assert.equal(resolveAtsUrl(summary),url);
  assert.deepEqual(deduplicate([summary,job],Date.parse(now)),[job]);
  assert.deepEqual(deduplicate([job,summary],Date.parse(now)),[job]);
  for (const change of [{title:'Different role'},{location:'Other city, Sweden'},{type:'part-time'},{sourceId:'invalid'}]) {
    assert.equal(deduplicate([job,{...summary,...change}],Date.parse(now)).length,2);
  }
});
