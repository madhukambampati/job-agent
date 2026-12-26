import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criterionLabel, indexMatcher, scoreResume } from '../web/lib/scoring.mjs';
import { detectSkills, hasTerm } from '../web/lib/jobs.mjs';

const years = report => report.breakdown.filter(row=>row.kind==='experience');
const testRole = 'At least 4 years of hands-on test automation experience with UI test automation frameworks such as Playwright, Selenium, Cypress, Mocha, Jest or JUnit.';

test('a duration applies to the named field, not every illustrative framework',()=>{
  const resume = '8+ years in test automation. Built UI test automation frameworks using Selenium.';
  const report = scoreResume(resume,testRole);
  const [duration] = years(report);
  assert.equal(duration.skill,'4+ years in Test automation');
  assert.equal(duration.evidence,'8+ years in test automation.');
  assert.match(duration.source,/with UI test automation frameworks/);
  assert.ok(report.breakdown.every(row=>row.evidence));
  const tools = report.breakdown.filter(row=>row.skill.includes('Selenium'));
  assert.equal(tools.length,1);
  assert.equal(criterionLabel(tools[0]),'Selenium');
  assert.match(tools[0].evidence,/Selenium/);
  assert.match(tools[0].source,/Playwright, Selenium, Cypress, Mocha, Jest or JUnit/);
  const unresolved = scoreResume('8 years of test automation',testRole);
  const gap = unresolved.breakdown.find(row=>row.skill.includes('Selenium'));
  assert.equal(gap.evidence,undefined);
  assert.equal(criterionLabel(gap),'One of Playwright, Selenium (+4 more)');
  assert.equal(criterionLabel(gap.skill),criterionLabel(gap));
});

test('job titles introduced as examples are not alternative years requirements',()=>{
  const posting='5 or more years where test automation was a key responsibility, as an SDET, QA engineer or software developer.';
  for (const [resume,matched] of [
    ['8 years in automated testing',true],
    ['QA automation engineer with 5+ years of experience',true],
    ['8 years as a software developer. I used Selenium.',false],
    ['8 years in QA. 1 year in test automation.',false],
    ['8 years in finance. Trained in test automation.',false],
    ['No test automation experience in 8 years.',false],
  ]) {
    const [criterion]=years(scoreResume(resume,posting));
    assert.equal(criterion.skill,'5+ years in Test automation');
    assert.equal(Boolean(criterion.evidence),matched,resume);
  }
});

test('genuine duration alternatives, conjunctions and individual minimums retain their scopes',()=>{
  const alternative=scoreResume('6 years of quality assurance','Required: 5 years in test automation, QA or software development.');
  assert.equal(alternative.breakdown.length,1);
  assert.equal(criterionLabel(alternative.breakdown[0]),'5+ years in one of Test automation, QA, Software development');
  assert.ok(alternative.breakdown[0].evidence);
  const browser='6 years with Cypress';
  assert.ok(years(scoreResume(browser,'4 years with Playwright or Cypress'))[0].evidence);
  assert.equal(years(scoreResume(browser,'4 years with Playwright and Cypress'))[0].evidence,undefined);
  const separate=years(scoreResume('8 years in test automation, 1 year in Playwright',
    '4 years in test automation including 3 years with Playwright'));
  assert.deepEqual(separate.map(row=>Boolean(row.evidence)),[true,false]);
  const tools=scoreResume('8 years in test automation. Used Selenium.',
    '4+ years in test automation (e.g. Playwright, Selenium, Cypress). Python required.');
  assert.deepEqual(tools.breakdown.map(criterionLabel),['4+ years in Test automation','Test automation','Selenium','Python']);
  assert.equal(tools.breakdown.at(-1).evidence,undefined);
});

test('end-to-end testing aliases retain their original quotes in the report and match the search index',()=>{
  for (const resume of ['E2E','Skills\nE2E\nPlaywright','Built E2E suites','E2E testing','E2E tests','End-to-end tests',
    'End to end quality engineering','End‑to‑end QA','End-to-end quality assurance','Owned end-to-end quality engineering.']) {
    const report=scoreResume(resume,'End-to-end testing required.');
    assert.ok(resume.includes(report.breakdown[0].evidence),resume);
    assert.equal(indexMatcher(resume)(['End-to-end testing']),100,resume);
    assert.ok(hasTerm(resume,'End-to-end testing'),resume);
  }
  assert.equal(scoreResume('E2E tests','End-to-end testing and E2E suites').breakdown.length,1);
  assert.ok(detectSkills('Implemented E2E test automation').includes('Test automation'));
  for(const resume of ['Built E2E encryption','End-to-end logistics','E2E sales','Never performed E2E tests','Learning end-to-end tests','Playwright']) {
    assert.equal(scoreResume(resume,'End-to-end testing required').breakdown[0].evidence,undefined,resume);
    assert.equal(indexMatcher(resume)(['End-to-end testing']),0,resume);
  }
});

test('a shared testing noun supports both terms without promoting unrelated uses',()=>{
  const text='Automated mobile and API testing.';
  const result=scoreResume(text,'Mobile testing and API testing required.');
  assert.deepEqual(result.breakdown.map(i=>[i.skill,i.evidence]),[['Mobile testing',text],['API testing',text]]);
  assert.ok(hasTerm(text,'Mobile testing'));
  assert.ok(hasTerm('Built E2E and integration tests.','End-to-end testing'));
  for (const other of ['Mobile and API development','Mobile devices and API testing','Never performed mobile and API testing']) {
    assert.equal(scoreResume(other,'Mobile testing').breakdown[0].evidence,undefined);
  }
});

test('benefits, company copy and hiring steps never count as requirements', () => {
  const real = ['Qualifications','3+ years of experience in software testing','Playwright','Strong written and spoken English'];
  const skills = text => scoreResume('QA engineer',text).breakdown.map(row=>row.skill).sort();
  const expected = skills(real.join('\n'));
  assert.equal(expected.length,3);
  const extras = ['We provide benefits surrounding all aspects of your life:\nYour health\nYour family',
    'Some of the benefits we offer:\nLife and Disability\nEmployee Assistance Program','Life at Riverstone\nFun Club',
    'Interview Process\nTechnical Interview (60 minutes)','Diversity, Equity & Inclusion\nEveryone belongs here',
    'Originally posted on Example','Full Time','$120,000 - $135,000 a year','At Riverstone, we believe in people.',
    'All candidates must successfully complete a criminal background check.','For more than 30 years we have led our field.',
    'The solutions your team builds must support rapid iteration.','Join team projects as required.'];
  for (const extra of extras) assert.deepEqual(skills([...real,extra].join('\n')),expected,extra);
});

test('company phrasing keeps the skills it asks for and later sections still count', () => {
  const skills = text => scoreResume('QA engineer',text).breakdown.map(row=>row.skill);
  assert.ok(skills('Requirements\nWe need 5+ years of experience in Java').some(skill=>/^5\+ years/.test(skill)));
  assert.ok(skills('Requirements\nCandidates must be eligible to work in Canada.').length);
  for (const heading of ['Your role as Test Developer','You will','Role Summary','Soft Skills','Requirements']) {
    assert.ok(skills('Why join Riverstone\nFun Club\n'+heading+'\nMaintain Selenium tests').includes('Selenium'),heading);
  }
});

test('described end-to-end, UI and API automation is evidence, delivery and products are not', () => {
  const match = (resume,skill) => !!scoreResume(resume,'Requirements\n'+skill).breakdown.find(row=>row.skill===skill)?.evidence;
  assert.ok(match('Tested React/Next.js applications end to end with Playwright.','End-to-end testing'));
  assert.ok(match('Maintained UI and API automation using Selenium.','UI testing'));
  assert.ok(match('Maintained UI and API automation using Selenium.','API testing'));
  for (const resume of ['Tested APIs, delivered features end to end.','Tested end-to-end encryption products.','Owned delivery end to end.']) {
    assert.equal(match(resume,'End-to-end testing'),false,resume);
  }
  assert.equal(match('Designed UI components for automation vendors.','UI testing'),false);
});
