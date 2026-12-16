import { atsFixture } from './queue-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { employmentType, employmentLabel, employmentOptions } from '../web/lib/employment.mjs';
import { matchesJob } from '../web/lib/jobs.mjs';
import { rankJobs } from '../web/lib/autopilot.mjs';
import { normalizeJobicy } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = '2026-12-14T00:00:00Z';
const base = { title:'QA Automation Engineer', type:'full-time', description:'Required SQL' };
const options = { role:'qa', type:'full-time' };

test('strict full-time results reject ambiguous, fixed-term and contract work including contradictory tags', () => {
  for (const [fields,expected] of [
    [{title:'Lead QA Engineer',description:'Choose your preferred form of contract.'},'mixed'],
    [{title:'Freelance QA Engineer',type:'contract'},'contract'],
    [{title:'QA Engineer - Freelance'},'freelance'],
    [{type:'contract'},'contract'], [{type:''},''], [{type:'temporary'},'temporary'],
    [{type:'freelance'},'freelance'], [{type:'part-time'},'part-time'],
    [{title:'QA Analyst (Contractor - 12 months)'},'contract'],
    [{title:'QA Engineer – Contract'},'contract'],
    [{title:'Contract Lead QA Engineer'},'contract'],
    [{description:'This role can be either full-time or contract.'},'mixed'],
    [{title:'Fixed-term SDET'},'contract'],
    [{title:'QA Engineer | Full-Time or Part-Time'},'mixed'],
    [{title:'QA Engineer - Temporary (9 months)'},'temporary'],
    [{title:'QA Engineer - 12-month contract'},'contract'],
    [{description:'Employment type: Full-time or contract, depending on client engagement'},'mixed'],
    [{description:'Job type: Full-time, Contract'},'contract'],
    [{description:'This is a 6 month contract.'},'contract'],
    [{description:'This role is a contract position.'},'contract'],
    [{description:'Engagement type: Independent contractor'},'contract'],
  ]) {
    const job = {...base,...fields};
    assert.equal(employmentType(job),expected,JSON.stringify(fields));
    assert.ok(!matchesJob(job,options));
    assert.ok(matchesJob(job,{role:'qa'}));
  }
});

test('mentions of contract testing, clients and benefits are not employment terms', () => {
  for(const description of [
    'Implement contract testing across microservices.',
    'Write API and contract tests. Collaborate with contractors.',
    'Experience in contract management and reviewing vendor contracts.',
    'Benefits depend on employment type (full-time, part-time, contract, etc).',
    'Job Type: Full-time, Permanent',
  ]) assert.ok(matchesJob({...base,description},options),description);
  assert.equal(employmentType({title:'Legal Operations and Contracts Manager',type:'full-time'}),'full-time');
});

test('titles and explicit declarations support overlooked schedules without guessing hours', () => {
  for (const [job,type] of [
    [{title:'Full Time Cook'},'full-time'],
    [{title:'SDET (Remote, Full-Time)'},'full-time'],
    [{title:'QA Engineer, Part-time, Toronto'},'part-time'],
    [{description:'This is a full time remote position.'},'full-time'],
    [{description:'Employment Type: Full-time'},'full-time'],
    [{title:'Engineering Intern (Summer 2027)'},'internship'],
    [{title:'Intern Software Engineer'},'internship'],
    [{title:'Customer Support (Seasonal)'},'seasonal'],
    [{title:'Test Engineer Co-op Student'},'co-op'],
    [{title:'Care Attendant - Casual'},'casual'],
    [{type:'Co Op'},'co-op'],[{type:'casual-ongoing'},'casual'],
    [{type:'Student Position'},'student'],
  ]) {
    assert.ok(employmentOptions.includes(type));
    assert.equal(employmentType(job),type,JSON.stringify(job));
    assert.ok(matchesJob({...base,type:'',...job},{type}));
    assert.equal(employmentType({...job,type}),type);
  }
  assert.equal(employmentLabel('student'),'Student position');
  assert.equal(employmentLabel('co-op'),'Co-op');
  assert.equal(employmentType({...base,title:'Software Engineer (Part-time)'}),'mixed');
  for(const title of ['Co-op Partnerships Lead','Casual Games Designer','Intern Program Manager',
    'Student Services','Senior Software Engineer in Test (Remote)']) {
    assert.equal(employmentType({title}),'',title);
  }
});

test('multi-tag feeds and mixed offers agree across compact index, details, and Auto Apply', t => {
  const source=sources.find(s=>s.id==='jobicy');
  const raw = {id:101,url:'https://jobicy.com/jobs/101-example',companyName:'Fixture',jobTitle:'Senior SDET',
    jobGeo:'Canada',jobTypeSlugs:['full-time'],jobDescription:'<p>Required SQL</p>'};
  for (const jobTypeSlugs of [['full-time','contract'],['contract','full-time']]) {
    const job=normalizeJobicy({...raw,jobTypeSlugs},source,now);
    assert.equal(job.type,'contract');
    assert.ok(matchesJob(job,{type:'contract',query:'Sdet'}));
  }
  const offer=normalizeJobicy({...raw,jobDescription:'Employment type: Full-time or contract'},source,now);
  const {description,...index} = offer;
  assert.equal(index.type,'mixed');
  assert.ok(!matchesJob(index,{query:'Sdet',type:'full-time'}));
  const prefs={type:'full-time',query:'Sdet',resume:'Required SQL',now:Date.parse(now)};
  assert.equal(rankJobs([atsFixture(t,{...offer,type:'full-time'})],prefs).total,0);
  assert.equal(rankJobs([atsFixture(t,normalizeJobicy(raw,source,now))],prefs).total,1);
});
