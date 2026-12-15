import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { applicationUrl, validateProfile } from '../extension/lib.mjs';
import { classifyLocation, classifySponsorship, hasTerm, matchesJob, safeHttps } from '../web/lib/jobs.mjs';
import { csvCell } from '../web/lib/local.mjs';
import { scoreResume } from '../web/lib/scoring.mjs';
import { estimateEnglandPay } from '../web/lib/tax.mjs';
import { deduplicate, normalizeRemotive, normalizeRemoteOk, plainText, refresh } from './refresh.mjs';
import { sources } from './sources.mjs';

const listing = {
  id: 101, title: 'Senior React Developer', company_name: 'Fixture Employer',
  candidate_required_location: 'Canada, Germany', url: 'https://remotive.com/remote-jobs/example-101',
  description: '<p>Experience with React and C++.</p><p>Visa sponsorship may be considered.</p>',
  category: 'Software Development', job_type: 'full_time', publication_date: '2026-01-01T10:30:00',
};
const now = '2026-01-03T00:00:00.000Z';

test('sponsorship distinguishes permission, negation, ambiguity and unrelated signals', () => {
  const cases = [
    ['Visa sponsorship is available.', 'available'],
    ['We cannot provide visa sponsorship.', 'unavailable'],
    ['Sponsorship may be considered for a skilled worker visa.', 'conditional'],
    ['Visa sponsorship is not available.', 'unavailable'],
    ['The employer is accredited. Relocation assistance is available.', 'unknown'],
    ['Do you need visa sponsorship?', 'unknown'],
    ['Visa sponsorship is available for some candidates. Visa sponsorship is not offered for other categories.', 'conditional'],
  ];
  for (const [text, expected] of cases) assert.equal(classifySponsorship(text).status, expected, text);
});

test('normalization preserves provenance, multi-location and missing information', () => {
  const job = normalizeRemotive(listing, sources[0], now);
  assert.deepEqual(job.countries, ['canada','germany']);
  assert.equal(job.remoteEligibility, 'restricted');
  assert.equal(job.sponsorship.status, 'conditional');
  assert.equal(job.type, 'full-time');
  assert.equal(job.salary, undefined);
  assert.equal(job.salaryText, '');
  assert.equal(job.source, 'Remotive');
  assert.ok(job.skills.includes('C++'));
  assert.equal(normalizeRemotive({ ...listing, url:'https://remotive.com.evil.example/job' }, sources[0], now), null);
  assert.equal(normalizeRemotive({ ...listing, candidate_required_location:'Worldwide' }, sources[0], now).remoteEligibility, 'worldwide');
  assert.equal(normalizeRemotive({ ...listing, publication_date:undefined }, sources[0], now).posted, undefined);
  assert.deepEqual(classifyLocation('London, Ontario'), ['canada']);
});

test('job filters use supported fields and filter absent salary data', () => {
  const job = normalizeRemotive(listing, sources[0], now);
  assert.ok(matchesJob(job, { query:'React fixture', sponsorship:'conditional', workplace:'remote' }));
  assert.ok(!matchesJob(job, { query:'React fixture', workplace:'hybrid' }));
  assert.ok(!matchesJob(job, { minSalary:'1', currency:'CAD' }));
  assert.ok(matchesJob(job, { since:'2026-01-01', industry:'software', type:'full-time', level:'senior' }));
});

test('duplicate listings collapse while distinct locations remain', () => {
  const job = normalizeRemotive(listing, sources[0], now);
  assert.equal(deduplicate([job, { ...job, id:'b' }, { ...job, id:'c', location:'India' }]).length, 2);
});
test('plain text excludes executable blocks and validates outbound URLs', () => {
  assert.equal(plainText('&lt;script&gt;payload&lt;/script&gt;<p>Role</p>'), 'Role');
  assert.equal(safeHttps('javascript:alert(1)'), '');
  assert.equal(safeHttps('https://user@site.example/'), '');
  assert.equal(applicationUrl('http://example.com/'), '');
  assert.equal(applicationUrl('http://localhost:3000/apply#section'), 'http://localhost:3000/apply');
  assert.deepEqual(validateProfile({ givenName:' Jane ', undisclosed:'ignored' }), { givenName:'Jane' });
  assert.throws(() => validateProfile({ email:123 }));
});

test('resume match counts unique terms, distinguishes Java and JavaScript, and reports qualifications', () => {
  const posting = 'Required skills\nJava, SQL, SQL\nA degree or 3 years of experience\nPreferred\nReact';
  const score = scoreResume('JavaScript, SQL\nLearning React\nSQL', posting);
  // SQL earns 4 points of 13. Java and the degree-or-years requirement
  // each weigh 4 and preferred React weighs 1.
  assert.equal(score.score, 31);
  assert.equal(score.qualifications.length, 1);
  assert.equal(hasTerm('JavaScript', 'Java'), false);
  assert.equal(scoreResume('Any text', 'General opportunity').score, null);
});

test('CSV exports neutralize formulas including leading whitespace', () => {
  for (const input of ['=1+2',' +SUM(A1)','\tformula','@cmd','-1']) assert.ok(csvCell(input).startsWith('"\''));
  assert.equal(csvCell('He said "yes"'), '"He said ""yes"""');
});

test('England tax rules handle allowances, additional tax and invalid input', () => {
  assert.deepEqual(estimateEnglandPay(12570), { incomeTax:0, insurance:0, net:12570 });
  assert.deepEqual(estimateEnglandPay(50270), { incomeTax:7540, insurance:3016, net:39714 });
  assert.equal(estimateEnglandPay(125140).incomeTax, 42516);
  assert.equal(estimateEnglandPay(-1), null);
});

test('refresh publishes paginated data, preserves discovery date and leaves last feed on failure', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'careerkit-feed-'));
  try {
    const manifest = join(folder, 'index.json');
    await writeFile(manifest, '{"refreshed":null,"segments":{}}');
    const sourceRows = Array.from({ length:41 }, (_, i) => ({ ...listing, id:i + 1, title:listing.title + ' ' + (i + 1) }));
    const fetcher = async () => Response.json({ jobs:sourceRows, 'job-count':sourceRows.length });
    const first = await refresh({ fetcher, folder, now, sourceSet:sources.slice(0,1) });
    const previous = JSON.parse(await readFile(manifest, 'utf8'));
    assert.equal(previous.segments.worldwide.length, 2);
    assert.equal(previous.segments.germany.length, 2);
    assert.equal(previous.segments.sponsorship.length, 2);
    const index = JSON.parse(await readFile(join(folder, previous.indexes.worldwide), 'utf8'));
    assert.equal(index.length, 41);
    assert.equal(index[0].description, undefined);
    assert.equal(index[0].sponsorship.evidence, undefined);
    assert.ok(previous.segments.worldwide.includes(index[0].detailPath));
    const nextDay = '2026-01-04T00:00:00.000Z';
    const second = await refresh({ fetcher:async () => Response.json({ jobs:[sourceRows[0]] }), folder, now:nextDay, sourceSet:sources.slice(0,1) });
    assert.equal(second.jobs.length, 1);
    assert.equal(second.jobs[0].firstDiscovered, now);
    assert.equal(second.jobs[0].verified, nextDay);
    const bytes = await readFile(manifest, 'utf8');
    await assert.rejects(refresh({ fetcher:async () => new Response('', { status:429 }), folder, sourceSet:sources.slice(0,1) }), /429/);
    await assert.rejects(refresh({ fetcher:async () => Response.json({ jobs:[{}] }), folder, sourceSet:sources.slice(0,1) }), /invalid listing/);
    await assert.rejects(refresh({ fetcher:async url => url === sources[0].endpoint ? fetcher() : new Response('', { status:503 }), folder }), /Remote OK returned HTTP 503/);
    assert.equal(await readFile(manifest, 'utf8'), bytes);
    await readFile(join(folder, first.release, 'worldwide-1.json'));
  } finally { await rm(folder, { recursive:true, force:true }); }
});

test('optional interview model requires a ready local instance and destroys its session', async () => {
  const { getLocalFeedback } = await import('../web/lib/interview-ai.mjs');
  const signal = new AbortController().signal;
  assert.deepEqual(await getLocalFeedback('private', signal, { availability:async () => 'downloadable', create:() => assert.fail('download') }), { unavailable:true });
  let destroyed = false;
  const result = await getLocalFeedback('synthetic', signal, {
    availability: async () => 'available',
    create: async () => ({
      prompt: async input => { assert.equal(JSON.parse(input).sampleAnswer,'synthetic'); return 'Clarify your result.'; },
      destroy: () => { destroyed = true; },
    }),
  });
  assert.equal(result.feedback, 'Clarify your result.');
  assert.ok(destroyed);
});


test('Remote OK integration keeps the source URL and ignores unqualified salary ranges', () => {
  const job = normalizeRemoteOk({
    id:'102', position:'Data Engineer', company:'Fixture', location:'Canada',
    url:'https://remoteok.com/remote-jobs/fixture-102', apply_url:'https://employer.example/apply',
    date:now, description:'<p>Python and SQL</p>', salary_min:100, salary_max:200, tags:['SQL'],
  }, sources[1], now, new Map());
  assert.equal(job.source, 'Remote OK');
  assert.equal(job.applyUrl, 'https://remoteok.com/remote-jobs/fixture-102');
  assert.equal(job.salary, undefined);
  assert.equal(job.availability, 'active');
});

test('calendar renders leap days and normalizes dates across year boundaries', async () => {
  const { getCalendarMonth } = await import('../web/lib/calendar.mjs');
  const leap = getCalendarMonth(2028, 1);
  assert.equal(leap.days.filter(Boolean).length, 29);
  assert.equal(leap.days.filter(Boolean).at(-1).date, '2028-02-29');
  assert.equal(getCalendarMonth(2026, 12).days.filter(Boolean)[0].date, '2027-01-01');
});

test('resume sections can be moved without inventing or dropping content', async () => {
  const { reorderResume, splitResume } = await import('../web/lib/resume-editor.mjs');
  const original = 'Name\n\nSummary\nOriginal wording\n\nExperience\nActual work\n\nCOMMUNITY WORK\nReal volunteering';
  assert.deepEqual(splitResume(original).map(block => block.heading), ['Header','Summary','Experience','COMMUNITY WORK']);
  const revised = reorderResume(original, 2, -1);
  assert.equal(revised, 'Name\n\nExperience\nActual work\n\nSummary\nOriginal wording\n\nCOMMUNITY WORK\nReal volunteering');
});

test('feed repairs source mojibake and preserves valid Unicode', () => {
  const utf8MisreadAsLatin1 = Buffer.from('Abnormal’s experience—bringing café').toString('latin1');
  assert.equal(plainText(utf8MisreadAsLatin1), 'Abnormal’s experience—bringing café');
  assert.equal(plainText('Abnormalâ€™s experienceâ€”bringing café'), 'Abnormal’s experience—bringing café');
  assert.equal(plainText('Valid text: Đà Nẵng, Zürich, Ângela'), 'Valid text: Đà Nẵng, Zürich, Ângela');
});

test('job search ignores letter case while preserving spelling', () => {
  const job = { search:'python engineer', sponsorship:{ status:'unknown' } };
  assert.ok(matchesJob(job, { query:'pYtHoN' }));
  assert.ok(!matchesJob(job, { query:'pAyThOn' }));
});

test('wrong-shaped local data recovers while retaining valid records', async () => {
  const { validateLocal } = await import('../web/lib/local.mjs');
  const resume = { id:'1', name:'Example', text:'Skills' };
  assert.deepEqual(validateLocal('resumes', [null, { name:5 }, resume], []), [resume]);
  assert.deepEqual(validateLocal('tracker', [1,'x',null], []), []);
  assert.deepEqual(validateLocal('saved', { a:1 }, []), []);
  assert.equal(validateLocal('theme', {}, 'light'), 'light');
  assert.equal(plainText('Visa sponsorship is not available at this time.Â&nbsp;'), 'Visa sponsorship is not available at this time.');
});
