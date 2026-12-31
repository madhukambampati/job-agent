// Chromium's real toolbar on an intercepted .test form. Never send a request
// to an employer, persist a profile or make network calls outside this fixture.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { validateApplication } from '../extension/validation.mjs';
import { siteOrigin } from '../extension/generated/site.js';

const folder = await mkdtemp(join(tmpdir(),'applicant-smoke-'));
const directory = resolve('extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,h=>String.fromCharCode(97+parseInt(h,16)));
const url = 'https://greenhouse.careerkit.test/fixture/jobs/273';
const application = validateApplication({
  version:2,kind:'careerkit-application',jobId:'273',sourceUrl:url,title:'Fixture QA role',company:'Example',
  profile:{email:'synthetic@example.invalid'},resumeVersion:'Sample',template:'compact',
  resumeText:'Synthetic applicant\nManual testing',letterText:'Dear fixture team,\nI test synthetic forms.',
  answers:[{question:'Preferred shift?',value:'Day'}, {question:'Are you bilingual?',value:'Never copy me'}],
});
const html = `<!doctype html><form>
  <label>Email<input name="email" required></label>
  <label>Preferred shift?<input name="shift"></label>
  <label>How many years of QA experience do you have?<input name="years" type="number" required></label>
  <label>When can you start?<input name="start" required></label>
  <label>Are you bilingual?<input name="declaration" required></label>
  <label>Resume<input name="resume" type="file" accept=".docx" required></label>
  <label>Cover letter<input name="cover_letter" type="file" accept=".pdf"></label>
  <button type="submit">Submit fixture</button>
</form><script>
window.count=0;
document.onsubmit=event=>{
  event.preventDefault();
  window.count++;
  event.target.outerHTML='<h1 id="confirmation" data-job-id="wrong">Application received.</h1>';
};
</script>`;
let context;
try {
  context=await chromium.launchPersistentContext(folder,{
    channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--no-proxy-server','--enable-unsafe-extension-debugging','--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+directory,'--load-extension='+directory],
  });
  context.setDefaultTimeout(10000);
  let unexpected=0;
  await context.route(/^https?:/,route=>{
    if (route.request().url()===url && route.request().method()==='GET') return route.fulfill({contentType:'text/html',body:html});
    unexpected++;
    return route.abort();
  });
  const settings=await context.newPage();
  await settings.goto('chrome-extension://'+id+'/options.html');
  await settings.evaluate(({application,url})=>chrome.storage.session.set({application,posting:url,lastHandoff:application.jobId}),{application,url});
  const form=await context.newPage();
  await form.goto(url);
  await form.bringToFront();
  const cdp=await context.browser().newBrowserCDPSession();
  const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
  async function open(selector) {
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(tab=>tab.url===url).targetId});
    await settings.waitForFunction(selector=>chrome.extension.getViews({type:'popup'}).some(view=>view.document.querySelector(selector)?.textContent),selector);
    return settings.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  }
  let popup=await open('#assist-title');
  const click=selector=>popup.evaluate((doc,selector)=>doc.querySelector(selector).click(),selector);
  const wait=(selector,text)=>settings.waitForFunction(({popup,selector,text})=>popup.querySelector(selector).textContent.includes(text),{popup,selector,text});
  const enter=(n,value)=>popup.evaluate((doc,{n,value})=>{
    const input=doc.querySelectorAll('#questions input')[n];
    input.value=value;
    input.dispatchEvent(new Event('input'));
  },{n,value});
  await click('#once');
  await click('#auto');
  await wait('#issues','does not accept DOCX');
  assert.equal(await popup.evaluate(doc=>doc.querySelectorAll('#questions input').length),2);
  assert.equal(await popup.evaluate(doc=>doc.querySelectorAll('#plan input:checked').length),3);
  await enter(1,'disappear on rescan');
  await form.locator('[name=cover_letter]').evaluate(input=>input.accept='.docx');
  await click('#auto');
  await wait('#status','Select the entries');
  assert.equal(await popup.evaluate(doc=>doc.querySelectorAll('#questions input')[1].value),'');
  await wait('#finish-manually','Are you bilingual?');
  await enter(0,'5');
  await click('#verify');
  await enter(1,'ONE_USE_ONLY_MARKER');
  assert.equal(await popup.evaluate(doc=>doc.querySelector('#verify').checked),false);
  await click('#fill');
  await wait('#status','Verify the employer');
  assert.equal(await form.locator('[name=start]').inputValue(),'');
  assert.equal(await form.locator('[name=email]').inputValue(),'');
  await click('#verify');
  await click('#fill');
  await wait('#status','Filled 6 of 6');
  await wait('#outcome-label','Needs input');
  for (const [name,value] of Object.entries({email:application.profile.email,shift:'Day',years:'5',start:'ONE_USE_ONLY_MARKER',declaration:''}))
    assert.equal(await form.locator('[name="'+name+'"]').inputValue(),value);
  for (const [name,text] of [['resume',application.resumeText],['cover_letter',application.letterText]]) {
    const bytes=await form.locator('[name="'+name+'"]').evaluate(async el=>Array.from(new Uint8Array(await el.files[0].arrayBuffer())));
    const extracted=await settings.evaluate(async bytes=>(await import('./generated/kit.js')).extractResume(new File([new Uint8Array(bytes)],'fixture.docx')),bytes);
    assert.equal(extracted,text);
  }
  assert.equal(await form.evaluate(()=>window.count),0);
  const stored=await settings.evaluate(async()=>[await chrome.storage.local.get(),await chrome.storage.session.get()]);
  assert.doesNotMatch(JSON.stringify(stored),/ONE_USE_ONLY_MARKER|disappear on rescan/);
  assert.deepEqual(stored[0].queue[0].answers,[application.answers[0]]);
  await settings.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
  await settings.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
  await form.locator('[name=declaration]').fill('Manually supplied');
  await form.getByRole('button',{name:'Submit fixture'}).click();
  popup=await open('#outcome-title');
  await wait('#outcome-label','Submission unverified');
  assert.equal(await settings.evaluate(async()=>(await chrome.storage.local.get('queue')).queue[0].status),'review');
  await form.locator('h1').evaluate(node=>node.dataset.jobId='273');
  await click('#receipt');
  await wait('#outcome-label','Sent');
  const tracker=await popup.evaluate(doc=>doc.querySelector('#outcome-tracker').getAttribute('href'));
  assert.equal(tracker,siteOrigin ? siteOrigin+'/application-tracker/' : null);
  assert.equal(await settings.evaluate(async()=>(await chrome.storage.local.get('queue')).queue[0].confirmation.kind),'observed');
  assert.equal(await form.evaluate(()=>window.count),1);

  // Standalone preparation uses the same local modes as the Jobs page.
  const resume='  Synthetic applicant\nExperience\n• Built 42 API tests with Playwright.\n• Validated Selenium tests for checkout.\n';
  await settings.goto('chrome-extension://'+id+'/prepare.html');
  await settings.locator('#title').fill('Software Engineer in Test');
  await settings.locator('#company').fill('Example Labs');
  await settings.locator('#url').fill(url);
  await settings.locator('#description').fill('Playwright, Selenium and Kubernetes required.');
  await settings.locator('#resume').fill(resume);
  assert.equal(await settings.locator('#tailoring').inputValue(),'honest');
  for (const mode of ['honest','off','aggressive']) {
    await settings.locator('#tailoring').selectOption(mode);
    assert.ok(await settings.locator('#review').isHidden());
    await settings.locator('#generate').click();
    await settings.locator('#review').waitFor();
    const draft=await settings.locator('#resume-draft').inputValue();
    if (mode==='off') assert.equal(draft,resume);
    if (mode==='aggressive') assert.match(draft,/building 42 API tests with Playwright and validating Selenium tests for checkout/);
    const letter=await settings.locator('#letter-draft').inputValue();
    assert.match(letter,/Example Labs/);
    assert.doesNotMatch(draft+letter,/Kubernetes/);
    assert.match(await settings.locator('#draft-lines').textContent(),/Resume line 3/);
    await settings.locator('#approve').check();
  }
  await settings.locator('#letter-draft').fill('An edit for this job');
  assert.ok(await settings.locator('#draft-evidence').isHidden());
  assert.ok(await settings.locator('#transfer').isDisabled());
  assert.equal(unexpected,0);
  console.log('Applicant toolbar passed. One-time answers, consent reset, manual declaration, upload format check, exact DOCX, receipt guard, three tailoring modes and no unexpected network requests.');
} finally {
  await context?.close();
  await rm(folder,{recursive:true,force:true});
}
