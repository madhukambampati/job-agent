// Native toolbar, activeTab and isolated-world scripts on intercepted
// fixtures only. No real ATS page is contacted or application transmitted.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { validateApplication } from '../extension/validation.mjs';
import { portalFor } from '../extension/portals.mjs';
import { budgetError, priorReview } from '../extension/reviews.mjs';

const profile = { givenName:'Synthetic', familyName:'Applicant', name:'Synthetic Applicant', email:'fixture@example.invalid',
  tel:'+14165550101', city:'Toronto', country:'Canada', linkedin:'https://example.invalid/in/fixture',
  github:'https://example.invalid/fixture', notice:'Two weeks', salary:'85000' };
const marker = 'CAREERKIT_ONLY_LOCAL_123';
const answers = [
  {question:'Years of QA experience?',value:'4'}, {question:'How have you used Playwright?',value:marker+' + synthetic QA'},
  {question:'Preferred shift?',value:'Day'}, {question:'Preferred office?',value:'Toronto'},
  {question:'Work authorization',value:'Must never be used'}, {question:'Do you need sponsorship?',value:'Must never be used'},
];
const packet = {
  version:2, kind:'careerkit-application', jobId:'123', sourceUrl:'https://greenhouse.careerkit.test/fixture/jobs/123',
  title:'QA Engineer', company:'Fixture company', resumeText:marker+'\nRelevant experience\nQA testing', letterText:'Dear testing team,\n'+marker,
  profile, template:'compact', resumeVersion:'Fixture resume 1 · cafefeed', answers,
};
for (const invalid of [{jobId:''},{template:'unknown'},{resumeVersion:'x'.repeat(241)},{profile:{...profile,password:'bad'}},
  {profile:{linkedin:'javascript:alert(1)'}},{answers:[...answers,{...answers[0],question:'Years of QA EXPERIENCE?'}]},
  {answers:Array(26).fill(answers[0])},{answers:[{question:'a',value:'x'.repeat(2001)}]},{simulate:true},{origins:[]}]) {
  assert.throws(() => validateApplication({...packet,...invalid}));
}
assert.equal(portalFor('https://job-boards.greenhouse.io/acme/jobs/100').name,'greenhouse');
assert.equal(portalFor('https://jobs.lever.co/acme/abc/apply').name,'lever');
assert.equal(portalFor('https://jobs.ashbyhq.com/acme/abc/application').name,'ashby');
assert.equal(portalFor('https://jobs.lever.co/acme/login').unsupported,true);
assert.equal(portalFor('https://jobs.ashbyhq.com.evil.invalid/acme/abc/application'),null);
assert.equal(portalFor('https://jobs.lever.co:8080/acme/abc/apply').unsupported,true);
assert.equal(priorReview([{jobId:'123',assisted:true}], 'https://test.invalid/',packet).jobId,'123');
assert.equal(budgetError({daily:{attempts:Array(5).fill(Date.now()-86_400_001)}}),'');
assert.match(budgetError({daily:{attempts:Array(5).fill(Date.now())}}),/Daily limit/);

const variants = [
  {name:'greenhouse',path:'jobs/123',job:'123',company:'Mock Greenhouse',marker:'id="confirmation"',
    identity:'<label>First Name *<input name="first_name" required></label><label>Last name<input name="last_name"></label>',
    names:{first_name:profile.givenName,last_name:profile.familyName}, resume:'Resume/CV', template:'classic'},
  {name:'lever',path:'456/apply',job:'456',company:'Mock Lever',marker:'class="application-success"',
    identity:'<label>Full name<input name="name" required></label>',names:{name:profile.name}, resume:'Resume', template:'modern'},
  {name:'ashby',path:'789/application',job:'789',company:'Mock Ashby',marker:'data-testid="application-success"',
    identity:'<input name="_systemfield_name" required>',names:{_systemfield_name:profile.name},resume:'Attach your resume',template:'compact'},
];
for (const host of ['tenant.wd5.myworkdayjobs.com','jobs.smartrecruiters.com','careers-example.icims.com']) {
  assert.equal(portalFor('https://'+host+'/jobs/100/apply').unsupported,true);
}
const later = [
  {name:'workday',path:'job/Toronto/QA_108/apply',job:'108',company:'Mock Workday',marker:'data-automation-id="applicationSubmitted"',
    identity:'<input name="given" data-automation-id="legalNameSection_firstName"><input name="surname" data-automation-id="legalNameSection_lastName">',
    names:{given:profile.givenName,surname:profile.familyName},resume:'Resume',template:'classic'},
  {name:'smartrecruiters',path:'209-qa/apply',job:'209',company:'Mock SmartRecruiters',marker:'data-test="application-received"',
    identity:'<input name="firstName"><input name="lastName">',
    names:{firstName:profile.givenName,lastName:profile.familyName},resume:'Upload your CV',template:'modern'},
  {name:'icims',path:'jobs/310/qa/apply',job:'310',company:'Mock iCIMS',marker:'id="icims-application-received"',
    identity:'<input name="person_firstname"><input name="person_lastname">',
    names:{person_firstname:profile.givenName,person_lastname:profile.familyName},resume:'Resume',template:'compact'},
];
const all = [...variants,...later];
const fixtureUrl = row => 'https://' + row.name + '.careerkit.test/fixture/' + row.path;
for (const row of all) assert.equal(portalFor(fixtureUrl(row)).job,row.job);
function fixture(row) {
  return `<!doctype html><html><body>
    <form id="application" data-fixture="${row.job}">
      ${row.identity}
      <label>Email address<input name="email" type="email" required></label>
      <label>Phone number<input name="phone" type="tel"></label>
      <label>Current location<input name="location"></label>
      <label>Country<select name="country"><option value="">Select</option><option value="CA">Canada</option></select></label>
      <label>LinkedIn URL<input name="urls[LinkedIn]" type="url"></label>
      <label>GitHub URL<input name="urls[GitHub]" type="url"></label>
      <label>Notice period<input name="notice"></label>
      <label>Expected salary<input name="salary" type="number"></label>
      <label>${row.resume}<input name="resume" type="file" accept=".docx" required></label>
      <label>Cover letter<input name="cover_letter" type="file" accept=".docx"></label>
      <label>Years of QA experience? *<input name="years" type="number" required></label>
      <label>How have you used Playwright?<textarea name="question"></textarea></label>
      <label>Preferred shift?<select name="shift"><option value="">Select</option><option value="1">Day</option></select></label>
      <fieldset><legend>Preferred office?</legend><label>Toronto<input type="radio" name="office" value="TO"></label><label>Montreal<input type="radio" name="office" value="MTL"></label></fieldset>
      <label>Work authorization<input name="authorization" required></label>
      <label>Do you need sponsorship?<input name="sponsor"></label>
      <label>Unrecognized question<input name="unknown" required></label>
      <label>Consent<input name="consent" type="checkbox" required></label>
      <label>Email<input name="passport"></label>
      <button type="submit">Submit test application</button>
    </form>
    <script>
      window.submissions=0;
      document.onsubmit = event => {
        event.preventDefault();
        window.submissions++;
        event.target.outerHTML='<h1 ${row.marker} data-job-id="wrong">Application received.</h1>';
      };
    </script>
  </body></html>`;
}
const folder = await mkdtemp(join(tmpdir(),'careerkit-fixture-'));
const directory = join(folder,'test-extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,hex => String.fromCharCode(97+parseInt(hex,16)));
const requests = [], errors = [];
let context;
try {
  await cp(resolve('extension'),directory,{recursive:true});
  await writeFile(join(directory,'generated/site.js'),"export const siteOrigin='http://127.0.0.1:4173';");
  context = await chromium.launchPersistentContext(folder,{
    channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory],
  });
  context.setDefaultTimeout(10_000);
  const routes = new Map(all.map(row => [fixtureUrl(row),fixture(row)]));
  await context.route(/^https?:/,route => {
    const request = route.request();
    if (request.method() !== 'GET' || !routes.has(request.url()) || request.postData()) {
      requests.push(request.url()); return route.abort();
    }
    return route.fulfill({contentType:'text/html',body:routes.get(request.url())});
  });
  const settings = await context.newPage();
  settings.on('pageerror',err => errors.push(err.message));
  const base = 'chrome-extension://' + id + '/';
  await settings.goto(base+'options.html');
  const cdp = await context.browser().newBrowserCDPSession();
  const queue = () => settings.evaluate(async () => (await chrome.storage.local.get('queue')).queue ?? []);
  async function launch(row, data) {
    const url = fixtureUrl(row);
    const input = {...packet, template:row.template, sourceUrl:url, company:row.company, jobId:row.job, ...data};
    // Read the real popup input and validate the locally approved pack.
    const importing = await context.newPage();
    await importing.goto(base+'popup.html');
    if (row.job === '905') await importing.locator('#remember-file-link').check();
    await importing.locator('#application').setInputFiles({name:'approved.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))});
    await importing.getByText(/Application ready for review/).waitFor();
    assert.match(await importing.locator('#data').textContent(),/^Fixture resume 1 · (classic|modern|compact) · .*6 answers/);
    await importing.close();
    const page = await context.newPage();
    page.on('pageerror',err => errors.push(err.message));
    await page.goto(url);
    await page.bringToFront();
    return {page,url,...await toolbar(row)};
  }
  async function toolbar(row, selector = '#assist-title') {
    const url = fixtureUrl(row);
    await settings.evaluate(() => chrome.extension.getViews({type:'popup'}).forEach(view => view.close()));
    await settings.waitForFunction(() => !chrome.extension.getViews({type:'popup'}).length);
    const {targetInfos} = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(target => target.url === url).targetId});
    const expected = {company:row.company,selector};
    try {
      await settings.waitForFunction(({company,selector}) => chrome.extension.getViews({type:'popup'}).some(view =>
        view.document.querySelector(selector)?.textContent.includes(company)),expected);
    } catch (error) {
      console.error(row.name,'did not load popup',await settings.evaluate(() => chrome.extension.getViews({type:'popup'}).map(view =>
        [view.document.querySelector('#status').textContent,view.document.querySelector('#assist-title').textContent,view.document.querySelector('#outcome-title').textContent])));
      throw error;
    }
    const popup = await settings.evaluateHandle(({company,selector}) => chrome.extension.getViews({type:'popup'}).find(view =>
      view.document.querySelector(selector)?.textContent.includes(company)).document,expected);
    const click = selector => popup.evaluate((doc,selector) => doc.querySelector(selector).click(),selector);
    const wait = async text => {
      try {
        await settings.waitForFunction(({popup,text}) => popup.querySelector('#status').textContent.includes(text),{popup,text});
      } catch (error) {
        console.error('Expected',text,'received',await popup.evaluate(doc => doc.querySelector('#status').textContent));
        throw error;
      }
    };
    return {popup,click,wait};
  }

  let correct = 0, expected = 0;
  for (const row of all) {
    if (row === later[0]) {
      assert.equal(await settings.locator('#day-limit').inputValue(),'5');
      await settings.locator('#day-limit').fill('10');
      await settings.locator('#session-limit').fill('10');
      await settings.locator('#session-form button').click();
      await settings.getByText('New local review session started.').waitFor();
    }
    const {popup,page,click,wait,url} = await launch(row);
    await click('#once');
    await click('#auto');
    await wait('Select the entries');
    assert.match(await popup.evaluate(doc => doc.querySelector('#status').textContent),/Work authorization.*sponsorship.*Consent.*Unrecognized question/);
    const issues = await popup.evaluate(doc => doc.querySelector('#issues').textContent);
    assert.match(issues,/Work authorization · Sensitive information/);
    assert.match(issues,/Unrecognized question.*No matching approved answer/);
    assert.doesNotMatch(issues,/CAREERKIT_ONLY_LOCAL|@example.invalid/);
    const values = {...row.names,email:profile.email,phone:profile.tel,location:profile.city,country:'CA',
      'urls[LinkedIn]':profile.linkedin,'urls[GitHub]':profile.github,notice:profile.notice,salary:profile.salary,
      years:'4',question:answers[1].value,shift:'1',office:'TO'};
    const count = Object.keys(values).length + 2;
    assert.equal(await popup.evaluate(doc => doc.querySelectorAll('#plan input:checked').length),count);
    assert.equal(await page.locator('[name=email]').inputValue(),'');
    await click('#verify');
    await click('#fill');
    await wait('Filled '+count+' of '+count);
    const overlay = page.locator('#careerkit-review-summary');
    assert.equal(await overlay.isVisible(),true);
    assert.equal(await overlay.evaluate(host => host.shadowRoot),null);
    assert.doesNotMatch(await overlay.evaluate(host => host.outerHTML),/CAREERKIT_ONLY_LOCAL|@example.invalid|Synthetic/);
    for (const [name,value] of Object.entries(values)) {
      const actual = await page.evaluate(name => new FormData(document.forms[0]).get(name),name);
      assert.equal(actual,value,row.name+' · '+name);
      expected++; correct++;
    }
    for (const [field,text] of [['resume',packet.resumeText],['cover_letter',packet.letterText]]) {
      const attachment = await page.locator('[name="'+field+'"]').evaluate(async input => {
        const file = input.files[0];
        return {name:file.name,bytes:Array.from(new Uint8Array(await file.arrayBuffer()))};
      });
      const extracted = await settings.evaluate(async ({name,bytes}) => {
        const {extractResume} = await import('./generated/kit.js');
        return extractResume(new File([new Uint8Array(bytes)],name));
      },attachment);
      assert.equal(extracted,text);
      expected++; correct++;
    }
    assert.equal(await page.evaluate(() => window.submissions),0);
    for (const field of ['authorization','sponsor','unknown','passport','consent']) {
      const control = page.locator('[name="'+field+'"]');
      assert.equal(field === 'consent' ? await control.isChecked() : await control.inputValue(),field === 'consent' ? false : '');
      assert.equal(await control.evaluate(el => el.style.outlineStyle),'dashed');
    }
    const pending = (await queue()).at(-1);
    assert.equal(pending.url,url);
    assert.equal(pending.status,'review');
    assert.equal(pending.progress.portal,row.name);
    assert.equal(pending.progress.status,'filled');
    assert.equal(pending.progress.reason,'manual');
    assert.equal(pending.resumeText,packet.resumeText);
    assert.equal(pending.letterText,packet.letterText);
    assert.equal(pending.template,row.template);
    assert.deepEqual(pending.answers,answers.slice(0,4));
    await click('#receipt');
    await wait('No matching receipt');
    assert.equal((await queue()).at(-1).status,'review');
    await settings.evaluate(() => chrome.extension.getViews({type:'popup'}).forEach(view => view.close()));
    await settings.waitForFunction(() => !chrome.extension.getViews({type:'popup'}).length);
    await page.locator('[name=authorization]').fill('Manual response');
    await page.locator('[name=unknown]').fill('Manual response');
    await page.locator('[name=consent]').check();
    await page.getByRole('button',{name:'Submit test application'}).click();
    assert.equal(await page.evaluate(() => window.submissions),1);
    assert.equal(await overlay.count(),0);
    const reopened = await toolbar(row, '#outcome-title');
    await reopened.click('#receipt');
    await reopened.wait('No matching receipt');
    assert.equal((await queue()).at(-1).status,'review');
    await page.locator('h1').evaluate((el,job) => { el.dataset.jobId = job; },row.job);
    await reopened.click('#receipt');
    await reopened.wait('Portal confirmation recorded');
    assert.equal((await queue()).at(-1).confirmation.kind,'observed');
    assert.equal((await queue()).at(-1).status,'confirmed');
    await reopened.click('#scan');
    await reopened.wait('Approve a permitted');
    assert.equal(await reopened.popup.evaluate(doc => doc.querySelector('#assist').hidden),true);
    await page.close();
    console.log(row.name+' · '+count+'/'+count+' synthetic supported fields, 5/5 manual fields untouched, matching receipt recorded.');
  }
  const download = settings.waitForEvent('download');
  await settings.locator('#export-results').click();
  const exported = JSON.parse(await readFile(await (await download).path(),'utf8'));
  assert.equal(exported.outcomes.length,all.length);
  for (const outcome of exported.outcomes) {
    assert.equal(outcome.status,'confirmed');
    assert.equal(outcome.confirmation.kind,'observed');
    assert.equal(outcome.confirmation.at,outcome.at);
    assert.equal(outcome.resumeVersion,packet.resumeVersion);
    assert.deepEqual(outcome.answers,answers.slice(0,4));
    assert.equal('employerPath' in outcome,false);
  }

  const trackerUrl = 'http://127.0.0.1:4173/application-tracker/';
  routes.set(trackerUrl,`<h1>Tracker</h1><script>window.receipts=[];window.probes=0;
    document.addEventListener('careerkit:tracker-ready',event=>{
      if (event instanceof CustomEvent) throw Error('Unexpected data in readiness check');
      if (++window.probes >= 3) event.preventDefault();
    });
    document.addEventListener('careerkit:receipt',event=>{event.preventDefault();window.receipts.push(JSON.parse(event.detail));});</script>`);
  const tracker = await context.newPage();
  await tracker.goto(trackerUrl);
  const {targetInfos} = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
  await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(target => target.url === trackerUrl).targetId});
  await settings.waitForFunction(() => chrome.extension.getViews({type:'popup'}).some(view => view.document.querySelector('#tracker')?.hidden === false));
  const panel = await settings.evaluateHandle(() => chrome.extension.getViews({type:'popup'}).find(view => !view.document.querySelector('#tracker')?.hidden).document);
  assert.equal(await tracker.evaluate(() => window.probes),3,'Wait for the listener before offering the receipt');
  assert.equal(await panel.evaluate(doc => doc.querySelector('#send-receipt').disabled),true);
  await panel.evaluate(doc => {
    const selector = doc.querySelector('#tracker-list');
    selector.selectedIndex=1;
    selector.dispatchEvent(new Event('change'));
  });
  const details=await panel.evaluate(doc => doc.querySelector('#tracker-details').textContent);
  assert.match(details,/Fixture resume 1/);
  assert.doesNotMatch(details,/cafefeed/);
  assert.equal(await tracker.evaluate(() => window.receipts.length),0);
  await panel.evaluate(doc => doc.querySelector('#send-receipt').click());
  await settings.waitForFunction(doc => doc.querySelector('#status').textContent.includes('Receipt shared'),panel);
  const [receipt] = await tracker.evaluate(() => window.receipts);
  assert.equal(receipt.kind,'careerkit-extension-outcomes');
  assert.equal(receipt.outcomes.length,1);
  assert.deepEqual(Object.keys(receipt.outcomes[0]).sort(),['at','company','confirmation','jobId','resumeVersion','status','template','title','url']);
  assert.equal(receipt.outcomes[0].jobId,all.at(-1).job);
  assert.equal(receipt.outcomes[0].resumeVersion,packet.resumeVersion);
  assert.doesNotMatch(JSON.stringify(receipt),/CAREERKIT_ONLY_LOCAL|@example.invalid|resumeText|answers/);
  await tracker.evaluate(() => history.pushState({},'','/application-tracker/?different'));
  await panel.evaluate(doc => {
    const selector = doc.querySelector('#tracker-list');
    selector.selectedIndex=2;
    selector.dispatchEvent(new Event('change'));
    doc.querySelector('#send-receipt').click();
  });
  await settings.waitForFunction(doc => doc.querySelector('#status').textContent.includes('Tracker or the receipt changed'),panel);
  assert.equal(await tracker.evaluate(() => window.receipts.length),1);
  await tracker.close();

  // Manual routes offer one-value copy buttons without reading the page.
  const workdayUrl='https://fixture.wd5.myworkdayjobs.com/en-US/careers/job/Toronto/QA_1/apply';
  routes.set(workdayUrl,'<title>Manual</title><form><input name="email"></form>');
  const manual = await context.newPage();
  await manual.goto(workdayUrl);
  await manual.bringToFront();
  const openManual = async (url=workdayUrl, provider='Workday') => {
    await settings.evaluate(() => chrome.extension.getViews({type:'popup'}).forEach(view => view.close()));
    await settings.waitForFunction(() => !chrome.extension.getViews({type:'popup'}).length);
    const {targetInfos:tabs} = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:tabs.find(target => target.url === url).targetId});
    await settings.waitForFunction(name => chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#unsupported')?.textContent.includes(name),provider);
    return settings.evaluateHandle(() => chrome.extension.getViews({type:'popup'})[0].document);
  };
  const savedProfile = await settings.evaluate(async () => (await chrome.storage.local.get('profile')).profile ?? null);
  await settings.evaluate(() => chrome.storage.local.set({profile:{givenName:'Synthetic',email:'fixture@example.invalid'}}));
  let copyPopup = await openManual();
  assert.deepEqual(await copyPopup.evaluate(doc => [doc.querySelector('#copy-details').hidden,...[...doc.querySelectorAll('#copy-list button')].map(el => el.textContent)]),
    [false,'Copy First name','Copy Email']);
  assert.doesNotMatch(await copyPopup.evaluate(doc => doc.querySelector('#copy-details').textContent),/fixture@example/);
  assert.equal(await manual.locator('input').inputValue(),'');

  const pinpoint='https://fixture.pinpointhq.com/en/postings/11111111-2222-4333-8444-555555555555';
  const beforeManual=await queue();
  for (const suffix of ['/applications/new','', '/applications/new?redirect=elsewhere']) {
    const target=pinpoint+suffix;
    routes.set(target,'<title>Manual fixture</title><form><input name="email"></form>');
    await manual.goto(target);
    await manual.bringToFront();
    copyPopup=await openManual(target,'Pinpoint');
    assert.equal(await copyPopup.evaluate(doc=>doc.querySelector('#unsupported').hidden),false);
    assert.equal(await copyPopup.evaluate(doc=>['scan','employer-selection','assist','public-job','outcome','receipt']
      .every(id=>doc.getElementById(id).hidden)),true);
    assert.equal(await copyPopup.evaluate(doc=>doc.querySelector('#copy-details').hidden),suffix!=='/applications/new');
    if (suffix==='/applications/new') {
      assert.match(await copyPopup.evaluate(doc=>doc.querySelector('#unsupported').textContent),/cannot fill, send or verify/);
      // Intercept the local clipboard inside the test popup. Do not touch
      // the device's clipboard or any part of the employer form.
      assert.deepEqual(await copyPopup.evaluate(async doc=>{
        const values=[];
        Object.defineProperty(doc.defaultView.navigator,'clipboard',{value:{writeText:value=>values.push(value)}});
        await doc.querySelector('#copy-list button').onclick();
        return values;
      }),['Synthetic']);
    }
    assert.equal(await manual.locator('input').inputValue(),'');
  }
  assert.deepEqual(await queue(),beforeManual);
  await manual.goto(workdayUrl);
  await manual.bringToFront();
  await settings.evaluate(() => chrome.storage.local.remove('profile'));
  copyPopup = await openManual();
  assert.equal(await copyPopup.evaluate(doc => doc.querySelector('#copy-details').hidden),true);
  if (savedProfile) await settings.evaluate(profile => chrome.storage.local.set({profile}),savedProfile);
  await manual.close();

  const row = {...variants[0],company:'Offline synthetic',job:'905',path:'jobs/905'};
  const url = fixtureUrl(row);
  routes.set(url,`<form id="application" data-fixture="905">
    <label>First name<input required name="first_name"></label>
    <label>Resume<input name="resume" type="file" required></label>
    <button type="submit">Test</button></form><script>window.submissions=0;
    document.onsubmit=e=>{ e.preventDefault(); window.submissions++; e.target.outerHTML='<h1 id="confirmation" data-job-id="905">Application received.</h1>'; };</script>`);
  assert.equal(await settings.locator('#simulation').isChecked(),false);
  await settings.locator('#origin').fill(new URL(url).origin);
  await settings.locator('#origin-form button').click();
  await settings.getByText('Origin approved.').waitFor();
  await settings.locator('#interview').check();
  await settings.getByText(/Interview pause\./).waitFor();
  const simulation = await launch(row);
  await simulation.click('#auto');
  await simulation.wait('Select the entries');
  await simulation.click('#verify');
  await simulation.click('#fill');
  await simulation.wait('Interview pause');
  assert.equal(await simulation.page.locator('[name=first_name]').inputValue(),'');
  await simulation.page.close();
  await settings.locator('#interview').uncheck();
  settings.once('dialog',dialog => dialog.accept());
  await settings.locator('#simulation').check();
  await settings.waitForFunction(() => document.querySelector('#simulation').checked);
  const offline = await launch(row);
  assert.equal((await settings.evaluate(() => chrome.storage.session.get('posting'))).posting,url);
  // The fixture-only opt-in also falls back to review for an unknown
  // optional field. No contact field or attachment is sent on that scan.
  await offline.page.evaluate(() => document.querySelector('form').insertAdjacentHTML('beforeend','<label id="manual">New question<input></label>'));
  await offline.click('#auto');
  await offline.wait('Select the entries');
  assert.equal(await offline.page.locator('[name=first_name]').inputValue(),'');
  assert.equal(await offline.page.evaluate(() => window.submissions),0);
  await offline.page.locator('#manual').evaluate(el => el.remove());
  await offline.click('#auto');
  await offline.wait('Offline test receipt observed');
  assert.equal(await offline.page.evaluate(() => window.submissions),1);
  await offline.click('#auto');
  await offline.wait('Already tracked');
  assert.equal(await offline.page.evaluate(() => window.submissions),1);
  await offline.page.close();
  await settings.locator('#stop').click();
  await settings.getByText(/Stopped\. Pending/).waitFor();
  assert.equal(await settings.locator('#simulation').isChecked(),false);
  assert.equal((await queue()).length,all.length+1);
  await settings.locator('#day-limit').fill(String(all.length+1));
  await settings.locator('#session-form button').click();
  await settings.getByText('New local review session started.').waitFor();
  const capped = {...row,company:'Cap fixture',job:'906',path:'jobs/906'};
  routes.set(fixtureUrl(capped),routes.get(url));
  const last = await launch(capped);
  await last.click('#auto');
  await last.wait('Select the entries');
  await last.click('#verify');
  await last.click('#fill');
  await last.wait('Daily limit reached');
  assert.equal(await last.page.evaluate(() => window.submissions),0);
  assert.equal(await last.page.locator('[name=first_name]').inputValue(),'');
  await last.page.close();

  // Swap a reviewed form before the first write. A fresh review is always
  // required. Only the original attempt plus three retries are permitted.
  await settings.locator('#day-limit').fill('20');
  await settings.locator('#session-form button').click();
  await settings.getByText('New local review session started.').waitFor();
  const changed = {...row,company:'Change fixture',job:'907',path:'jobs/907'};
  routes.set(fixtureUrl(changed),routes.get(url));
  const retry = await launch(changed);
  for (let attempt=0;attempt<4;attempt++) {
    const current = attempt === 0 ? retry : await toolbar(changed);
    await current.click('#auto');
    await current.wait('Select the entries');
    await current.click('#verify');
    await retry.page.locator('form').evaluate(form=>form.replaceWith(form.cloneNode(true)));
    await current.click('#fill');
    await current.wait(attempt===3 ? 'Retry limit reached' : 'retries left');
    assert.match(await current.popup.evaluate(doc=>doc.querySelector('#issues').textContent),/Form changed/);
    assert.equal(await retry.page.locator('[name=first_name]').inputValue(),'');
    assert.equal((await queue()).length,all.length+1);
    assert.equal(await retry.page.evaluate(()=>window.submissions),0);
  }
  const exhausted = await toolbar(changed);
  assert.equal(await exhausted.popup.evaluate(doc=>doc.querySelector('#auto').disabled),true);
  const {pastFills} = await settings.evaluate(()=>chrome.storage.local.get('pastFills'));
  assert.equal(pastFills.length,4);
  assert.deepEqual(pastFills.map(entry=>entry.progress.reason),Array(4).fill('changed'));
  assert.doesNotMatch(JSON.stringify(pastFills),/CAREERKIT_ONLY_LOCAL|@example.invalid|resumeText|answers/);
  assert.equal(await settings.locator('#attempt-log li').count(),4);
  await retry.page.close();
  settings.once('dialog',dialog => dialog.accept());
  const reload = settings.waitForEvent('load');
  await settings.locator('#erase').click();
  await reload;
  assert.deepEqual(await settings.evaluate(() => chrome.storage.local.get(null)),{});
  assert.deepEqual(await settings.evaluate(() => chrome.storage.session.get(null)),{});
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  console.log(correct+'/'+expected+' synthetic supported mappings correct. Review, known-answer, sensitive, duplicate, review overlay, no-write retry limit, rolling cap, interview, fixture simulation, receipt and private export/reset checks passed.');
} finally {
  await context?.close();
  await rm(folder,{recursive:true,force:true});
}
