import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareApplication, prepareRoleDraft } from '../web/lib/application.mjs';

const lines = [
  'Taylor Example', 'taylor@example.test', 'Experience', 'Sample A | 2023 - Present',
  '• Created marketing illustrations for sales.',
  '• Built 42 API tests with Playwright.',
  '• Validated Selenium tests for checkout.',
  'Sample B | 2020 - 2022', '• Prepared reports in Excel.',
];
const input = {
  resume:lines.join('\n'), title:'Software Engineer in Test', company:'Example Labs',
  description:'Playwright, Selenium and Kubernetes required.',
};

for (const prepare of [prepareApplication, prepareRoleDraft]) {
  test(prepare.name + ' defaults to Honest and rejects unknown modes', () => {
    assert.deepEqual(prepare(input), prepare({...input,tailoring:'honest'}));
    assert.throws(() => prepare({...input,tailoring:'auto'}), /tailoring/);
  });

  test(prepare.name + ' Off preserves the exact text and reports only letter changes', () => {
    const resume = '  ' + lines.join('\r\n') + '  \r\n';
    const draft = prepare({...input,resume,tailoring:'off'});
    assert.equal(draft.resumeText,resume);
    assert.equal(draft.letterText,prepare({...input,resume}).letterText);
    assert.match(draft.letterText,/Software Engineer in Test position at Example Labs/);
    assert.match(draft.letterText,/I built 42 API tests with Playwright/);
    assert.ok(draft.changes.length && draft.changes.every(change=>change.includes('letter')));
    for (const item of draft.changeEvidence) assert.equal(item.evidence,resume.split('\r\n')[item.line-1]);
  });

  test(prepare.name + ' Aggressive highlights two relevant actions with original line numbers', () => {
    const honest = prepare(input);
    const draft = prepare({...input,tailoring:'aggressive'});
    const [summary,history] = draft.resumeText.split('\nExperience\n');
    assert.notEqual(draft.resumeText,honest.resumeText);
    assert.match(summary,/building 42 API tests with Playwright and validating Selenium tests for checkout/);
    assert.doesNotMatch(summary,/marketing|Excel/);
    assert.equal(history,honest.resumeText.split('\nExperience\n')[1]);
    const links = draft.changeEvidence.filter(entry=>entry.change.includes('two matching work examples'));
    assert.deepEqual(new Set(links.map(entry=>entry.line)),new Set([6,7]));
    for (const item of draft.changeEvidence) assert.equal(item.evidence,lines[item.line-1]);
    assert.deepEqual(draft.matchedSkills,honest.matchedSkills);
    assert.deepEqual(draft.unverifiedSkills,prepare===prepareApplication ? ['Kubernetes'] : []);
    assert.doesNotMatch(draft.resumeText + draft.letterText,/Kubernetes/);
  });

  test(prepare.name + ' Aggressive does not promote negated or aspirational experience', () => {
    const resume = [
      'Experience','• Built API tests with Playwright.', '• Tested features without Selenium.',
      'Skills to learn','Kubernetes', 'Team achievements','• Built 500 Selenium tests.',
    ].join('\n');
    const draft = prepare({...input,resume,tailoring:'aggressive'});
    assert.ok(draft.resumeText.endsWith(resume));
    const summary = draft.resumeText.split('Experience')[0];
    assert.doesNotMatch(summary + draft.letterText,/Selenium|Kubernetes|500/);
    assert.ok(draft.changeEvidence.every(entry=>entry.line===2));
  });
}

test('mode-specific reports, role relevance and the local example selector respect the original scope', () => {
  const off = prepareApplication({...input,tailoring:'off',reportFor:'resume'});
  assert.deepEqual(off.changes,[]);
  assert.deepEqual(off.changeEvidence,[]);
  const aggressive = prepareApplication({...input,tailoring:'aggressive',reportFor:'letter'},[1,0]);
  assert.ok(aggressive.changes.every(change=>change.includes('letter')));
  assert.match(aggressive.resumeText,/validating Selenium tests for checkout and building 42 API tests/);
  assert.throws(()=>prepareApplication({...input,tailoring:'off'},[0,0]),/Invalid selection/);
  const sparse = prepareRoleDraft({...input,title:'Assistant',tailoring:'aggressive'});
  assert.equal(sparse.resumeText,input.resume);
});

const long = ['Taylor Example','taylor@example.test | 555-010-0199','Professional Summary',
  'QA engineer with 6 years of experience testing web platforms and the services behind them. Builds browser checks in TypeScript with Playwright and runs them for every release. Validates event pipelines across Kafka and SQL for reporting teams that depend on them.',
  'Technical Skills','• Languages: TypeScript, SQL, Python','• Messaging: Kafka, RabbitMQ','• Platform: Docker, Kubernetes, Jenkins',
  'Experience','Sample A | 2023 - Present','• Built 42 API tests with Playwright.','• Validated Kafka events for the reporting platform.'].join('\n');

test('Off, Honest and Aggressive differ on a resume with a long summary and invent nothing', () => {
  const job = {resume:long,title:'QA Engineer',company:'Example Labs',description:'Required: Kafka, SQL, Kubernetes, Docker, Jenkins, Python.'};
  const [off,honest,aggressive] = ['off','honest','aggressive'].map(tailoring=>prepareApplication({...job,tailoring}).resumeText);
  assert.equal(off,long);
  assert.equal(new Set([off,honest,aggressive]).size,3);
  assert.ok(honest.indexOf('Platform: Docker') < honest.indexOf('Languages:'));
  assert.ok(aggressive.indexOf('Validates event pipelines') < aggressive.indexOf('Builds browser checks'));
  assert.ok(honest.indexOf('Builds browser checks') < honest.indexOf('Validates event pipelines'));
  const known = new Set(long.toLowerCase().match(/[\p{L}\d]+/gu));
  for (const text of [honest,aggressive]) {
    const added = text.toLowerCase().match(/[\p{L}\d]+/gu).filter(word=>!known.has(word));
    assert.deepEqual(added.filter(word=>!['selected','work','includes','relevant','skills','include','building','validating','spans'].includes(word)),[]);
  }
});

test('one leftover skill is never added after a written summary', () => {
  for (const tailoring of ['honest','aggressive']) {
    const draft = prepareApplication({resume:long,title:'QA Engineer',company:'Example Labs',description:'Kafka, SQL and RabbitMQ required.',tailoring});
    assert.doesNotMatch(draft.resumeText,/Relevant skills/);
  }
});

test('the dated letter header uses only the resume name and contact line', () => {
  const draft = prepareApplication({...input,letterDate:'January 1, 2027'});
  assert.ok(draft.letterText.startsWith('Taylor Example\ntaylor@example.test\n\nJanuary 1, 2027\n\nDear hiring team,\n\nI’m applying for the Software Engineer in Test position at Example Labs.'));
  assert.ok(prepareApplication(input).letterText.startsWith('Dear hiring team,'));
});

test('an initial in the resume header becomes the full name from the profile, never a different name', () => {
  const resume = long.replace('Taylor Example','Taylor E');
  const first = (name,tailoring) => prepareApplication({...input,resume,name,tailoring}).resumeText.split('\n')[0];
  assert.equal(first('Taylor Example','honest'),'Taylor Example');
  assert.equal(first('Taylor Example','off'),'Taylor E');
  assert.equal(first('Taylor Smith','honest'),'Taylor E');
  assert.equal(first('Jordan Example','aggressive'),'Taylor E');
  const draft = prepareApplication({...input,resume,name:'Taylor Example'});
  assert.ok(draft.changeEvidence.some(row=>row.change.includes('full name') && row.line===1 && row.evidence==='Taylor E'));
});

test('Aggressive promotes an independent matching PDF summary line with its original evidence',()=>{
  const intro='Quality engineer specializing in release reliability.';
  const generic='Supports release planning for distributed teams.';
  const relevant='Builds Playwright test automation for checkout workflows.';
  const run=(mode,line)=>prepareApplication({...input,description:'Playwright test automation required for browser releases.',
    resume:['Example Applicant','Professional Summary',intro,generic,line,'Experience','QA Engineer | Sample | 2022 - Present'].join('\n'),tailoring:mode});
  const promoted=run('aggressive',relevant);
  assert.ok(promoted.resumeText.includes([intro,relevant,generic].join('\n')));
  assert.ok(promoted.changeEvidence.some(row=>row.line===5 && row.evidence===relevant));
  for (const mode of ['off','honest']) assert.ok(run(mode,relevant).resumeText.includes([intro,generic,relevant].join('\n')));
  const dependent='These projects use Playwright and test automation.';
  assert.ok(run('aggressive',dependent).resumeText.includes([intro,generic,dependent].join('\n')));
});

test('A project reference stays after the sentence that introduced the project',()=>{
  const resume=['Example Applicant','Professional Summary','Quality engineer specializing in release reliability.',
    'Built the payment processing service.','Used Playwright for this project.','Experience','QA Engineer | Example | 2022 - Present'].join('\n');
  const draft=prepareApplication({...input,resume,description:'Playwright test automation required.',tailoring:'aggressive'});
  assert.ok(draft.resumeText.includes('Built the payment processing service.\nUsed Playwright for this project.'));
});
