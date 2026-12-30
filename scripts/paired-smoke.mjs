// Exercise the real deployed ZIP against the real built UI, using only a
// loopback server and an isolated browser profile.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173';
const temp = await mkdtemp(join(tmpdir(),'careerkit-package-'));
const directory = join(temp,'extension');
const marker = 'CAREERKIT_CHECK_19384';
const preview = spawn('python3',['scripts/local-preview.py','--port','4173'],{stdio:'ignore'});
let context;
try {
  const zip = unzipSync(await readFile('dist/aspirantsforyou-extension.zip'));
  assert.match(new TextDecoder().decode(zip['generated/site.js']), /127\.0\.0\.1:4173/, 'Run the paired check after a local build without CAREERKIT_ORIGIN.');
  for (const [name,bytes] of Object.entries(zip)) {
    assert.ok(!name.includes('..') && !name.startsWith('/'));
    const target = join(directory,name);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,bytes);
  }
  const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,h => String.fromCharCode(97+parseInt(h,16)));
  context = await chromium.launchPersistentContext(join(temp,'user'),{
    channel:'chromium', executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  context.setDefaultTimeout(10000);
  const blocked = [];
  const employer='https://job-boards.greenhouse.io/fixture/jobs/123';
  let allowed=false;
  await context.route(/^https?:/,route=>{
    const req = route.request();
    if (req.url()===employer && allowed && req.method()==='GET' && !req.postData() && req.isNavigationRequest() && !req.headers().referer && !req.headers().cookie) {
      allowed=false;
      return route.fulfill({contentType:'text/html',body:`<!doctype html><title>Controlled job</title><link rel="icon" href="data:,">
        <form id="application">
          <label>Email<input name="email" type="email" required></label>
          <label>Resume<input name="resume" type="file" accept=".docx" required></label>
          <label>Cover letter<input name="cover_letter" type="file" accept=".docx"></label>
          <button type="submit">Submit test</button>
        </form><script>
          document.onsubmit=e=>{e.preventDefault();e.target.outerHTML='<h1 id="confirmation" data-job-id="123">Application received.</h1>';};
        </script>`});
    }
    if (req.method() !== 'GET' || !req.url().startsWith(base+'/') || req.url().includes(marker) || req.postData()) {
      blocked.push('Unexpected transmission');
      return route.abort();
    }
    return route.continue();
  });
  const controls = await context.newPage();
  await controls.goto('chrome-extension://'+id+'/options.html');
  const site = await context.newPage();
  // The test never opens a live posting or uses a real applicant.
  const title = 'Fixture QA Engineer';
  const company = 'Example Hiring Fixture';
  await site.goto(base+'/apply/');
  const practice=site.getByRole('button',{name:'Test autofill',exact:true});
  await practice.waitFor();
  await practice.evaluate(el=>el.click());
  const practiceUrl='chrome-extension://'+id+'/practice.html';
  assert.equal(context.pages().some(p=>p.url()===practiceUrl),false);
  const opened=context.waitForEvent('page');
  await practice.click();
  const demo=await opened;
  await demo.waitForURL(practiceUrl);
  await demo.getByRole('status').filter({hasText:'5 example fields filled'}).waitFor();
  assert.equal(await demo.locator('input[type=checkbox]').isChecked(),false);
  assert.equal(await demo.locator('input[type=email]').inputValue(),'alex@example.test');
  assert.equal(await demo.locator('input[type=file]').evaluate(el=>el.files[0].name),'Example-resume.txt');
  await demo.close();
  await site.bringToFront();
  await site.locator('.answer-bank summary').click();
  await site.getByLabel('Email',{exact:true}).fill('fixture@example.test');
  await site.getByRole('button',{name:'Save answers'}).click();
  await site.getByLabel('Job title', {exact:true}).fill(title);
  await site.getByLabel('Company', {exact:true}).fill(company);
  await site.getByLabel('Job description', {exact:true}).fill('Required skills include Python and SQL.');
  await site.getByLabel(/Job link/).fill(employer);
  await site.getByRole('button',{name:'Start application'}).click();
  const dialog = site.getByRole('dialog');
  await dialog.getByLabel('Standard resume').fill(marker+'\nSkills\nPython, SQL');
  await dialog.getByRole('button',{name:'Prepare both documents'}).click();
  // Exercise the manual path too, now that Apply supports pairing.
  await dialog.getByRole('button',{name:'Manual',exact:true}).click();
  await dialog.locator('.form-help summary').first().click();
  const share = dialog.getByRole('button',{name:'Share with extension'});
  assert.ok(await share.isDisabled());
  const approval = dialog.getByRole('checkbox', {name:/reviewed both documents/i});
  const packet = dialog.locator('#careerkit-approved-application');
  assert.equal(await packet.count(), 0);
  await dialog.locator('.answer-review summary').click();
  await dialog.getByRole('button',{name:'Include reviewed answers'}).click();
  await approval.check();
  await dialog.getByLabel('Cover letter').fill('A revised test letter for ' + title + '.');
  assert.equal(await packet.count(), 0);
  assert.ok(await share.isDisabled());
  await approval.check();
  await share.click();
  assert.equal(await packet.count(), 1);
  assert.ok(await packet.isHidden(), 'Reviewed JSON must stay out of the layout.');
  const summary = dialog.locator('.share-summary');
  const summaryText = await summary.innerText();
  assert.ok(summaryText.includes(title) && summaryText.includes(company));
  assert.doesNotMatch(summaryText, /careerkit-application|resumeText|letterText|CAREERKIT_CHECK/);
  const expiry = Date.parse(await summary.locator('time').getAttribute('datetime'));
  assert.equal(expiry, Number(await packet.getAttribute('data-expires')));
  assert.ok(expiry > Date.now() && expiry <= Date.now()+60_000);
  await dialog.getByRole('button',{name:'End sharing'}).click();
  assert.equal(await packet.count(), 0);
  await share.click();
  assert.ok(!await dialog.getByLabel('Cover letter').isEditable());
  const shared=await site.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.equal(shared.length,1);
  assert.equal(shared[0].status,'Ready for review');
  assert.equal(shared[0].pack.letterText,await dialog.getByLabel('Cover letter').inputValue());
  assert.ok(await packet.isHidden());
  const session = () => controls.evaluate(async () => (await chrome.storage.session.get('application')).application);
  assert.equal(await session(),undefined);
  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
  const { targetId } = targetInfos.find(t=>t.url === site.url());
  await cdp.send('Extensions.triggerAction',{id,targetId});
  await controls.waitForFunction(()=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#site')?.hidden === false);
  const popup = await controls.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  const click = selector => popup.evaluate((doc,selector)=>doc.querySelector(selector).click(),selector);
  await click('#import-site');
  await controls.waitForFunction(doc=>!doc.querySelector('#confirm-site').hidden,popup);
  assert.equal(await session(),undefined);
  assert.equal(await popup.evaluate(doc=>doc.querySelector('#import-job').textContent), title + ' · ' + company);
  assert.equal(await popup.evaluate(doc=>Date.parse(doc.querySelector('#import-expiry').dateTime)),
    Number(await packet.getAttribute('data-expires')));
  await click('#remember-link');
  await click('#accept-site');
  // Wait for the actual popup to show the saved packet. An in-flight
  // chrome.storage read is a Promise and can pass a truthiness check early.
  await controls.waitForFunction(doc=>!doc.querySelector('#packet').hidden,popup);
  const approved = await session();
  assert.ok(approved, 'The confirmed application must be in session storage');
  assert.equal(approved.title,await dialog.locator('h2').textContent());
  assert.equal(approved.resumeText,await dialog.getByLabel('Tailored resume').inputValue());
  assert.equal(approved.letterText,await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue());
  async function dismiss() {
    await controls.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
    await controls.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
  }
  async function openTools(page,selector) {
    await page.bringToFront();
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(t=>t.url===page.url()).targetId});
    await controls.waitForFunction(selector=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector(selector)?.hidden===false,selector);
    const popup=await controls.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
    return {
      click:key=>popup.evaluate((doc,key)=>doc.querySelector(key).click(),key),
      wait:word=>controls.waitForFunction(({popup,word})=>popup.querySelector('#status').textContent.includes(word),{popup,word}),
      popup
    };
  }
  await dismiss();
  allowed=true;
  const [form]=await Promise.all([context.waitForEvent('page'),dialog.getByRole('button',{name:'Open Greenhouse form'}).click()]);
  await form.getByRole('button',{name:'Submit test'}).waitFor();
  assert.equal(form.url(),employer);
  assert.equal(await form.evaluate(()=>document.referrer),'');
  const read=()=>site.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0]);
  assert.equal((await read()).pack.jobId,approved.jobId);
  const assist=await openTools(form,'#assist');
  await assist.click('#once');
  await assist.click('#auto');
  await assist.wait('Select the entries');
  assert.equal(await form.locator('input[type=email]').inputValue(),'');
  await assist.click('#verify');
  await assist.click('#fill');
  await assist.wait('Filled 3 of 3');
  const progress=await controls.evaluate(async()=> (await chrome.storage.local.get('queue')).queue[0].progress);
  assert.deepEqual(progress,{status:'filled',reason:'review',portal:'greenhouse',at:progress.at});
  assert.ok(Number.isFinite(Date.parse(progress.at)));
  await form.locator('#careerkit-review-summary').waitFor({state:'visible'});
  assert.equal(await form.locator('input[type=email]').inputValue(),'fixture@example.test');
  assert.equal(await form.locator('input[type=file]').evaluateAll(fields=>fields.filter(field=>field.files.length===1).length),2);
  await dismiss();
  await form.getByRole('button',{name:'Submit test'}).click();
  await form.getByText('Application received.').waitFor();
  assert.equal((await read()).status,'Ready for review');
  const result=await openTools(form,'#outcome');
  await controls.waitForFunction(doc=>doc.querySelector('#outcome-state').textContent.includes('Matching portal receipt observed'),result.popup);
  await dismiss();
  await form.close();
  // Tracker's static HTML can appear before the receipt listener is mounted.
  // Hold its script until the toolbar has begun checking the page.
  const trackerModule = Promise.withResolvers();
  await site.route('**/assets/tracker-*.js',async route=>{
    await trackerModule.promise;
    await route.fallback();
  });
  await dialog.getByRole('link',{name:/In Tracker/}).click();
  // React replaces the prerendered heading with the loading state. Wait
  // for that stable state while the Tracker script is held deliberately.
  await site.locator('.loading-page').filter({hasText:'Loading Tracker'}).waitFor();
  const opening=openTools(site,'#tracker');
  await controls.waitForFunction(()=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#status')?.textContent.includes('Waiting for Tracker'));
  assert.equal((await read()).status,'Ready for review');
  trackerModule.resolve();
  const tracker=await opening;
  await site.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
  await tracker.popup.evaluate(doc=>{
    const select=doc.querySelector('#tracker-list');
    select.selectedIndex=1;
    select.dispatchEvent(new Event('change'));
  });
  site.once('dialog',alert=>alert.accept());
  await tracker.click('#send-receipt');
  await site.waitForFunction(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].status==='Applied');
  assert.equal((await read()).pack.confirmation.kind,'observed');
  assert.equal((await read()).pack.letterText,approved.letterText);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(blocked,[]);
  console.log('Built site and extracted ZIP passed approval, expiry, revocation, edited drafts, controlled fill, review, submission, receipt and Tracker reconciliation without external requests.');
} finally {
  preview.kill();
  await context?.close();
  await rm(temp,{recursive:true,force:true});
}
