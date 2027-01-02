import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareApplication } from '../web/lib/application.mjs';
import { linkHeader } from '../web/lib/name-header.mjs';
import { appliedBefore } from '../web/lib/track-job.mjs';
import { matchNote, matchStatus, reviewMatch, scoreResume } from '../web/lib/scoring.mjs';
import { checkHandoff } from '../web/lib/handoff.mjs';
import { stageReview } from '../web/lib/track-job.mjs';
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

test('a list of test types shares its noun, and a code review counts as one', () => {
  const found=(line,post='Required: unit testing, code review.')=>scoreResume('Taylor E\nExperience\nQA Engineer | A | 2023 - Present\n'+line,post,'QA')
    .breakdown.filter(row=>row.evidence).map(row=>row.skill).sort();
  assert.deepEqual(found('• Integrated unit, API and UI tests in Jenkins.'),['Unit testing']);
  assert.deepEqual(found('• Ran unit/integration tests for each release.'),['Unit testing']);
  assert.deepEqual(found('• Review peer merge requests for the test framework.'),['Code review']);
  // A list of other things next to a test word proves nothing.
  assert.deepEqual(found('• Priced each unit, API calls and storage for the team.'),[]);
  assert.deepEqual(found('• Built the API, UI and database for an internal tool.','Required: API testing, UI testing.'),[]);
});

test('a requirement is not cut at “i.e.” or in the middle of a word', () => {
  const posting='Qualifications:\n- Strong grasp of software engineering principles (i.e. code review, unit testing, scalability).\n'+
    '- Experience in planning and decision making approaches (e.g., optimal control, optimization based approaches, search methods, probabilistic decision making).\n- Experience owning a product with many customers that depend on it every single day across several regions and more than one legal entity worldwide.';
  const names=scoreResume(resume,posting,'Engineer').breakdown.map(row=>row.skill);
  assert.ok(names.includes('Unit testing') && names.includes('Code review'));
  assert.ok(!names.some(name=>/\(i\.e\.$|,$/.test(name)),names.join('\n'));
  assert.ok(names.includes('Experience in planning and decision making approaches.'));
  assert.ok(names.some(name=>/^Experience owning .* \p{L}+…$/u.test(name) && name.length<=120));
});

test('a job outside the applicant’s field gets examples and facts, not general advice', () => {
  const description='Acme is an AI-first company.\nYou will design motion planning software.\nRequired: Python, Kubernetes, code review.\nExperience in robotics.\nWe may use AI to review applications.';
  for (const tailoring of ['honest','aggressive']) {
    const {letterText}=prepareApplication({resume:resume+'\n• Evaluated an AI chatbot with a set of sample prompts.\n• Reviewed merge requests for the shared Python test library and explained each finding to its author.\n• Wrote Python scripts that compare Kubernetes settings between two test environments before each release.',
      title:'Robotics Software Engineer',company:'Example Labs',description,tailoring});
    assert.doesNotMatch(letterText,/left me curious|Code Review|Unit Testing/);
    assert.match(letterText,/Python/);
    assert.match(letterText,/reviewed merge requests/i);
  }
});

test('a sentence wrapped across lines is one requirement, and short lower-case lists stay apart', () => {
  const rows = scoreResume('QA Engineer','Must have:\nHas built tools that test software, with sound judgment on what to check and when a tool\nis wrong.\nplaywright\nsql','QA Engineer').breakdown.map(row=>row.skill);
  assert.ok(rows.every(row=>!/^is wrong/.test(row)),rows.join(' | '));
  assert.ok(rows.includes('Playwright') && rows.includes('SQL'));
});

test('an automation title with enough years meets a test automation tenure, a manual or unrelated one does not', () => {
  const asks = 'Required: 5+ years in test automation or software engineering.';
  const find = text => scoreResume(text,asks,'SDET').breakdown.find(row=>/^5\+ years/.test(row.skill)).evidence;
  assert.ok(find('QA Automation Engineer / SDET with 8 years of experience testing backend services and APIs.'));
  for (const text of ['QA Automation Engineer with 3 years of experience testing backend services.','Accountant with 8 years of experience preparing tax returns.','Reported to a QA Automation Engineer with 8 years of experience testing services.','Manual QA Analyst with 8 years of experience writing reports.'])
    assert.ok(!find(text),text);
});

test('checking data or a database with SQL counts as data validation, form checks do not', () => {
  const find = text => scoreResume(text,'Required: SQL for data validation.','SDET').breakdown.find(row=>row.skill==='Data validation').evidence;
  for (const text of ['• Tested orders with SQL database validation.','• Validated SQL Server and DB2 backends.','• Strong backend validation on SQL stores.']) assert.ok(find(text),text);
  for (const text of ['• Validated checkout screens with users.','• Managed a database of suppliers.']) assert.ok(!find(text),text);
});

test('a line or two of a posting gets no percentage in review', () => {
  const thin = reviewMatch('QA Engineer. Built Playwright tests.','Test our app with Playwright.');
  assert.equal(thin.score,null); assert.match(thin.reasons[0],/too short/); assert.ok(thin.breakdown.length);
  assert.ok(reviewMatch('QA Engineer. Built Playwright tests.','Required: Playwright, SQL, Docker, Jenkins, Python.').score>0);
});

import {draftForQuestion} from '../web/lib/answer-drafts.mjs';
test('An actual screening prompt selects only source-backed actions and leaves missing or sensitive facts manual',()=>{
  const work='Example\nWork Experience\n- Built 42 Playwright tests for browser releases.';
  const answer=draftForQuestion('Describe your experience with Playwright.',work);
  assert.equal(answer.answer,'I built 42 Playwright tests for browser releases.');
  assert.deepEqual(answer.sources,[{line:3,text:'Built 42 Playwright tests for browser releases.',origin:'Resume'}]);
  assert.equal(draftForQuestion('Describe your experience with Playwright.','',work).sources[0].origin,'Profile employment');
  for(const ask of ['Are you an expert in Playwright?', 'Describe your Selenium and Playwright experience.',
    'Tell us about Playwright and your work permit.', 'Explain your Playwright background and your salary expectations.',
    'How many years of Playwright experience?', 'Describe Playwright projects and any non-compete agreement.',
    'Describe Playwright tests. Are you related to an employee?', 'Describe Playwright work and sponsorship requirements.'])
    assert.equal(draftForQuestion(ask,work),null,ask);
  assert.equal(draftForQuestion('Describe your Playwright experience.','Skills: Playwright, TypeScript, Git'),null);
});

test('Screening drafts never detach a qualifier or another owner from an action',()=>{
  const action='Built 42 Playwright tests for browser releases.';
  for(const head of ['Training only: ','No experience: ','Teammate: ','Future goals: ','Other team: ','Future goals\n','Requirements\n']) {
    const text=head+action;
    assert.equal(draftForQuestion('Describe your Playwright experience.',text),null,head);
  }
  assert.equal(draftForQuestion('Explain your Playwright work and whether you are an employee.',action),null);
});
