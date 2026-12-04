import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const profile = await mkdtemp(join(tmpdir(), 'careerkit-chromium-'));
const directory = resolve('extension');
const marker = 'CAREERKIT_EXTENSION_SYNTHETIC_941';
const fixture = 'http://127.0.0.1:4173/apply';
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel:'chromium',
    ignoreDefaultArgs:['--disable-extensions'],
    executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--disable-extensions-except=' + directory, '--load-extension=' + directory],
  });
  const page = await context.newPage();
  const id = createHash('sha256').update(directory).digest('hex').slice(0, 32).replace(/./g, hex => String.fromCharCode(97 + parseInt(hex, 16)));
  const errors = [];
  const unauthorized = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route(fixture, route => route.fulfill({ contentType:'text/html', body:'<title>Mock employer</title><h1>Controlled application form</h1>' }));
  context.on('request', request => {
    if ((request.url().startsWith('http') && request.url() !== fixture) || request.url().includes(marker) || (request.postData() ?? '').includes(marker)) unauthorized.push(request.url());
  });
  const options = 'chrome-extension://' + id + '/options.html';
  await page.goto(options);
  await page.getByRole('textbox',{ name:'First name' }).fill(marker);
  await page.getByRole('button',{ name:'Save profile' }).click();
  await page.getByText('Profile saved on this device.').waitFor();
  await page.getByRole('textbox',{ name:'Origin', exact:true }).fill('http://127.0.0.1:4173');
  await page.getByRole('button',{ name:'Approve origin' }).click();
  await page.getByText('Origin approved.').waitFor();
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('Import a PDF, DOCX, or text resume').setInputFiles({ name:'synthetic-resume.txt', mimeType:'text/plain', buffer:Buffer.from(marker) });
  await page.getByText('Approved resume stored on this device.').waitFor();
  await page.getByRole('combobox',{ name:'Resume for review', exact:true }).selectOption({ label:'synthetic-resume.txt' });
  await page.getByRole('spinbutton',{ name:'Maximum reviews per session' }).fill('1');
  await page.getByRole('button',{ name:'Start new session' }).click();
  await page.getByText('New local review session started.').waitFor();
  await page.getByRole('textbox',{ name:'Job title', exact:true }).fill('Fixture role');
  await page.getByRole('textbox',{ name:'Authorized application URL' }).fill('http://127.0.0.1:4173/apply');
  await page.getByRole('button',{ name:'Add to queue' }).click();
  await page.getByText('Application queued.').waitFor();
  await page.getByRole('button',{ name:'Pause', exact:true }).click();
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).isDisabled(), true);
  await page.reload();
  assert.equal(await page.getByRole('textbox',{ name:'First name' }).inputValue(), marker);
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).isDisabled(), true);
  await page.getByRole('button',{ name:'Resume', exact:true }).click();
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).isEnabled(), true);
  await page.getByRole('button',{ name:'Skip', exact:true }).click();
  await page.getByRole('button',{ name:'Requeue', exact:true }).waitFor();
  await page.getByRole('button',{ name:'Requeue', exact:true }).click();
  await page.getByRole('button',{ name:'Open for review' }).waitFor();
  const tab = context.waitForEvent('page');
  await page.getByRole('button',{ name:'Open for review' }).click();
  const mock = await tab;
  await mock.getByRole('heading',{ name:'Controlled application form' }).waitFor();
  await mock.close();
  await page.getByText(/1\/1 reviews opened this session/).waitFor();
  const approvedResume = page.waitForEvent('download');
  await page.getByRole('button',{ name:'Download selected resume' }).click();
  assert.equal((await approvedResume).suggestedFilename(), 'synthetic-resume.txt');
  await page.getByRole('button',{ name:'Record unverified outcome' }).click();
  await page.getByText(/1 unverified/).waitFor();
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).count(), 0);
  const resultExport = page.waitForEvent('download');
  await page.getByRole('button',{ name:'Export application outcomes' }).click();
  assert.equal((await resultExport).suggestedFilename(), 'careerkit-application-outcomes.json');
  await page.goto('chrome-extension://' + id + '/popup.html');
  await page.getByRole('button',{ name:'Scan this tab' }).click();
  await page.getByText('Approve a permitted form origin in CareerKit before scanning.').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(unauthorized, []);
  console.log('Unpacked Chromium extension smoke passed: local profile, exact-origin configuration, queue persistence, pause/resume, skip/requeue, review limits, local approved resume, unverified outcome export, and blocked unauthorized scan.');
} finally {
  await context?.close();
  await rm(profile, { recursive:true, force:true });
}
