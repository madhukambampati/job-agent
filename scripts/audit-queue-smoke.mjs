// Controlled queue regression. Only local static requests and a single
// opted-in, intercepted Greenhouse description are allowed. No employer
// navigation, user data, uploads or actual applications.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {scoreResume} from '../web/lib/scoring.mjs';

const port='4294',base='http://127.0.0.1:'+port,release='c'.repeat(24);
const now=Date.now(),stamp=new Date(now-60_000).toISOString();
const detailPath=release+'/worldwide-1.json',index=release+'/worldwide-search.json';
const marker='CK_QUEUE_PRIVATE_1206';
const resume=marker+'\nQA Engineer\nSkills\nPython and Playwright\nExperience\n- Built Playwright checks using Python.';
const description='Required Python and Playwright to test the workflow. PUBLIC_JOB_TEXT_1206. You will join a small group that ships a planning product for local shops. The group meets each morning, agrees on the work for the day, and shares what it learned at the end of the week.';
const direct=i=>({
  title:'QA Automation Engineer',company:'Fixture '+i,id:'role-'+i,location:'Toronto, Canada',sponsorship:{status:'unknown'},
  source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:fixture'+i+':'+i,metadataOnly:true,directEmployer:true,
  applyUrl:'https://job-boards.greenhouse.io/fixture'+i+'/jobs/'+i,
  verified:stamp,sourceSnapshot:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(),description:'',
});
const rows=[...Array.from({length:7},(_,i)=>direct(i+1)),
  {...direct(8),title:'DevOps Engineer'},
  {...direct(9),title:'Factory System Test Lead'},
  {...direct(10),id:'board',source:'Remote OK',applyUrl:'https://remoteok.com/remote-jobs/qa-10'},
  {...direct(1),id:'repost'},
];
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
let browser;
try {
  for (let i=0;;i++) {
    if(i>60 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    try { if ((await fetch(base)).ok) break; } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[];
  let allowRead=false,reads=0,feedReads=0;
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
    if(req.method()!=='GET' || req.postData() || url.search || headers.cookie || headers.authorization ||
        (req.url()+JSON.stringify(headers)).includes(marker)){
      errors.push('Disallowed request');return route.abort();
    }
    if(url.origin===base) {
      if(url.pathname==='/feed/index.json'){
        feedReads++;
        return route.fulfill({json:{release,refreshed:stamp,segments:{worldwide:[detailPath]},indexes:{worldwide:index}}});
      }
      if(url.pathname==='/feed/'+index) return route.fulfill({json:rows.map(({description,...job})=>({...job,detailPath}))});
      if(url.pathname==='/feed/'+detailPath) return route.fulfill({json:rows});
      return route.continue();
    }
    if(!allowRead || headers.referer || req.url()!=='https://boards-api.greenhouse.io/v1/boards/fixture1/jobs/1'){
      errors.push('Unexpected external request');return route.abort();
    }
    allowRead=false;
    reads++;
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{
      id:1,title:rows[0].title,company_name:rows[0].company,absolute_url:rows[0].applyUrl,content:'<p>'+description+'</p>',
    }});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(now);
  await page.goto(base+'/autopilot/');
  const button=name=>page.getByRole('button',{name,exact:true});
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:autopilot')));
  const waitCheck=stamp=>page.waitForFunction(value=>JSON.parse(localStorage.getItem('careerkit:autopilot'))?.checkedAt===value,stamp);
  const toggleHidden=hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{value,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  const pending=page.locator('.pending-descriptions');
  const dialog=page.getByRole('dialog');
  const quick=button('Load & review from Greenhouse');
  await page.getByLabel('Job role',{exact:true}).selectOption('qa');
  await page.getByLabel('Resume for review queue').fill(resume);
  await page.getByLabel(/Check hourly/).check();
  await page.getByLabel('Check from').fill('00:00');
  await page.getByLabel('Until',{exact:true}).fill('00:00');
  assert.equal(await page.getByLabel(/in the background/).isChecked(),false);
  await button('Start review queue').click();
  await pending.waitFor();
  assert.match(await page.locator('.auto-count').innerText(),/0 eligible.*7 awaiting descriptions/);
  assert.match(await page.locator('.auto-count').innerText(),/11 listings scanned.*1 without a direct ATS link.*10 need a description/);
  assert.equal(await pending.locator('article').count(),5);
  assert.equal(await button('Review').count(),0);
  assert.equal((await state()).waiting.length,0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // A second route observes the running queue. Neither the observer nor
  // switching to One job is allowed to duplicate a scan or drop the lease.
  const activeRevision=(await state()).revision;
  await button('One job').click();
  await button('Pause queue').waitFor();
  await button('Review queue').click();
  await pending.waitFor();
  assert.equal((await state()).revision,activeRevision);
  const observer=await context.newPage();
  observer.setDefaultTimeout(12000);
  await observer.clock.setFixedTime(now);
  await observer.goto(base+'/apply/');
  await observer.getByText('Active in another tab',{exact:true}).waitFor();
  assert.equal(await observer.getByLabel('Resume for review queue').inputValue(),'');
  assert.equal((await state()).revision,activeRevision);
  await button('Pause').click();
  await observer.getByText('Paused',{exact:true}).first().waitFor();
  await observer.close();
  await button('Continue queue').click();
  await pending.waitFor();
  await button('Next jobs').click();
  assert.equal(await pending.locator('article').count(),2);
  await button('Previous jobs').click();
  await button('Pause').click();
  assert.equal(await quick.count(),0);
  assert.ok(await button('Prepare application').first().isDisabled());
  await button('Continue queue').click();
  await quick.first().waitFor();
  await quick.first().evaluate(button=>button.click());
  assert.equal(reads,0);
  assert.equal((await state()).picks.length,0);
  allowRead=true;
  await quick.first().click();
  await dialog.locator('.proof-header strong').waitFor();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),scoreResume(resume,description,rows[0].title).score+'%');
  assert.ok((await dialog.getByLabel('Tailored resume').inputValue()).includes(marker));
  assert.ok((await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue()).includes('Fixture 1'));
  assert.equal(await dialog.getByRole('checkbox',{name:/reviewed both documents/}).isChecked(),false);
  assert.equal(reads,1);
  assert.equal((await state()).picks.length,1);
  assert.equal((await state()).picks[0].id,rows[0].id);
  assert.ok((await state()).activeUntil>now);
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:tracker')),null);
  assert.ok(await page.evaluate(text=>!JSON.stringify(localStorage).includes(text)&&JSON.stringify(sessionStorage).includes(text),description));
  assert.ok(await page.evaluate(text=>!JSON.stringify([localStorage,sessionStorage]).includes(text),marker));
  await button('Close application').click();
  await button('Prepare').click();
  await dialog.locator('.proof-header strong').waitFor();
  assert.equal(reads,1);
  await button('Close application').click();
  // A changed tenant/URL behind the old row ID must not receive this review.
  const before=rows[1];
  rows[1]={...before,sourceId:'greenhouse:fixture2:99',applyUrl:'https://job-boards.greenhouse.io/fixture2/jobs/99'};
  await button('Prepare application').first().click();
  await page.getByRole('alert').filter({hasText:/listing changed/}).waitFor();
  assert.equal(await dialog.count(),0);
  rows[1]=before;
  await button('Refresh queue').click();
  await quick.first().waitFor();
  await page.locator('.auto-count').filter({hasText:/6 awaiting descriptions/}).waitFor();
  await button('Hide this job').first().click();
  assert.deepEqual((await state()).removed,['role-2']);
  // No hidden checks by default. Re-enable through the explicit extra opt-in.
  // A renewed queue revalidates and rebuilds a manual draft locally.
  await button('Prepare').click();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),scoreResume(resume,description,rows[0].title).score+'%');
  await button('Close application').click();
  await button('Remove').click();
  assert.equal((await state()).picks.length,0);
  assert.ok(await page.evaluate(text=>!JSON.stringify(sessionStorage).includes(text),description));
  // Adding an approved text from the sheet updates the same active queue.
  await button('Prepare application').first().click();
  await dialog.locator('#employer-description').fill(description);
  await button('Prepare both documents').click();
  await dialog.getByText('Use this description in Autopilot').click();
  await button('Add reviewed description to queue').click();
  await dialog.getByText(/Added to Autopilot/).waitFor();
  assert.equal((await state()).picks[0].id,rows[2].id);
  assert.ok((await state()).activeUntil>now);
  await button('Close application').click();
  const calls=feedReads;
  await page.clock.setFixedTime(now+3600_000);
  await toggleHidden(true);
  await page.waitForTimeout(100);
  assert.equal(feedReads,calls);
  await toggleHidden(false);
  await waitCheck(now+3600_000);
  await button('Edit preferences').click();
  await page.getByLabel(/in the background/).check();
  await button('Continue queue').click();
  await quick.first().waitFor();
  const previous=feedReads;
  await page.clock.setFixedTime(now+7200_000);
  await toggleHidden(true);
  await waitCheck(now+7200_000);
  assert.equal(feedReads,previous+1);
  await toggleHidden(false);
  await button('Edit preferences').click();
  await page.getByLabel('Run mode').selectOption('dry');
  await button('Continue queue').click();
  await pending.waitFor();
  assert.equal(await quick.count(),0);
  await button('Prepare application').first().click();
  await dialog.locator('#employer-description').waitFor();
  assert.equal(await dialog.getByRole('button',{name:/Load from Greenhouse/}).count(),0);
  await button('Close application').click();
  await button('Stop').click();
  assert.equal(await state(),null);
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('careerkit:picked-description:'))),false);
  assert.equal(reads,1);
  assert.deepEqual(errors,[]);
  console.log('Audit queue passed · filtered links, pagination, consent, single read, review, capture, dedupe, binding, pause, hourly opt-in, dry run and privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
