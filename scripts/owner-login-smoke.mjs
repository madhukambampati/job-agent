// Optional owner-only build. All identity, profile and browser traffic is
// intercepted locally, and the browser cannot resolve external hosts.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';
import {fixtureFeed,fixtureBrowser} from './one-tap-fixtures.mjs';
import {chromium} from 'playwright';
import worker,{ApplyQueue} from '../cloud/worker.mjs';

const base='https://owner-site.example',dir=process.env.OWNER_TEST_BUILD||'dist';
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
  args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND']});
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
        const headers=await req.allHeaders();
        // Interception happens before Chromium computes the transfer length.
        if(body)headers["content-length"]=String(Buffer.byteLength(body));
        const response=await worker.fetch(new Request(req.url(),{method:req.method(),headers,body}),env);
        return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
      }
      if(['/profile/','/jobs/','/application-tracker/'].includes(path))return route.fulfill({contentType:'text/html',body:await readFile(dir+'/index.html')});
      if(/^\/(assets\/[\w.-]+|favicon\.svg|flight\.svg)$/.test(path))return route.fulfill({path:dir+path});
    }
    errors.push(url.pathname);
    return route.abort();
  });
  const page=await context.newPage();
  await page.goto(base+'/profile/#owner-verified');
  await page.getByRole('alert').waitFor();
  assert.deepEqual(requests,[],'visiting a forged return URL never claims a device');
  const verify=page.getByRole('button',{name:'Verify with GitHub'});
  const approve=page.getByRole('link',{name:'Approve test identity'});
  await verify.click();
  await approve.click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('careerkit:oneTapKey'))),false);
  allowed=true;
  await verify.click();
  await approve.click();
  await page.getByRole('heading',{name:'Apply directly from Jobs'}).waitFor();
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
  // The entire first-device path, with no invitation, code or installed extension.
  await page.setViewportSize({width:390,height:844});
  const pdf=await PDFDocument.create();
  pdf.addPage().drawText('Alex Example\nSoftware Engineer in Test\nSkills\nPlaywright, SQL');
  const bytes=Buffer.from(await pdf.save());
  page.once('dialog',dialog=>dialog.accept());
  await page.getByLabel('Upload resume',{exact:true}).setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:bytes});
  await page.locator('#direct').getByText('fixture.pdf',{exact:true}).waitFor();
  for(const [label,value] of [['First name','Alex'],['Last name','Example'],['Email','alex@example.com'],['Phone','4165550100'],['Country','Canada']])
    await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByText('Optional answers for employer forms').click();
  for(const name of [/authorized to work in Canada/,/do not need visa sponsorship/,/Accept required privacy/,/press Submit for me/])
    await page.getByRole('checkbox',{name}).check();
  await page.getByRole('button',{name:'Save profile & enable 1-tap Apply'}).click();
  await page.waitForURL(base+'/jobs/');
  const card=page.locator('article.job').filter({has:page.getByRole('button',{name:'QA Engineer',exact:true})});
  const apply=card.getByRole('button',{name:'1-tap Apply',exact:true});
  await apply.waitFor();
  if(process.env.ONE_TAP_SHOTS)await card.screenshot({path:process.env.ONE_TAP_SHOTS+'/apply-from-jobs.png'});
  assert.equal((await queue.list()).length,0);
  assert.equal(requests.includes('/cloud/pair'),false);
  await apply.click();
  await card.getByText('Applying…').waitFor();
  const queued=await queue.list();
  assert.equal(queued.length,1);
  assert.equal(data.get('data:'+queued[0].id).resume.bytes===bytes.toString('base64'),true);
  assert.equal(data.has('auto'),false);
  await page.goto('about:blank');
  await queue.alarm();
  assert.equal(submits.length,1);
  assert.equal(submits[0].file,'fixture.pdf');
  await page.goto(base+'/application-tracker/');
  await page.locator('.tracker-table tbody tr').filter({hasText:'Fixture Co'}).getByText('Applied',{exact:true}).waitFor();
  if(process.env.ONE_TAP_SHOTS)await page.locator('.tracker-table').screenshot({path:process.env.ONE_TAP_SHOTS+'/confirmed.png'});
  assert.deepEqual(errors,[]);
  console.log('Owner sign-in smoke passed. Forged return and wrong account refused. One tap through a synthetic Greenhouse form to confirmed Tracker status.');
} finally {globalThis.fetch=network;await browser.close();}
