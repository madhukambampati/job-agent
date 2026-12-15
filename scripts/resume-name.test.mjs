import assert from 'node:assert/strict';
import test from 'node:test';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';

test('Resume names keep recognizable filenames, version names and accents while hiding upload IDs', () => {
  assert.equal(resumeLabel('QA résumé (June).pdf'), 'QA résumé (June).pdf');
  assert.equal(resumeLabel('Network engineer · Toronto'), 'Network engineer · Toronto');
  assert.equal(resumeLabel('upload-QA-resume.txt'), 'upload-QA-resume.txt');
  assert.equal(resumeLabel('upload-0011223344556677.PDF'), 'Imported resume');
  assert.equal(resumeLabel('upload_00112233-4455-6677-8899-aabbccddeeff.docx'), 'Imported resume');
  assert.equal(resumeLabel('aa11bb22'.repeat(8)), 'Imported resume');
  assert.equal(resumeLabel('','Pasted text'), 'Pasted text');
  assert.equal(resumeLabel(undefined,''), '');
});

test('Review labels hide the added digest without changing the receipt identifier', () => {
  const pack = Object.freeze({resumeVersion:'QA resume.pdf · 0000a1b2'});
  assert.equal(resumeLabel(pack.resumeVersion), 'QA resume.pdf');
  assert.equal(pack.resumeVersion,'QA resume.pdf · 0000a1b2');
  assert.equal(resumeLabel('upload-abcdefabcdef0123 · 0123abcd'), 'Imported resume');
});

test('Older unnamed documents stay distinct in pickers and keep the extension for file attachments', () => {
  const copies = [
    {id:'a',name:'upload-123456789abcdef0'},
    {id:'b',name:'upload-0123456789abcdef.pdf',type:'pdf'},
    {id:'c',name:'QA.txt',type:'txt'}
  ];
  const previous=structuredClone(copies);
  assert.deepEqual(copies.map(copy=>savedResumeLabel(copy,copies)), ['Imported resume 1','Imported resume 2.pdf','QA.txt']);
  assert.equal(savedResumeLabel(copies[1],[copies[1]]),'Imported resume.pdf');
  assert.deepEqual(copies,previous);
});
