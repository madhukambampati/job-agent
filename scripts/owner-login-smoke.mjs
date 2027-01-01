// Optional owner-only build. All identity, profile and browser traffic is
// intercepted locally, and the browser cannot resolve external hosts.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'vite';
import {PDFDocument} from 'pdf-lib';
import {fixtureFeed,fixtureBrowser} from './one-tap-fixtures.mjs';
import {chromium} from 'playwright';
import worker,{ApplyQueue} from '../cloud/worker.mjs';

// The sign-in button exists only in a build with the owner switch on.
const temporary=process.env.OWNER_TEST_BUILD ? null : await mkdtemp(join(tmpdir(),'aspirants-owner-'));
if(temporary){
  process.env.VITE_OWNER_SIGN_IN='true';
  await build({logLevel:'error',build:{outDir:temporary,emptyOutDir:true}});
}
const base='https://owner-site.example',dir=process.env.OWNER_TEST_BUILD||temporary;
const site=new URL(base);
const {files}=fixtureFeed();
const data=new Map(),requests=[],errors=[];
let alarmAt=null;
const storage={
  async get(key){return structuredClone(data.get(key));},
  async put(key,value){
    for(const [name,item] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(name,structuredClone(item));
  },
  async delete(keys){for(const key of [keys].flat())data.delete(key);},
  async getAlarm(){return alarmAt;},
  async setAlarm(at){alarmAt=at;},
  async list({prefix}){return new Map([...data].filter(([key])=>key.startsWith(prefix)));},
  async transaction(fn){return fn(storage);}
};
const sample=()=>crypto.randomUUID();
const env={OWNER_ORIGIN:base,OWNER_GITHUB_ID:'12345678',OWNER_GITHUB_CLIENT_ID:sample(),OWNER_GITHUB_CLIENT_SECRET:sample()};
const queue=new ApplyQueue({storage},env);
env.QUEUE={idFromName:name=>name,get:()=>queue};
const network=globalThis.fetch;
let allowed=false;
globalThis.fetch=async url=>{
  if(url==='https://github.com/login/oauth/access_token')return Response.json({scope:'',token_type:'bearer',access_token:sample()});
  if(url==='https://api.github.com/user')return Response.json({id:allowed?Number(env.OWNER_GITHUB_ID):1});
  throw Error('Unexpected network request');
};
const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
  args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  const {BROWSER,submits}=fixtureBrowser(browser);
  env.BROWSER=BROWSER;
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  context.setDefaultTimeout(12000);
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin==='https://github.com' && url.pathname==='/login/oauth/authorize'){
      assert.equal(url.searchParams.get('scope'),'');
      const path=url.searchParams.get('redirect_uri');
      assert.equal(path,base+'/cloud/owner/callback');
      const query=new URLSearchParams({code:sample(),state:url.searchParams.get('state')});
      return route.fulfill({contentType:'text/html',body:'<a href="'+path+'?'+query+'">Approve test identity</a>'});
    }
    if(url.origin===site.origin){
      const path=url.pathname;
      if(files.has(path))return route.fulfill({json:files.get(path)});
      if(path==='/cloud/board')return route.fulfill({json:{jobs:[]}});
      if(path.startsWith('/cloud/')){
        requests.push(path);
        const body=req.postData();
        if(req.method()==='POST'&&path.startsWith('/cloud/owner/')) assert.equal(body,'{}');
        const sent=await req.allHeaders();
        // Interception happens before Chromium computes the transfer length.
        if(body)sent["content-length"]=String(Buffer.byteLength(body));
        const response=await worker.fetch(new Request(req.url(),{method:req.method(),headers:sent,body}),env);
        const headers=Object.fromEntries(response.headers), next=response.headers.get('location');
        if(next){
          // The browser does not route the target of a fulfilled redirect, so
          // it would leave the fixture. Keep the cookie and move on in the page.
          assert.equal(response.status,303);
          assert.ok(next.startsWith(base+'/profile/#owner-'));
          delete headers.location;
          return route.fulfill({headers:{...headers,'content-type':'text/html'},body:'<script>location.replace('+JSON.stringify(next)+')</script>'});
        }
        return route.fulfill({status:response.status,headers,body:await response.text()});
      }
      if(['/one-tap/','/profile/','/jobs/','/application-tracker/'].includes(path))return route.fulfill({contentType:'text/html',body:await readFile(dir+'/index.html')});
      if(/^\/(assets\/[\w.-]+|favicon\.svg|flight\.svg)$/.test(path))return route.fulfill({path:dir+path});
    }
    errors.push(url.pathname);
    return route.abort();
  });
  const page=await context.newPage();
  await page.goto(base+'/profile/#owner-verified');
  await page.getByRole('alert').waitFor();
  assert.deepEqual(requests,[],'visiting a forged return URL never claims a device');
  await page.goto(base+'/one-tap/');
  const verify=page.getByRole('button',{name:'Sign in with GitHub'});
  // Visitors see a closed line, not a sign-in prompt.
  assert.equal(await verify.isVisible(),false);
  await page.getByText('Site owner sign-in').click();
  await verify.waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(),/private invitation|private code|create link/i);
  const approve=page.getByRole('link',{name:'Approve test identity'});
  await verify.click();
  await approve.click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('careerkit:oneTapKey'))),false);
  // Upload first, decline text persistence and edit an unsaved contact.
  // The sign-in tab must have no opener and no access to that draft.
  const pdf=await PDFDocument.create();
  pdf.addPage().drawText('Alex Example\nSoftware Engineer in Test\nSkills\nPlaywright, SQL');
  const bytes=Buffer.from(await pdf.save());
  await page.evaluate(()=>{
    const read=File.prototype.arrayBuffer;
    const hold=new Promise(resolve=>{window.finishReading=resolve;});
    File.prototype.arrayBuffer=async function(){
      await hold;
      return read.call(this);
    };
  });
  page.once('dialog',dialog=>dialog.dismiss());
  await page.getByLabel('Upload resume',{exact:true}).setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:bytes});
  await page.getByText('Reading on this device…',{exact:true}).waitFor();
  assert.equal(await verify.isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Save profile',exact:true}).isDisabled(),true);
  await page.getByLabel('Email',{exact:true}).fill('alex@example.com');
  await page.evaluate(()=>window.finishReading());
  await page.getByRole('button',{name:'Save as default'}).waitFor();
  assert.equal(await page.getByLabel('Email',{exact:true}).inputValue(),'alex@example.com');
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:resumes')),null);
  await page.evaluate(()=>{window.originalOpen=window.open;window.open=()=>null;});
  await verify.click();
  await page.getByRole('alert').filter({hasText:'Allow a new tab'}).waitFor();
  await page.evaluate(()=>{window.open=window.originalOpen;});
  allowed=true;
  const opened=context.waitForEvent('page');
  await verify.click();
  const identity=await opened;
  const grant=identity.getByRole('link',{name:'Approve test identity'});
  await grant.waitFor();
  assert.equal(await identity.evaluate(()=>window.opener===null),true);
  const closed=identity.waitForEvent('close');
  await grant.click();
  await closed;
  await page.locator('#direct').getByText('fixture.pdf',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Email',{exact:true}).inputValue(),'alex@example.com');
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:oneTapResume')),null);
  assert.equal(await page.evaluate(()=>JSON.stringify(sessionStorage).includes('alex@example.com')),false);
  assert.equal(page.url(),base+'/profile/');
  assert.equal(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('careerkit:oneTapKey'))),true);
  assert.equal(await page.evaluate(()=>!!localStorage.getItem('careerkit:oneTap')),false,'no automatic submission authorization');
  assert.equal((await storage.list({prefix:'device:'})).size,1);
  assert.equal((await queue.list()).length,0);
  assert.deepEqual(requests.map(path=>path.split('/').at(-1)),['start','callback','start','callback','finish']);
  assert.equal(await page.evaluate(()=>document.cookie),'');
  for(const width of [390,1320]){
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if(process.env.ONE_TAP_SHOTS)await page.screenshot({path:process.env.ONE_TAP_SHOTS+'/profile-'+width+'.png'});
  }
  assert.equal(await page.getByRole('button',{name:'Save as default'}).count(),0,'one primary save after owner verification');
  await page.getByRole('button',{name:'Save details only'}).click();
  await page.getByText(/Your resume is still temporary/).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:oneTapResume')),null);
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:oneTap')),null);
  assert.equal((await queue.list()).length,0);
  // The entire first-device path, with no invitation, code or installed extension.
  await page.setViewportSize({width:390,height:844});
  for(const [label,value] of [['First name','Alex'],['Last name','Example'],['Phone','4165550100'],['Country','Canada']])
    await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByText('Optional answers for employer forms').click();
  for(const name of [/authorized to work in Canada/,/do not need visa sponsorship/,/Accept required privacy/,/press Submit for me/])
    await page.getByRole('checkbox',{name}).check();
  const consent=page.getByRole('checkbox',{name:/press Submit for me/});
  await page.getByRole('button',{name:'Change resume'}).click();
  await page.getByLabel('Upload resume',{exact:true}).setInputFiles({name:'invalid.xyz',mimeType:'text/plain',buffer:Buffer.from('invalid')});
  await page.getByText(/Choose a PDF, DOCX, or plain-text file/).waitFor();
  assert.equal(await consent.isChecked(),false,'failed replacement disarms the previous selection');
  await page.locator('#direct').getByText('fixture.pdf',{exact:true}).waitFor();
  await consent.check();
  await page.getByRole('button',{name:'Save profile & enable Apply'}).click();
  await page.waitForURL(base+'/jobs/');
  const card=page.locator('article.job').filter({has:page.getByRole('button',{name:'QA Engineer',exact:true})});
  const apply=card.getByRole('button',{name:'Apply',exact:true});
  await apply.waitFor();
  if(process.env.ONE_TAP_SHOTS){
    for(const width of [390,1376]){
      await page.setViewportSize({width,height:width===390?844:942});
      await page.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)));
      await page.screenshot({path:process.env.ONE_TAP_SHOTS+'/jobs-'+width+'.png'});
    }
    await page.setViewportSize({width:390,height:844});
    await card.screenshot({path:process.env.ONE_TAP_SHOTS+'/apply-from-jobs.png'});
  }
  assert.equal((await queue.list()).length,0);
  assert.equal(requests.includes('/cloud/pair'),false);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:resumes')).length),1);
  await apply.click();
  const review=page.getByRole('dialog');
  await review.getByRole('button',{name:'Off',exact:true}).click();
  await review.getByLabel(/I reviewed these details/).check();
  assert.equal((await queue.list()).length,0,'owner sign-in alone does not submit');
  assert.equal(await review.getByLabel('Show me the completed form before it is submitted').isChecked(),true,'the completed form is shown unless the owner turns it off');
  await review.getByRole('button',{name:'Approve and fill the form'}).click();
  await card.getByText('Applying…').waitFor();
  const queued=await queue.list();
  assert.equal(queued.length,1);
  assert.equal(data.get('data:'+queued[0].id).resume.bytes===bytes.toString('base64'),true);
  assert.equal(data.has('auto'),false);
  await page.goto('about:blank');
  await queue.alarm();
  assert.equal(submits.length,0,'a filled form waits for the owner');
  // The form waits with the website closed. The owner approves it from a phone.
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/one-tap/#needs');
  const filled=page.locator('article[data-state=review]');
  await filled.getByText('It has not been submitted',{exact:false}).waitFor();
  const shown=Object.fromEntries(await filled.locator('dl>div').evaluateAll(rows=>rows.map(row=>[row.querySelector('dt').textContent,row.querySelector('dd').textContent])));
  assert.equal(shown.Resume,'fixture.pdf');assert.equal(shown['Are you legally authorized to work in Canada?'],'Yes');assert.ok(shown.Email.includes('@'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'the completed form fits a phone');
  if(process.env.ONE_TAP_SHOTS)await filled.screenshot({path:process.env.ONE_TAP_SHOTS+'/completed-form.png'});
  const agree=filled.getByRole('button',{name:'Approve and submit'});
  await agree.evaluate(el=>el.click());
  assert.equal((await queue.list())[0].state,'review','a script click approves nothing');
  await agree.click();
  await page.locator('article[data-state=queued]').waitFor();
  await page.goto('about:blank');
  await queue.alarm();
  assert.equal(submits.length,1);
  assert.equal(submits[0].file,'fixture.pdf');
  await page.goto(base+'/application-tracker/');
  await page.locator('.tracker-table tbody tr').filter({hasText:'Fixture Co'}).getByText('Applied',{exact:true}).waitFor();
  if(process.env.ONE_TAP_SHOTS)await page.locator('.tracker-table').screenshot({path:process.env.ONE_TAP_SHOTS+'/confirmed.png'});
  // A question the form still asks waits with the reviewed files, not with the tab.
  const question='Do you have any impediments to travelling internationally?';
  await page.goto(base+'/jobs/');
  await page.locator('article.job').filter({has:page.getByRole('button',{name:'QA Automation Engineer',exact:true})}).getByRole('button',{name:'Apply',exact:true}).click();
  await review.getByRole('button',{name:'Off',exact:true}).click();
  await review.getByLabel(/I reviewed these details/).check();
  await review.getByRole('button',{name:'Approve and fill the form'}).click();
  await page.getByText('Applying…').first().waitFor();
  await page.goto('about:blank');
  await queue.alarm();
  const held=(await queue.list()).find(job=>job.state==='questions');
  assert.equal(held.held,true);assert.equal(data.has('data:'+held.id),true);
  // Another tab has no copy of the files, like another device.
  const other=await context.newPage();
  await other.setViewportSize({width:390,height:844});
  await other.goto(base+'/one-tap/#needs');
  const asked=other.locator('article[data-state=questions]');
  assert.equal(await other.evaluate(()=>Object.keys(sessionStorage).some(key=>key.startsWith('careerkit:reviewed-send:'))),false);
  await asked.getByLabel('Location').fill('Toronto, Ontario, Canada');
  await asked.getByLabel(question).selectOption('No');
  const remember=asked.getByLabel('Remember these answers for other jobs');
  assert.equal(await remember.isChecked(),false,'nothing is remembered unless the owner asks');
  await remember.check();
  if(process.env.ONE_TAP_SHOTS)await asked.screenshot({path:process.env.ONE_TAP_SHOTS+'/held-question.png'});
  const send=asked.getByRole('button',{name:'Save answers and continue'});
  await send.evaluate(el=>el.click());
  assert.equal((await queue.list()).find(job=>job.id===held.id).state,'questions','a script click answers nothing');
  await send.click();
  await other.locator('article[data-state=queued]').waitFor();
  await queue.alarm();
  assert.equal(submits.length,1,'answers alone do not submit');
  await other.reload();
  const second=other.locator('article[data-state=review]');
  await second.getByText(question).waitFor();
  await second.getByRole('button',{name:'Approve and submit'}).click();
  await other.locator('article[data-state=queued]').waitFor();
  await queue.alarm();
  assert.equal(submits.length,2);assert.equal(submits[1].travel,'No');assert.equal(submits[1].location,'Toronto, Ontario, Canada');
  assert.equal([...data.keys()].some(key=>key.startsWith('data:')),false,'the files are deleted after the send');
  // The remembered answer is listed and can be removed.
  await other.goto(base+'/one-tap/#settings');
  await other.getByRole('heading',{name:'Saved answers (2)'}).waitFor();
  assert.equal(await other.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(process.env.ONE_TAP_SHOTS)await other.getByRole('heading',{name:'Saved answers (2)'}).locator('..').screenshot({path:process.env.ONE_TAP_SHOTS+'/saved-answers.png'});
  const saved=()=>other.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:oneTap')).answers);
  assert.deepEqual(await saved(),[{question:'Location',answer:'Toronto, Ontario, Canada'},{question,answer:'No'}]);
  await other.getByRole('button',{name:'Remove the answer to: '+question}).click();
  await other.getByText('Removed.',{exact:true}).waitFor();
  assert.deepEqual((await saved()).map(row=>row.question),['Location']);
  await other.close();
  await page.goto(base+'/application-tracker/');
  // A clean browser uses the single-tab sign-in and returns directly to Profile.
  await page.evaluate(()=>localStorage.clear());
  await page.goto(base+'/one-tap/');
  await page.getByText('Site owner sign-in').click();
  await verify.click();
  await approve.click();
  await page.locator('#direct').waitFor();
  assert.equal(page.url(),base+'/profile/');
  // A new browser must receive specific recovery instructions. No failure
  // may pair the browser, submit again or echo the provider's response.
  await page.evaluate(()=>localStorage.clear());
  await page.goto(base+'/one-tap/');
  await page.getByText('Site owner sign-in').click();
  const alert=page.getByRole('alert');
  const savedStarts=data.get('owner:sign-in').starts.slice();
  data.get('owner:sign-in').starts=Array(20).fill(Date.now());
  await verify.click();
  await alert.filter({hasText:'Try again in an hour'}).waitFor();
  data.get('owner:sign-in').starts=savedStarts;
  await page.route(base+'/cloud/owner/finish',route=>route.fulfill({
    status:403,json:{error:'private fixture details'}
  }),{times:1});
  await verify.click();
  await approve.click();
  await alert.filter({hasText:'Verification expired'}).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(),/private fixture details/);
  const devices=(await storage.list({prefix:'device:'})).size;
  for(let i=devices;i<5;i++) assert.ok(await queue.addDevice());
  await verify.click();
  await approve.click();
  await alert.filter({hasText:'All five device slots'}).waitFor();
  assert.equal((await storage.list({prefix:'device:'})).size,5);
  assert.equal(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('careerkit:oneTapKey'))),false);
  env.OWNER_ORIGIN=undefined;
  await verify.click();
  await alert.filter({hasText:'not configured'}).waitFor();
  assert.equal(submits.length,2);
  assert.deepEqual(errors,[]);
  console.log('Owner sign-in smoke passed. Wrong account, forged return, rate, expiry, capacity and unconfigured cases checked. One synthetic Greenhouse and one Ashby submission confirmed.');
} finally {
  globalThis.fetch=network;
  await browser.close();
  if(temporary)await rm(temporary,{recursive:true,force:true});
}
