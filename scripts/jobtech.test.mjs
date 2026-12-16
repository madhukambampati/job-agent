import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectJobtech, jobtechSource as source, validJobtech } from './jobtech.mjs';
import { normalizeRemotive } from './refresh.mjs';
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
