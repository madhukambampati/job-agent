import { atsFixture } from './queue-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileMatchCriteria, evidenceQuote } from '../web/lib/scoring.mjs';
import { boardCandidates, rankBoards, filterCandidates, isBlocked, rankJobs } from '../web/lib/autopilot.mjs';

const now = Date.parse('2026-12-13T19:00:00Z');
const options = { now, resume:'QA Engineer\nPython, Playwright\nLearning SQL' };
const listings = t => (id, overrides = {}) => ({
  ...atsFixture(t,{id:String(id),company:overrides.company??'Team '+id,verified:new Date(now).toISOString()}),
  title:'QA Engineer', location:'Canada', type:'full-time', level:'senior',
  availability:'active', sponsorship:{ status:'unknown' }, posted:'2026-12-13T18:00:00Z',
  description:'Required Python',
  ...overrides,
});

test('full descriptions determine weighted scores and gaps independent of index suggestions', t => {
  const listing=listings(t);
  const jobs = [
    listing(1, { description:'No technical requirements.' }),
    listing(2, { description:'SQL, Selenium' }),
    listing(3, { description:'Required Python, Python\nPreferred SQL, Excel', skills:['SQL'] }),
    listing(4, { description:'Required Playwright' }),
  ];
  const { matches, total } = rankJobs(jobs, options);
  assert.equal(total, 4);
  assert.deepEqual(matches.map(m => m.score), [67,50,0,null]);
  assert.deepEqual(matches[0], { job:jobs[2], score:67, matched:['Python'], gaps:['SQL','Excel'] });
  assert.deepEqual(matches[2].gaps.sort(), ['SQL','Selenium']);
  assert.deepEqual(matches[3].matched, []);
  assert.deepEqual(matches[3].gaps, []);
  const threshold = rankJobs(jobs, { ...options, minMatch:'50' });
  assert.equal(threshold.total, 2);
  assert.equal(threshold.reasons.score, 2);
  assert.equal(rankJobs(jobs, { ...options, minMatch:101 }).total, 0);
  assert.equal(rankJobs(jobs, { ...options, resume:' ' }).total, 0);
});

test('compact rows prioritize page selection without discarding poor or unscored index matches', t => {
  const listing=listings(t);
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
  assert.equal(rankJobs(single, {...config,minMatch:50}).matches[0].score, 50);
});

test('job board listings rank separately and never enter the direct queue', t => {
  const listing=listings(t);
  const board=(id,description,overrides={})=>({...listing(id),source:'Jobicy',sourceId:String(id),directEmployer:undefined,company:'Board '+id,
    applyUrl:'https://jobicy.com/jobs/'+id+'-fixture',description,...overrides});
  const jobs=[board(1,'Required Python'),board(2,'Required Python\nRequired Playwright'),board(3,'Required Java'),
    board(4,'',{metadataOnly:true}),board(5,'Required Python',{availability:'closed'}),listing(6,{description:'Required Python'})];
  const ranked=rankBoards(jobs,{...options,minMatch:'55'});
  assert.deepEqual(ranked.matches.map(row=>[row.job.id,row.score]),[['2',60]]);
  assert.deepEqual([ranked.total,ranked.best,ranked.near],[1,50,1]);
  assert.deepEqual(rankJobs(jobs,options).matches.map(row=>row.job.id),['6']);
  const index=jobs.map(({description,...job})=>({...job,detailPath:'0123456789abcdef01234567/canada-1.json'}));
  assert.deepEqual(boardCandidates(index,options).map(job=>job.id).sort(),['1','2','3']);
  assert.ok(!filterCandidates(index,options).matches.some(job=>job.source==='Jobicy'));
  const tracked=[{title:jobs[1].title,company:jobs[1].company,url:jobs[1].applyUrl,status:'Applied',date:true}];
  assert.equal(rankBoards(jobs,{...options,minMatch:'55',records:tracked}).total,0);
});

test('listings without text are ordered by title words in the resume and get no score', t => {
  const listing=listings(t);
  const link = (id,title,hours) => {
    const stamp=new Date(now-hours*3600_000).toISOString();
    return {...listing(id,{title,metadataOnly:true}),company:'Fixture '+id,description:undefined,posted:undefined,
      source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:fixture'+id+':'+id,
      applyUrl:'https://job-boards.greenhouse.io/fixture'+id+'/jobs/'+id,detailPath:'0123456789abcdef01234567/canada-1.json',
      verified:stamp,sourceSnapshot:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString()};
  };
  const { pending,matches } = filterCandidates([link(11,'Warehouse Manager',1),link(12,'QA Engineer',5),link(13,'Playwright QA Engineer',2)],options);
  assert.deepEqual(pending.map(job=>job.id),['12','13','11']);
  assert.equal(matches.length,0);
  assert.ok(pending.every(job=>job.score===undefined));
});

test('local preferences, skipping and excluded companies work together', t => {
  const listing=listings(t);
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

test('compact and full results honor the same Jobs filters and the same indexed query terms', t => {
  const listing=listings(t);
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

test('known expiry, absent details, unsupported sources, unsafe links and future postings fail closed', t => {
  const listing=listings(t);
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

test('untouched saved jobs can be reviewed while applications and uncertain outcomes stay excluded', t => {
  const listing=listings(t);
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

test('deduplication covers IDs, link aliases, cross-board reposts and skipped jobs', t => {
  const listing=listings(t);
  const first = listing(1);
  const jobs = [first, listing(2, { id:first.id }), {...first,id:'3'},
    listing(4, { company:' team 1 ', location:'Canada Only' }),
    listing(5, { company:'Team 1', location:'Germany' })];
  const { total, reasons } = rankJobs(jobs, options);
  assert.equal(total, 2);
  assert.equal(reasons.duplicate, 3);
  assert.equal(rankJobs(jobs, { ...options, skipped:['1'] }).reasons.skipped, 4);
});

test('caps review sessions and sorts matching scores by recency without mutating input', t => {
  const listing=listings(t);
  const jobs = Object.freeze(Array.from({ length:15 }, (_, i) => Object.freeze(listing(i,
    { posted:new Date(now - 15 + i).toISOString() }))));
  const { matches, total } = rankJobs(jobs, { ...options, limit:100 });
  assert.equal(matches.length, 10);
  assert.equal(total, 15);
  assert.equal(matches[0].job.id, '14');
  assert.equal(rankJobs(jobs, { ...options, limit:'2' }).matches.length, 2);
  assert.equal(rankJobs(jobs, { ...options, limit:0 }).matches.length, 0);
  assert.equal(rankJobs(jobs, { ...options, limit:NaN }).matches.length, 0);
});

test('match evidence excludes negation, aspirations, training and URLs', t => {
  const listing=listings(t);
  const resume = 'I do not know Python\nNever used Selenium\nSeeking SQL experience\nhttps://example.test/Java\nPlaywright';
  const { matches } = rankJobs([listing(1,{description:'Python Selenium SQL Java Playwright'})],{...options,resume});
  assert.deepEqual(matches[0].matched,['Playwright']);
  assert.equal(matches[0].score,20);
});

test('restart keeps the order of eligible pending jobs and drops expired, removed and below-threshold ones',t => {
  const listing=listings(t);
  const jobs=[listing(1),listing(2),listing(3),listing(4,{availability:'expired'}),listing(5,{description:'Required Ruby'})];
  const {matches}=rankJobs(jobs,{...options,waiting:['5','4','3','2'],skipped:['2'],minMatch:30});
  assert.deepEqual(matches.map(item=>item.job.id),['3','1']);
});

test('active applications across boards are blocked for overlapping geographic descriptions', t => {
  const listing=listings(t);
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

const nearResume='QA Engineer\nPython, Playwright, SQL, Excel';
const nearDescription='Required Python, Playwright, SQL and Git. Preferred Docker, Java, Excel.';

test('empty queues explain the best positive full score without bypassing the minimum or exposing applicant text', t => {
  const listing=listings(t);
  const strong=listing('A',{description:nearDescription});
  const weak=listing('B',{description:'Required SQL and Java'});
  const config={...options,minMatch:'70',resume:nearResume};
  const rows=[weak,listing('C',{description:'No technical requirements.'}),strong];
  const result=rankJobs(rows,config);
  assert.deepEqual(result.matches,[]);
  assert.equal(result.total,0);
  assert.deepEqual(result.bestBelow,{score:68,title:strong.title,company:strong.company,gaps:['Git']});
  const preview=rankJobs(rows,{...config,minMatch:String(result.bestBelow.score)});
  assert.equal(preview.bestBelow,null);
  assert.deepEqual(preview.matches.map(m=>m.job.id),['A']);
  assert.equal(rankJobs(rows,config).total,0);
  assert.equal(rankJobs([rows[1]],config).bestBelow,null);
  assert.equal(rankJobs(rows,{...config,minMatch:101}).bestBelow,null);
  assert.equal(rankJobs([listing(5,{description:'Required Java'})],config).bestBelow.score,0);
});

test('a near match cannot bypass filters, company limits, duplicate guards, skips or listing expiry', t => {
  const listing=listings(t);
  const options={resume:nearResume,minMatch:'70',companyCap:1,now};
  const job=listing(1,{description:nearDescription});
  for (const filter of [{skipped:[job.id]},{type:'part-time'},{excluded:job.company},
    {perCompany:new Map([['team 1',1]])},{records:[{url:job.applyUrl,status:'Applied'}]}]) {
    const result=rankJobs([job],{...options,...filter});
    assert.equal(result.bestBelow,null);
    assert.equal(result.total,0);
  }
  assert.equal(rankJobs([{...job,availability:'closed'}],options).bestBelow,null);
});

test('compiled weighted estimates put stronger candidates within the detail page budget even with misleading skill tags', t => {
  const listing=listings(t);
  const config={resume:nearResume,minMatch:'70',now};
  const page=(id,description,skills)=>listing(id,{description:undefined,skills,matchCriteria:compileMatchCriteria(description),
    detailPath:'0123456789abcdef01234567/canada-'+id+'.json'});
  const weak=Array.from({length:6},(_,index)=>page(index+1,'Required Java and Go. Preferred SQL.',['SQL']));
  const near=page(7,nearDescription,['Java']);
  const strong=page(8,'Required Python, Playwright, SQL.',['Java']);
  const absent={...page(9,'Required Python.',['Python']),hasDescription:false};
  const result=filterCandidates([...weak,absent,near,strong],config);
  assert.deepEqual(result.matches.slice(0,2).map(job=>job.id),['8','7']);
  assert.equal(result.matches.length,8);
  assert.equal(result.reasons.unsupported,1);
  // The full-text check still rejects a tampered or stale compact score.
  assert.equal(rankJobs([{...strong,description:'Required Java.'}],config).total,0);
});

test('only current, source-bound ATS listings with descriptions are eligible for automatic ranking', t => {
  const job=listings(t)(12);
  const detailPath='0123456789abcdef01234567/canada-1.json';
  const boards=[
    ['Himalayas','https://himalayas.app/companies/test/jobs/qa'],
    ['Remote OK','https://remoteok.com/remote-jobs/remote-qa-12'],
    ['Jobicy','https://jobicy.com/jobs/12-example'],
    ['Remotive','https://remotive.com/remote-jobs/example-12'],
  ].map(([source,applyUrl])=>({...job,source,applyUrl,atsUrl:job.applyUrl}));
  const bad=[
    ...boards,{...job,sourceId:'0000'},{...job,directEmployer:false},{...job,atsUrl:'https://jobicy.com/jobs/12-example'},
    {...job,posted:undefined,verified:new Date(now-2*86400000).toISOString()},
    {...job,posted:new Date(now-90*86400000).toISOString()},
    {...job,verified:new Date(now+1).toISOString()},
    {...job,metadataOnly:true},{...job,description:'',hasDescription:false},
  ];
  for (const result of [filterCandidates(bad.map(row=>({...row,detailPath})),options),rankJobs(bad,options)]) {
    assert.equal(result.total,0);
    assert.equal(result.reasons.unsupported,bad.length);
    assert.equal(result.reasons.external,7);
    assert.equal(result.reasons.needsText,2);
    assert.equal(result.bestBelow,null);
  }
  assert.equal(rankJobs([job],options).total,1);
});

test('a handoff on a direct form blocks the posting even across a role rename', t => {
  for (const [platform,suffix] of [['ashby','/application'],['lever','/apply']]) {
    const job=atsFixture(t,listings(t)(2),platform);
    assert.equal(rankJobs([job],options).total,1);
    for (const record of [{url:job.applyUrl+suffix},{pack:{sourceUrl:job.applyUrl+suffix}}]) {
      const records=[{...record,title:'Changed',status:'Submission unverified'}];
      assert.equal(rankJobs([job],{...options,records}).total,0);
    }
  }
});

test('48 hour review queue and company holds leave other employers available',async t=>{
  const {guard}=await import('../web/lib/records.mjs');
  const listing=listings(t), jobs=[listing(1),listing(2,{posted:new Date(now-47*3600000).toISOString()}),
    listing(3,{posted:new Date(now-49*3600000).toISOString()})];
  for(const status of ['Interview scheduled','Interview completed','Offer received']){
    const {heldCompanies,reason,used}=guard([{company:'TEAM 1',status}],{pauseCompanies:true,pauseInterviews:false},new Date(now),'Team 1');
    assert.match(reason,/Company paused/);
    assert.equal(used,0);
    const ranked=rankJobs(jobs,{...options,days:'2',heldCompanies});
    assert.deepEqual(ranked.matches.map(row=>row.job.company),['Team 2']);
  }
  assert.match(guard([{company:'Team 1',status:'Interview scheduled'}],{},new Date(now),'Team 2').reason,/Interview scheduled/);
});

test('spare pages rotate while waiting applications remain pinned',async()=>{
  const {queuePages}=await import('../web/lib/queue-pages.mjs');
  const pages=['a','b','b','c','d','e','f','g','h','i','j','k'];
  const pin=new Set(['j']);
  const first=queuePages(pages,pin);
  const second=queuePages(pages,pin,first.next);
  const third=queuePages(pages,pin,second.next);
  assert.deepEqual(first.pages,['j','a','b','c','d']);
  assert.deepEqual(second.pages,['j','e','f','g','h']);
  assert.deepEqual(third.pages,['j','i','k','a','b']);
  assert.deepEqual(queuePages([],pin,4),{pages:[],next:0});
});
