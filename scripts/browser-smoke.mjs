import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { chromium } from 'playwright';
import { fieldPlan } from '../extension/lib.mjs';

const base = 'http://127.0.0.1:4173';
const preview = spawn('python3', ['scripts/local-preview.py','--port','4173'], { stdio:'ignore' });
let browser;
const synthetic = 'CAREERKIT_DUMMY_NO_NETWORK_1729';
try {
  for (let attempt = 0; ; attempt++) {
    try { const response = await fetch(base); if (response.ok) break; } catch {}
    if (attempt >= 30) throw new Error('Preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  const executable = process.env.CAREERKIT_CHROMIUM;
  if (executable) await access(executable);
  browser = await chromium.launch({ executablePath: executable || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport:{ width:390, height:844 } });
  const errors = [];
  const leakage = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith(base + '/') || (request.url() + (request.postData() ?? '')).includes(synthetic)) leakage.push(request.url());
  });
  const home = await page.goto(base);
  assert.match(home.headers()['content-security-policy'], /connect-src 'self'.*worker-src 'self'/);
  assert.equal(home.headers()['referrer-policy'], 'no-referrer');
  assert.equal(home.headers()['x-content-type-options'], 'nosniff');
  assert.match(home.headers()['permissions-policy'], /microphone=\(\)/);
  const missing = await page.goto(base + '/missing-page/');
  assert.equal(missing.status(), 404);
  assert.ok(await page.locator('link[rel="stylesheet"]').count());
  await page.getByRole('heading', { name:'Page unavailable' }).waitFor();
  await page.goto(base);
  assert.ok((await page.getByRole('link', { name:/Application writing tools/ }).boundingBox()).height >= 24);
  await page.getByRole('heading', { name:'Latest jobs' }).waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.querySelector('main').contains(document.activeElement)), true);

  await page.locator('.job-title').first().waitFor();
  const lookup = await fetch(base + '/feed/index.json').then(response => response.json());
  const index = await fetch(base + '/feed/' + lookup.indexes.worldwide).then(response => response.json());
  const later = index.slice(40).find(row => !index.slice(0,40).some(first => first.title === row.title));
  assert.ok(later);
  await page.getByRole('textbox',{ name:'Job title, skill, or company' }).fill(later.title);
  await page.getByRole('button',{ name:'Search jobs' }).click();
  await page.getByRole('button',{ name:later.title, exact:true }).first().click();
  await page.locator('.detail h3').getByText(later.title,{ exact:true }).waitFor();
  await page.getByRole('button', { name:'Save', exact:true }).first().click();
  await page.getByRole('button', { name:'Saved', exact:true }).first().click();
  assert.equal(await page.locator('.job').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.getByRole('button', { name:'Listings', exact:true }).click();
  await page.getByRole('textbox',{ name:'Job title, skill, or company' }).fill('Applied Scientist');
  await page.getByRole('button',{ name:'Search jobs' }).click();
  await page.getByRole('button',{ name:'Applied Scientist', exact:true }).first().click();
  await page.getByText('Excerpt. Read the full description on the source site.').waitFor();
  assert.match(await page.locator('.detail .excerpt').textContent(), /…$/);
  await page.getByRole('textbox',{ name:'Job title, skill, or company' }).fill('');
  await page.getByText('More filters', { exact:true }).click();
  await page.getByLabel('Employment type').selectOption('freelance');
  assert.equal(await page.locator('.job').count(), 2);
  await page.goto(base + '/jobs/canada/');
  await page.getByRole('heading', { name:'Jobs in Canada' }).waitFor();
  await page.goto(base + '/jobs/germany/');
  await page.getByRole('heading', { name:'Jobs in Germany' }).waitFor();
  await page.locator('.job-title').first().waitFor();
  await page.route('**/feed/**/*-search.json', route => route.abort());
  await page.getByRole('button',{ name:'Search jobs' }).click();
  await page.getByText(/search index could not load/i).waitFor();
  assert.ok(await page.locator('.job-title').count());
  await page.unroute('**/feed/**/*-search.json');
  await page.getByRole('button',{ name:'Search jobs' }).click();
  await page.getByText(/search index could not load/i).waitFor({state:'hidden'});

  await page.goto(base + '/resume-tools/');
  const resume = page.getByRole('textbox', { name:'Resume text' });
  await resume.fill(synthetic + '\nSkills\nPython, SQL');
  await page.getByRole('textbox', { name:'Job description' }).fill('Required skills\nPython and SQL\nPreferred\nReact');
  await page.getByRole('button', { name:'Calculate match' }).click();
  assert.equal(await page.locator('.score').textContent(), '86%');
  assert.equal(await page.getByText(/Baseline score/).count(), 0);
  const docxPromise = page.waitForEvent('download');
  await page.getByRole('button', { name:'Export DOCX' }).click();
  const docx = await docxPromise;
  const docxPath = await docx.path();
  const { readFile } = await import('node:fs/promises');
  const pdfPage = await browser.newPage();
  await pdfPage.setContent('<html><body><h1>' + synthetic + '</h1><p>Python and SQL</p></body></html>');
  const pdf = await pdfPage.pdf();
  await pdfPage.close();
  const upload = page.getByLabel('Import PDF, DOCX, or text');
  await upload.setInputFiles({ name:'careerkit-test.docx', mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer:await readFile(docxPath) });
  await page.getByText('Resume imported into this session.').waitFor();
  assert.match(await resume.inputValue(), /CAREERKIT_DUMMY/);
  await upload.setInputFiles({ name:'careerkit-test.pdf', mimeType:'application/pdf', buffer:pdf });
  await page.getByText('Resume imported into this session.').waitFor();
  assert.match(await resume.inputValue(), /CAREERKIT_DUMMY/);
  const printText = Array.from({ length:105 }, (_, i) => 'Resume entry ' + i + ' ' + synthetic).join('\n');
  await resume.fill(printText);
  await page.evaluate(() => { window.print = () => { document.body.dataset.printInvoked = 'yes'; }; });
  await page.getByRole('button', { name:'Print / save PDF' }).click();
  assert.equal(await page.locator('body').getAttribute('data-print-invoked'), 'yes');
  await page.emulateMedia({ media:'print' });
  assert.equal(await page.locator('header').isVisible(), false);
  const printed = await page.pdf({ preferCSSPageSize:true });
  assert.ok((printed.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length > 1);
  await page.emulateMedia({ media:'screen' });
  await upload.setInputFiles({ name:'resume-print.pdf', mimeType:'application/pdf', buffer:printed });
  await page.getByText('Resume imported into this session.').waitFor();
  assert.match(await resume.inputValue(), /Resume entry 104/);
  assert.doesNotMatch(await resume.inputValue(), /Calculate match|Resume preview|CareerKit/);
  await page.getByLabel('Version name').fill('QA version');
  await page.getByRole('button', { name:'Save version', exact:true }).click();
  await page.reload();
  await page.getByLabel('Saved version').selectOption({label:'QA version'});
  await page.getByRole('button', {name:'Load', exact:true}).click();
  assert.match(await resume.inputValue(), /Resume entry 104/);
  await page.goto(base + '/application-tracker/');
  await page.getByRole('textbox', { name:'Job title' }).fill(synthetic);
  await page.getByRole('textbox', { name:'Company', exact:true }).fill('Synthetic company');
  await page.getByRole('button', { name:'Save application' }).click();
  await page.getByRole('cell').filter({ hasText:synthetic }).waitFor();
  await page.reload();
  await page.getByRole('cell').filter({ hasText:synthetic }).waitFor();
  await page.getByRole('textbox', { name:'Job title' }).fill(synthetic);
  await page.getByRole('textbox', { name:'Company', exact:true }).fill('Synthetic company');
  await page.getByRole('button', { name:'Save application' }).click();
  await page.getByText('An application for this job already exists.').waitFor();
  assert.equal(await page.locator('.tracker-table').evaluate(element => element.scrollWidth <= element.clientWidth), true);
  await page.getByRole('button', { name:'Calendar', exact:true }).click();
  assert.equal(await page.locator('.calendar').evaluate(element => element.scrollWidth <= element.clientWidth), true);
  await page.getByLabel('Restore JSON').setInputFiles({
    name:'unsafe-backup.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({ version:1, records:[{ title:'Invalid backup', company:'Example', status:'Saved', url:'javascript:alert(1)' }] })),
  });
  await page.getByText(/unsafe application links/).waitFor();
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('Restore JSON').setInputFiles({
    name:'blank-score-backup.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({ version:1, records:[{ title:'Backup example', company:'Example', status:'Saved', url:'https://example.com/apply', score:null }] })),
  });
  await page.getByText('Backup restored.', { exact:true }).waitFor();
  await page.getByLabel('Restore JSON').setInputFiles({
    name:'invalid-date-backup.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({ version:1, records:[{ title:'Date example', company:'Example', status:'Saved', followup:'9999-02-06' }] })),
  });
  await page.getByText(/Follow-up date.*four-digit year/).waitFor();


  await page.goto(base + '/career-resources/');
  await page.getByLabel('Template').selectOption('Salary negotiation');
  await page.getByLabel('Your relevant example or context').fill('I work with Python and SQL');
  await page.getByRole('button', { name:'Generate draft' }).click();
  assert.match(await page.getByRole('textbox', { name:'Draft' }).inputValue(), /Python and SQL\. Could/);
  await page.goto(base + '/salary-tools/');
  await page.getByRole('spinbutton', { name:'Pay amount' }).fill('-5');
  await page.getByText('Enter a pay amount of zero or more.').waitFor();

  await page.getByRole('spinbutton', { name:'Gross annual pay in pounds' }).fill('50270');
  assert.ok((await page.getByText(/Estimated take-home/).textContent()).includes('39,714'));
  await page.goto(base + '/interview-preparation/');
  await page.getByRole('button', {name:'Start timed practice'}).click();
  await page.getByRole('button', {name:'Next question'}).click();
  await page.getByRole('button', {name:'End timed practice'}).click();
  await page.goto(base + '/career-profile/');
  await page.getByRole('textbox', { name:'First name' }).fill(synthetic);
  await page.getByRole('button', { name:'Save on this device' }).click();
  await page.getByText('Profile saved on this device.').waitFor();
  await page.reload();
  assert.equal(await page.getByRole('textbox', { name:'First name' }).inputValue(), synthetic);
  const profileDownload = page.waitForEvent('download');
  await page.getByRole('button', { name:'Backup profile' }).click();
  const profilePath = await (await profileDownload).path();
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('Restore profile').setInputFiles(profilePath);
  await page.getByText('Profile restored.').waitFor();

  await page.evaluate(() => {
    document.body.innerHTML = '<form><label>First name<input type="text" autocomplete="given-name"></label><label>Work authorization<input required></label><label>Last name<input required></label><label>Country<select required><option value="">Select</option><option value="CA">Canada</option></select></label><label>Consent<input type="checkbox" required></label><button>Send</button></form>';
  });
  const source = fieldPlan.toString();
  const scan = await page.evaluate(({ source }) => new Function('return (' + source + ');')()(null, location.href), { source });
  assert.deepEqual(scan.matches.map(item => item.key), ['givenName','familyName','country']);
  assert.deepEqual(scan.manual, ['Work authorization','Consent']);
  await page.evaluate(({ source, marker, approved }) => new Function('return (' + source + ');')()([
    { ...approved[0], value:marker }, { ...approved[2], value:'Canada' },
  ], location.href), { source, marker:synthetic, approved:scan.matches });
  assert.equal(await page.getByRole('combobox', { name:'Country' }).inputValue(), 'CA');
  assert.equal(await page.getByRole('checkbox', { name:'Consent' }).isChecked(), false);
  assert.equal(await page.getByRole('textbox', { name:'First name' }).inputValue(), synthetic);

  assert.equal(await page.getByRole('textbox', { name:'Work authorization' }).inputValue(), '');
  await page.evaluate(() => {
    localStorage.setItem('careerkit:tracker', '[1,"x",null]');
    localStorage.setItem('careerkit:resumes', '[1,null,{"name":5}]');
    localStorage.setItem('careerkit:saved', '{"a":1}');
  });
  for (const [route, heading] of [['application-tracker','Application Tracker'], ['resume-tools','Resume Tools'], ['jobs','Find jobs']]) {
    await page.goto(base + '/' + route + '/');
    await page.getByRole('heading', { name:heading, exact:true }).first().waitFor();
    await page.getByRole('navigation', { name:'Main navigation' }).waitFor();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(leakage, []);
  console.log('Chromium smoke passed: jobs, saved jobs, mobile width, resume, DOCX, PDF, tracker, salary, controlled form mapping and synthetic network marker.');
} finally {
  await browser?.close();
  preview.kill();
}
