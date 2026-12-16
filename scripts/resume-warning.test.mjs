import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resumeWarning} from '../web/lib/resume-warning.mjs';
import {validateResumeText} from '../web/lib/document-input.mjs';

test('readable but incomplete resumes get a nonblocking warning, including two-line TXT', () => {
  for (const text of ['Taylor Rivers\nQuality Analyst', 'Taylor\n\nSkills\nSQL', 'Taylor Rivers\r\n\r\n'+'SQL testing '.repeat(20)]) {
    const readable=validateResumeText(text);
    assert.match(resumeWarning(readable),/incomplete/);
    assert.doesNotMatch(resumeWarning(readable),/Taylor|SQL/);
  }
  assert.equal(resumeWarning('   '),'');
  assert.throws(()=>validateResumeText('  '),/No readable text/);
});

test('cover letters are identified from their text, before the short resume check', () => {
  for (const text of ['Dear Hiring Team,\nMy experience…', 'Dear Alex Example,', 'To whom it may concern,',
    'Letter\nI’m applying for a role at Example', 'COVER LETTER\nExample', 'Madame, Monsieur,',
    'Taylor Rivers\nApplication for a role\nDear Hiring Manager,\n'+'Thank you for considering my application. '.repeat(15)]) {
    assert.match(resumeWarning(text),/looks like a cover letter/);
  }
});

test('ordinary resumes with career support experience or non-Latin text are left alone', () => {
  for (const text of ['Taylor Rivers\ntaylor@example.test\nExperience\nHelped students with cover letter writing and interview preparation.',
    '履歴書\n職務経歴\n'+'技術文書の作成とソフトウェアテストを担当。'.repeat(5)]) {
    assert.equal(resumeWarning(text),'');
  }
});
