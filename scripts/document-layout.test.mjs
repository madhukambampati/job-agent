import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync, zipSync, strToU8 } from 'fflate';
import { exportApplicationDocx } from '../web/lib/application.mjs';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { documentLayout, renderApplicationDocx, renderApplicationPdf, textLinks } from '../web/lib/document-layout.mjs';
import { cleanResumeLines, decodeText, pdfText, validateResumeText, wordXml } from '../web/lib/document-input.mjs';

async function inspect(text, kind) {
  const blob = await exportApplicationDocx(text, kind);
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = strFromU8(files['word/document.xml']);
  const styles = strFromU8(files['word/styles.xml']);
  const paragraphs = xml.match(/<w:p>.*?<\/w:p>/gs);
  const runs = paragraphs.map(p => [...p.matchAll(/<w:t\b[^>]*>(.*?)<\/w:t>/gs)].map(hit => hit[1]).join(''));
  const rows = documentLayout(text, kind);
  assert.deepEqual(rows.map(row => row.text), text.trim().split(/\r?\n/).filter(line => line.trim()));
  assert.deepEqual(runs, rows.map(row => row.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')));
  assert.equal(paragraphs.length, rows.length);
  assert.doesNotMatch(xml, /<w:(?:tbl|drawing|txbxContent|headerReference|footerReference|instrText|cols|br)\b/);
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

const templates = ['classic','modern','compact'];
const sample = [
  'Élodie Example', 'Montréal, Québec', 'Compétences techniques', 'C++, Playwright & SQL',
  'Expérience professionnelle', 'Développement logiciel | 2022–2024',
  ...Array.from({length:85}, (_, i) => '• Cas ' + i + ' — testé l’interface de paiement et vérifié le cœur de l’application.'),
  'Formation', 'Diplôme synthétique',
].join('\n');
const plain = text => text.normalize('NFC').trim().replace(/\s+/g, ' ');

test('three DOCX layouts have distinct spacing and heading treatments without changing the source', async () => {
  const versions = [];
  for (const template of templates) {
    const blob = await renderApplicationDocx(sample, 'resume', template);
    const xml = await wordXml(new Uint8Array(await blob.arrayBuffer()));
    const text = [...xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map(match => match[1].replaceAll('&amp;', '&')).join('\n');
    assert.equal(text, sample);
    assert.match(xml, /<w:pStyle w:val="Heading1"/);
    assert.equal(xml.includes('w:pBdr'), template !== 'compact');
    versions.push(xml.match(/<w:pgMar w:top="(\d+)"/)[1]);
  }
  assert.equal(new Set(versions).size, 3);
});

test('PDF.js extracts all reviewed French content in order from paginated templates and cover letters', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  for (const template of templates) {
    for (const [kind, text] of [['resume',sample],['letter','Dear hiring team,\n\nÀ Montre\u0301al, j’ai testé la qualité du café.\n\nSincerely,\nÉlodie']]) {
      const file = await renderApplicationPdf(text, kind, template);
      assert.equal(file.type, 'application/pdf');
      const task = pdfjs.getDocument({data:await file.arrayBuffer(), verbosity:0});
      try {
        const doc = await task.promise;
        assert.equal(doc.numPages > 1, kind === 'resume');
        assert.equal(await doc.getJSActions(), null);
        assert.equal(await doc.getAttachments(), null);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          assert.deepEqual(await page.getAnnotations(), []);
          const {items} = await page.getTextContent();
          assert.ok(items.some(item => item.str?.trim()));
          for (const item of items.filter(item => item.str?.trim())) {
            assert.ok(item.transform[4] >= 36 && item.transform[4] + item.width <= 577);
            assert.ok(item.transform[5] > 36 && item.transform[5] < 756);
          }
        }
      } finally { await task.destroy(); }
      const result = validateResumeText(await pdfText(new Uint8Array(await file.arrayBuffer()), pdfjs));
      assert.equal(plain(result), plain(text));
    }
  }
});

test('direct export boundaries reject unknown formats, excess text, hidden controls and unsupported glyphs', async () => {
  for (const render of [renderApplicationDocx,renderApplicationPdf]) {
    await assert.rejects(render('Fixture', 'summary'), /format/);
    await assert.rejects(render('Fixture', 'resume','__proto__'), /template/);
    await assert.rejects(render('  '), /Enter/);
    await assert.rejects(render('•\n•'), /Enter/);
    await assert.rejects(render('a'.repeat(100001)), /characters/);
    await assert.rejects(render('a'.repeat(12001),'letter'), /characters/);
    await assert.rejects(render('a\n'.repeat(2001)), /lines/);
    await assert.rejects(render('synthetic\u202Eexample'), /control/);
  }
  await assert.rejects(renderApplicationPdf('Fixture 🍏'), /DOCX/);
});

test('unreadable, malformed, partially scanned and oversized imports fail with actionable errors', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { PDFDocument } = await import('pdf-lib');
  assert.throws(() => validateResumeText(' ••• \n'), /readable text/);
  assert.throws(() => validateResumeText('Text\uFFFD'), /safely/);
  assert.throws(() => validateResumeText('a\n'.repeat(2001)), /2,000/);
  assert.throws(() => decodeText(Uint8Array.of(255, 64)), /UTF-8/);
  await assert.rejects(wordXml(strToU8('not a document')), /Word document/);
  await assert.rejects(wordXml(zipSync({'word/document.xml':strToU8('<!DOCTYPE document><document/>')})), /XML declarations/);
  await assert.rejects(wordXml(zipSync({'word/document.xml':new Uint8Array(1_200_001)})), /limits/);
  await assert.rejects(pdfText(strToU8('bad'),pdfjs), /valid PDF/);
  const scanned = await PDFDocument.create();
  scanned.addPage();
  await assert.rejects(pdfText(await scanned.save(),pdfjs), /text layer/);
  scanned.addPage().drawText('Fixture');
  await assert.rejects(pdfText(await scanned.save(),pdfjs), /blank pages/);
});

test('PDF reading cleans up stalled or protected files and does not repeat parser errors', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let destroyed = 0;
  const read = promise => pdfText(new Uint8Array(0), {
    getDocument:() => ({ promise, destroy:async () => { destroyed++; } }),
  });
  const stalled = read(new Promise(() => {}));
  t.mock.timers.tick(20_000);
  await assert.rejects(stalled, /timed out/);
  await assert.rejects(read(Promise.reject({name:'PasswordException',message:'PRIVATE_MARKER'})), /password-protected/);
  await assert.rejects(read(Promise.reject(new Error('PRIVATE_MARKER'))), error =>
    !error.message.includes('PRIVATE_MARKER') && error.message.includes('valid PDF'));
  assert.equal(destroyed, 3);
});

test('detached list markers preserve source references, headings, dates and inline separators', () => {
  const source = ['•','Experience','•','Example Co 2020–2024','•','Reviewed results.','•','• Tested reports.',
    'Toronto • Montréal','\uF0B7','Reproduced defects.','•','','Education','•'];
  const cleaned = cleanResumeLines(source);
  assert.deepEqual(cleaned.lines, ['Experience','Example Co 2020–2024','• Reviewed results.','• Tested reports.',
    'Toronto • Montréal','• Reproduced defects.','','Education']);
  assert.deepEqual(cleaned.refs, [[2],[4],[5,6],[8],[9],[10,11],[13],[14]]);
  assert.equal(validateResumeText(source.join('\r\n')), cleaned.lines.join('\n'));
  assert.deepEqual(cleanResumeLines(cleaned.lines).lines, cleaned.lines);
  assert.equal(validateResumeText('•\n•\nAlex Example\n• • •\nQuality Engineer'), 'Alex Example\nQuality Engineer');
});

// Synthetic two-page resume with hard-wrapped text and separately drawn markers.
const detached = [
  'Alex Example', 'Toronto, Ontario', 'fixture@example.invalid',
  'Professional Summary', 'Quality engineer working with developers and business analysts on payment systems,',
  'data services and accessibility. Comfortable translating business risks into test plans,',
  'designing test fixtures and investigating production incidents with engineering teams.',
  'Helped product teams prepare bilingual reports, prioritize defects and release changes',
  'for multiple web applications across different Canadian provinces.',
  'Technical Skills', 'TypeScript, Playwright, Node.js, Selenium, REST APIs, SQL, Python, Azure, Git',
  'Experience', 'Senior quality engineer | Example Studio | 2021–2025',
  ...['checkout','product search','data imports','onboarding','international payments','account recovery',
    'navigation','currency display','email receipts','date filters','order status','data export',
    'document rendering','account updates','address validation','stock reports','purchase history',
    'user settings','keyboard navigation','shopping cart','analytics','refunds','session timeout'].flatMap((topic,i) => [
      ...(i === 11 ? ['Quality engineer | Example Labs | 2018–2021'] : []),
      '•',
      'Designed automated regression tests for '+ topic +' with Playwright,',
      'documented expected results in a shared release checklist and worked with developers',
      'to investigate failures across environments before deployment.',
    ]),
  'Education', 'Bachelor of Science in Computer Science | Example University | 2018',
  'Certifications', 'Foundation Level Software Testing | 2019',
  'Languages', 'English and French',
].join('\n');

test('23 detached PDF markers rejoin their achievements in preview, DOCX and selectable two-page PDFs', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { PDFDocument } = await import('pdf-lib');
  assert.equal(detached.split(/\s+/).length, 771);
  assert.equal(detached.match(/^•$/gm).length, 23);
  const source = await PDFDocument.create();
  const lines = detached.split('\n');
  while (lines.length) source.addPage([612,792]).drawText(lines.splice(0,56).join('\n'), { x:42, y:746, size:10, lineHeight:12 });
  const expected = detached.replaceAll('•\n','• ');
  const imported = await pdfText(await source.save(), pdfjs);
  assert.equal(plain(imported), plain(expected));
  // Full printed lines rejoin. Sections, dates and short lines stay separate.
  assert.match(imported, /payment systems, data services and accessibility\..* into test plans, designing test fixtures/);
  assert.match(imported, /\nExperience\nSenior quality engineer \| Example Studio \| 2021–2025\n• Designed/);
  assert.match(imported, /\nCertifications\nFoundation Level Software Testing \| 2019\nLanguages\nEnglish and French$/);
  for (const text of [detached, imported]) {
    const rows = documentLayout(text);
    assert.equal(rows.filter(row => row.type === 'bullet').length, 23);
    assert.equal(plain(rows.map(row => row.text).join('\n')), plain(expected));
  }
  for (const template of templates) {
    const docx = await renderApplicationDocx(detached, 'resume', template);
    const xml = await wordXml(new Uint8Array(await docx.arrayBuffer()));
    const runs = [...xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map(match => match[1]);
    assert.equal(runs.join('\n'), expected);
    const file = await renderApplicationPdf(detached, 'resume', template);
    const task = pdfjs.getDocument({ data:await file.arrayBuffer(), verbosity:0 });
    try {
      const pdf = await task.promise;
      assert.equal(pdf.numPages, 2, template);
      let markers = 0;
      for (let n = 1; n <= pdf.numPages; n++) {
        const {items} = await (await pdf.getPage(n)).getTextContent();
        for (const item of items.filter(item => item.str?.trim())) {
          assert.ok(item.height >= 10, template);
          assert.ok(item.transform[4] >= 36 && item.transform[4] + item.width <= 577);
          assert.ok(item.transform[5] > 36 && item.transform[5] < 756);
          assert.notEqual(item.str.trim(), '•');
          if (item.str.startsWith('• ')) markers++;
        }
      }
      assert.equal(markers, 23);
    } finally { await task.destroy(); }
    assert.equal(plain(await pdfText(new Uint8Array(await file.arrayBuffer()), pdfjs)), plain(expected));
  }
});

test('PDF import rejoins hanging list lines and shows the address behind a bare profile label', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { PDFDocument, PDFString } = await import('pdf-lib');
  const pdf = await PDFDocument.create(), page = pdf.addPage([612,792]);
  const at = (text, x, y, size=10) => page.drawText(text, {x,y,size});
  const link = (rect, url) => pdf.context.register(pdf.context.obj({ Type:'Annot', Subtype:'Link', Rect:rect, Border:[0,0,0],
    A:{ Type:'Action', S:'URI', URI:PDFString.of(url) } }));
  at('Alex Example',42,750,16); at('LinkedIn',42,730); at('GitHub',142,730); at('Portfolio',242,730);
  const { PDFName } = await import('pdf-lib');
  page.node.set(PDFName.of('Annots'), pdf.context.obj([
    link([40,727,90,742],'https://www.linkedin.com/in/alex-example/?trk=private'),
    link([140,727,190,742],'https://tracker.example.test/github'),
    link([240,727,290,742],'https://alex.example.test/work'),
  ]));
  at('Experience',42,700,12);
  at('•',46,680); at('Traced a defect to unordered SQL results that broke',54,680); at('JSON checks, and fixed it.',56,668);
  at('•',46,654); at('Tested reports;',54,654); at('Mentored two analysts.',56,642);
  at('Toronto office',42,628); at('Montréal office',42,616);
  const text = await pdfText(await pdf.save(), pdfjs);
  assert.match(text, /linkedin\.com\/in\/alex-example\s+GitHub\s+alex\.example\.test\/work/);
  assert.doesNotMatch(text, /trk|tracker/);
  assert.match(text, /•\s+Traced a defect to unordered SQL results that broke JSON checks, and fixed it\.\n/);
  assert.match(text, /•\s+Tested reports; Mentored two analysts\.\nToronto office\nMontréal office$/);
});

test('a descriptive projects heading is styled as a section, never a sentence about projects', () => {
  const rows = documentLayout('Alex Example\nExperience\nQA Engineer | Riverstone 2020 – 2024\n• Tested APIs.\nENGINEERING & AI PROJECTS\n• Built a test runner.\nLed several data projects');
  assert.equal(rows.find(row => row.text.startsWith('ENGINEERING')).type, 'heading');
  assert.notEqual(rows.at(-1).type, 'heading');
});

test('Word resumes use the same two-page fit as PDF and leave longer or shorter resumes alone', async () => {
  const style = async (text, kind='resume', template='classic') => {
    const xml = strFromU8(unzipSync(new Uint8Array(await (await renderApplicationDocx(text, kind, template)).arrayBuffer()))['word/document.xml']);
    return { margin:Number(xml.match(/<w:pgMar w:top="(\d+)"/)[1]), lines:[...new Set([...xml.matchAll(/w:line="(\d+)"/g)].map(m => m[1]))],
      runs:[...xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map(m => m[1]).join('\n') };
  };
  const bullets = count => ['Alex Example', 'Experience', ...Array.from({length:count}, (_, i) => '• Checked report ' + i + '.')].join('\n');
  const short = await style(bullets(20)), fitted = await style(bullets(105)), long = await style(bullets(400));
  assert.equal(short.margin, 1008);
  assert.deepEqual(short.lines, ['250']);
  assert.ok(fitted.margin < 1008 && Number(fitted.lines[0]) < 250);
  assert.equal(fitted.runs, bullets(105));
  assert.deepEqual([long.margin, long.lines], [1008, ['250']]);
  assert.equal(long.runs, bullets(400));
  // Unmeasured scripts and letters still export.
  assert.match((await style('李雷\n' + bullets(105))).runs, /李雷/);
  assert.deepEqual((await style('Dear team,\nHello.', 'letter')).lines, ['324']);
});

test('long resumes keep all selectable content instead of truncating to two pages', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const text = [...Array.from({length:180}, (_, i) => '• Checked report ' + i + '.'), 'Final reference'].join('\n');
  const file = await renderApplicationPdf(text);
  const task = pdfjs.getDocument({ data:await file.arrayBuffer(), verbosity:0 });
  try { assert.ok((await task.promise).numPages > 2); }
  finally { await task.destroy(); }
  assert.equal(plain(await pdfText(new Uint8Array(await file.arrayBuffer()), pdfjs)), plain(text));
});

test('a very long URL never wraps its bullet onto a separate PDF line', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const url = 'https://example.invalid/' + 'x'.repeat(300);
  const file = await renderApplicationPdf('• ' + url);
  const task = pdfjs.getDocument({ data:await file.arrayBuffer(), verbosity:0 });
  try {
    const page = await (await task.promise).getPage(1);
    const { items } = await page.getTextContent();
    assert.match(items[0].str, /^• https:/);
    assert.equal(items.map(item => item.str).join(''), '• ' + url);
  } finally { await task.destroy(); }
});

test('a Word resume keeps the address behind a bare link label',async()=>{
  const {strToU8,zipSync}=await import('fflate'),{wordXml}=await import('../web/lib/document-input.mjs');
  const link=(id,text)=>`<w:hyperlink r:id="${id}" w:history="1"><w:r><w:t>${text.slice(0,3)}</w:t></w:r><w:r><w:t xml:space="preserve">${text.slice(3)}</w:t></w:r></w:hyperlink>`;
  const rel=(id,target)=>`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${target}" TargetMode="External"/>`;
  const document='<w:document><w:p>'+link('r1','LinkedIn')+link('r2','GitHub')+link('r3','Case study')+link('r4','LinkedIn')+link('r9','GitHub')+'</w:p></w:document>';
  const file=parts=>zipSync(Object.fromEntries(Object.entries(parts).map(([name,text])=>[name,strToU8(text)])));
  const read=async parts=>[...(await wordXml(file(parts))).matchAll(/<w:hyperlink.*?<\/w:hyperlink>/g)].map(([part])=>part.replace(/<[^>]+>/g,''));
  const rels='<Relationships>'+rel('r1','https://www.linkedin.com/in/alex-example/?a=1&amp;b=2')+rel('r2','https://github.com/alex-example')+rel('r3','https://example.com/work')+rel('r4','https://evil.example/in/alex')+'</Relationships>';
  assert.deepEqual(await read({'word/document.xml':document,'word/_rels/document.xml.rels':rels}),['linkedin.com/in/alex-example','github.com/alex-example','Case study','LinkedIn','GitHub']);
  assert.deepEqual(await read({'word/document.xml':document}),['LinkedIn','GitHub','Case study','LinkedIn','GitHub']);
});

test('a letter header keeps the name and contact line, and only printed addresses become links', async () => {
  const text = 'Sam Fixture\nsam@example.test | linkedin.com/in/sam-fixture | LinkedIn\n\nJanuary 1, 2027\n\nDear hiring team,\n\nOne example.\n\nSincerely,\nSam Fixture';
  const { rows, xml } = await inspect(text, 'letter');
  assert.deepEqual(rows.map(row => row.type), ['name','contact','body','salutation','body','signoff','body']);
  assert.equal(xml.match(/<w:hyperlink /g).length, 2);
  assert.deepEqual(textLinks(text).map(link => link.url), ['mailto:sam@example.test','https://linkedin.com/in/sam-fixture']);
  const pdf = new TextDecoder('latin1').decode(await (await PDFDocument.load(await (await renderApplicationPdf(text,'letter')).arrayBuffer())).save({useObjectStreams:false}));
  assert.deepEqual([...pdf.matchAll(/\/URI \(([^)]+)\)/g)].map(hit => hit[1]), ['mailto:sam@example.test','https://linkedin.com/in/sam-fixture']);
});

test('a normal bullet moves to the next page whole', async () => {
  const bullet = '• ' + 'Checked a synthetic release step. '.repeat(9).trim();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const file = await renderApplicationPdf(['Projects', ...Array(40).fill(bullet)].join('\n'), 'resume');
  const doc = await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),verbosity:0}).promise;
  assert.ok(doc.numPages > 1);
  for (let page=2; page<=doc.numPages; page++) {
    const first = (await (await doc.getPage(page)).getTextContent()).items.find(item => item.str.trim());
    assert.match(first.str, /^•/);
  }
});

test('labels printed as one run of text each get their own address', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await PDFDocument.create(), page = pdf.addPage([612,792]);
  page.drawText('Alex Example',{x:42,y:750,size:16}); page.drawText('alex@example.test | LinkedIn | GitHub',{x:42,y:730,size:10});
  page.drawText('Maintained GitHub workflows.',{x:42,y:700,size:10});
  const link = (rect, url) => pdf.context.register(pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:rect,Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(url)}}));
  page.node.set(PDFName.of('Annots'),pdf.context.obj([link([130,727,168,742],'https://www.linkedin.com/in/alex-example'),link([176,727,210,742],'https://github.com/alex-example')]));
  const text = await pdfText(await pdf.save(),pdfjs);
  assert.match(text,/alex@example\.test \| linkedin\.com\/in\/alex-example \| github\.com\/alex-example/);
  assert.match(text,/Maintained GitHub workflows/);
});
