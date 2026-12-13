import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectRfj, rfjSource } from './rfj.mjs';
import { normalizeRemotive } from './refresh.mjs';
import { matchesJob } from '../web/lib/jobs.mjs';

const notice = [
  'Do not submit jobs from Remote First Jobs to third-party websites.',
  'Include a link to the Remote First Jobs URL and credit Remote First Jobs.',
  'Jobs are available 24 hours after publication.',
  'You may show these jobs on your site or job board.',
].join('\n');
const now = '2026-12-13T12:00:00Z';
function example(n) {
  const id = 'test-engineer-' + n;
  return {
    id, title:'Software Development Engineer in Test', category:'qa', company_name:'Synthetic example',
    url:'https://remotefirstjobs.com/companies/example/jobs/' + id,
    locations:['Canada','United States'], seniority:'middle', published_at:'2026-12-11T11:40:00',
    description:'<p>Testing with Playwright</p><script>bad()</script>', salary_min:10, salary_max:20,
  };
}
const payload = (jobs,page=0) => ({ _README_:notice, jobs, page, jobs_count:jobs.length });
const normalize = (raw,source) => ({ sourceId:raw.id, source:source.name, applyUrl:raw.url });
const run = (read,options={}) => collectRfj({source:rfjSource, now, previous:new Map(), read, normalize, ...options});

test('RFJ preserves role, attribution, posting time, locations, original URL, ID and discovery date', async () => {
  const item = example(10);
  const other = {...example(11), locations:[''], url:'https://remotefirstjobs.com/jobs/test-engineer-11'};
  const read = () => payload([item, other]);
  const [job,unknown] = await run(read,{normalize:normalizeRemotive});
  assert.equal(job.sourceId,item.id);
  assert.equal(job.applyUrl,item.url);
  assert.equal(job.source,'Remote First Jobs');
  assert.deepEqual(job.countries,['canada','united-states']);
  assert.ok(matchesJob(job,{query:'sdet'}));
  assert.equal(job.posted,item.published_at);
  assert.equal(job.verified,now);
  assert.equal(job.salaryText,'');
  assert.equal(job.salary,undefined);
  assert.equal(job.level,'experienced');
  assert.equal(job.description,'Testing with Playwright');
  assert.equal(unknown.remoteEligibility,'unknown');
  assert.equal(unknown.applyUrl,other.url);
  const [again] = await run(read,{normalize:normalizeRemotive,previous:new Map([[job.id,job]]),now:'2026-12-14T12:00:00Z'});
  assert.equal(again.firstDiscovered,now);
  assert.equal(again.id,job.id);
});

test('RFJ collection is restricted to the free QA endpoint and at most five pages of 100', async () => {
  const urls = [];
  const jobs = await run(url => {
    const page = urls.length;
    urls.push(url);
    return payload(Array.from({length:100},(_,i) => example(page*100+i)),page);
  },{source:{...rfjSource,maxPages:99}});
  assert.equal(jobs.length,500);
  assert.deepEqual(urls,['','&page=1','&page=2','&page=3','&page=4'].map(suffix =>
    'https://remotefirstjobs.com/api/search-jobs?category=qa'+suffix));
  await assert.rejects(run(() => assert.fail(),{source:{...rfjSource,endpoint:'https://example.invalid'}}),/source/);
});

test('RFJ rejects changed notices, incomplete responses, repeated records and unsafe or mismatched job URLs', async () => {
  const item = example(9);
  const one = payload([item]);
  for (const value of [
    null, payload([]), {...one,_README_:notice.replace('You may show','You may not show')},
    {...one,_README_:notice.replace('credit','omit')}, {...one,page:1}, {...one,jobs_count:2},
    payload([item,item]), payload(Array.from({length:101},(_,i)=>example(i))),
    ...[null, {id:'other-1'}, {title:''}, {category:'sales'}, {locations:'Canada'}, {locations:[null]},
      {published_at:'2026-02-30T12:00:00Z'}, {description:4}, {url:item.url+'?redirect=elsewhere'},
      {url:item.url.replace('https:','http:')}, {url:item.url.replace('.com/','.com.invalid/')},
      {url:item.url.replace('/example/', '/../')}, {url:'javascript:alert(1)'},
    ].map(change => payload([change && {...item,...change}])),
  ]) await assert.rejects(run(() => value), /Remote First Jobs/);
  await assert.rejects(run(() => one,{normalize:() => null}),/attribution/);
});

test('RFJ skips closed listings, carries known expiry and propagates late-page failures for scheduled recovery', async () => {
  const expires_at = '2026-12-14T12:00:00Z';
  const jobs = await run(() => payload([{...example(1),active:false},{...example(2),expires_at}]));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].expiresAt,expires_at);
  const rateLimit = Object.assign(new Error('HTTP 429'),{retryAt:expires_at});
  await assert.rejects(run(url => {
    if (url === rfjSource.endpoint) return payload(Array.from({length:100},(_,i)=>example(i)));
    throw rateLimit;
  }),error => error === rateLimit);
});
