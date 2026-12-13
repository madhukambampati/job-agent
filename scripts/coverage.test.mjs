import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { isExpired, matchesJob } from '../web/lib/jobs.mjs';
import { normalizeJobicy, normalizeRemoteOk, refresh } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = '2026-12-13T17:00:00Z';
const source = sources.find(item => item.id === 'jobicy');
const listing = id => ({
  id, url:'https://jobicy.com/jobs/' + id + '-controlled-job',
  companyName:'Test Company', jobTitle:'QA Engineer ' + id, jobDescription:'<p>Test automation with Selenium.</p>',
  jobGeo:'Canada,  UK', jobIndustry:['Software Engineering'], jobTypeSlugs:['full-time'], jobLevelSlugs:['midweight'],
  pubDate:'2026-12-13T12:15:08+00:00', expiryDate:'2027-01-12T23:59:59+00:00',
  salaryMin:45000, salaryMax:67000, salaryCurrency:'CAD', salaryPeriod:'yearly',
});
const page = (jobs, nextCursor = null) => Response.json({
  success:true, jobCount:jobs.length, jobs, hasMore:nextCursor !== null, nextCursor,
  friendlyNotice:'Please ensure Jobicy is clearly credited with a direct link to the source and link to the original job URL.',
});

test('Jobicy credits the original URL, retains expiry and uses only verifiable salary ranges', () => {
  const raw = listing(101);
  const job = normalizeJobicy(raw, source, now);
  assert.equal(job.applyUrl, raw.url);
  assert.equal(job.source, 'Jobicy');
  assert.equal(job.location, 'Canada, UK');
  assert.deepEqual(job.countries, ['canada','united-kingdom']);
  assert.equal(job.level, 'experienced');
  assert.equal(job.type, 'full-time');
  assert.deepEqual(job.salary, { min:45000, max:67000, currency:'CAD', interval:'year' });
  assert.ok(matchesJob(job, { role:'qa', days:'1', minSalary:'50000', currency:'CAD' }, Date.parse(now)));
  assert.equal(isExpired(job, Date.parse(now)), false);
  assert.equal(isExpired(job, Date.parse(job.expiresAt)), true);
  assert.equal(isExpired({ availability:'closed' }), true);
  assert.equal(isExpired({ expiresAt:'invalid' }), true);
  assert.equal(normalizeJobicy({ ...raw, salaryMax:null }, source, now).salary, undefined);
  assert.equal(normalizeJobicy({ ...raw, expiryDate:'invalid' }, source, now), null);
  assert.equal(normalizeJobicy({ ...raw, url:'https://invalid.example/jobs/101-controlled-job' }, source, now), null);
  assert.equal(normalizeJobicy({ ...raw, url:'https://jobicy.com/jobs/999-wrong' }, source, now), null);
});

test('longer descriptions preserve useful requirements and label both truncation limits', () => {
  const raw = listing(1);
  const job = html => normalizeJobicy({ ...raw, jobDescription:html }, source, now);
  const full = job('Details '.repeat(250) + 'Requires Python.');
  assert.match(full.description, /Requires Python\.$/);
  assert.equal(full.descriptionTruncated, false);
  const snippet = job('Details '.repeat(2000));
  assert.ok(snippet.description.length <= 12000);
  assert.equal(snippet.descriptionTruncated, true);
  assert.equal(job('<br>'.repeat(16_000) + 'Additional text').descriptionTruncated, true);
});

test('cursor requests stay on Jobicy, are bounded and fail closed without replacing good feeds', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'careerkit-coverage-'));
  const manifest = join(folder, 'index.json');
  const options = { folder, now, sourceSet:[{ ...source, maxPages:2 }] };
  try {
    await writeFile(manifest, '{"segments":{}}');
    const cursor = 'token+&geo=usa';
    let requests = 0;
    const { jobs } = await refresh({ ...options, fetcher:async (url, init) => {
      assert.equal(init.redirect, 'error');
      assert.deepEqual(init.headers, { Accept:'application/json' });
      assert.equal(new URL(url).origin, 'https://jobicy.com');
      if (!requests++) return page([listing(1), { ...listing(2), expiryDate:now }], cursor);
      assert.equal(new URL(url).searchParams.get('cursor'), cursor);
      assert.equal(new URL(url).searchParams.size, 1);
      return page([{ ...listing(3), pubDate:'2026-12-13T08:30:00-05:00' }, { ...listing(4), pubDate:null }], 'more');
    }});
    assert.equal(requests, 2);
    assert.deepEqual(jobs.map(job => job.sourceId), ['3','1','4']);
    const prior = await readFile(manifest, 'utf8');
    for (const fetcher of [
      async () => page([]), async () => page([{ ...listing(2), expiryDate:now }]),
      async () => Response.json({ ...await page([listing(1)]).json(), friendlyNotice:'Terms changed' }),
      async () => Response.json({ ...await page([listing(1)]).json(), total_request_cost:1 }),
      async url => url === source.endpoint ? page([listing(1)],cursor) : new Response(null,{ status:429 }),
    ]) {
      await assert.rejects(refresh({ ...options, fetcher }), /Jobicy/);
      assert.equal(await readFile(manifest, 'utf8'), prior);
    }
  } finally { await rm(folder, { recursive:true, force:true }); }
});

test('public descriptions leave collector-specific tags and direct contact emails on the source page', () => {
  const job = normalizeRemoteOk({
    id:501, url:'https://remoteok.com/remote-jobs/501', position:'Engineer', company:'Fixture',
    description:'<p>Contact test@example.invalid for details.</p><br/>Please mention the word **EXAMPLE** and tag SYNTHETIC when applying.',
  }, sources[1], now);
  assert.equal(job.descriptionTruncated, true);
  assert.equal(job.description, 'Contact [email on source page] for details.');
});
