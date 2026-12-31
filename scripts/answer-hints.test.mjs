import assert from 'node:assert/strict';
import {test} from 'node:test';
import {answerHint,resumeLines} from '../web/lib/answer-hints.mjs';

const resume=`Alex Example
QA Engineer | API Testing | Automation
Toronto, Ontario | 416-555-0100 | alex@example.com
QA Engineer with 6+ years of experience testing payment services. Builds automation in Java with Playwright and
Selenium for release checks.
• Test Tools:   Playwright, Selenium, TestNG, Tosca, JIRA
Senior Tester | Example Inc | Toronto   Jan 2022 – Present
• Mentoring:   Mentored two junior testers and reviewed their automation code.
• Migration:   Validated records with SQL during a migration to AWS.
• Currently learning Cypress for a future project with the web team.`;

test('experience questions quote only the applicant’s own resume',()=>{
  const source=resume.replace(/\s+/g,' ');
  for(const [question,find] of [['Have you mentored other QA engineers?',/Mentored two junior/],['Have you tested data migrations?',/migration to AWS/],
    ['Describe your experience with Playwright.',/Builds automation in Java/],['Do you have hands-on experience with Tricentis Tosca?',/TestNG, Tosca/],
    ['Which automation tools do you have experience with?',/Playwright, Selenium/],['Why should we hire you?',/6\+ years/]]) {
    const hint=answerHint(question,resume);
    assert.match(hint.lines.join('\n'),find,question);
    for(const line of [...hint.lines,...(hint.draft?.split('\n') ?? [])]) assert.ok(source.includes(line),line);
  }
  assert.equal(resumeLines(resume).some(line=>/@|416|Example Inc|Cypress/.test(line)),false,'contact lines, job titles and plans are not evidence');
});

test('a missing skill is named and years are never counted',()=>{
  assert.deepEqual(answerHint('Do you have experience with Ruby on Rails?',resume),{lines:[],missing:['Ruby'],counted:false});
  assert.deepEqual(answerHint('Have you used Cypress?',resume).lines,[],'learning a tool is not experience');
  const years=answerHint('How many years of experience do you have with Playwright?',resume);
  assert.equal(years.counted,true);assert.equal(years.draft,undefined);
});

test('personal, legal and motivation questions get no reminder',()=>{
  for(const question of ['Are you legally authorized to work in Canada?','Do you require sponsorship?','What is your salary expectation?','When can you start?',
    'Do you hold a security clearance for AWS systems?','Have you been convicted of a crime?','Do you consent to a background check with SQL records?','Are you open to relocation?',
    'Are you bilingual in English and French?','Why do you want to join Example Inc?','Do you live near Toronto?','Interview Recording Consent','Are you bound by a non-compete with a Java team?',
    'Do you have relatives on the QA team?','']) assert.equal(answerHint(question,resume),null,question);
  assert.equal(answerHint('Have you used SQL?',''),null);assert.equal(answerHint(null,resume),null);
});
