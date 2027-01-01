import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareApplication } from '../web/lib/application.mjs';
import { renderApplicationPdf, renderApplicationDocx } from '../web/lib/document-layout.mjs';
import { pdfText, wordXml } from '../web/lib/document-input.mjs';

const target = {
  title:'Agentic QA Engineer',
  description:'Required skills: Playwright and TypeScript, test automation frameworks, test automation. Agentic testing. Nice to have: SQL, Selenium and Java.',
};
const work = [
  'Technical Skills', 'Test Automation Framework, SQL, Java, Selenium, Playwright, TypeScript, Git',
  'Professional Experience', 'Recent Co | 2024 - Present',
  '• Spearheaded Playwright and TypeScript E2E suites.',
  '• Maintained reliable Playwright coverage for', 'API and mobile applications.',
  'Historic Co | 2016 - 2021',
  '• Performed SQL Server/DB2 backend validation.',
  '• Built Selenium tests in Java for benefits teams.',
  'Projects', 'Agentic QA:', '• Developed agentic AI tools for quality reviews.',
];

test('highlights follow the whole summary, including PDF wraps, separate paragraphs and years', () => {
  const opening = 'QA engineer with 8+ years in quality engineering building reusable';
  for (const gap of ['', ' ', '\n', '\n\n']) {
    const resume = [
      'Taylor Example', 'PROFESSIONAL SUMMARY', opening, gap,
      'automation that gives product teams', 'reliable feedback on releases.',
      'Also focused on accessibility.', '', ...work,
    ].join('\n');
    const packet = prepareApplication({...target,resume});
    assert.match(packet.resumeText,/building reusable\s+automation that gives product teams\s+reliable feedback on releases\.\s+Also focused on accessibility\.\nSelected work/);
    assert.doesNotMatch(packet.letterText,/building reusable\./);
    for (const item of packet.changeEvidence) assert.equal(item.evidence,resume.split('\n')[item.line-1]);
  }
});

test('no arbitrary skill match can split an unheaded introduction or a continued sentence', () => {
  const resume = ['Taylor Example', 'taylor@example.test', 'A specialist who pairs design with regression coverage across tools such as',
    'Playwright, TypeScript and Git to support a distributed team.'].join('\n');
  const draft = prepareApplication({ ...target,resume, description:'Playwright, TypeScript and Git.' });
  assert.match(draft.resumeText,/tools such as\s+Playwright, TypeScript and Git to support a distributed team\./);
  const text = ['Taylor Example','taylor@example.test','QA engineer building reusable','automation for delivery teams.',
    'Recent Co | 2024 - Present','• Built Playwright tests.'].join('\n');
  assert.match(prepareApplication({...target,resume:text}).resumeText,/QA engineer building reusable\s+automation for delivery teams\./);
});

test('the strongest direct example leads, and relevant project evidence outranks older incidental tools', () => {
  const resume = work.join('\n');
  const packet = prepareApplication({...target,resume});
  assert.match(packet.candidates[0],/^Spearheaded Playwright and TypeScript/);
  assert.match(packet.resumeText,/Selected work.*Playwright and TypeScript E2E suites/);
  assert.match(packet.letterText,/spearheaded Playwright and TypeScript E2E suites/i);
  assert.match(packet.letterText,/developed agentic AI tools for quality reviews/i);
  assert.doesNotMatch(packet.letterText,/DB2|benefits teams/);
  assert.match(packet.resumeText,/Projects\nAgentic QA:\n• Developed agentic AI/);
  const generic = prepareApplication({...target,title:'QA Engineer',resume});
  assert.match(generic.letterText,/developed agentic AI tools for quality reviews/i);
  const other = prepareApplication({resume, title:'Database Tester',description:'SQL Server and DB2 backend validation.'});
  assert.match(other.candidates[0],/SQL Server/);
});

test('a wrapped profile survives PDF import, drafting and both export formats', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const bytes = async blob => new Uint8Array(await blob.arrayBuffer());
  const source = ['Taylor Example','Summary','QA engineer with 8+ years building reusable',
    'Playwright automation for delivery teams.', ...work].join('\n');
  const resume = await pdfText(await bytes(await renderApplicationPdf(source, 'resume')),pdfjs);
  const draft = prepareApplication({...target,resume});
  const pdf = await pdfText(await bytes(await renderApplicationPdf(draft.resumeText,'resume')),pdfjs);
  const xml = await wordXml(await bytes(await renderApplicationDocx(draft.resumeText,'resume')));
  for (const text of [draft.resumeText,pdf,xml.replace(/<[^>]+>/g,' ')]) {
    assert.match(text,/building reusable\s+Playwright automation for delivery teams\.\s+Selected work/);
  }
});

test('overlapping canonical labels count once in generated prose and retain source spelling', () => {
  for (const line of ['Test Automation Framework, SQL','test automation, Test Automation Framework, SQL']) {
    const resume = 'Skills\n'+line+'\nExperience\n- Reviewed SQL queries.';
    const packet = prepareApplication({...target,resume});
    const labels = packet.resumeText.match(/Relevant skills include [^\n]+/)?.[0];
    assert.equal(labels,'Relevant skills include Test Automation Framework.');
    assert.doesNotMatch(packet.letterText,/test automation(?: framework)?,? (?:and )?test automation/i);
    assert.ok(packet.matchedSkills.includes('Test automation'));
    assert.ok(packet.matchedSkills.includes('Test frameworks'));
  }
});

test('equal matches favour recent dated experience without changing employment order', () => {
  const resume = ['Experience','Old project | 2017–2019','• Implemented Playwright tests for pilot releases.',
    'Current project | Sep 2022 – Present','• Designed Playwright tests for account recovery.'].join('\n');
  const draft = prepareApplication({resume,description:'Playwright.'});
  assert.match(draft.candidates[0],/account recovery/);
  assert.ok(draft.resumeText.endsWith(resume));
});

test('a present-tense work bullet retains tense and a team or objective cannot supply a project claim', () => {
  const resume = ['Experience','• Build Playwright tests for reports.','Projects','Team results:',
    '• Developed agentic AI tools for audits.'].join('\n');
  const draft = prepareApplication({...target,resume});
  assert.deepEqual(draft.candidates,['Build Playwright tests for reports.']);
  assert.match(draft.letterText,/I build Playwright tests for reports/);
  assert.doesNotMatch(draft.letterText,/audits/);
});
