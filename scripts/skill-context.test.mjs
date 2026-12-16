import { atsFixture } from './queue-fixture.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { detectSkills, hasTerm } from '../web/lib/jobs.mjs';
import { compileMatchCriteria, indexMatcher, listingMatcher, scoreResume } from '../web/lib/scoring.mjs';
import { prepareApplication } from '../web/lib/application.mjs';
import { rankJobs } from '../web/lib/autopilot.mjs';
import { normalizeRemotive, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = Date.parse('2026-12-16T10:00:00Z');
const refreshed = new Date(now).toISOString();
const resume = 'Example Candidate\nSkills\nSQL, Git, Playwright\nExperience\n- Created manual and automated test cases for web applications.';
const requirements = 'Required: manual testing, test automation, SQL, Playwright and Git.\nDesign and maintain test cases.';
const product = 'We develop a customer service and operations platform.';
const invite = 'Join our award-winning team in transforming an essential industry.';
const description = [product,invite,requirements].join('\n');
const job = {
  id:'12', title:'Senior SDET', company:'Example', location:'Canada', source:'Jobicy',
  applyUrl:'https://jobicy.com/jobs/12-example', availability:'active', posted:refreshed, description,
};

test('QA matching ignores product copy and recruiting slogans across search, queue and application preparation', t => {
  const report = scoreResume(resume,description);
  assert.deepEqual(report,scoreResume(resume,requirements));
  assert.equal(report.score,100);
  assert.equal(listingMatcher(resume)({matchCriteria:compileMatchCriteria(description)}),100);
  const [card] = rankJobs([atsFixture(t,job)],{now,resume,minMatch:70}).matches;
  assert.deepEqual(card.gaps,[]);
  assert.ok(card.matched.includes('Manual testing'));
  assert.equal(card.score,report.score);
  const draft = prepareApplication({...job,resume});
  assert.deepEqual(draft.unverifiedSkills,[]);
  assert.ok(draft.matchedSkills.includes('Manual testing'));
  assert.doesNotMatch(draft.resumeText,/customer service|join our/i);
  assert.equal(scoreResume(resume,'Requirements:\n' + invite).score,null);
  assert.ok(scoreResume(resume,'SQL is essential.').breakdown[0].mandatory);
  assert.ok(scoreResume(resume,'Essential skills: SQL.').breakdown[0].mandatory);
});

test('free-text requirements stay unverified without appearing as skill names in the queue', t => {
  const extra = 'Must have an unrestricted work permit.';
  const details = {...job,description:description+'\n'+extra};
  const report = scoreResume(resume,details.description);
  assert.ok(report.breakdown.some(row=>row.kind==='requirement' && row.source===extra && !row.evidence));
  assert.equal(report.score,86);
  const [card] = rankJobs([atsFixture(t,details)],{now,resume,minMatch:60}).matches;
  assert.deepEqual(card.gaps,['1 requirement to review']);
  assert.equal(card.score,86);
});

test('customer service is recognized as work or a real requirement, not a product category or collaborating team', () => {
  for (const context of [product,'Work with our customer service department.','Automate a customer service system.',
    'Typical of customer service or operational settings.','Support operational and customer service objectives.']) {
    assert.ok(!hasTerm(context,'Customer service'));
    assert.ok(!detectSkills(context).includes('Customer service'));
  }
  const actual = product + '\nExcellent customer service skills required.';
  const [criterion] = scoreResume('Provided customer service for two years.',actual).breakdown;
  assert.equal(criterion.skill,'Customer service');
  assert.ok(criterion.evidence);
  assert.ok(criterion.mandatory);
  assert.ok(detectSkills(actual).includes('Customer service'));
  assert.equal(scoreResume(product,actual).breakdown[0].evidence,undefined);
});

test('shared test-case nouns retain evidence for both testing methods and survive extraction line wraps', () => {
  const skills = ['Manual testing','Test automation','Test cases'];
  for (const phrase of ['manual and automated test cases','automated & manual test cases','manual and\nautomated test cases','manual and automated\ntest cases']) {
    const line = 'Designed '+phrase+' for release checks.';
    const report = scoreResume(line,skills.join(', '));
    assert.deepEqual(report.breakdown.map(row=>row.evidence),skills.map(()=>line.replace('\n',' ')));
    assert.equal(indexMatcher(line)(skills),100);
  }
  for (const phrase of ['Created automated test cases.', 'Manual approval and automated test cases.', 'Reviewed manual and automated deployments.']) {
    assert.equal(indexMatcher(phrase)(['Manual testing']),0);
  }
  for (const phrase of ['No experience with manual and automated test cases.','Manual and automated test cases were created by another team.']) {
    assert.equal(indexMatcher(phrase)(skills),0);
    assert.equal(scoreResume(phrase,skills.join(', ')).score,0);
  }
});

test('a work example can address test cases without a generic standalone skills line', () => {
  const work = 'Example Candidate\nExperience\n- Implemented release checks with Playwright.\n- Wrote test cases and test plans for billing.\nEducation\nBachelor of Commerce';
  const draft = prepareApplication({...job,resume:work,description:'Playwright, test cases and test plans.'});
  assert.ok(draft.matchedSkills.includes('Test cases'));
  assert.match(draft.resumeText,/Wrote test cases and test plans for billing/);
  assert.doesNotMatch(draft.resumeText,/Relevant skills[^\n]*test (?:cases|plans)/i);
});

test('legacy feeds lose stale product-derived skills on reindex without changing freshness or other source tags', async t=>{
  const dir = await mkdtemp(join(tmpdir(),'ck-skill-context-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const row = normalizeRemotive({
    id:12, url:'https://remotive.com/remote-jobs/synthetic-12', title:job.title, company_name:job.company,
    candidate_required_location:'Canada', job_type:'full_time', description, publication_date:refreshed,
  }, sources[0],refreshed);
  assert.ok(!row.skills.includes('Customer service'));
  const rows = [{...row,skills:['Customer service','Python']}];
  const release = releaseId(refreshed,rows);
  const files = await writeSegments(dir,release,rows);
  await writeFile(join(dir,'index.json'),JSON.stringify({release,refreshed,...files,discoveryVersion:4}));
  const latest = await reindexLegacy(dir,now);
  assert.equal(latest.refreshed,refreshed);
  for (const file of [latest.indexes.canada,latest.segments.canada[0]]) {
    const [job] = JSON.parse(await readFile(join(dir,file),'utf8'));
    assert.ok(!job.skills.includes('Customer service'));
    assert.ok(job.skills.includes('Python'));
    assert.ok(job.skills.includes('Manual testing'));
  }
});

test('section changes and recruiting footers do not turn company slogans or compensation into must-haves', () => {
  const core = 'Qualifications\nYou Have:\nSQL and Playwright';
  const extra = 'Additional Information\nOur vibrant culture.\nConnected team.\nIf a reasonable accommodation is required, contact us.';
  const invitation = 'You do not need to meet every requirement. If most of this describes you, apply:';
  const details = [core,'Rate: 40 to 45 CAD PH',invitation,extra].join('\n');
  const report = scoreResume(resume,details);
  assert.deepEqual(report,scoreResume(resume,'Required: SQL and Playwright'));
  assert.deepEqual(compileMatchCriteria(details),compileMatchCriteria(core));
  for (const heading of ['Flexible Benefits Package','Company Benefits','Compensation & Benefits','Why You’ll Love It Here']) {
    const text = [core,heading,'Our vibrant team.','Employer-paid training.','Required skills: Python'].join('\n');
    const rows = scoreResume(resume,text).breakdown;
    assert.deepEqual(rows.map(i=>i.skill),['SQL','Playwright','Python'],heading);
    assert.ok(rows.every(i=>i.mandatory));
  }
  const gated = scoreResume(resume,details+'\nYou must be eligible for a work permit.');
  assert.equal(gated.breakdown.at(-1).kind,'requirement');
  assert.equal(gated.cap,79);
});

test('must-have and nice-to-have skills headings set priority and never become standalone labels', t => {
  const text = 'Must-Have Skills:\nSQL and Playwright\nNice-to-Have Skills:\nPython';
  const criteria = scoreResume(resume,text).breakdown;
  assert.deepEqual(criteria.map(i=>[i.skill,i.mandatory,i.weight]),[
    ['SQL',true,4],['Playwright',true,4],['Python',false,1],
  ]);
  assert.deepEqual(compileMatchCriteria(text),compileMatchCriteria('Must have skills: SQL and Playwright\nNice to have skills: Python'));
  const [card] = rankJobs([atsFixture(t,{...job,description:text})],{now,resume}).matches;
  assert.deepEqual(card.gaps,['Python']);
});
