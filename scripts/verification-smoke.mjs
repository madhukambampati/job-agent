// Exercise real extension views and isolated-world activeTab injection only on
// intercepted synthetic fixtures. Never visit an employer or send a submission.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const profile = await mkdtemp(join(tmpdir(),'careerkit-check-'));
const directory = join(profile,'verification-extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,h=>'abcdefghijklmnop'[parseInt(h,16)]);
const first = 'https://greenhouse.careerkit.test/fixture/jobs/123?ref=private';
const second = 'https://lever.careerkit.test/fixture/234/apply';
const third = 'https://ashby.careerkit.test/fixture/345/application';
const later = 'https://ashby.careerkit.test/fixture/346/application';
const html = '<form><label>Email<input type="email"></label><label>Phone<input type="tel"></label><button>Submit</button></form>' +
  '<script>window.submissions=0;document.onsubmit=e=>{e.preventDefault();window.submissions++}</script>';
const secret = 'SyntheticPrivateMarker';
let context;
try {
  await cp(resolve('extension'),directory,{recursive:true});
  context = await chromium.launchPersistentContext(profile,{
    channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  context.setDefaultTimeout(6000);
  const errors = [];
  await context.route(/^https?:/,route => {
    const request = route.request();
    if (request.method() !== 'GET' || ![first,second,third,later].includes(request.url()) || request.postData()) {
      errors.push('Unexpected network request');
      return route.abort();
    }
    return route.fulfill({contentType:'text/html',body:html});
  });
  const controls = await context.newPage();
  controls.on('pageerror',error=>errors.push(error.message));
  await controls.goto('chrome-extension://'+id+'/options.html');
  // Never request real OS access in CI. A denied user-initiated request must
  // leave all application workflows available and must not be repeated.
  const alerts = controls.locator('#desktop-alerts');
  await controls.waitForFunction(()=>!document.querySelector('#desktop-alerts').disabled);
  assert.equal(await alerts.isChecked(),false);
  await controls.evaluate(()=>{
    window.alertRequests=[];
    chrome.permissions.request=async requested=>{ window.alertRequests.push(requested);return false; };
  });
  await alerts.click();
  await controls.locator('#alert-status').filter({hasText:'Permission was not granted'}).waitFor();
  assert.equal(await alerts.isChecked(),false);
  const cdp = await context.browser().newBrowserCDPSession();
  const state = () => controls.evaluate(()=>chrome.storage.local.get(null));
  const badge = () => controls.evaluate(()=>chrome.action.getBadgeText({}));
  const details = (url,jobId) => ({
    posting:url,
    application:{source:new URL(url).origin,jobId,title:'Test role '+jobId,company:'Synthetic '+jobId,
      resumeText:secret,letterText:secret,resumeVersion:'Fixture',template:'classic',
      profile:{email:'applicant@example.test',tel:'+14165550123'},answers:[]},
  });
  const select = (url,jobId) => controls.evaluate(pack=>chrome.storage.session.set(pack),details(url,jobId));
  async function open(url,jobId) {
    await select(url,jobId);
    const page = await context.newPage();
    await page.goto(url);
    return page;
  }
  let popup;
  async function toolbar(page) {
    await controls.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
    await controls.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
    await page.bringToFront();
    const {targetInfos} = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(item=>item.url===page.url()).targetId});
    await controls.waitForFunction(()=>chrome.extension.getViews({type:'popup'}).some(view=>
      view.document.querySelector('#assist-destination')?.textContent));
    popup = await controls.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  }
  const click = selector => popup.evaluate((doc,s)=>doc.querySelector(s).click(),selector);
  const visible = selector => controls.waitForFunction(({popup,selector})=> {
    const item = popup.querySelector(selector);
    return item && !item.closest('[hidden]');
  },{popup,selector});
  const status = async text => {
    try {
      await controls.waitForFunction(({popup,text})=>popup.querySelector('#status').textContent.includes(text),{popup,text});
    } catch (error) {
      console.error('Expected',text,'received',await popup.evaluate(doc=>doc.querySelector('#status').textContent));
      throw error;
    }
  };
  async function begin() {
    await click('#once');
    await click('#auto');
  }
  async function recheck() {
    await visible('.recheck');
    assert.equal(await popup.evaluate(doc=>doc.querySelector('.recheck').disabled),true);
    await click('#verification-list input');
    await click('.recheck');
  }
  const blocked = 'This job is paused.';
  const ready = 'Select the entries to share.';
  const unchanged = async page => {
    assert.equal(await page.locator('[type=email]').inputValue(),'');
    assert.equal(await page.locator('[type=tel]').inputValue(),'');
    assert.equal(await page.evaluate(()=>window.submissions),0);
  };

  const a = await open(first,'123');
  await a.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="challenge" class="g-recaptcha"></div>'));
  await toolbar(a);
  await begin();
  await status(blocked);
  assert.equal((await state()).checks[0].reason,'captcha');
  assert.equal(await badge(),'1');
  assert.match(await popup.evaluate(doc=>doc.querySelector('#verification-list').innerText),/Synthetic 123.*Test role 123/);
  await unchanged(a);
  await toolbar(a);
  await recheck();
  await status(blocked);
  assert.equal((await state()).checks.length,1);
  await unchanged(a);

  // A separate employer is unaffected. A challenge arriving after field
  // approval still pauses before the first write and consumes no attempts.
  const b = await open(second,'234');
  await toolbar(b);
  await begin();
  await status(ready);
  await b.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<input type="password" value="FAKE_PWD">'));
  await click('#verify');
  await click('#fill');
  await status(blocked);
  await unchanged(b);
  assert.deepEqual((await state()).checks.map(check=>check.reason),['login','captcha']);
  assert.equal((await state()).daily,undefined);
  assert.equal(await badge(),'2');
  await b.evaluate(()=>document.querySelector('[type=password]').outerHTML='<input autocomplete="one-time-code" value="FAKE_MFA">');
  await recheck();
  await status(blocked);
  assert.equal((await state()).checks[0].reason,'mfa');
  await b.evaluate(()=>document.querySelector('[autocomplete]').remove());
  await b.evaluate(()=>document.querySelector('form').insertAdjacentHTML('beforeend','<label>Enter the verification code<input></label>'));
  await recheck();
  await status(blocked);
  assert.equal((await state()).checks[0].reason,'mfa');
  assert.doesNotMatch(JSON.stringify(await state()),/FAKE_PWD|FAKE_MFA|SyntheticPrivateMarker|applicant@|ref=private|fixture\/jobs/);
  await unchanged(b);
  // Returning to a tab does not navigate it, grant access, scan or fill.
  await click('.return-check');
  await a.waitForFunction(()=>document.visibilityState === 'visible');
  await unchanged(a);
  await toolbar(a);
  await visible('#verification-list');
  assert.equal(await popup.evaluate(doc=>doc.querySelectorAll('.recheck').length),0);
  await select(first,'123');
  await toolbar(a);
  await a.evaluate(()=>document.querySelector('#challenge').remove());
  await controls.evaluate(()=>chrome.storage.local.set({interview:true}));
  await recheck();
  await status('queue is paused');
  await unchanged(a);
  await controls.evaluate(()=>chrome.storage.local.set({interview:false}));
  await toolbar(a);
  await recheck();
  await status(ready);
  assert.equal(await badge(),'1');
  await unchanged(a);
  await click('#fill');
  await status('Verify the employer');
  await unchanged(a);
  await click('#verify');
  await click('#fill');
  await status('Filled 2 of 2');
  assert.equal(await a.locator('[type=email]').inputValue(),'applicant@example.test');
  assert.equal(await a.evaluate(()=>window.submissions),0);
  assert.equal((await state()).queue[0].status,'review');
  // A portal can interrupt during the subsequent receipt check too.
  await a.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div class="cf-turnstile"></div>'));
  await visible('#receipt');
  await click('#receipt');
  await status('Do not submit again.');
  assert.equal((await state()).queue[0].status,'verification');
  await a.evaluate(()=>document.querySelector('.cf-turnstile').remove());
  await recheck();
  await status('No fields were repeated.');
  assert.equal((await state()).queue[0].status,'review');
  assert.equal(await a.evaluate(()=>window.submissions),0);
  await controls.evaluate(()=>chrome.storage.local.set({origins:['https://greenhouse.careerkit.test']}));
  await click('#scan');
  await status('Already tracked');
  await popup.evaluate(doc=>{ const result=doc.querySelector('#result');result.value='unverified';result.dispatchEvent(new Event('change')); });
  await click('#record');
  await status('Review updated');

  // A challenge during a write freezes the record. Rechecking it can restore
  // manual review only, and cannot replay the first field or fill the next.
  const c = await open(third,'345');
  await toolbar(c);
  await begin();
  await status(ready);
  await c.evaluate(()=>document.querySelector('[type=email]').oninput=()=>{
    document.body.insertAdjacentHTML('beforeend','<input name="otp">');
  });
  await click('#verify');
  await click('#fill');
  await status(blocked);
  assert.equal((await state()).queue[1].status,'verification');
  assert.equal(await c.locator('[type=email]').inputValue(),'applicant@example.test');
  assert.equal(await c.locator('[type=tel]').inputValue(),'');
  assert.equal((await state()).daily.attempts.length,2);
  assert.equal((await state()).checks[0].manualOnly,true);
  const d = await open(later,'346');
  await toolbar(d);
  await begin();
  await status(ready);
  await unchanged(d);
  await select(third,'345');
  await toolbar(c);
  await c.evaluate(()=>document.querySelector('[name=otp]').remove());
  await recheck();
  await status('No fields were repeated.');
  assert.equal((await state()).queue[1].status,'review');
  assert.equal(await c.locator('[type=tel]').inputValue(),'');
  assert.equal(await c.evaluate(()=>window.submissions),0);
  assert.equal((await state()).daily.attempts.length,2);
  assert.equal(await badge(),'1');
  // Closing the original tab never results in an automatic reopen or retry.
  await b.close();
  await toolbar(c);
  await visible('#verification-list');
  assert.equal(await popup.evaluate(doc=>doc.querySelectorAll('.return-check').length),0);
  await popup.evaluate(doc=>{ doc.defaultView.confirm = ()=>true; });
  await click('.cancel-check');
  await controls.waitForFunction(popup=>popup.querySelector('#verification').hidden,popup);
  assert.equal((await state()).checks.length,0);
  assert.equal(await badge(),'');
  assert.equal((await state()).queue.length,2);
  assert.equal((await state()).queue[0].status,'unverified');
  assert.equal((await state()).queue[1].status,'review');
  assert.deepEqual(await controls.evaluate(()=>window.alertRequests),[{permissions:['notifications']}]);
  assert.equal((await state()).desktopAlerts,undefined);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log('Synthetic verification queue passed · CAPTCHA, sign-in, MFA, independent jobs, same-tab return, cancellation, interview pause, approval and no replay or submission.');
} finally {
  await context?.close();
  await rm(profile,{recursive:true,force:true});
}
