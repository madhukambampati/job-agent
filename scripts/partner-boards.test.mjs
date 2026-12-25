import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partnerFor, validatePartners } from '../extension/employer-target.mjs';
import { collectEmployer } from './employer-collector.mjs';
import { approvedSource, employerSource } from './employer-source.mjs';
import { normalizeRemotive } from './refresh.mjs';
import { validPosting } from './sources.mjs';

// All reads are injected in memory. Never contact this illustrative host.
const origin = 'https://hiring.synthetic-test-employer.ca';
const company = 'Synthetic Employer';
const now = '2026-12-15T03:00:00.000Z';
const grant = {enabled:true,commercialReuse:true,staticSnapshots:true,platform:'careerkit',board:'sample',
  company,origin,rights:origin+'/rights',reviewed:'2025-01-01',expires:'2099-01-01T00:00:00.000Z',minMinutes:120};
const source = employerSource(grant);
const row = {id:'QA-01',title:'Quality Engineer',description:'<p>Experience with Playwright required.</p>',
  location:'Toronto, Canada',active:true};
const feed = {version:1,company,complete:true,jobs:[row]};
const collect = (data,options={}) => collectEmployer({source,now,normalize:normalizeRemotive,
  read:async url=>{assert.equal(url,origin+'/jobs/careerkit.json');return data;},...options});

test('dedicated feeds require explicit publication rights and a canonical employer origin',()=>{
  assert.ok(Object.isFrozen(source) && source.siteOnly && approvedSource(source));
  assert.equal(source.name,company+' via AspirantsForYou (sample)');
  assert.equal(source.id,'careerkit-sample');
  for (const changes of [
    {enabled:false},{commercialReuse:false},{staticSnapshots:false},{minMinutes:119},{board:'../bad'},
    {rights:origin+'/../other'},{reviewed:'2026-02-31'},{expires:undefined},{expires:'2026-01-01'},
    {expires:'2025-01-01T00:00:00.000Z'},{expires:'2027-02-29T00:00:00.000Z'},
    {endpoint:origin+'/alternative'},{approval:'abc'},{company:company+' '},
  ]) assert.throws(()=>employerSource({...grant,...changes}),/approval/);
  for (const invalid of [
    'https://hiring.example.test','http://example.ca','https://127.0.0.1','https://jobs.lever.co',
    'https://job-boards.greenhouse.io','https://jobs.ashbyhq.com','https://jobs.smartrecruiters.com',
    'https://example.myworkdayjobs.com','https://hiring.icims.com','https://himalayas.app',
    'https://remoteok.com','https://synthetic.pages.dev',origin+'/path',origin+'/',origin+':443',origin+'?query',
  ]) assert.throws(()=>employerSource({...grant,origin:invalid}),/approval/);
});

test('a valid feed grants publication only and derives exact direct URLs without intake permission',async()=>{
  const expiresAt='2027-01-01T00:00:00.000Z';
  const [job] = await collect({...feed,jobs:[{...row,workplace:'hybrid',employmentType:'full-time',posted:now,expiresAt}]});
  assert.equal(job.applyUrl,origin+'/jobs/QA-01');
  assert.equal(job.sourceId,row.id);
  assert.equal(job.source,source.name);
  assert.equal(job.company,company);
  assert.equal(job.directEmployer,true);
  assert.equal(job.posted,now);
  assert.equal(job.expiresAt,expiresAt);
  assert.equal(job.type,'full-time');
  assert.equal(job.workplace,'hybrid');
  assert.deepEqual(job.countries,['canada']);
  assert.equal(job.description,'Experience with Playwright required.');
  assert.ok(validPosting(source,job));
  assert.equal(partnerFor(validatePartners([]),job.applyUrl,job.company),undefined);
  for (const changes of [{applyUrl:job.applyUrl+'?ref=123'},{applyUrl:job.applyUrl+'/apply'},
    {applyUrl:'https://elsewhere.test/jobs/QA-01'},{sourceId:'QA-02'},{company:'Unrelated'},{source:'Another feed'}])
    assert.equal(validPosting(source,{...job,...changes}),false);
});

test('a publication grant must still be valid at read and at validation, even for cached listings',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(now)});
  const expiring = employerSource({...grant,expires:'2026-12-15T03:00:01.000Z'});
  const [job] = await collect(feed,{source:expiring});
  assert.ok(validPosting(expiring,job));
  const neverRead=async()=>assert.fail('Should reject before reading');
  await assert.rejects(collect(feed,{source:{...source},read:neverRead}),/Unapproved/);
  await assert.rejects(collect(feed,{source:expiring,now:expiring.expires,read:neverRead}),/Unapproved/);
  await assert.rejects(collect(feed,{source:employerSource({...grant,reviewed:'2027-01-01'}),read:neverRead}),/Unapproved/);
  await assert.rejects(collect(feed,{source:expiring,read:async()=>{
    t.mock.timers.tick(1000);
    return {...feed,jobs:[]};
  }}),/Unapproved/);
  await assert.rejects(collect(feed,{source:expiring,read:neverRead}),/Unapproved/);
  assert.equal(validPosting(expiring,job),false);
});

test('only complete, company-bound snapshots with valid rows can replace a feed',async()=>{
  for (const invalid of [{...feed,version:2},{...feed,complete:false},{...feed,company:'Mismatch'},
    {...feed,extra:1},{...feed,jobs:Array(251).fill(row)},{...feed,jobs:[row,{...row,active:false}]}])
    await assert.rejects(collect(invalid),/incomplete/);
  for (const changes of [{id:1},{id:'a'.repeat(101)},{id:'../role'},{id:'job?ref=abc'},
    {id:'_job'},{id:'qa%2F1'},{id:'job#ref'},{url:origin+'/jobs/QA-01'},{active:'true'},
    {active:undefined},{workplace:'mixed'},{employmentType:'any'},{location:null},{description:' '},
    {posted:'2026-02-30T12:00:00Z'},{posted:now,expiresAt:now},{expiresAt:null},{title:''}])
    await assert.rejects(collect({...feed,jobs:[row,{...row,id:'other',...changes}]}),/incomplete/);
});

test('retire removed, inactive and expired listings, skipping future and preserving absent dates',async()=>{
  assert.deepEqual(await collect({...feed,jobs:[]}),[]);
  const jobs = await collect({...feed,jobs:[row,{...row,id:'Inactive',active:false},
    {...row,id:'Expired',expiresAt:now},{...row,id:'Future',posted:'2027-01-01T00:00:00Z'}]});
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].sourceId,row.id);
  assert.equal(jobs[0].posted,undefined);
  assert.equal(jobs[0].expiresAt,undefined);
});
