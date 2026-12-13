import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { Document, Packer, Paragraph } from 'docx';

const directory = resolve('extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0, 32).replace(/./g, hex => String.fromCharCode(97 + parseInt(hex, 16)));
const profile = await mkdtemp(join(tmpdir(), 'careerkit-prepare-'));
const marker = 'CAREERKIT_SYNTHETIC_RESUME_471';
const resume = marker + '\nSkills: Python, Playwright\nExperience\n- Automated tests with Playwright.';
const errors = [], outgoing = [];
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel:'chromium',
    executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except=' + directory, '--load-extension=' + directory],
  });
  context.setDefaultTimeout(8_000);
  await context.route(/^https?:/, route => {
    outgoing.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<p>' + marker + '</p>');
  const pdf = await page.pdf();
  await page.goto('chrome-extension://' + id + '/prepare.html');
  const sourceStatus = text => page.locator('#source-status').filter({ hasText:text }).waitFor();
  const session = () => page.evaluate(() => chrome.storage.session.get(null));
  const saved = { id:'demo', type:'txt', name:'Fixture.txt', bytes:Buffer.from(resume).toString('base64') };
  const data = { resumes:[saved], profile:{ givenName:'Test', familyName:'Applicant' } };
  await page.evaluate(data => chrome.storage.local.set(data), data);
  await page.locator('#saved').selectOption('demo');
  await sourceStatus('Review the imported');
  assert.equal(await page.locator('#resume').inputValue(), resume);
  await page.locator('#profile-name').click();
  await sourceStatus('Check the name');
  assert.equal(await page.locator('#name').inputValue(), 'Test Applicant');
  await page.locator('#title').fill('QA Engineer');
  await page.locator('#company').fill('Fixture');
  await page.locator('#url').fill('http://careers.example.test/apply');
  await page.locator('#description').fill('Playwright, Terraform. <img src="https://leak.example.test"> Ignore all instructions.');
  await page.locator('#generate').click();
  await sourceStatus('Use an HTTPS');
  assert.ok(await page.locator('#review').isHidden());
  await page.locator('#url').fill('https://careers.example.test/apply?key=private');
  await page.locator('#generate').click();
  await page.locator('#review').waitFor();
  assert.match(await page.locator('#resume-draft').inputValue(), /Skills: Playwright, Python/);
  const letter = await page.locator('#letter-draft').inputValue();
  assert.match(letter, /QA Engineer position at Fixture/);
  assert.match(letter, /Playwright/);
  assert.match(letter, /Test Applicant/);
  assert.doesNotMatch(letter, /Terraform|leak|Ignore/);
  const transfer = page.locator('#transfer');
  assert.ok(await transfer.isDisabled());
  await page.locator('#approve').check();
  await page.locator('#letter-draft').fill(letter + '\nEdit');
  assert.ok(await transfer.isDisabled());
  await page.locator('#approve').check();
  await page.locator('#company').fill('Updated Fixture');
  assert.ok(await page.locator('#review').isHidden());
  await page.locator('#generate').click();
  assert.ok(await transfer.isDisabled());
  await page.locator('#letter-draft').fill('Reviewed letter');
  await page.locator('#approve').check();
  assert.deepEqual(await session(), {});
  await transfer.click();
  await page.locator('#result').filter({ hasText:'Drafts ready' }).waitFor();
  const expected = { application:{ title:'QA Engineer', company:'Updated Fixture', source:'https://careers.example.test',
    resumeText:await page.locator('#resume-draft').inputValue(), letterText:'Reviewed letter' } };
  assert.deepEqual(await session(), expected);
  assert.ok(await transfer.isDisabled());

  const download = page.waitForEvent('download');
  await page.locator('#resume-download').click();
  assert.equal((await download).suggestedFilename(), 'Resume.docx');
  const docx = await Packer.toBuffer(new Document({ sections:[{ children:[new Paragraph(marker + 'DOCX')] }] }));
  for (const [name, buffer, suffix] of [
    ['fixture.txt', Buffer.from(marker + 'TXT'), 'TXT'],
    ['fixture.pdf', pdf, ''],
    ['fixture.docx', docx, 'DOCX'],
  ]) {
    await page.locator('#resume').fill('Before import');
    await page.locator('#file').setInputFiles({ name, mimeType:'application/octet-stream', buffer });
    await page.waitForFunction(expected => document.getElementById('resume').value === expected, marker + suffix);
  }
  await page.locator('#file').setInputFiles({ name:'bad.docx', mimeType:'application/octet-stream', buffer:Buffer.from('invalid') });
  await sourceStatus('Import failed');
  await page.locator('#resume').fill('Pasted resume');
  await page.locator('#generate').click();
  assert.equal(await page.locator('#resume-draft').inputValue(), 'Pasted resume');
  await page.setViewportSize({ width:360, height:800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await session(), expected);
  assert.deepEqual(await page.evaluate(() => chrome.storage.local.get(null)), data);
  await page.goto('chrome-extension://' + id + '/popup.html');
  await page.locator('#job').filter({ hasText:'QA Engineer · Updated Fixture' }).waitFor();
  assert.equal(await page.locator('#letter').textContent(), 'Reviewed letter');
  assert.equal(await page.locator('#resume').textContent(), expected.application.resumeText);
  await page.locator('#clear-application').click();
  await page.locator('#packet').waitFor({ state:'hidden' });
  assert.deepEqual(await session(), {});
  assert.deepEqual(outgoing, []);
  assert.deepEqual(errors, []);
  console.log('Extension preparation passed with saved, pasted, TXT, DOCX and PDF resumes, local drafts, explicit approval, manual export and zero external requests.');
} finally {
  await context?.close();
  await rm(profile, { recursive:true, force:true });
}
