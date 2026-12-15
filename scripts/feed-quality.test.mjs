import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matchesJob } from '../web/lib/jobs.mjs';
import { himalayasSource, normalizeHimalayas } from './himalayas.mjs';
import { deduplicate, normalizeJobicy, normalizeRemoteOk, normalizeRemotive, plainText, refresh } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = '2026-12-13T13:00:00.000Z';
const [remotive, remoteOk, jobicy] = sources;
const title = 'Director, Production Engineering';
const description = 'Oversee reliability and production operations.';
const posting = (fields = {}) => normalizeJobicy({
  id:1, jobTitle:title, companyName:'Example &#038; Partners', url:'https://jobicy.com/jobs/1-example',
  jobDescription:description, jobGeo:'Canada', jobTypeSlugs:['full-time'],
  salaryMin:120000, salaryMax:130000, salaryPeriod:'yearly', salaryCurrency:'CAD', ...fields,
}, jobicy, now);
const mirror = normalizeRemoteOk({
  id:2, position:title, company:'Example & Partners', url:'https://remoteok.com/jobs/2',
  description:'Oversee reliability\n  and production operations.', location:'Canada Only',
}, remoteOk, now);

test('board text decodes common, decimal and hex entities without changing the destination', () => {
  const job = posting({companyName:'Q&amp;A &#038; G&#x26;T &amp;#8217;26'});
  assert.equal(job.company,"Q&A & G&T ’26");
  assert.ok(job.search.includes(job.company.toLowerCase()));
  assert.equal(job.applyUrl,'https://jobicy.com/jobs/1-example');
  assert.equal(plainText('&#60;script&#62;unsafe&#60;/script&#62;R&amp;D'), 'R&D');
  assert.equal(posting({companyName:'Demo &#x110000;&#xD800;&#0;'}).company,'Demo ���');
});

test('shared description and equivalent country retain the more informative attributed posting in either source order', () => {
  const job = posting();
  assert.deepEqual(deduplicate([mirror, job]), [job]);
  assert.deepEqual(deduplicate([job, mirror]), [job]);
  for (const change of [
    { location:'Toronto, Canada' }, { location:'Canada, USA' }, { location:'USA Only' },
    { title:'Director, Engineering' }, { description:'Operate a separate team.' },
    { type:'contract' }, { source:job.source }, { salary:{...job.salary,currency:'USD'} },
  ]) assert.equal(deduplicate([job,{...mirror,...change}]).length, 2, JSON.stringify(change));
});

test('single pay quotes keep the exact period and amount on both structured providers', () => {
  const hourly = posting({salaryPeriod:'hourly', salaryMin:80, salaryMax:80});
  const guid = 'https://himalayas.app/companies/example/jobs/1';
  const canadian = normalizeHimalayas({
    guid, applicationLink:guid, expiryDate:1_900_000_000, companyName:'Testing', title,
    description, locationRestrictions:['Canada'], salaryPeriod:'hourly', minSalary:80, maxSalary:80, currency:'CAD',
  }, {source:himalayasSource, now, normalize:normalizeRemotive});
  for (const row of [hourly,canadian]) {
    assert.equal(row.salaryText,'CAD 80 / hour');
    assert.equal(row.salary.min,80);
    assert.ok(!matchesJob(row,{currency:'CAD',minSalary:'1'}));
  }
});

test('conflicting amounts are withheld and a foreign location never supplies a currency', () => {
  const fields = {jobGeo:'Tokyo, Japan',salaryCurrency:'USD',salaryMin:7800000,salaryMax:11900000};
  for (const row of [
    posting(fields), posting({...fields, jobDescription:'Salary 7,800,000–11,900,000 JPY'}),
    posting({jobDescription:'Pay: USD 120,000 – 130,000'}),
    posting({jobDescription:'Annual pay ¥120,000–130,000'}),
  ]) {
    assert.equal(row.salary, undefined);
    assert.equal(row.salaryText,'');
    assert.ok(!matchesJob(row,{currency:'USD',minSalary:'1'}));
  }
  assert.equal(posting({...fields,salaryCurrency:'JPY'}).salaryText,'JPY 7,800,000–11,900,000 / year');
  assert.equal(posting({...fields,jobDescription:'USD 7,800,000–11,900,000'}).salary.currency,'USD');
  assert.equal(posting({...fields,jobGeo:'United States'}).salary.currency,'USD');
  assert.equal(posting({...fields,jobGeo:'Japan, US'}).salary.currency,'USD');
  assert.equal(posting({...fields,jobGeo:'Worldwide'}).salary.currency,'USD');
  assert.equal(posting({...fields,jobGeo:'Unspecified'}).salary.currency,'USD');
  assert.equal(posting({...fields,salaryMin:110000,salaryMax:130000}).salary.currency,'USD');
  const ordinary = posting({jobDescription:'$120,000–$130,000 CAD, plus $500 USD for equipment.'});
  assert.equal(ordinary.salaryText, 'CAD 120,000–130,000 / year');
});

test('misread thousands and conflicting currency markers never become advertised pay', () => {
  const tiny = {salaryMin:130,salaryMax:150,salaryCurrency:'USD'};
  for (const text of ['Pay: $130.000 - $150.000.', 'Salary $130K to $150K', 'From USD 130 k / year']) {
    assert.equal(posting({...tiny,jobDescription:text}).salary,undefined);
  }
  for (const text of ['Pay: usd 120,000', 'Pay: us$120k', 'Salary $120k – $130k USD']) {
    assert.equal(posting({jobDescription:text}).salary,undefined);
  }
  for (const text of ['Pay: cad 120,000','CA$120k–CA$130k','Pay: $120,000 all inclusive']) {
    assert.equal(posting({jobDescription:text}).salary.currency,'CAD');
  }
  assert.equal(posting({...tiny,salaryPeriod:'hourly',jobDescription:'$130.00 - $150.00'}).salary.interval,'hour');
  assert.equal(posting({salaryCurrency:'CZK',jobDescription:'120 000 Kč—130 000 Kč'}).salary.currency,'CZK');
});

test('a successful partial refresh cleans held rows, deduplicates before indexing and keeps real verification times', async t => {
  const folder = await mkdtemp(join(tmpdir(),'ck-feed-quality-'));
  t.after(() => rm(folder, {recursive:true,force:true}));
  const legacy = {...posting(), company:'Example &#038; Partners', search:'stale &#038; index',
    salary:{currency:'CAD',min:80,max:80,interval:'hour'}, salaryText:'CAD 80–80 / hour'};
  const wrong = {...legacy, id:'other', title:'Global Analyst', description:'Salary 120,000 USD',
    salary:{currency:'CAD',min:120000,max:120000,interval:'year'}, salaryText:'CAD 120,000–120,000 / year'};
  await writeFile(join(folder,'index.json'), JSON.stringify({segments:{worldwide:['old.json']}}));
  await writeFile(join(folder,'old.json'),JSON.stringify([mirror,legacy,wrong]));
  await refresh({ folder, scheduled:true, sourceSet:[remotive,remoteOk,jobicy],now:'2026-12-13T13:10:00Z',
    fetcher:async url => {
      assert.equal(url,remotive.endpoint);
      return Response.json({jobs:[{id:3,title:'Another role',company_name:'Example',url:'https://remotive.com/jobs/3'}]});
    },
  });
  const manifest = JSON.parse(await readFile(join(folder,'index.json')));
  for (const file of [manifest.indexes.canada, manifest.segments.canada[0]]) {
    const rows = JSON.parse(await readFile(join(folder,file)));
    assert.equal(rows.length,2);
    const clean = rows.find(job=>job.id===legacy.id);
    assert.equal(clean.company, 'Example & Partners');
    assert.ok(clean.search.includes('example & partners'));
    assert.equal(clean.salaryText,'CAD 80 / hour');
    assert.equal(clean.verified,now);
    const conflict = rows.find(job=>job.id===wrong.id);
    assert.equal(conflict.salary,undefined);
    assert.equal(conflict.salaryText,'');
  }
});
