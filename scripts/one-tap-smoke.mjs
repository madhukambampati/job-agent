import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,devices} from 'playwright';
import worker,{ApplyQueue} from '../cloud/worker.mjs';
import {ashby,greenhouse} from './cloud-fixtures.mjs';

// The real Worker, page and form scripts together. Employer pages are synthetic.
const base='http://127.0.0.1:4274', code='synthetic-pairing-code', shots=process.env.ONE_TAP_SHOTS;
const preview=spawn('python3',['scripts/local-preview.py','--port','4274'],{stdio:'ignore'});
const stamp=new Date().toISOString(),release='b'.repeat(24);
const listing=(id,title,company,applyUrl,source='CleanFeeds')=>({id,title,company,source,applyUrl,metadataOnly:true,directEmployer:true,description:'',skills:[],
  verified:stamp,sourceSnapshot:stamp,posted:stamp,expiresAt:new Date(Date.now()+40*3600_000).toISOString(),location:'Toronto, Canada',countries:['canada'],sponsorship:{status:'unknown'}});
const jobs=[listing('one','QA Engineer','Fixture Green',greenhouse.url),listing('two','QA Automation Engineer','Fixture Ashby',ashby.url)];
const feed={release,refreshed:stamp,segments:{},indexes:{},workplaces:{}},files=new Map([['/feed/index.json',feed]]);
for(const country of ['worldwide','canada']){
  const path=release+'/'+country+'-1.json',index=release+'/'+country+'-search.json';
  feed.segments[country]=[path];feed.indexes[country]=index;feed.workplaces[country]=['onsite'];
  files.set('/feed/'+path,jobs);files.set('/feed/'+index,jobs.map(({description,...row})=>({...row,hasDescription:false,detailPath:path})));
}

const data=new Map();let alarmAt=null;
const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
  delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),
  getAlarm:async()=>alarmAt,setAlarm:async at=>{alarmAt=at;}};
let browser;
try {
  for(let i=0;!(await fetch(base+'/').catch(()=>null));i++){if(i>40||preview.exitCode!==null)throw Error('No preview');await new Promise(done=>setTimeout(done,100));}
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-sandbox']});
  const forms=new Map(),submits=[];
  const env={PAIR_HASH:createHash('sha256').update(code).digest('hex'),BROWSER:{
    async script(source,{sessionId}={}) {
      if(!sessionId){sessionId=crypto.randomUUID();const cloud=await browser.newContext(),page=await cloud.newPage();
        await cloud.route('**/*',route=>{const url=route.request().url();return route.fulfill({contentType:'text/html',body:url.includes('/fixtureco/jobs/400000')?greenhouse.html():url.startsWith(ashby.url)?ashby.html():''});});
        forms.set(sessionId,{cloud,page});}
      const {page}=forms.get(sessionId),result=await (0,eval)('('+source+')')({page});
      if(result.state==='submitted')submits.push(await page.evaluate(()=>window.sent));
      return Response.json({success:true,result},{headers:{'cf-browser-session-id':sessionId,'cf-browser-target-id':'t'}});
    },async closeSession(id){await forms.get(id).cloud.close();forms.delete(id);}}};
  const queue=new ApplyQueue({storage},env);env.QUEUE={idFromName:name=>name,get:()=>queue};
  const alarm=async()=>{alarmAt=null;await queue.alarm();assert.equal(forms.size,0,'every cloud browser is closed');};

  const context=await browser.newContext({...devices['Pixel 7'],reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],cloudCalls=[];context.setDefaultTimeout(9000);context.on('weberror',e=>errors.push(e.error().message));
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==base){errors.push('Unexpected host '+url.origin);return route.abort();}
    if(url.pathname.startsWith('/cloud/')){
      cloudCalls.push(request.method()+' '+url.pathname);const body=request.postData();
      const headers={...await request.allHeaders()};for(const key of Object.keys(headers))if(key.startsWith(':'))delete headers[key];
      const response=await worker.fetch(new Request(request.url(),{method:request.method(),headers:{...headers,...(request.method()==='GET'?{}:{origin:base,'content-length':String(body?.length??0)})},...(body&&{body})}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    if(files.has(url.pathname))return route.fulfill({json:files.get(url.pathname)});
    return route.continue();
  });
  const page=await context.newPage(),shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+name+'.png',fullPage:false});};
  await page.goto(base+'/jobs/canada/');
  await page.getByRole('button',{name:'QA Engineer',exact:true}).waitFor();
  assert.equal(await page.getByText('1-tap Apply').count(),0,'visitors never see the private tool');
  assert.deepEqual(cloudCalls,[],'visitors never contact the private service');

  await page.goto(base+'/one-tap/#'+code);
  await page.getByRole('button',{name:'Connect'}).click();
  await page.getByRole('heading',{name:'One-time setup'}).waitFor();
  assert.equal(new URL(page.url()).hash,'');
  await page.locator('input[type=file]').setInputFiles({name:'alex-example.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 fixture')});
  for(const [label,value] of [['First name','Alex'],['Last name','Example'],['Email','alex@example.com'],['Phone','4165550100'],['City','Toronto'],['Province','Ontario'],['Country','Canada']])
    await page.getByLabel(label,{exact:true}).fill(value);
  for(const name of [/authorized to work in Canada/,/do not need visa sponsorship/,/Accept required privacy/,/press Submit for me/]) await page.getByRole('checkbox',{name}).check();
  await shot('setup');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByText('1-tap Apply is on.').waitFor();

  await page.goto(base+'/jobs/canada/');
  const card=title=>page.locator('article.job').filter({has:page.getByRole('button',{name:title,exact:true})});
  await card('QA Engineer').getByRole('button',{name:'1-tap Apply'}).waitFor();await card('QA Engineer').scrollIntoViewIfNeeded();await shot('jobs');
  await card('QA Engineer').getByRole('button',{name:'1-tap Apply'}).click();
  await card('QA Engineer').getByText('Applying…').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  await card('QA Automation Engineer').getByRole('button',{name:'1-tap Apply'}).click();
  await card('QA Automation Engineer').getByRole('button',{name:'Undo'}).click();
  await card('QA Automation Engineer').getByRole('button',{name:'1-tap Apply'}).click();
  await card('QA Automation Engineer').getByText('Applying…').waitFor();
  assert.ok(alarmAt>Date.now()+5000,'there is time to undo');
  // The website is closed while the service works.
  await page.goto('about:blank');await alarm();await alarm();
  assert.equal(submits.length,1);assert.equal(submits[0].file,'alex-example.pdf');
  assert.doesNotMatch(JSON.stringify([...data]),/alex@example|4165550100/,'personal data is gone from the service');

  await page.goto(base+'/one-tap/');
  await page.locator('article[data-state=submitted]').waitFor();
  const waiting=page.locator('article[data-state=questions]');
  await waiting.getByLabel(/impediments to travelling/).selectOption('No');await shot('needs-you');
  await waiting.getByRole('button',{name:'Save and apply'}).click();
  await page.locator('article[data-state=queued]').waitFor();
  await alarm();await page.reload();
  await page.getByRole('heading',{name:'Submitted (2)'}).waitFor();await shot('done');
  assert.equal(submits.length,2);assert.equal(submits[1].travel,'No');assert.equal(submits[1].location,'Toronto, Ontario, Canada');
  const tracker=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.deepEqual(tracker.map(row=>[row.company,row.status,row.method]).sort(),[['Fixture Ashby','Applied','One-tap Apply'],['Fixture Green','Applied','One-tap Apply']]);
  await page.goto(base+'/application-tracker/');await page.getByText('Fixture Green').first().waitFor();
  await page.goto(base+'/one-tap/');
  await page.getByLabel(/Paste its Greenhouse/).fill('https://example.com/job');
  await page.getByRole('button',{name:'1-tap Apply'}).click();await page.getByText('Other sites are not supported.').waitFor();
  await page.getByLabel(/Paste its Greenhouse/).fill(greenhouse.url.replace('4000001','4000002'));
  await page.getByLabel('This job is in Canada').check();await page.getByRole('button',{name:'1-tap Apply'}).click();
  await page.locator('article[data-state=queued]').waitFor();await alarm();await page.reload();
  await page.getByRole('heading',{name:'Submitted (3)'}).waitFor();
  await page.getByText('QA Tester at Fixture').waitFor();assert.equal(submits.length,3);
  assert.deepEqual(errors,[]);
  console.log('One-tap smoke passed');
} finally { await browser?.close();preview.kill(); }
