import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { exportApplicationDocx } from '../web/lib/application.mjs';
import { documentLayout } from '../web/lib/document-layout.mjs';

async function inspect(text, kind) {
  const blob = await exportApplicationDocx(text, kind);
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = strFromU8(files['word/document.xml']);
  const styles = strFromU8(files['word/styles.xml']);
  const paragraphs = xml.match(/<w:p>.*?<\/w:p>/gs);
  const runs = paragraphs.map(p => p.match(/<w:t\b[^>]*>(.*?)<\/w:t>/s)[1]);
  const rows = documentLayout(text, kind);
  assert.deepEqual(rows.map(row => row.text), text.trim().split(/\r?\n/).filter(line => line.trim()));
  assert.deepEqual(runs, rows.map(row => row.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')));
  assert.equal(paragraphs.length, rows.length);
  assert.doesNotMatch(xml, /<w:(?:tbl|drawing|txbxContent|headerReference|footerReference|instrText|hyperlink|cols|br)\b/);
  assert.match(xml, /<w:pgSz w:w="12240" w:h="15840"/);
  assert.match(styles, /w:ascii="Arial"/);
  assert.ok(paragraphs.every(p => p.includes('<w:widowControl/>')));
  return { xml, paragraphs, rows };
}

test('DOCX uses the preview hierarchy and preserves every reviewed resume line in reading order', async () => {
  const text = [
    'Synthetic Candidate', 'fixture@example.invalid', '', 'Professional Summary', 'A short summary.',
    '', 'Technical Skills', 'SQL, C++ & C#', '', 'Work Experience', 'Engineering | Fixture Inc | 2021 – 2024',
    '• Built a test fixture.', '- Reviewed <untrusted> inputs.', '', 'Education', 'Synthetic training',
  ].join('\r\n');
  const { rows, xml, paragraphs } = await inspect(text, 'resume');
  assert.deepEqual(rows.map(row => row.type), [
    'name','contact','heading','body','heading','body','heading','subheading','bullet','bullet','heading','body',
  ]);
  assert.match(xml, /<w:pgMar w:top="1008"/);
  assert.match(paragraphs[0], /<w:sz w:val="42"/);
  assert.match(paragraphs[1], /<w:sz w:val="20"/);
  assert.match(paragraphs[2], /w:val="Heading1".*w:keepNext\/>.*<w:bottom w:val="single"/);
  assert.match(paragraphs[7], /w:val="Heading2".*w:keepNext\/>/);
  assert.match(paragraphs[8], /w:hanging="260"/);
  assert.match(paragraphs[9], /w:hanging="260"/);
  assert.equal(rows[10].gap, true);
  assert.equal(rows[11].gap, false);
});

test('letter spacing and signature flow do not apply resume headings to letter text', async () => {
  const { rows, xml, paragraphs } = await inspect('Dear hiring team,\n\nExperience\n\nOne example.\n\nSincerely,\nSynthetic Candidate', 'letter');
  assert.deepEqual(rows.map(row => row.type), ['salutation','body','body','signoff','body']);
  assert.doesNotMatch(xml, /Heading[12]|w:pBdr/);
  assert.match(xml, /<w:pgMar w:top="1440"/);
  assert.match(paragraphs[0], /<w:keepNext\/>/);
  assert.match(paragraphs[1], /w:before="200" w:line="324"/);
  assert.match(paragraphs[3], /<w:keepNext\/>/);
  assert.match(paragraphs[4], /w:before="0"/);
});

test('long resumes allow natural page breaks while keeping short bullets together', async () => {
  const bullets = Array.from({length:160}, (_, index) => '• Synthetic test case ' + index + '.');
  const { paragraphs } = await inspect(['Projects', ...bullets, '• ' + 'long text '.repeat(90)].join('\n'), 'resume');
  assert.match(paragraphs[0], /<w:keepNext\/>/);
  assert.match(paragraphs[1], /<w:keepLines\/>/);
  assert.doesNotMatch(paragraphs.at(-1), /<w:keepLines\/>/);
  assert.equal(paragraphs.length, 162);
});

test('unsectioned job dates and first-line contact details are not styled as a candidate name', () => {
  const rows = documentLayout('fixture@example.invalid\nTest Engineer 2020-2024\n• Reviewed releases.');
  assert.deepEqual(rows.map(row => row.type), ['contact','subheading','bullet']);
});
