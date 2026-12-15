import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { matchesJob } from '../web/lib/jobs.mjs';
import { himalayasSource, normalizeHimalayas } from './himalayas.mjs';
import { deduplicate, normalizeJobicy, normalizeRemotive, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = '2026-12-15T01:00:00.000Z';
const time = Date.parse(now);
const companyName = 'Example QA', title = 'Senior Software Development Engineer in Test';
const guid = 'https://himalayas.app/companies/example/jobs/sample-qa';
const sourceText = 'Build automation for the ‘Accounts’ page. Contact qa@example.test for questions.';
const mirrored = 'Build automation for the ‘Accounts’page. Contact  for questions.\n\nOriginally posted on Himalayas';
const himalayas = (fields={})=>normalizeHimalayas({
  guid,applicationLink:guid+'?utm_source=api',pubDate:time/1000-25*86400,expiryDate:time/1000+86400,
  title,companyName,locationRestrictions:['Canada'],description:mirrored,employmentType:'Full Time',
  salaryPeriod:'annual',currency:'CAD',minSalary:100000,maxSalary:125000,...fields,
},{source:himalayasSource,now,normalize:normalizeRemotive});
const original = normalizeJobicy({
  id:1,url:'https://jobicy.com/jobs/1-sample-qa',companyName,jobTitle:title,jobGeo:'Canada',
  pubDate:'2026-12-14T01:00:00Z',jobDescription:sourceText,jobTypeSlugs:['full-time'],jobIndustry:['QA'],
  salaryPeriod:'yearly',salaryCurrency:'CAD',salaryMin:100000,salaryMax:125000,
},sources.find(source=>source.name==='Jobicy'),now);

test('an attributed mirror with a different posting date, email removal and inline quote spacing counts once',()=>{
  const mirror=himalayas();
  assert.match(original.description,/\[email on source page\]/);
  for(const pair of [[mirror,original],[original,mirror]]) assert.deepEqual(deduplicate(pair,time),[original]);
  const stale={...original,verified:'2026-12-01T00:00:00Z'};
  assert.deepEqual(deduplicate([stale,mirror],time),[mirror]);
  assert.equal(mirror.description,mirrored);
  assert.equal(mirror.applyUrl,guid+'?utm_source=api');
});

test('missing content, different duties or pay, and separate requisitions remain distinct',()=>{
  const mirror=himalayas();
  for (const change of [
    {description:mirrored.replace('Accounts','Billing')},
    {description:mirrored+'\nAdditional shift required.'},
    {salary:{...mirror.salary,interval:'month'}},
    {source:'Another board'}, // Only ignore the known footer on its own board.
  ]) assert.equal(deduplicate([original,{...mirror,...change}],time).length,2);
  assert.equal(deduplicate([{...original,description:'[email on source page]'},
    {...mirror,description:'Originally posted on Himalayas'}],time).length,2);
  const second=himalayas({guid:guid+'-2',applicationLink:guid+'-2'});
  assert.deepEqual(deduplicate([mirror,original,second],time),[original,second]);
});

test('a previous release is deduplicated in place in the build copy without changing verification or source records',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-board-mirrors-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const read=async path=>JSON.parse(await readFile(join(folder,path),'utf8'));
  const fresh=himalayas({pubDate:time/1000-3600});
  const other=himalayas({guid:guid+'-other',applicationLink:guid+'-other',title:'Another role',pubDate:time/1000-7200});
  const rows=[fresh,other,original],release=releaseId(now,rows);
  const files=await writeSegments(folder,release,rows);
  const old={...files,refreshed:now,release,discoveryVersion:1,sourceChecks:{Jobicy:now,Himalayas:now}};
  await writeFile(join(folder,'index.json'),JSON.stringify(old));
  const current=await reindexLegacy(folder,time);
  assert.notEqual(current.release,release);
  assert.equal(current.previousRelease,release);
  assert.deepEqual(current.sourceChecks,old.sourceChecks);
  assert.equal(current.refreshed,now);
  assert.equal(current.newestPosted,other.posted);
  assert.equal((await read(old.segments.worldwide[0])).length,3);
  for(const segment of ['canada','remote','worldwide']) {
    for(const file of [current.indexes[segment],current.segments[segment][0]]) {
      const result=await read(file);
      assert.deepEqual(result.map(j=>j.id),[other.id,original.id]);
      assert.equal(result[1].applyUrl,original.applyUrl);
      assert.equal(result[1].verified,now);
    }
  }
  assert.equal((await reindexLegacy(folder,time)).release,current.release);
});

test('hourly pay and contract testing do not imply contract employment or permanent status',()=>{
  for (const [minSalary,maxSalary] of [[50,53],[42,47]]) {
    const data={salaryPeriod:'hourly',minSalary,maxSalary,description:'Implement contract testing across distributed services.'};
    const row=himalayas(data);
    assert.equal(row.type,'full-time');
    assert.equal(row.discovery.commitment,undefined);
    assert.equal(row.salary.interval,'hour');
    assert.ok(matchesJob(row,{type:'full-time',currency:'CAD',payPeriod:'hour'},time));
    assert.ok(!matchesJob(row,{type:'contract'},time));
    assert.equal(himalayas({...data,employmentType:'Contractor'}).type,'contract');
    assert.equal(himalayas({...data,description:'This is a contract role.'}).type,'contract');
  }
});
