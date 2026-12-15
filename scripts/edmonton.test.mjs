import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectEdmonton, edmontonSource as source, validEdmonton } from './edmonton.mjs';
import { normalizeRemotive } from './refresh.mjs';
import { validPosting } from './sources.mjs';
import { isExpired, matchesJob } from '../web/lib/jobs.mjs';

const now = '2026-12-15T15:00:00.000Z';
function fixture(reqid='10001') {
  const ref = 'CITYA000C'+reqid+'EXTERNALENUS';
  return {reqid,reference_number:ref,company:'City Of Edmonton',city:'Edmonton',
    province:'Alberta',country:'Canada',title:'Fixture Analyst',category:'Technology',
    job_type:'Permanent',posted_date:'2026-12-14',
    url:'https://recruitment.edmonton.ca/job/'+ref+'/Fixture-Analyst?utm_source=indeed&utm_medium=phenom-feeds'};
}
const run = (rows,options={})=>collectEdmonton({source,now,normalize:normalizeRemotive,
  read:async url=>{assert.equal(url,source.endpoint);return rows;},...options});

test('Edmonton preserves employer links, calendar dates and employment type without guessing hours or requirements',async()=>{
  const row = fixture();
  const [job,mixed,temp] = await run([row,{...fixture('10002'),job_type:'Permanent and Temporary Positions'},
    {...fixture('10003'),job_type:'Temporary'}]);
  assert.equal(job.company,'City of Edmonton');
  assert.equal(job.applyUrl,row.url.split('?')[0]);
  assert.equal(job.sourceId,row.reqid);
  assert.equal(job.sourceSnapshot,now);
  assert.equal(job.postedDay,row.posted_date);
  assert.equal(job.posted,undefined);
  assert.equal(job.description,'');
  assert.equal(job.sponsorship.status,'unknown');
  assert.equal(job.industry,row.category);
  assert.equal(job.type,'permanent');
  assert.equal(mixed.type,'mixed');
  assert.equal(temp.type,'temporary');
  assert.ok(!matchesJob(job,{type:'full-time'}));
  assert.ok(job.directEmployer);
  assert.equal(job.workplace,'');
  assert.deepEqual(job.countries,['canada']);
  assert.ok(validPosting(source,job));
  assert.ok(!isExpired(job,Date.parse(now)+86_399_999));
  assert.ok(isExpired(job,Date.parse(now)+86_400_000));
  const later = '2026-12-15T21:00:00.000Z';
  const [again] = await run([{...row,url:job.applyUrl}],{now:later,previous:new Map([[job.id,job]])});
  assert.equal(again.id,job.id);
  assert.equal(again.firstDiscovered,now);
  assert.equal(again.sourceSnapshot,later);
});

test('Edmonton never publishes future, expired or removed postings and honors earlier closing dates',async()=>{
  assert.deepEqual(await run([]),[]);
  assert.deepEqual(await run([{...fixture(),posted_date:'2026-12-16'}],{now:'2026-12-16T02:00:00.000Z'}),[]);
  assert.deepEqual(await run([{...fixture(),closingdate:'2026-12-14'}]),[]);
  const [a,b] = await run([{...fixture(),closingdate:'2026-12-16'},
    {...fixture('10002'),closingdate:'2026-12-15T09:00:00-07:00'}]);
  assert.equal(a.expiresAt,'2026-12-16T00:00:00.000Z');
  assert.equal(b.expiresAt,'2026-12-15T16:00:00.000Z');
});

test('Edmonton rejects changed URLs, identifiers, employer, unsafe fields and incomplete or oversized responses',async()=>{
  const row = fixture(), other = fixture('99999');
  const invalid = [
    {reqid:'10002'}, {reference_number:row.reference_number+'other'}, {company:'Other'},
    {city:'Other'}, {province:'Other'}, {country:'Other'}, {category:12}, {title:'<img>'},
    {job_type:'bad\ntext'}, {closingdate:'2026-02-30'}, {posted_date:'2026-13-01'},
    ...[row.url.replace('edmonton.ca','edmonton.ca.example.test'),row.url.replace('https','http'),
      row.url.replace('10001','10002'),row.url.replace('Fixture-Analyst','%2fexample'),
      row.url.replace('Fixture-Analyst','../x'),row.url+'#x',row.url+'&tracking=1'].map(url=>({url})),
  ];
  for (const payload of [null,[null],{},[row,row],Array(251).fill(row),...invalid.map(change=>[other,{...row,...change}])])
    await assert.rejects(run(payload),/Invalid or incomplete/);
  let calls = 0;
  await assert.rejects(run([],{source:{...source,endpoint:'https://example.test/'},read:()=>{calls++;}}));
  assert.equal(calls,0);
});

test('Edmonton cache validation cannot extend verification or replace the source with an untrusted path',async()=>{
  const [job] = await run([fixture()]);
  assert.ok(validEdmonton(job));
  const {description,...compact} = job;
  assert.ok(validEdmonton({...compact,detailPath:'a'.repeat(24)+'/canada-1.json'}));
  assert.equal(validEdmonton(compact),false);
  for (const change of [
    {metadataOnly:false}, {directEmployer:false}, {description:'unsourced',detailPath:'fixture.json'},
    {company:'Other'}, {sourceId:'9999'}, {applyUrl:job.applyUrl+'?post=1'},
    {sourceSnapshot:'2026-12-15T22:00:00.000Z'}, {expiresAt:'2026-12-16T15:00:01Z'},
    {posted:now}, {postedDay:'2026-12-16'}, {description:'unsourced text'}, {location:'Other'},
  ]) assert.equal(validEdmonton({...job,...change}),false);
});
