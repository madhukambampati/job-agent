import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { siteOrigin } from '../extension/generated/site.js';
import { permitsScan } from '../extension/lib.mjs';

for (const host of ['jobs.remotive.com','remoteok.com','jobicy.com','weworkremotely.com','www.indeed.ca','www.linkedin.com','glassdoor.co.uk']) {
  const origin = 'https://' + host;
  assert.equal(permitsScan(origin + '/jobs', [origin]), false);
}

const profile = await mkdtemp(join(tmpdir(), 'careerkit-chromium-'));
const testOrigin = 'http://127.0.0.1:4173';
const pairedFixture = testOrigin + '/jobs/';
let directory = resolve('extension');
const marker = 'CAREERKIT_EXTENSION_SYNTHETIC_941';
const previous = 'https://careers.example.test/previous';
const autoFixture = 'https://hiring.example.test/apply?ref=private';
const fixture = 'https://careers.example.test/apply?ref=private';
let context;
try {
  // Production builds are paired to an HTTPS deployment. Use a temporary
  // loopback build for this test so the test never visits a real website.
  if (siteOrigin !== testOrigin) {
    directory = join(profile, 'test-extension');
    await cp(resolve('extension'), directory, { recursive:true });
    await writeFile(join(directory, 'generated/site.js'), 'export const siteOrigin = ' + JSON.stringify(testOrigin) + ';');
  }
  context = await chromium.launchPersistentContext(profile, {
    channel:'chromium',
    ignoreDefaultArgs:['--disable-extensions'],
    executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--enable-unsafe-extension-debugging','--disable-extensions-except=' + directory, '--load-extension=' + directory],
  });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const id = createHash('sha256').update(directory).digest('hex').slice(0, 32).replace(/./g, hex => String.fromCharCode(97 + parseInt(hex, 16)));
  const errors = [];
  const unauthorized = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route(previous, route => route.fulfill({ contentType:'text/html', body:'<h1>Controlled application form</h1>' }));
  await context.route(autoFixture, route => route.fulfill({contentType:'text/html', body:'<form><label>First name<input id="first"></label><label>Resume<input type="file"></label><button>Submit</button></form><script>window.submitted=false; document.onsubmit=e=>{e.preventDefault();window.submitted=true}</script>'}));
  await context.route(fixture, route => route.fulfill({ contentType:'text/html', body:'<title>Mock employer</title><h1>Controlled application form</h1>' }));
  await context.route(pairedFixture, route => route.fulfill({ contentType:'text/html', body:'<title>Controlled AspirantsForYou page</title><body></body>' }));
  context.on('request', request => {
    if ((request.url().startsWith('http') && ![fixture,pairedFixture,previous,autoFixture].includes(request.url())) || request.url().includes(marker) || (request.postData() ?? '').includes(marker)) unauthorized.push(request.url());
  });
  const options = 'chrome-extension://' + id + '/options.html';
  await page.goto(options);
  await page.getByRole('textbox',{ name:'First name' }).fill(marker);
  await page.getByRole('textbox',{name:'Email',exact:true}).fill('fixture@example.invalid');
  await page.getByRole('button',{ name:'Save profile' }).click();
  await page.getByText('Profile saved on this device.').waitFor();
  await page.getByRole('textbox',{ name:'Origin', exact:true }).fill(new URL(fixture).origin);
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
  await page.getByRole('textbox',{ name:'Authorized application URL' }).fill(previous);
  await page.getByRole('button',{ name:'Add to queue' }).click();
  await page.getByText('Application queued.').waitFor();
  await page.getByRole('button',{ name:'Pause', exact:true }).click();
  await page.locator('#queue-summary').filter({hasText:/^Paused\./}).waitFor();
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).isDisabled(), true);
  await page.reload();
  // Settings reads local storage before it fills the saved profile.
  await page.waitForFunction(() => document.querySelector('#queue-summary').textContent.startsWith('Paused.'));
  assert.equal(await page.getByRole('textbox',{ name:'First name' }).inputValue(), marker);
  assert.equal(await page.getByRole('button',{ name:'Open for review' }).isDisabled(), true);
  await page.getByRole('button',{ name:'Resume', exact:true }).click();
  await page.locator('#queue-summary').filter({hasText:/^Ready\./}).waitFor();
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
  assert.equal((await resultExport).suggestedFilename(), 'aspirantsforyou-application-outcomes.json');
  await page.getByRole('button',{ name:'Start new session' }).click();
  await page.getByText('New local review session started.').waitFor();
  await page.goto('chrome-extension://' + id + '/popup.html');
  await page.getByRole('button',{ name:'Scan this tab' }).click();
  await page.getByText('Approve a permitted form origin in AspirantsForYou before scanning.').waitFor();
  await page.getByRole('button',{ name:'Use selected job description' }).click();
  await page.getByText('Use a permitted employer HTTPS page and approve its exact origin first.').waitFor();
  assert.equal(await page.getByRole('link', {name:'Prepare from a job description'}).getAttribute('href'), 'prepare.html');
  const packet = {
    version:1, kind:'careerkit-application', sourceUrl:'https://listing.example/jobs/123',
    title:'QA engineer', company:'Fixture company',
    resumeText:marker + ' · <QA> & Automation\nSkills\nPlaywright',
    letterText:'Dear hiring team,\n\n' + marker + ' · QA engineer',
  };
  const loadPacket = data => page.getByLabel('Import AspirantsForYou application').setInputFiles({
    name:'careerkit-application.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data)),
  });
  await loadPacket({ ...packet, origins:['https://evil.example'] });
  await page.getByText('Use a reviewed application exported from AspirantsForYou.').waitFor();
  await loadPacket(packet);
  await page.getByText(/QA engineer · Fixture company/).waitFor();
  const employer = await context.newPage();
  await employer.goto(fixture);
  await employer.setContent(`<form id="application">
    <label>First name<input id="first"></label>
    <label>Resume/CV *<input id="cv" type="file" required accept=".docx"></label>
    <label>Cover letter<input id="letter" type="file" accept=".docx"></label>
    <label>Cover letter<textarea id="lettertext"></textarea></label>
    <label>Work authorization<input required id="legal"></label>
    <label>Consent<input type="checkbox" required></label>
    <label>Email<input type="email" value="keep@example.invalid"></label>
    <button>Submit</button>
  </form>
  <form action="https://other.example">
    <label>Phone<input required></label>
  </form>`);
  await employer.evaluate(() => {
    window.submitted = false;
    document.addEventListener('submit', e => { e.preventDefault(); window.submitted = true; });
  });
  // Trigger the actual toolbar action to grant activeTab on this fixture only.
  // Its popup is a separate extension view, outside Playwright's normal pages.
  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter:[{ type:'tab' }] });
  const targetId = targetInfos.find(target => target.url === fixture).targetId;
  await cdp.send('Extensions.triggerAction', { id, targetId });
  await page.waitForFunction(() => chrome.extension.getViews({ type:'popup' })[0]?.document?.querySelector('#job')?.textContent);
  const popup = await page.evaluateHandle(() => chrome.extension.getViews({ type:'popup' })[0].document);
  const click = selector => popup.evaluate((doc, selector) => doc.querySelector(selector).click(), selector);
  const waitStatus = async text => {
    await page.waitForFunction(({ popup, text }) => popup.querySelector('#status').textContent.includes(text), {popup,text}, { timeout:8_000 });
  };
  assert.equal(await popup.evaluate(doc => doc.querySelector('#site').hidden), true);
  await click('#import-site');
  await waitStatus('No current share');
  // A permitted same-origin form may turn into a sign-in or challenge page
  // after review. Test fresh scans and the final write against each guard.
  const originalForm = await employer.evaluate(() => document.body.innerHTML);
  for (const guard of ['login','username','g-recaptcha','h-captcha','cf-turnstile']) {
    await employer.evaluate(() => {
      document.body.innerHTML = '<form><label>Email<input type="email"></label></form>';
    });
    await click('#scan');
    await waitStatus('Select the entries to share.');
    await click('#select-all');
    await employer.evaluate(guard => {
      if (guard === 'login') document.querySelector('form').action = '/auth/Login';
      else if (guard === 'username') document.querySelector('input').autocomplete = 'section-user username';
      else document.body.append(Object.assign(document.createElement('div'), {className:guard}));
    }, guard);
    await click('#fill');
    await waitStatus('Form changed or requires manual verification.');
    assert.equal(await employer.locator('input').inputValue(), '');
    await click('#scan');
    await waitStatus('Complete authentication or verification manually');
    assert.equal(await popup.evaluate(doc => doc.querySelector('#review').hidden), true);
  }
  // A replacement field with the same label and index is still a new
  // destination. Require a fresh scan, even within the same document.
  await employer.evaluate(() => {
    document.body.innerHTML = '<form><label>First name<input></label></form>';
  });
  await click('#scan');
  await waitStatus('Select the entries to share.');
  await click('#select-all');
  await employer.evaluate(() => {
    const field = document.querySelector('input');
    field.replaceWith(field.cloneNode());
  });
  await click('#fill');
  await waitStatus('Filled 0 of 1 selected fields.');
  assert.equal(await employer.locator('input').inputValue(), '');
  await employer.evaluate(markup => { document.body.innerHTML = markup; }, originalForm);
  await click('#scan');
  await waitStatus('Select the entries to share.');
  assert.equal(await popup.evaluate(doc => doc.querySelector('#destination').textContent), new URL(fixture).origin);
  assert.equal(await popup.evaluate(doc => doc.querySelectorAll('#plan input').length), 4);
  assert.equal(await popup.evaluate(doc => doc.querySelectorAll('#plan input:checked').length), 0);
  assert.match(await popup.evaluate(doc => doc.querySelector('#status').textContent), /Work authorization.*Consent/);
  assert.doesNotMatch(await popup.evaluate(doc => doc.querySelector('#status').textContent), /Phone/);
  await click('#select-all');
  await click('#fill');
  await waitStatus('Verify the employer');
  assert.equal(await employer.locator('#first').inputValue(), '');
  assert.equal(await employer.locator('#cv').inputValue(), '');
  await click('#verify');
  await click('#fill');
  await waitStatus('Filled 4 of 4 selected fields.');
  assert.equal(await employer.locator('#first').inputValue(), marker);
  assert.equal(await employer.locator('#lettertext').inputValue(), packet.letterText);
  assert.equal(await employer.locator('#legal').inputValue(), '');
  assert.equal(await employer.getByLabel('Consent').isChecked(), false);
  assert.equal(await employer.getByLabel('Email').inputValue(), 'keep@example.invalid');
  assert.equal(await employer.evaluate(() => window.submitted), false);
  for (const [selector, name, text] of [['#cv','Resume.docx',packet.resumeText],['#letter','Cover-Letter.docx',packet.letterText]]) {
    const file = await employer.locator(selector).evaluate(async el => ({name:el.files[0].name, bytes:[...new Uint8Array(await el.files[0].arrayBuffer())]}));
    assert.equal(file.name, name);
    const extracted = await page.evaluate(async ({name,bytes}) => {
      const {extractResume} = await import('./generated/kit.js');
      return extractResume(new File([new Uint8Array(bytes)],name));
    }, file);
    assert.equal(extracted, text.replace(/\n+/g,'\n'));
  }
  await employer.evaluate(() => {
    document.querySelector('#first').value = '';
    document.querySelector('#cv').value = '';
    document.querySelector('#cv').accept = '.pdf';
    document.querySelector('#letter').value = '';
    document.querySelector('#letter').closest('label').style.opacity = 0;
  });
  await click('#scan');
  await waitStatus('Select the entries to share.');
  assert.equal(await popup.evaluate(doc => doc.querySelectorAll('#plan input').length), 2);
  await click('#select-all');
  await click('#verify');
  await employer.evaluate(() => { document.querySelector('#first').name = 'passport'; });
  await click('#fill');
  await waitStatus('Filled 0 of 2 selected fields.');
  assert.equal(await employer.locator('#first').inputValue(), '');
  assert.equal(await employer.locator('#cv').inputValue(), '');
  await employer.evaluate(() => {
    document.querySelector('#cv').accept = '.txt';
    document.querySelector('#application').action = 'https://other.example';
  });
  await click('#scan');
  await waitStatus('No supported empty fields');
  await employer.evaluate(() => { document.querySelector('#application').removeAttribute('action'); });
  await popup.evaluate(doc => {
    const select = doc.querySelector('#version');
    select.selectedIndex = [...select.options].findIndex(option => option.text === 'synthetic-resume.txt');
    select.dispatchEvent(new Event('change'));
  });
  await click('#scan');
  await waitStatus('Select the entries to share.');
  assert.equal(await popup.evaluate(doc => doc.querySelectorAll('#plan input').length), 1);
  await click('#select-all');
  await click('#verify');
  await click('#fill');
  await waitStatus('Filled 1 of 1 selected fields.');
  assert.equal(await employer.locator('#cv').evaluate(el => el.files[0].text()), marker);
  await employer.evaluate(() => { document.querySelector('form').append(Object.assign(document.createElement('input'),{ type:'password' })); });
  await click('#scan');
  await waitStatus('Complete authentication');
  await click('#selection');
  await waitStatus('Complete authentication or verification manually before selecting');
  await employer.evaluate(() => {
    document.querySelector('input[type="password"]').remove();
    const article = document.createElement('article');
    article.id = 'posting';
    article.textContent = 'QA engineer · Playwright <b>do not interpret markup</b>';
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    editor.id = 'editor';
    editor.textContent = 'Private draft';
    document.body.append(editor, article);
  });
  const selectText = selector => employer.locator(selector).evaluate(node => {
    document.activeElement?.blur();
    const range = document.createRange();
    range.selectNodeContents(node);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  for (const selector of ['#editor', '#application', '#lettertext']) {
    await selectText(selector);
    await click('#selection');
    await waitStatus('Select up to 100,000 characters');
  }
  await selectText('#posting');
  await employer.evaluate(() => document.body.setAttribute('data-sitekey','fixture'));
  await click('#selection');
  await waitStatus('Complete authentication or verification manually before selecting');
  await employer.evaluate(() => document.body.removeAttribute('data-sitekey'));
  assert.deepEqual(await page.evaluate(async () => Object.keys(await chrome.storage.session.get(null))), ['application']);
  const newTab = context.waitForEvent('page');
  await click('#selection');
  const preparation = await newTab;
  await preparation.waitForURL('chrome-extension://' + id + '/prepare.html');
  await preparation.locator('#source-status').filter({hasText:'Check the selected text'}).waitFor();
  assert.equal(await preparation.locator('#url').inputValue(), new URL(fixture).origin);
  assert.equal(await preparation.locator('#description').inputValue(), 'QA engineer · Playwright <b>do not interpret markup</b>');
  assert.equal(await preparation.locator('#resume').inputValue(), '');
  assert.equal(await preparation.locator('#title').inputValue(), '');
  const afterHandoff = await preparation.evaluate(() => chrome.storage.session.get(null));
  assert.deepEqual(Object.keys(afterHandoff), ['application']);
  assert.equal(afterHandoff.application.title, packet.title);
  await preparation.reload();
  assert.equal(await preparation.locator('#description').inputValue(), '');
  await preparation.close();
  await page.getByRole('button', {name:'Clear application'}).click();
  await page.locator('#packet').waitFor({ state:'hidden' });
  assert.equal(await page.evaluate(async () => (await chrome.storage.session.get('application')).application), undefined);
  await employer.close();
  // A synthetic paired page. No hosted AspirantsForYou instance is contacted.
  const site = await context.newPage();
  await site.goto(pairedFixture);
  const tabs = await cdp.send('Target.getTargets', { filter:[{ type:'tab' }] });
  await cdp.send('Extensions.triggerAction', { id, targetId:tabs.targetInfos.find(target => target.url === pairedFixture).targetId });
  await page.waitForFunction(() => chrome.extension.getViews({ type:'popup' }).some(view => view.document.querySelector('#site')?.hidden === false));
  const bridge = await page.evaluateHandle(() => chrome.extension.getViews({ type:'popup' }).find(view => !view.document.querySelector('#site')?.hidden).document);
  const siteClick = selector => bridge.evaluate((doc, selector) => doc.querySelector(selector).click(), selector);
  const waiting = () => page.waitForFunction(doc => !doc.querySelector('#confirm-site').hidden, bridge);
  const rejected = () => page.waitForFunction(doc => doc.querySelector('#status').textContent.includes('No current share'), bridge);
  const session = () => page.evaluate(() => chrome.storage.session.get(null));
  const share = options => site.evaluate(({packet, options}) => {
    const control = document.createElement('textarea');
    control.hidden = options.hidden ?? true;
    if (options.rendered) control.style.display = 'block';
    control.readOnly = options.readOnly ?? true;
    control.id = 'careerkit-approved-application';
    control.dataset.expires = String(Date.now() + (options.duration ?? 60_000));
    control.value = options.value ?? JSON.stringify(packet);
    document.body.replaceChildren(control);
    if (options.duplicate) control.after(control.cloneNode(true));
  }, {packet, options});
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#scan').hidden), true);
  await siteClick('#import-site');
  await rejected();
  for (const invalid of [{hidden:false}, {rendered:true}, {readOnly:false}, {duplicate:true}, {duration:-1}, {duration:120_000},
      {value:'{}'}, {value:JSON.stringify({...packet,sourceUrl:'javascript:invalid'})}]) {
    await share(invalid);
    await siteClick('#import-site');
    await rejected();
    assert.deepEqual(await session(), {});
  }
  await share({});
  await siteClick('#import-site');
  await waiting();
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#import-job').textContent), packet.title + ' · ' + packet.company);
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#import-origin').textContent), 'Listing source · https://listing.example');
  assert.equal(await bridge.evaluate(doc => Date.parse(doc.querySelector('#import-expiry').dateTime)),
    Number(await site.locator('textarea').getAttribute('data-expires')));
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#import-details').open), false);
  assert.doesNotMatch(await bridge.evaluate(doc => doc.querySelector('#confirm-site').innerText), /careerkit-application|resumeText|letterText/);
  assert.deepEqual(await session(), {});
  await bridge.evaluate(doc => { doc.querySelector('#import-details').open = true; });
  await siteClick('#cancel-site');
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#import-resume').textContent), '');
  assert.equal(await bridge.evaluate(doc => doc.querySelector('#import-details').open), false);
  assert.deepEqual(await session(), {});
  for (const change of ['value','stop','rendered','expiry','url']) {
    await share({});
    await siteClick('#import-site');
    await waiting();
    await site.evaluate(change => {
      if (change === 'value') document.querySelector('textarea').value += ' ';
      if (change === 'stop') document.body.replaceChildren();
      if (change === 'expiry') document.querySelector('textarea').dataset.expires = String(Date.now()-1);
      if (change === 'rendered') document.querySelector('textarea').style.display = 'block';
      if (change === 'url') history.pushState({}, '', '/other');
    }, change);
    await siteClick('#accept-site');
    await rejected();
    assert.deepEqual(await session(), {});
  }
  await share({});
  await siteClick('#import-site');
  await waiting();
  assert.deepEqual(await session(), {});
  await siteClick('#accept-site');
  await page.waitForFunction(doc => !doc.querySelector('#packet').hidden, bridge);
  assert.deepEqual(await session(), { application:{title:packet.title,company:packet.company,source:'https://listing.example',
    resumeText:packet.resumeText,letterText:packet.letterText} });
  assert.equal(await site.locator('textarea').inputValue(), JSON.stringify(packet));
  // Opt-in pairing uses the original public link for Tracker, never a private
  // employer URL with account or referral parameters.
  await share({});
  await siteClick('#import-site');
  await waiting();
  await siteClick('#remember-link');
  await siteClick('#accept-site');
  // Playwright treats an async predicate's Promise as truthy before its
  // storage result is known. Wait for this import to finish before closing
  // its popup, then assert the opt-in write on the resolved session.
  await page.waitForFunction(doc => doc.querySelector('#status').textContent.includes('Application ready for review'), bridge);
  assert.equal((await session()).posting, packet.sourceUrl);
  await site.close();
  const direct = await context.newPage();
  await direct.goto(autoFixture);
  const autoTabs = await cdp.send('Target.getTargets', { filter:[{ type:'tab' }] });
  await cdp.send('Extensions.triggerAction', { id, targetId:autoTabs.targetInfos.find(target => target.url === autoFixture).targetId });
  await page.waitForFunction(() => chrome.extension.getViews({ type:'popup' }).some(view => view.document.querySelector('#assist')?.hidden === false));
  const assist = await page.evaluateHandle(() => chrome.extension.getViews({ type:'popup' }).find(view => !view.document.querySelector('#assist')?.hidden).document);
  const autoClick = selector => assist.evaluate((doc, selector) => doc.querySelector(selector).click(), selector);
  const autoStatus = text => page.waitForFunction(({doc,text}) => doc.querySelector('#status').textContent.includes(text), {doc:assist,text});
  const queue = () => page.evaluate(async () => (await chrome.storage.local.get('queue')).queue);
  await autoClick('#auto');
  await autoStatus('Approve a permitted');
  await autoClick('#once');
  await autoClick('#auto');
  await autoStatus('Select the entries');
  assert.equal(await assist.evaluate(doc => doc.querySelectorAll('#plan input:checked').length), 2);
  await autoClick('#fill');
  await autoStatus('Verify the employer');
  assert.equal((await queue()).length, 1);
  assert.equal(await direct.locator('#first').inputValue(), '');
  await autoClick('#verify');
  await autoClick('#fill');
  await autoStatus('Filled 2 of 2');
  assert.equal(await direct.locator('#first').inputValue(), marker);
  const record = (await queue()).at(-1);
  assert.equal(record.url, packet.sourceUrl);
  assert.equal(record.status, 'review');
  assert.doesNotMatch(JSON.stringify(record), /private|ref=|resumeText/);
  await direct.locator('#first').fill('');
  assert.equal(await assist.evaluate(doc => doc.querySelector('#assist').hidden), true);
  await assist.evaluate(doc => { doc.querySelector('#once').checked = true; });
  await autoClick('#auto');
  await autoStatus('Already tracked');
  const outcome = async value => {
    await assist.evaluate((doc, value) => {
      doc.querySelector('#result').value = value;
      doc.querySelector('#result').dispatchEvent(new Event('change'));
      doc.querySelector('#record').click();
    }, value);
    await autoStatus('Review updated on this device');
    assert.equal((await queue()).at(-1).status, value);
  };
  await outcome('unverified');
  assert.equal(await assist.evaluate(doc => doc.querySelector('#assist').hidden), true);
  await assist.evaluate(doc => { doc.querySelector('#once').checked = true; });
  await autoClick('#auto');
  await autoStatus('Already tracked');
  await outcome('confirmed');
  assert.equal(await assist.evaluate(doc => doc.querySelector('#assist').hidden), true);
  await assist.evaluate(doc => { doc.querySelector('#once').checked = true; });
  await autoClick('#auto');
  await autoStatus('Already tracked');
  assert.equal((await queue()).length, 2);
  assert.equal(await direct.locator('#first').inputValue(), '');
  assert.equal(await direct.evaluate(() => window.submitted), false);
  await direct.close();

  // Never navigate to any ATS. Exercise legacy alias records in local
  // storage and replace the tab API before using the actual review buttons.
  const vacancyId = '12345678-1234-1234-1234-123456789012';
  const pairs = [
    ['https://jobs.lever.co/sample/'+vacancyId,'https://jobs.lever.co/sample/'+vacancyId+'/apply'],
    ['https://jobs.ashbyhq.com/sample/'+vacancyId,'https://jobs.ashbyhq.com/sample/'+vacancyId+'/application'],
    ['https://job-boards.greenhouse.io/sample/jobs/123','https://boards.greenhouse.io/sample/jobs/123'],
  ];
  const jobs = pairs.flat().map((url,index)=>({title:'Synthetic alias '+index,url}));
  await page.evaluate(async jobs=>chrome.storage.local.set({
    origins:[...new Set(jobs.map(job=>new URL(job.url).origin))],queue:[],paused:false,interview:false,
    session:{opened:0,limit:5},daily:{attempts:[],limit:5},
  }),jobs);
  await page.goto(options);
  await page.evaluate(()=>{
    window.tabAttempts=0;
    chrome.tabs.create=async()=>{ window.tabAttempts++; throw new Error('Unexpected open'); };
  });
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#import-jobs').setInputFiles({name:'jobs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,jobs}))});
  await page.getByText('Jobs added to the local review queue.').waitFor();
  assert.deepEqual((await queue()).map(row=>row.url),pairs.map(([link])=>link));
  await page.locator('#title').fill('Same employer job');
  await page.locator('#url').fill(pairs[0][1]);
  await page.locator('#queue-form button').click();
  await page.getByText('This application is already tracked in the queue.').waitFor();
  assert.equal((await queue()).length,3);

  const legacy=jobs.map((job,index)=>({...job,status:index%2 ? 'queued' : index===2 ? 'unverified' : 'confirmed'}));
  await page.evaluate(queue=>chrome.storage.local.set({queue}),legacy);
  for (const index of [1,3,5]) {
    const row=page.locator('#queue li').filter({hasText:jobs[index].title});
    await page.locator('#status').evaluate(el=>{ el.textContent=''; });
    await row.getByRole('button',{name:'Open for review'}).click();
    await page.getByText('This job already has a review or outcome.',{exact:false}).waitFor();
  }
  assert.deepEqual(await queue(),legacy);
  assert.equal(await page.evaluate(()=>window.tabAttempts),0);
  assert.deepEqual(await page.evaluate(async()=> (await chrome.storage.local.get('daily')).daily.attempts),[]);
  assert.deepEqual(errors, []);
  assert.deepEqual(unauthorized, []);
  console.log('Unpacked Chromium extension smoke passed: local profile, exact-origin configuration, queue persistence, pause/resume, skip/requeue, review limits, local approved resume, unverified outcome export, blocked unauthorized scan, packet approval, DOCX attachments, cover letter, changed form, authentication safeguards, selected job description reviewed one-way web import and duplicate protection across imported, manual and legacy ATS alias records.');
} finally {
  await context?.close();
  await rm(profile, { recursive:true, force:true });
}
