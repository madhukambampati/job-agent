import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {unzipSync} from 'fflate';
import {chromium} from 'playwright';
import worker,{ApplyQueue} from '../cloud/worker.mjs';
import {leverForm,leverUrl,workdayPage,workdayUrl} from './laptop-fixtures.mjs';

// The packaged extension and the real Worker together. Employer pages are synthetic.
const base='http://127.0.0.1:4173',code='synthetic-pairing-code';
const id=n=>'11111111-2222-4333-8444-00000000000'+n;
const data=new Map();
const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
  delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),
  getAlarm:async()=>null,setAlarm:async()=>{}};
const env={PAIR_HASH:createHash('sha256').update(code).digest('hex')},queue=new ApplyQueue({storage},env),origins=new Set();
env.QUEUE={idFromName:name=>name,get:()=>queue};
const server=createServer(async(request,response)=>{
  const chunks=[];for await(const chunk of request)chunks.push(chunk);const body=Buffer.concat(chunks);
  if(!request.url.startsWith('/cloud/')){response.writeHead(200,{'content-type':'text/html'});response.end('<title>Site</title>');return;}
  if(request.headers.origin)origins.add(request.headers.origin);
  const answer=await worker.fetch(new Request(base+request.url,{method:request.method,headers:request.headers,...(body.length&&{body})}),env);
  response.writeHead(answer.status,Object.fromEntries(answer.headers));response.end(await answer.text());
});
await new Promise((done,fail)=>server.on('error',fail).listen(4173,'127.0.0.1',done));
const folder=await mkdtemp(join(tmpdir(),'afy-laptop-')),directory=join(folder,'extension');
let context;
const until=async(check,message)=>{for(let i=0;i<100;i++){if(await check())return;await new Promise(done=>setTimeout(done,200));}throw Error('Timed out: '+message+' '+JSON.stringify([...data].filter(([k])=>k.startsWith('job:')).map(([,job])=>job.state)));};
try {
  const zip=unzipSync(await readFile('dist/aspirantsforyou-extension.zip'));
  assert.ok(new TextDecoder().decode(zip['generated/site.js']).includes(base),'Use the locally paired ZIP');
  const manifest=JSON.parse(new TextDecoder().decode(zip['manifest.json']));
  assert.equal(manifest.host_permissions,undefined,'nothing is granted on install');
  assert.deepEqual(manifest.optional_host_permissions,['https://jobs.lever.co/*','https://jobs.eu.lever.co/*','https://*.myworkdayjobs.com/*','http://127.0.0.1/*']);
  assert.match(manifest.content_security_policy.extension_pages,/connect-src http:\/\/127\.0\.0\.1:4173;/);
  // A test cannot press Chrome's permission prompt, so grant the same sites up front.
  manifest.host_permissions=manifest.optional_host_permissions;delete manifest.optional_host_permissions;
  zip['manifest.json']=new TextEncoder().encode(JSON.stringify(manifest));
  for(const [path,bytes] of Object.entries(zip)){const target=join(directory,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes);}
  context=await chromium.launchPersistentContext(join(folder,'profile'),{channel:'chromium',executablePath:process.env.CAREERKIT_CHROMIUM||undefined,ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,'--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  context.setDefaultTimeout(15000);
  const sent=[],strange=[],forms={[id(1)]:leverForm(),[id(2)]:leverForm({extra:true}),[id(3)]:leverForm({captcha:'before'}),[id(4)]:leverForm({captcha:'after'})};
  await context.route(/^https:/,route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.hostname==='newassets.hcaptcha.com') return route.fulfill({contentType:'text/html',body:'check'});
    if(url.hostname==='fixtureco.wd3.myworkdayjobs.com') return route.fulfill({contentType:'text/html',body:workdayPage});
    if(url.hostname!=='jobs.lever.co'){strange.push(request.url());return route.abort();}
    if(url.pathname==='/sent'){sent.push(JSON.parse(request.postData()));return route.fulfill({body:'ok'});}
    if(url.pathname.endsWith('/thanks')) return route.fulfill({contentType:'text/html',body:'<h1>Application submitted!</h1>'});
    const form=forms[url.pathname.split('/')[2]];
    return form ? route.fulfill({contentType:'text/html',body:form}) : route.fulfill({status:404,contentType:'text/html',body:'<h1>Not found</h1>'});
  });
  const service=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const extension=new URL(service.url()).host;
  // The fixture sees the last job state before tab cleanup releases
  // laptop-work. A single alarm fired during cleanup is intentionally ignored
  // by the worker. Synchronize the fixture, without retrying a queued job.
  const fire=()=>service.evaluate(async()=>{
    await navigator.locks.request('laptop-work',{signal:AbortSignal.timeout(10000)},()=>{});
    await chrome.alarms.create('laptop-queue',{when:Date.now()});
  });
  const api=async(method,path,body,key)=>{const text=body===undefined?undefined:JSON.stringify(body);
    const answer=await worker.fetch(new Request(base+path,{method,headers:{origin:base,...(text&&{'content-length':String(text.length)}),...(key&&{authorization:'Bearer '+key})},...(text&&{body:text})}),env);
    return {status:answer.status,...await answer.json()};};
  const {key:phone}=await api('POST','/cloud/pair',{code});
  const resume={name:'alex-example.pdf',type:'application/pdf',bytes:Buffer.from('%PDF-1.4 fixture').toString('base64')};
  const apply=async(url,answers=[])=>{
    // Permission for any employer and full-time hours is a separate fact.
    answers=[...answers,{question:'Are you legally authorized to work in Canada for any employer (on a full-time basis)?',answer:'Yes'}];
    const {status,job}=await api('POST','/cloud/jobs',{url,title:'QA Engineer '+url.split('/').filter(part=>part!=='apply').at(-1).slice(-6),company:'Fixture Co',canada:true,answers,resume,
      person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100',city:'Toronto',province:'Ontario',country:'Canada',location:'Toronto, Ontario, Canada',linkedin:'https://www.linkedin.com/in/alex-example'},
      facts:{workCanada:'Yes',sponsorship:'No',workedBefore:'No',consent:true}},phone);
    assert.equal(status,202);assert.equal(job.laptop,true);
    data.set('job:'+job.id,{...data.get('job:'+job.id),at:Date.now()-11_000});return job.id;
  };
  const state=job=>data.get('job:'+job).state;

  // Off until connected. The alarm does nothing.
  const first=await apply(leverUrl(id(1)));
  await fire();await new Promise(done=>setTimeout(done,800));
  assert.equal(state(first),'queued');assert.equal(data.has('laptop'),false);
  const options=await context.newPage();await options.goto('chrome-extension://'+extension+'/options.html#laptop-queue');
  await options.getByLabel('Device link').fill('https://evil.example/one-tap/#synthetic-pairing-code-2');
  await options.getByRole('button',{name:'Turn on laptop queue'}).click();
  await options.getByText('Paste the link you created on your Apply page.').waitFor();
  const {code:link}=await api('POST','/cloud/link',{},phone);
  await options.getByLabel('Device link').fill(base+'/one-tap/#'+link);
  await options.getByRole('button',{name:'Turn on laptop queue'}).click();
  await options.getByText('On. Keep Chrome running').waitFor();
  if(process.env.ONE_TAP_SHOTS) await options.locator('#laptop-queue').screenshot({path:process.env.ONE_TAP_SHOTS+'/laptop-options.png'});
  assert.ok([...origins].every(origin=>origin==='chrome-extension://'+extension));

  // Lever: filled and submitted in a background tab, then closed.
  await fire();await until(()=>state(first)==='submitted','Lever submit');
  assert.equal(sent.length,1);
  const [form]=sent;
  assert.equal(form.name,'Alex Example','the name parsed from the resume is corrected');
  assert.equal(form.resume,'alex-example.pdf');assert.equal(form.location,'Toronto, Ontario, Canada');assert.match(form.selectedLocation,/Ontario/);
  assert.equal(form['cards[1][field0]'],'Yes');assert.equal(form['cards[1][field1]'],'No');assert.equal(form['consent[marketing]'],'0','optional marketing consent stays off');
  assert.equal(form.org,'','an unknown optional field stays empty');
  assert.doesNotMatch(JSON.stringify([...data]),/alex@example|4165550100/,'the service keeps no personal data');
  await until(()=>!context.pages().some(page=>page.url().includes('lever.co')),'the finished tab closes');
  const again=await api('POST','/cloud/jobs',{url:leverUrl(id(1)),title:'x',company:'x',canada:true,answers:[],resume,person:{givenName:'A',familyName:'B',name:'A B',email:'a@b.co',tel:'1'},facts:{}},phone);
  assert.equal(again.status,409,'never the same job twice');

  // An unanswered required question returns to the owner. Nothing is sent.
  const second=await apply(leverUrl(id(2)));await fire();await until(()=>state(second)==='questions','questions');
  assert.deepEqual(data.get('job:'+second).questions,[{question:'Which timezone are you currently located in?',type:'one',options:['PST','EST']}]);assert.equal(sent.length,1);
  const zone={question:'Which timezone are you currently located in?',answer:'EST'};
  const revealed=await apply(leverUrl(id(2)),[zone]);await fire();await until(()=>state(revealed)==='questions','revealed question');
  assert.deepEqual(data.get('job:'+revealed).questions,[{question:'Which shift do you prefer?',type:'text'}]);assert.equal(sent.length,1);
  const answered=await apply(leverUrl(id(2)),[zone,{question:'Which shift do you prefer?',answer:'Day'}]);
  await fire();await until(()=>state(answered)==='submitted','answered submit');assert.equal(sent[1]['cards[1][field2]'],'EST');assert.equal(sent[1]['cards[1][field3]'],'Day');

  // A visible human check: filled, never pressed, left open for the owner.
  const third=await apply(leverUrl(id(3)));await fire();await until(()=>state(third)==='captcha','check before');
  assert.equal(sent.length,2);
  const checked=context.pages().find(page=>page.url().includes(id(3)));assert.equal(await checked.locator('[name=email]').inputValue(),'alex@example.com');
  await until(async()=>Object.keys((await service.evaluate(()=>chrome.storage.session.get('laptopTabs'))).laptopTabs??{}).length===1,'open tab recorded');
  await checked.evaluate(()=>window.solve());await until(()=>state(third)==='submitted','the owner finished it');assert.equal(sent.length,3);await checked.close();
  // The same when the check appears after Submit.
  const fourth=await apply(leverUrl(id(4)));await fire();await until(()=>state(fourth)==='captcha','check after');assert.equal(sent.length,3);
  const late=context.pages().find(page=>page.url().includes(id(4)));await late.evaluate(()=>window.solve());await until(()=>state(fourth)==='submitted','finished late');await late.close();
  const gone=await apply(leverUrl(id(5)));await fire();await until(()=>state(gone)==='closed','closed job');

  // Workday: opened, filled page by page after sign-in, never submitted.
  const fifth=await apply(workdayUrl);await fire();await until(()=>state(fifth)==='opened','Workday open');
  assert.equal(data.has('data:'+fifth),false);
  const workday=context.pages().find(page=>page.url()===workdayUrl);await workday.locator('#apply').click();
  await new Promise(done=>setTimeout(done,1500));
  assert.deepEqual(await workday.locator('input').evaluateAll(list=>list.map(el=>el.value)),['',''],'sign-in is never touched');
  await workday.locator('#next').click();
  await until(async()=>await workday.locator('input[type=radio][value="0"]').isChecked(),'My Information');
  assert.equal(await workday.getByLabel('First Name').inputValue(),'Alex');assert.equal(await workday.getByLabel('Last Name').inputValue(),'Example');
  assert.equal(await workday.getByLabel('Phone Number').inputValue(),'4165550100');assert.equal(await workday.getByLabel('City').inputValue(),'Ottawa','an existing value stays');
  assert.equal(await workday.locator('#next').textContent(),'Save and Continue','it never moves to the next page');
  await workday.locator('#next').click();await until(()=>workday.evaluate(()=>document.querySelector('input[type=file]')?.files.length===1),'resume');
  await workday.locator('#next').click();await new Promise(done=>setTimeout(done,1500));
  assert.equal(await workday.getByLabel('First Name').inputValue(),'','self-identification stays manual');
  assert.equal(state(fifth),'opened');
  await workday.evaluate(()=>window.go());await until(()=>state(fifth)==='submitted','Workday receipt');

  await options.bringToFront();await options.getByRole('button',{name:'Turn off laptop queue'}).click();await options.getByText('Off.',{exact:true}).waitFor();
  await until(()=>[...data.keys()].filter(key=>key.startsWith('device:')).length===1,'the laptop key is removed from the service');
  assert.deepEqual(await service.evaluate(async()=>[(await chrome.storage.local.get('laptop')).laptop??null,await chrome.alarms.getAll()]),[null,[]]);
  assert.deepEqual(strange,[]);
  console.log('Laptop queue smoke passed');
} finally { await context?.close();server.close();server.closeAllConnections();await rm(folder,{recursive:true,force:true}); }
