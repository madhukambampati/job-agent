import { atsFixture } from './queue-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectSkills,hasTerm} from '../web/lib/jobs.mjs';
import {scoreResume,indexMatcher,evidenceQuote} from '../web/lib/scoring.mjs';
import {rankJobs} from '../web/lib/autopilot.mjs';

const core = 'Python, Java, SQL, Selenium, Playwright, Docker, TypeScript, Postman, Git, Linux';
const missing = report => report.breakdown.filter(item=>!item.evidence).map(item=>item.skill);

test('reported QA terms appear as distinct gaps without adding unverified resume evidence', () => {
  const jd = core + '\nMust have: Gatling, Go/Rust, WCAG, axe, Kafka, Pact and k6.\nISTQB Advanced certification required.\n10+ years in QA.';
  const resume = core + '\n8+ years in QA.\nISTQB Foundation.\nLearning Gatling.';
  const report = scoreResume(resume,jd);
  assert.deepEqual(missing(report), ['Gatling','Go or Rust','WCAG','axe','Kafka','Pact','k6','ISTQB Advanced','10+ years in QA']);
  assert.equal(report.score,45);
  assert.equal(report.cap,null);
  assert.match(report.reasons.join(' '),/9 must-haves/);
  assert.ok(report.breakdown.every(row=>jd.includes(row.source)));
  assert.ok(report.breakdown.filter(row=>!row.evidence).every(row=>row.mandatory && row.weight===4));
  assert.equal(report.breakdown.find(item=>item.skill==='ISTQB Advanced').kind,'certification');
  assert.equal(report.breakdown.find(item=>item.skill==='10+ years in QA').kind,'experience');
  assert.equal(scoreResume(resume+'\n'+core.repeat(3),jd).score,report.score);
  assert.equal(scoreResume(resume,jd+'\nGatling required.').score,report.score);
});

test('only thin evidence has a ceiling and every unverified must-have earns zero points', () => {
  assert.deepEqual(['Python','Python SQL','Python SQL Git','Python SQL Git Docker'].map(text=>scoreResume(core,text).score),[50,60,70,79]);
  assert.equal(scoreResume(core, core).score,100);
  assert.equal(scoreResume(core,core+'\n10+ years').score,88);
  assert.equal(scoreResume(core,core+'\n10+ years\nMandatory: ISTQB Advanced').score,79);
  assert.equal(scoreResume(core,core+'\nPreferred: ISTQB Advanced, Gatling').score,94);
  const manual = scoreResume(core,core+'\nMust have an unrestricted work permit.');
  assert.equal(manual.score,88);
  assert.equal(manual.breakdown.at(-1).kind,'requirement');
  assert.equal(scoreResume(core,'No experience required.').score,null);
});

test('years require a single sufficiently long claim with the right scope', () => {
  const qualified = (resume,jd='At least 10 years in QA')=>Boolean(scoreResume(resume,jd).breakdown.find(item=>item.kind==='experience')?.evidence);
  for (const claim of ['8+ years in QA','4 years in QA\n7 years in QA','10 years in finance, 2 years of QA',
    'Less than 10 years of QA','10 years ago','2011–2025 QA','10 years in business','5–10 years of QA','Our team has 15 years in QA']) {
    assert.equal(qualified(claim),false,claim);
  }
  assert.ok(qualified('Senior tester with 12+ years in quality assurance.'));
  assert.ok(qualified('ten years as a software engineer in test'));
  assert.ok(qualified('3 years in Python','3-5 yrs working with Python or Java'));
  assert.ok(!qualified('12 years of SQL\nLearning Java','3 years in Java'));
  assert.ok(!qualified('10 years of Python, 1 year of SQL','3 years of SQL'));
});

test('specific certifications require the right level and a completed, positive mention', () => {
  const jd = 'ISTQB Advanced certification required';
  for (const claim of ['ISTQB','ISTQB Foundation Level','CTFL','ISTQB Advanced pending','Studying ISTQB Advanced','ISTQB Advanced exam prep',
    'Without ISTQB Advanced','ISTQB Advanced expired','https://example.test/ISTQB Advanced']) {
    assert.equal(scoreResume(claim,jd).score,0,claim);
  }
  assert.match(scoreResume('Certified CTAL-TAE',jd).breakdown[0].evidence,/CTAL/);
  assert.ok(scoreResume('ISTQB Advanced Level', 'ISTQB certification required').breakdown[0].evidence);
  assert.equal(scoreResume('3 years of AWS', 'AWS Certified Solutions Architect required').score,0);
  assert.ok(scoreResume('AWS Certified Developer', 'AWS certification required').breakdown[0].evidence);
  const different = scoreResume('AWS Certified Developer', 'AWS Certified Solutions Architect required').breakdown[0];
  assert.equal(different.evidence,undefined);
  assert.match(different.mention,/Certified Developer/);
});

test('alternatives share one criterion, alongside separate required and preferred terms', () => {
  const jd = 'What you bring\nJava, Ruby or Python\nUnix or Linux\nGatling, Go/Rust\nPreferred\nk6\nRequired SQL';
  const report = scoreResume('Python, Linux, Rust, SQL',jd);
  assert.deepEqual(report.breakdown.map(item=>item.skill),['Java or Ruby or Python','Unix or Linux','Gatling','Go or Rust','k6','SQL']);
  assert.deepEqual(missing(report),['Gatling','k6']);
  assert.equal(report.breakdown[4].weight,1);
  assert.match(report.breakdown[3].source,/Go\/Rust/);
  assert.match(report.breakdown[3].evidence,/Rust/);
  assert.equal(scoreResume('SQL', 'One of Java, SQL, Python').breakdown.length,1);
  assert.equal(scoreResume('Docker', 'Kubernetes, Docker or similar tools').breakdown.length,1);
  assert.equal(scoreResume('SQL','A degree or 3 years of experience').score,0);
  assert.equal(scoreResume('3 years of professional experience','A degree or 3 years of experience').score,50);
});

test('education checks named fields, section boundaries exclude benefits and promotional text', () => {
  const jd = 'What You Bring\nHave 3 years of relevant experience and a Bachelor’s or Master’s degree in Computer Science or Engineering\nUnix or Linux\nSuccess Outcomes\nFirst 30 Days\nOverview of benefits:\nAWS, Docker and Selenium training';
  const report = scoreResume('3 years in QA\nMaster’s degree in Computer Science\nLinux',jd);
  assert.equal(report.breakdown.length,3);
  assert.deepEqual(missing(report),[]);
  assert.equal(missing(scoreResume('3 years of QA\nBachelor’s degree in Finance\nUnix',jd)).length,1);
});

test('case, aliases and skill boundaries preserve accurate original quotes', () => {
  const text = 'Gatling, Go/Rust, ISTQB, WCAG, axe, Kafka, Pact, k6';
  assert.deepEqual(new Set(detectSkills(text)),new Set(['Gatling','Go','Rust','ISTQB','WCAG','axe','Kafka','Pact','k6']));
  assert.deepEqual(detectSkills('Let us go to market and go the extra mile. Go-to-market. Go live.'),[]);
  assert.deepEqual(detectSkills('imPACT, rustling, flaxen, K60, JavaScript'),['JavaScript']);
  assert.equal(indexMatcher('Golang and axe-core')(['Go','axe']),100);
  assert.equal(hasTerm('I want to go home','Go'),false);
  assert.match(evidenceQuote('Implemented tests with Golang','Go'),/Golang/);
  assert.deepEqual(missing(scoreResume('TypeScript', 'JavaScript')),['JavaScript']);
  assert.deepEqual(scoreResume('TypeScript','JavaScript').breakdown[0].related,['TypeScript']);
});

test('the queue uses the weighted description estimate even with perfect index terms', t => {
  const job = {id:'synthetic',title:'QA Engineer',company:'Test fixture',source:'Jobicy',
    applyUrl:'https://jobicy.com/jobs/12-fixture',availability:'active',skills:detectSkills(core),
    description:core+'\n10+ years in QA\nRequired: ISTQB Advanced certification'};
  const options = {resume:core+'\n8+ years in QA'};
  assert.equal(rankJobs([atsFixture(t,job)],{...options,minMatch:80}).total,0);
  const match=rankJobs([atsFixture(t,job)],{...options,minMatch:79}).matches[0];
  assert.equal(match.score,79);
  assert.deepEqual(match.gaps,['10+ years in QA','ISTQB Advanced']);
});

test('positive skills next to contacts survive without scoring addresses or URL paths', () => {
  const resume = 'Python, SQL | user+Docker@example.test | https://example.test/Java\nPostman tester.person@example.test playwright';
  const report = scoreResume(resume,'Python, SQL, Postman, Playwright, Docker and Java');
  assert.deepEqual(missing(report),['Docker','Java']);
  for (const item of report.breakdown) {
    assert.doesNotMatch(item.evidence ?? '',/@|example\.test|https:/);
    assert.equal(item.mention,undefined);
  }
  assert.equal(indexMatcher(resume)(['Postman','SQL','Java','Docker']),50);
});

test('local qualifiers stay scoped and uncertain quotes never earn points', () => {
  const resume = [
    'I used Java and SQL, but never used Selenium or Cypress.',
    'Python, Docker (learning), Playwright.',
    'No experience with Terraform, Kubernetes or Ansible.',
    'Mentored team members and currently studying Gatling.',
    'Automated tests without downtime.',
  ].join('\n');
  const report = scoreResume(resume,'Java, SQL, Python, Playwright, Mentorship, Test automation\nSelenium, Cypress, Docker, Terraform, Kubernetes, Ansible, Gatling');
  assert.deepEqual(missing(report),['Selenium','Cypress','Docker','Terraform','Kubernetes','Ansible','Gatling']);
  for (const row of report.breakdown) {
    if (row.evidence) assert.equal(row.mention,undefined);
    else assert.match(row.mention,/never used|learning|no experience|studying/i);
  }
  assert.equal(indexMatcher(resume)(['Cypress','Python','Terraform','Playwright']),50);
  const later = scoreResume('I was learning SQL.\nBuilt SQL dashboards.','SQL').breakdown[0];
  assert.match(later.evidence,/Built SQL/);
  assert.equal(later.mention,undefined);
});

test('partial qualifications appear for review without earning points', () => {
  const report = scoreResume('8+ years in quality assurance. ISTQB Foundation. Studying an MBA.',
    '10 years in QA, ISTQB Advanced required\nMBA');
  assert.equal(report.score,0);
  assert.deepEqual(report.breakdown.map(item=>item.mention),['8+ years in quality assurance.','ISTQB Foundation.','Studying an MBA.']);
  assert.equal(report.cap,70);
  const legal = scoreResume('I have an unrestricted work permit.','Must have an unrestricted work permit.');
  assert.equal(legal.score,0);
  assert.match(legal.breakdown[0].mention,/unrestricted work permit/);
});

test('curated inflections and tool aliases match actual text, never adjacent tools', () => {
  const resume = 'Mentored colleagues, debugged services, analyzed data and managed projects.\nBuilt test automation frameworks with K8s, GCP and ECMAScript.\nUnit tests and testing APIs.';
  const jd = 'Mentorship, debugging, data analysis, project management.\nTest frameworks, Test automation, Kubernetes, Google Cloud Platform, JavaScript.\nUnit testing, API testing';
  const report = scoreResume(resume,jd);
  assert.equal(report.score,100);
  assert.deepEqual(missing(report),[]);
  assert.ok(report.breakdown.every(item=>resume.includes(item.evidence)));
  assert.equal(indexMatcher(resume)(['GCP','Google Cloud','Golang']),50);
  assert.equal(scoreResume('Worked with Node.js','JavaScript').score,0);
  assert.equal(scoreResume('Used JavaScript','Java').score,0);
  assert.deepEqual(missing(scoreResume('Postman and API tests','Playwright and Selenium')),['Playwright','Selenium']);
});
