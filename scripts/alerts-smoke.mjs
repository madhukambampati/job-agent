// Phone alerts on the built site. A local server plays the private service, and the
// push address is made up because no push provider can be reached from the test.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {chromium,devices} from 'playwright';
import {facts,person,resume} from './cloud-fixtures.mjs';

const policy=(await readFile('dist/_headers','utf8')).match(/^  Content-Security-Policy: (.+)$/m)[1];
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const address='https://fcm.googleapis.com/fcm/send/example',calls=[];
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']);
const key=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url');
const server=createServer(async(request,response)=>{
  const {pathname}=new URL(request.url,'http://127.0.0.1');
  if(pathname.startsWith('/cloud/')) {
    let body='';for await(const part of request) body+=part;
    if(pathname==='/cloud/alerts') calls.push([request.method,body&&JSON.parse(body)]);
    const replies={'/cloud/alerts':{key,on:false},'/cloud/jobs':{jobs:[],laptop:0,past:0},'/cloud/auto':{on:false},'/cloud/history':{past:[],turn:0},'/cloud/replies':{on:false,checked:0,replies:[]},'/cloud/board':{jobs:[]}};
    response.writeHead(200,{'content-type':'application/json'});return response.end(JSON.stringify(replies[pathname]??{}));
  }
  try {
    const path=pathname.endsWith('/')?pathname+'index.html':pathname, file=await readFile('dist'+path);
    response.writeHead(200,{'content-type':types[extname(path)]??'application/octet-stream','content-security-policy':policy});response.end(file);
  } catch { response.writeHead(404);response.end(); }
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,errors=[];
// The small headless shell always denies notifications, so this needs full Chromium.
const executablePath=process.env.CAREERKIT_CHROMIUM||undefined;
const browser=await chromium.launch({executablePath,...(!executablePath&&{channel:'chromium'}),args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
const open=async(options={},setup=()=>{})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},...options});context.setDefaultTimeout(12000);
  const saved={oneTapKey:'k'.repeat(43),oneTap:{person,facts,answers:[],approved:true},oneTapResume:resume};
  await context.addInitScript(items=>{for(const [name,value] of Object.entries(items)) if(!localStorage.getItem('careerkit:'+name)) localStorage.setItem('careerkit:'+name,JSON.stringify(value));},saved);
  await context.addInitScript(setup);
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));page.on('console',line=>{if(/Content Security Policy/.test(line.text())) errors.push(line.text());});
  return {context,page,card:page.locator('#alerts')};
};
try {
  const {context,page,card}=await open({},()=>{
    let current=null;
    PushManager.prototype.getSubscription=async()=>current;
    PushManager.prototype.subscribe=async options=>{
      if(!options.userVisibleOnly||options.applicationServerKey.length!==65) throw Error('Wrong push options');
      return current={endpoint:'https://fcm.googleapis.com/fcm/send/example',options:{applicationServerKey:options.applicationServerKey.buffer},unsubscribe:async()=>{current=null;return true;}};
    };
  });
  await context.grantPermissions(['notifications'],{origin:base});
  await page.goto(base+'/one-tap/#settings');
  await card.getByRole('button',{name:'Turn on alerts'}).waitFor();
  assert.deepEqual(calls,[],'nothing is set up before the owner asks');
  assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
  await card.getByRole('button',{name:'Turn on alerts'}).click();
  await card.getByRole('button',{name:'Turn off alerts'}).waitFor();
  assert.deepEqual(calls,[['GET',''],['POST',{address}]]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(process.env.ONE_TAP_SHOTS) await card.screenshot({path:process.env.ONE_TAP_SHOTS+'/alerts.png'});
  // The real script in a real browser, with an empty message as the service sends it.
  const cdp=await context.newCDPSession(page);let registration;
  cdp.on('ServiceWorker.workerRegistrationUpdated',({registrations})=>{registration=registrations[0]??registration;});
  await cdp.send('ServiceWorker.enable');
  for(let i=0;!registration&&i<50;i++) await new Promise(done=>setTimeout(done,50));
  await cdp.send('ServiceWorker.deliverPushMessage',{origin:base,registrationId:registration.registrationId,data:''});
  const shown=()=>page.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).map(({title,body,tag})=>({title,body,tag})));
  for(let i=0;!(await shown()).length;i++){if(i>50) throw Error('No alert was shown');await new Promise(done=>setTimeout(done,50));}
  assert.deepEqual(await shown(),[{title:'AspirantsForYou',body:'An application needs you, or an employer replied.',tag:'apply'}]);
  await card.getByRole('button',{name:'Turn off alerts'}).click();await card.getByText('Alerts are off on this device.').waitFor();
  assert.equal(calls.at(-1)[0],'DELETE');
  // The site can be added to a Home Screen.
  const manifest=await page.evaluate(async()=>(await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.equal(manifest.display,'standalone');
  for(const {src} of manifest.icons) assert.equal((await page.request.get(base+src)).status(),200);
  await context.close();

  const before=calls.length;
  const phone=await open({...devices['iPhone 15']},()=>{delete window.PushManager;});
  await phone.page.goto(base+'/one-tap/#settings');await phone.card.getByText(/add this site to your Home Screen/).waitFor();
  assert.equal(await phone.card.getByRole('button').count(),0);await phone.context.close();
  const blocked=await open({},()=>{Object.defineProperty(Notification,'permission',{get:()=>'denied'});});
  await blocked.page.goto(base+'/one-tap/#settings');await blocked.card.getByText(/Notifications are blocked/).waitFor();await blocked.context.close();
  assert.equal(calls.length,before);assert.deepEqual(errors,[]);
  console.log('Alerts smoke passed');
} finally { await browser.close();server.close(); }
