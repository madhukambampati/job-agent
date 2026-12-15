import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceQuote } from '../web/lib/scoring.mjs';
import { filterCandidates, isBlocked, rankJobs } from '../web/lib/autopilot.mjs';

const now = Date.parse('2026-12-13T19:00:00Z');
const options = { now, resume:'QA Engineer\nPython, Playwright\nLearning SQL' };
const listing = (id, overrides = {}) => ({
  id:String(id), company:'Team ' + id, title:'QA Engineer', location:'Canada', type:'full-time', level:'senior',
  availability:'active', sponsorship:{ status:'unknown' }, posted:'2026-12-13T18:00:00Z',
  source:'Jobicy', applyUrl:'https://jobicy.com/jobs/' + id + '-example', description:'Required Python',
  ...overrides,
});

test('full descriptions determine weighted scores and gaps independent of index suggestions', () => {
  const jobs = [
    listing(1, { description:'No technical requirements.' }),
    listing(2, { description:'SQL, Selenium' }),
    listing(3, { description:'Required Python, Python\nPreferred SQL, Excel', skills:['SQL'] }),
    listing(4, { description:'Required Playwright' }),
  ];
  const { matches, total } = rankJobs(jobs, options);
  assert.equal(total, 4);
  assert.deepEqual(matches.map(m => m.score), [79,67,0,null]);
  assert.deepEqual(matches[1], { job:jobs[2], score:67, matched:['Python'], gaps:['SQL','Excel'] });
  assert.deepEqual(matches[2].gaps.sort(), ['SQL','Selenium']);
  assert.deepEqual(matches[3].matched, []);
  assert.deepEqual(matches[3].gaps, []);
  const threshold = rankJobs(jobs, { ...options, minMatch:'67' });
  assert.equal(threshold.total, 2);
  assert.equal(threshold.reasons.score, 2);
  assert.equal(rankJobs(jobs, { ...options, minMatch:101 }).total, 0);
  assert.equal(rankJobs(jobs, { ...options, resume:' ' }).total, 0);
});

test('compact rows prioritize page selection without discarding poor or unscored index matches', () => {
  const path = '0123456789abcdef01234567/canada-1.json';
  const index = [listing(1, { skills:['SQL'] }), listing(2, { skills:[] }), listing(3, { skills:['Python'] })]
    .map(({ description, ...job }) => ({ ...job, detailPath:path }));
  const config = { ...options, minMatch:100, limit:1, country:'canada' };
  const result = filterCandidates([...index, listing(4, { detailPath:'https://elsewhere.invalid/x' })], config);
  assert.deepEqual(result.matches.map(j => j.id), ['3','1','2']);
  assert.equal(result.total, 3);
  assert.equal(result.reasons.unsupported, 1);
  assert.equal(rankJobs(index, config).total, 0);
  // One recognized criterion cannot establish a 100% full-description score.
  const single = [listing(1, { skills:['SQL'] })];
  assert.equal(rankJobs(single, config).total, 0);
  assert.equal(rankJobs(single, {...config,minMatch:79}).matches[0].score, 79);
});

test('local preferences, skipping and excluded companies work together', () => {
  const eligible = listing(1, { sponsorship:{ status:'available' } });
  const jobs = [eligible, ...[
    { title:'DevOps Engineer' }, { type:'part-time' }, { level:'entry' }, { posted:'2026-12-12T18:59:59Z' },
    { sponsorship:{ status:'conditional' } }, { company:'Example' }, { company:'Team Two' }, { company:'Team 8' },
  ].map((change, i) => listing(i + 2, { sponsorship:eligible.sponsorship, ...change }))];
  const settings = { ...options, role:'qa', query:'team', days:1, type:'full-time', level:'senior', sponsorship:'available',
    excluded:'Other, TEAM   TWO', skipped:new Set(['9']) };
  const { matches, reasons } = rankJobs(jobs, settings);
  assert.deepEqual(matches.map(item => item.job), [eligible]);
  assert.equal(reasons.skipped, 1);
  assert.equal(reasons.excluded, 1);
  assert.equal(reasons.filters, 6);
  assert.equal(rankJobs([eligible], { ...options, excluded:['Team 1'] }).total, 0);
});

test('compact and full results honor the same Jobs filters and the same indexed query terms', () => {
  const settings = { ...options, minSalary:'60000', currency:'CAD', location:'toronto', industry:'banking',
    workplace:'remote', relocation:true, since:'2026-12-12', query:'payments' };
  const job = listing(1, { detailPath:'0123456789abcdef01234567/canada-1.json', location:'Toronto, Canada',
    industry:'Banking', workplace:'remote', relocation:'available', search:'qa engineer payments',
    salary:{ currency:'CAD', interval:'year', min:50000, max:60000 } });
  const rows = [job, ...[
    { salary:{ ...job.salary, currency:'USD' } }, { salary:{ ...job.salary, max:59999 } },
    { salary:undefined }, { location:'Calgary' }, { workplace:'hybrid' }, { industry:'Retail' },
    { relocation:'unknown' }, { posted:'2026-12-10T10:00:00Z' }, { search:'other' },
  ].map((change, i) => ({ ...job, ...change, id:String(i + 2) }))];
  const index = rows.map(({ description, ...row }) => row);
  for (const result of [filterCandidates(index, settings), rankJobs(rows, settings)]) {
    assert.equal(result.total, 1);
    assert.equal(result.reasons.filters, rows.length - 1);
  }
});

test('known expiry, absent details, unsupported sources, unsafe links and future postings fail closed', () => {
  const jobs = [
    null, listing(1, { availability:'closed' }), listing(2, { expiresAt:new Date(now).toISOString() }),
    listing(3, { expiresAt:'invalid' }), listing(4, { availability:'removed' }),
    listing(5, { description:' ' }), listing(6, { applyUrl:'' }), listing(7, { applyUrl:'javascript:alert(1)' }),
    listing(8, { applyUrl:'https://jobicy.com.bad.example/jobs/8' }), listing(9, { source:'Unapproved' }),
    listing(10, { applyUrl:'https://user@jobicy.com/jobs/10' }), listing(11, { posted:new Date(now + 1).toISOString() }),
  ];
  const { total, reasons } = rankJobs(jobs, options);
  assert.equal(total, 0);
  assert.equal(reasons.expired, 3);
  assert.equal(reasons.unsupported, jobs.length - 3);
});

test('untouched saved jobs can be reviewed while applications and uncertain outcomes stay excluded', () => {
  const job = listing(1);
  const record = { title:'QA   ENGINEER', company:'team 1', country:'Canada Only' };
  for (const status of ['Applied', 'Submission unverified', 'Preparing application', 'Ready for review', 'Closed', 'Rejected', 'Unknown']) {
    assert.equal(isBlocked(job, [{ ...record, status }]), true);
    const { total, reasons } = rankJobs([job], { ...options, records:[{ ...record, status }] });
    assert.equal(total, 0);
    assert.equal(reasons.tracked, 1);
  }
  for (const status of ['Saved','Interested']) {
    assert.equal(isBlocked(job, [{ ...record, status }]), false);
    assert.equal(isBlocked(job, [{ ...record, status,pack:{jobId:'previous-handoff'} }]), true);
    assert.equal(rankJobs([job], { ...options, records:[{ ...record, status }] }).total, 1);
    assert.equal(rankJobs([job], { ...options, records:[{ ...record, status, date:'2026-12-12' }] }).total, 0);
  }
  const existing = { ...record, status:'Applied' };
  assert.equal(rankJobs([job], { ...options, records:[{ ...existing, country:'' }] }).total, 0);
  assert.equal(rankJobs([job], { ...options, records:[{ ...existing, country:'Germany' }] }).total, 1);
  assert.equal(rankJobs([job], { ...options, records:[{ status:'Applied', url:job.applyUrl + '?utm_source=feed#job' }] }).total, 0);
});

test('deduplication covers IDs, link aliases, cross-board reposts and skipped jobs', () => {
  const first = listing(1);
  const jobs = [first, listing(2, { id:first.id }), listing(3, { applyUrl:first.applyUrl + '/#role' }),
    listing(4, { company:' team 1 ', location:'Canada Only', source:'Remotive', applyUrl:'https://remotive.com/remote-jobs/example-4' }),
    listing(5, { company:'Team 1', location:'Germany' })];
  const { total, reasons } = rankJobs(jobs, options);
  assert.equal(total, 2);
  assert.equal(reasons.duplicate, 3);
  assert.equal(rankJobs(jobs, { ...options, skipped:['1'] }).reasons.skipped, 4);
});

test('caps review sessions and sorts matching scores by recency without mutating input', () => {
  const jobs = Object.freeze(Array.from({ length:15 }, (_, i) => Object.freeze(listing(i,
    { posted:new Date(now - 15 + i).toISOString() }))));
  const { matches, total } = rankJobs(jobs, { ...options, limit:100 });
  assert.equal(matches.length, 10);
  assert.equal(total, 15);
  assert.equal(matches[0].job.id, '14');
  assert.equal(rankJobs(jobs, { ...options, limit:'2' }).matches.length, 2);
  assert.equal(rankJobs(jobs, { ...options, limit:0 }).matches.length, 1);
  assert.equal(rankJobs(jobs, { ...options, limit:NaN }).matches.length, 1);
});

test('match evidence excludes negation, aspirations, training and URLs', () => {
  const resume = 'I do not know Python\nNever used Selenium\nSeeking SQL experience\nhttps://example.test/Java\nPlaywright';
  const { matches } = rankJobs([listing(1,{description:'Python Selenium SQL Java Playwright'})],{...options,resume});
  assert.deepEqual(matches[0].matched,['Playwright']);
  assert.equal(matches[0].score,20);
});

test('restart keeps the order of eligible pending jobs and drops expired, removed and below-threshold ones',()=>{
  const jobs=[listing(1),listing(2),listing(3),listing(4,{availability:'expired'}),listing(5,{description:'Required Ruby'})];
  const {matches}=rankJobs(jobs,{...options,waiting:['5','4','3','2'],skipped:['2'],minMatch:30});
  assert.deepEqual(matches.map(item=>item.job.id),['3','1']);
});

test('active applications across boards are blocked for overlapping geographic descriptions', () => {
  const records = [{ title:'QA Engineer', company:'Team 1', country:'Canada', status:'Submission unverified', url:'https://example.test/previous' }];
  assert.equal(isBlocked(listing(1,{location:'Toronto, Canada'}),records),true);
  assert.equal(isBlocked(listing(1,{location:'Toronto',countries:['canada']}),records),true);
  assert.equal(isBlocked(listing(1,{location:'Berlin, Germany',countries:['germany']}),records),false);
  assert.equal(isBlocked(listing(1),[{...records[0],country:'Toronto, Canada'}]),true);
});

test('evidence quotes show a full skill match instead of a substring in another skill', () => {
  const line = 'JavaScript ' + 'other tasks '.repeat(30) + 'Required Java experience';
  assert.match(evidenceQuote(line,'Java'), /Required Java experience/);
  assert.doesNotMatch(evidenceQuote(line,'Java'), /JavaScript/);
});
