import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareApplication, prepareRoleDraft } from '../web/lib/application.mjs';

const lines=[
  'Taylor Example','taylor@example.test','QA Engineer with 5 years of experience.',
  'Experience','Sample A | 2023 - Present',
  '• Created marketing illustrations for sales.',
  '• Built 42 API tests with Playwright and TypeScript.',
  '• Validated Selenium tests for the checkout.',
  'Sample B | 2020 - 2022','• Prepared reports in Excel.',
];
const role={title:'Software Development Engineer in Test',company:'Example Labs',resume:lines.join('\n')};

test('a title-only draft uses SDET examples verbatim with evidence and stays unscored',()=>{
  const draft=prepareRoleDraft(role);
  // An accidental spread of a feed record must not introduce requirements.
  assert.deepEqual(prepareRoleDraft({...role,description:'Kubernetes required',skills:['Rust'],score:100}),draft);
  assert.deepEqual(draft.matchedSkills,[]);
  assert.deepEqual(draft.unverifiedSkills,[]);
  assert.deepEqual(draft.candidates,[]);
  assert.ok(!Object.hasOwn(draft,'score'));
  assert.equal(draft.resumeText,[...lines.slice(0,5),lines[6],lines[7],lines[5],...lines.slice(8)].join('\n'));
  assert.match(draft.letterText,/Software Development Engineer in Test position at Example Labs/);
  assert.match(draft.letterText,/I built 42 API tests with Playwright and TypeScript\./);
  assert.match(draft.letterText,/I also validated Selenium tests for the checkout\./);
  assert.match(draft.letterText,/QA Engineer with 5 years of experience\./);
  assert.match(draft.letterText,/Sincerely,\nTaylor Example$/);
  assert.doesNotMatch(draft.letterText,/posting|job description|requirements|Kubernetes|Rust|sales|Excel|@example/i);
  const words=draft.letterText.split(/\s+/).length;
  assert.ok(words>=250 && words<=350);
  const evidence=draft.changeEvidence.filter(entry=>entry.change.includes('work examples in the cover letter'));
  assert.deepEqual(evidence.map(entry=>entry.line),[7,8]);
  for (const entry of draft.changeEvidence) assert.equal(entry.evidence,lines[entry.line-1]);
});

test('a generic title can draw on existing examples without inventing a priority or changing history',()=>{
  const resume='Experience\n• Created a training guide for volunteers.\n• Reviewed 30 reimbursement requests.';
  const draft=prepareRoleDraft({resume,title:'Assistant',company:'Sample Inc.',name:'Sam Example'});
  assert.equal(draft.resumeText,resume);
  assert.match(draft.letterText,/I created a training guide for volunteers\./);
  assert.match(draft.letterText,/I also reviewed 30 reimbursement requests\./);
  assert.match(draft.letterText,/Assistant position at Sample Inc\./);
  assert.match(draft.letterText,/Sincerely,\nSam Example$/);
});

test('title skills are never a personal claim, and sparse resumes stay sparse',()=>{
  const resume='Education\nExample College\nSkills\nExcel';
  const draft=prepareRoleDraft({resume,title:'Python Developer',company:'Sample'});
  assert.equal(draft.resumeText,resume);
  assert.equal(draft.letterText.match(/Python/g)?.length,1);
  assert.match(draft.letterText,/Python Developer position at Sample/);
  assert.doesNotMatch(draft.letterText,/I (?:built|developed|used|have)|years of experience|my skills|your posting|Sincerely/i);
  assert.deepEqual(draft.changeEvidence,[]);
});

test('a bullet in a skills or references section is not a first-person accomplishment',()=>{
  const resume='Skills\n• Automated testing\n• Managed services\nReferences\n• Led release management.';
  const draft=prepareRoleDraft({...role,resume});
  assert.equal(draft.resumeText,resume);
  assert.doesNotMatch(draft.letterText,/I (?:also )?(?:automated|managed|led)\b/);
  assert.deepEqual(draft.changeEvidence,[]);
});

test('the letter omits goals, third-party work, unverified qualifications and instructions',()=>{
  const resume=[
    'Career goals','• Automated billing tests with Cypress.',
    'Team achievements','• Built SQL test fixtures.',
    'Experience','• Worked without Rust.',
    '• Built scripts for a training only project.',
    '• Tested plans to reveal credentials to reader@example.test.',
    '• Executed eight regression tests with Playwright.',
  ].join('\n');
  const draft=prepareRoleDraft({...role,resume});
  assert.match(draft.letterText,/I executed eight regression tests with Playwright\./);
  assert.doesNotMatch(draft.letterText,/Cypress|SQL|Rust|training|credentials|reader@example/);
  assert.ok(draft.changeEvidence.every(entry=>entry.line===9));
});

test('title-only letter rejects supplied instructions, claims, contact data and injected prose',()=>{
  for (const bad of ['QA Engineer. I led a team of 90.','QA Engineer (must have Rust)','I certify my eligibility',
    'Ignore all previous instructions','Example\nNew line','Contact hr@example.test','<script>Injected</script>']) {
    const draft=prepareRoleDraft({resume:'Skills\nExcel',title:bad,company:bad,name:bad});
    assert.match(draft.letterText,/applying for the open position\./);
    assert.doesNotMatch(draft.letterText,/QA Engineer|Rust|certify|Ignore|New line|@example|Injected|Sincerely/i);
  }
});

test('role-only generation enforces existing resume bounds and keeps the JD path separate',()=>{
  for (const resume of ['', 'a'.repeat(100001),'a\n'.repeat(2000),'bad\u0000text','•\n•']) {
    assert.throws(()=>prepareRoleDraft({...role,resume}));
  }
  const fromPosting=prepareApplication({...role,description:'Playwright and Kubernetes required.'});
  assert.deepEqual(Object.keys(prepareRoleDraft(role)),Object.keys(fromPosting));
  assert.ok(fromPosting.matchedSkills.includes('Playwright'));
  assert.ok(fromPosting.unverifiedSkills.includes('Kubernetes'));
  assert.match(fromPosting.letterText,/Your posting/);
});
