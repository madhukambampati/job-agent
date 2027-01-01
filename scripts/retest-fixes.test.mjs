import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareApplication } from '../web/lib/application.mjs';
import { linkHeader } from '../web/lib/name-header.mjs';
import { appliedBefore } from '../web/lib/track-job.mjs';
import { matchNote, matchStatus, scoreResume } from '../web/lib/scoring.mjs';
import { checkClaims } from '../web/lib/fact-ledger.mjs';

const resume = ['Taylor E','Toronto, ON | taylor@example.test | LinkedIn | GitHub','Professional Summary',
  'QA Automation Engineer with 7 years of experience testing web platforms and the services behind them. Builds browser checks in TypeScript with Playwright and runs them for every release. Validates event pipelines across Kafka and SQL for the reporting teams that depend on them.',
  'Technical Skills','• Languages: Java, TypeScript, SQL, Python','• Testing: Selenium, Cypress, Playwright, Postman','• Platform: Docker, Kubernetes, Jenkins, GitHub Actions',
  'Experience','QA Engineer | Sample A | 2023 - Present',
  '• Refactored database automation into reusable steps for 3 teams.','• Built 42 API tests with Playwright and TypeScript.','• Ran the regression suite in GitHub Actions for each release.',
  '• Validated SQL reports after a PostgreSQL migration.','• Applied risk-based testing to choose which checks to automate.',
  'QA Analyst | Sample B | 2019 - 2022','• Tested REST APIs with Postman.','• Reported defects in Jira.'].join('\n');
const jobs = [
  ['QA Automation Engineer','Required: Playwright, TypeScript, API testing, SQL. GitHub Actions pipelines.'],
  ['SDET','Python and Kubernetes required. Kafka events. Jenkins pipelines.'],
  ['QA Analyst','Postman and SQL required. Write test reports. Cypress preferred.'],
  ['Senior Test Engineer','Docker, GitHub Actions, Playwright and PostgreSQL.'],
];
const drafts = (title,description,extra={}) => Object.fromEntries(['off','honest','aggressive'].map(tailoring=>
  [tailoring,prepareApplication({resume,title,company:'Example Labs',description,tailoring,...extra})]));

test('each mode gives a different resume, and Aggressive a fuller letter, on every sample job', () => {
  for (const [title,description] of jobs) {
    const {off,honest,aggressive} = drafts(title,description);
    assert.equal(off.resumeText,resume);
    assert.equal(new Set([off.resumeText,honest.resumeText,aggressive.resumeText]).size,3,title);
    assert.notEqual(honest.letterText,aggressive.letterText,title);
    assert.equal(aggressive.sameAsHonest,false);
    for (const {resumeText,letterText} of [honest,aggressive]) {
      // Tailoring moves the applicant's words. It never adds a word to a written resume.
      const words = text=>new Set(text.toLowerCase().match(/[\p{L}\d+#]+/gu));
      const known = words(resume);
      assert.deepEqual([...words(resumeText)].filter(word=>!known.has(word) && !/^(?:selected|work|includes|building|validating|running|and|performed)$/.test(word)),[],title);
      assert.doesNotMatch(resumeText,/Relevant skills|Selected work spans/);
      assert.deepEqual(checkClaims({resume,text:letterText,allow:[title,'Example Labs']}).unsupported,[]);
    }
  }
});

test('Aggressive puts the posting’s tools first inside a skill row and keeps every item', () => {
  const {honest,aggressive} = drafts(...jobs[1]);
  const row = (text,label)=>text.split('\n').find(line=>line.includes(label+':'));
  assert.equal(row(honest.resumeText,'Languages'),'• Languages: Java, TypeScript, SQL, Python');
  assert.equal(row(aggressive.resumeText,'Languages'),'• Languages: Python, Java, TypeScript, SQL');
  assert.deepEqual(row(aggressive.resumeText,'Platform').split(': ')[1].split(', ').sort(),['Docker','GitHub Actions','Jenkins','Kubernetes']);
});

test('the letter opens with who is applying and why, before any work bullet or question', () => {
  const [,opening,evidence] = drafts(...jobs[0]).honest.letterText.split('\n\n');
  assert.match(opening,/^I’m applying for the QA Automation Engineer position at Example Labs\. I’m a QA Automation Engineer with 7 years of experience/);
  assert.match(opening,/Your posting asks for [^.]*Playwright/);
  assert.match(evidence,/^I built 42 API tests with Playwright and TypeScript\./);
  assert.doesNotMatch(opening,/Refactored|raised a question/i);
});

test('header words become the saved addresses, only in a contact line and only valid profiles', () => {
  const links = {linkedin:'https://www.linkedin.com/in/taylor-example/',github:'github.com/taylor-example'};
  const {honest,off} = drafts(...jobs[0],{links,letterDate:'January 1, 2027'});
  assert.match(honest.resumeText,/\| linkedin\.com\/in\/taylor-example \| github\.com\/taylor-example\n/);
  assert.match(off.letterText,/linkedin\.com\/in\/taylor-example \| github\.com\/taylor-example/);
  assert.equal(off.resumeText,resume);
  assert.deepEqual(honest.missingLinks,[]);
  assert.deepEqual(drafts(...jobs[0]).honest.missingLinks,['LinkedIn','GitHub']);
  assert.deepEqual(linkHeader(['Taylor','Uses GitHub, LinkedIn and Jira every day.'],links).changed,[]);
  assert.deepEqual(linkHeader(['Taylor','GitHub | x@example.test'],{github:'https://evil.example/github.com/a'}).missing,['GitHub']);
});

test('a job already applied to is found from another site’s link, a draft or another city is not', () => {
  const job={title:'QA Automation Engineer',company:'Novel Inc.',applyUrl:'https://jobs.lever.co/novel/1',location:'Toronto, Canada'};
  const row={id:'1',title:'QA Automation Engineer',company:'Novel',url:'https://board.example/2',country:'Toronto',status:'Applied',date:'2027-01-01',timeline:[]};
  assert.equal(appliedBefore(job,[row]),row);
  for (const status of ['Interview scheduled','Rejected','Submission unverified']) assert.ok(appliedBefore(job,[{...row,status,date:''}]),status);
  for (const status of ['Saved','Ready for review','Failed','Closed']) assert.equal(appliedBefore(job,[{...row,status,date:''}]),undefined,status);
  assert.equal(appliedBefore(job,[{...row,country:'Vancouver'}]),undefined);
  assert.equal(appliedBefore(job,[{...row,title:'QA Lead'}]),undefined);
});

test('what the employer sells is not a requirement, and every uncounted term says why', () => {
  const blurb='Acme provides risk management software that helps organizations stay safe.\n';
  const posting='Required: Playwright, SQL.\nWorks in product Scrum teams.\nMigration from MongoDB.\nStrong communication skills.\n';
  const names=text=>scoreResume(resume,text,'QA').breakdown.map(row=>row.skill);
  assert.ok(!names(blurb+posting).includes('Risk management'));
  assert.ok(names('Risk management experience required.\n'+posting).includes('Risk management'));
  assert.ok(names('You will provide risk management reports to clients and customers using our software.\n'+posting).includes('Risk management'));
  const rows=scoreResume(resume,'Risk management required.\n'+posting,'QA').breakdown.filter(row=>!row.evidence);
  for (const row of rows) assert.ok(matchNote(row).length>20);
  const risk=rows.find(row=>row.skill==='Risk management');
  assert.equal(matchStatus(risk),'unverified');
  assert.match(matchNote(risk),/Risk-based testing\. That is close, but not the same/);
  assert.match(matchNote(rows.find(row=>row.skill==='MongoDB')),/does not name this/);
});
