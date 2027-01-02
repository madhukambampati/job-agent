import test from 'node:test';
import assert from 'node:assert/strict';
import {employerBrowseFilter} from '../web/lib/discovery.mjs';
import {matchesJob} from '../web/lib/jobs.mjs';
import {contactEndpoint} from '../web/lib/posting-contact.mjs';

test('employer browsing allows missing terms without changing eligibility or admitting conflicting terms',()=>{
  const filter={type:'full-time',workplace:'remote',destination:'direct'};
  const job={directEmployer:true,title:'SDET',company:'Fixture',applyUrl:'https://jobs.lever.co/fixture/11111111-2222-4333-8444-555555555555',type:'',workplace:'',description:'',location:'Canada'};
  const browse=employerBrowseFilter(filter);
  assert.ok(matchesJob(job,browse));
  assert.ok(matchesJob({...job,type:'full-time',workplace:'remote'},browse));
  for(const conflict of [{type:'contract'},{type:'part-time'},{workplace:'onsite'},{workplace:'hybrid'}])
    assert.ok(!matchesJob({...job,...conflict},browse));
  assert.ok(!matchesJob(job,filter));
  assert.ok(!matchesJob(job,employerBrowseFilter(filter,true)));
  assert.ok(!matchesJob(job,employerBrowseFilter({...filter,destination:''})));
  assert.equal(contactEndpoint(job.applyUrl),null);
});

import {reviewMatch,scoreResume} from '../web/lib/scoring.mjs';
import {prepareApplication} from '../web/lib/application.mjs';

test('short generic snippets stay unscored and wrapped requirements keep their scope',()=>{
  const resume='QA Automation Engineer with 8 years.';
  assert.equal(reviewMatch(resume,'QA Automation Engineer with Playwright, SQL and API testing.').score,null);
  const posting='Requirements\n5+ years in\ntest automation\nExperience identifying when a tool\nis wrong.\nSQL';
  const rows=text=>scoreResume(text,posting,'SDET').breakdown;
  const years=text=>rows(text).find(row=>row.kind==='experience' && /Test automation/i.test(row.skill));
  assert.ok(years(resume)?.evidence);
  assert.ok(!years('QA Automation Engineer with 8 years in finance.')?.evidence);
  assert.ok(!years('QA Automation Engineer with 8 years of experience in software testing.')?.evidence);
  assert.ok(!rows(resume).some(row=>/^is wrong|a tool$/i.test(row.skill)));
});

test('data validation needs meaningful database work, not keyword proximity',()=>{
  const found=text=>scoreResume(text,'Required: SQL for data validation.','SDET').breakdown.find(row=>row.skill==='Data validation').evidence;
  for (const text of ['Used SQL to validate order totals and payment records.', 'Validated customer records in PostgreSQL.', 'Wrote SQL queries to verify database records.']) assert.ok(found(text),text);
  for (const text of ['SQL injection validation','Maintained a SQL database.','Validated input forms with JavaScript.']) assert.ok(!found(text),text);
});

test('another person’s work and explicitly missing skills do not become applicant evidence',()=>{
  const description='Required: Playwright and SQL. Maintain our automated tests and API coverage.';
  for (const line of ['Manager: Led API testing with Playwright and SQL for checkout.', 'Built SQL reports but lacked experience in Playwright.']) {
    const resume='QA Engineer\nEXPERIENCE\n• '+line;
    const match=scoreResume(resume,description,'QA Engineer');
    assert.ok(!match.breakdown.find(r=>r.skill==='Playwright').evidence);
    const draft=prepareApplication({resume,description,title:'QA Engineer',company:'Fixture'});
    assert.doesNotMatch(draft.letterText,/I led API testing|shows my experience with them/i);
  }
});

import {draftAnswers} from '../web/lib/answer-drafts.mjs';
test('drafts quote the start of wrapped evidence once and distinguish optional Profile history',()=>{
  const resume='EXPERIENCE\n• Built API tests\nusing Playwright\nfor checkout.\n• Built API tests using Playwright for checkout.';
  const employment='• Mentored engineers on continuous integration.';
  const rows=draftAnswers({resume,employment});
  assert.deepEqual(rows.flatMap(row=>row.sources.map(source=>[source.origin,source.line])),[['Resume',2],['Profile employment',1]]);
  assert.equal(rows[0].sources[0].text,'Built API tests using Playwright for checkout.');
  assert.equal(draftAnswers({resume}).length,1);
  for(const line of ['Our team: Built API tests with Playwright for checkout.', 'Future: Build API tests for checkout with Playwright.',
    'Manager: Led API testing for the checkout team.', 'Verified my work permit and salary arrangements.']) {
    assert.deepEqual(draftAnswers({resume:line,employment:line}),[]);
  }
});

import {planAny} from '../extension/any-form.mjs';
test('generic exact contact labels work while declarations remain manual even with saved answers',()=>{
  const profile={givenName:'Synthetic',familyName:'Example',city:'Toronto',country:'Canada',tel:'fixture'};
  const labels=['First name (required)','City / Town','Country / Region','Phone (optional)'];
  const sensitive=['Are you entitled to work in Canada?','Any relatives employed here?','Do you have a non-compete agreement?',
    'Are you bilingual?', 'Have you been convicted of an offence?', 'Do you hold a driving licence?'];
  const fields=[...labels,...sensitive].map((label,n)=>({n,label,kind:'text',required:true}));
  const result=planAny(fields,{profile,answers:sensitive.map(question=>({question,value:'Yes'}))});
  assert.deepEqual(result.choices.map(c=>c.label),labels);
  assert.ok(sensitive.every(q=>result.left.includes(q)));
});

import {followUpAgenda} from '../web/lib/follow-up.mjs';
test('follow-up agenda uses scheduled dates, preserves the next action and ignores closed history',()=>{
  const calendar=['2027-01-01','2027-01-02','2027-01-03'].map(date=>({date,kind:'Follow-up',item:{status:'Applied',nextAction:'Review the posting'}}));
  for(const status of ['Rejected','Closed','Withdrawn'])calendar.push({date:'2027-01-01',kind:'Follow-up',item:{status}});
  const rows=followUpAgenda([...calendar,{...calendar[0],kind:'Interview'}],'2027-01-02');
  assert.deepEqual(rows.map(r=>r.when),['Overdue','Today','Upcoming']);
  assert.equal(rows[0].item.nextAction,'Review the posting');
});
