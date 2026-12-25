// One click may read up to ten public Greenhouse descriptions. Every request
// is intercepted. The synthetic resume must never leave the page.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const port='4296',base='http://127.0.0.1:'+port,release='d'.repeat(24);
const now=Date.now(),stamp=new Date(now-60_000).toISOString();
const detailPath=release+'/worldwide-1.json',index=release+'/worldwide-search.json';
const marker='CK_BATCH_PRIVATE_1225';
const resume=marker+'\nQA Engineer\nSkills\nPython, Playwright, SQL, Docker, Selenium\nExperience\n- Built Playwright checks using Python, SQL, Docker and Selenium.';
const strong='Required: Python\nRequired: Playwright\nRequired: SQL\nRequired: Docker\nRequired: Selenium';
const direct=(i,title='QA Engineer',portal='greenhouse')=>({
  title,company:'Fixture '+i,id:'role-'+i,location:'Toronto, Canada',sponsorship:{status:'unknown'},
  source:'StoreSignal fresh jobs sample',sourceId:portal+':fixture'+i+':'+i,metadataOnly:true,directEmployer:true,
  applyUrl:'https://job-boards.greenhouse.io/fixture'+i+'/jobs/'+i,
  verified:stamp,sourceSnapshot:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(),description:'',
});
const board=(i,description)=>({title:'SDET',company:'Board '+i,id:'board-'+i,location:'Toronto, Canada',sponsorship:{status:'unknown'},
  source:'Jobicy',sourceId:String(i),applyUrl:'https://jobicy.com/jobs/'+i+'-fixture',availability:'active',posted:stamp,verified:stamp,description});
const rows=[direct(1,'Warehouse Manager'),direct(2),direct(3),direct(4),board(71,strong),board(72,'Required: Python\nRequired: SQL')];
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
let browser;
try {
  for (let i=0;;i++) {
    if(i>60 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    try { if ((await fetch(base)).ok) break; } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[],reads=[];
  let active=0,limited=false;
  const text={1:'Required: Forklift operation in a warehouse',2:strong,3:'Required: Python for a small team in Toronto',4:strong};
  context.on('weberror',()=>errors.push('Page error'));
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
    if(req.method()!=='GET' || req.postData() || headers.cookie || (req.url()+JSON.stringify(headers)).includes(marker)){
      errors.push('Disallowed request');return route.abort();
    }
    if(url.origin===base) {
      if(url.pathname==='/feed/index.json') return route.fulfill({json:{release,refreshed:stamp,segments:{worldwide:[detailPath]},indexes:{worldwide:index}}});
      if(url.pathname==='/feed/'+index) return route.fulfill({json:rows.map(({description,...job})=>({...job,detailPath}))});
      if(url.pathname==='/feed/'+detailPath) return route.fulfill({json:rows});
      return route.continue();
    }
    const id=url.href.match(/^https:\/\/boards-api\.greenhouse\.io\/v1\/boards\/fixture(\d)\/jobs\/\1$/)?.[1];
    if(!id || headers.referer) {errors.push('Unexpected external request');return route.abort();}
    if(++active>1) errors.push('Parallel lookups');
    reads.push(Number(id));
    await new Promise(resolve=>setTimeout(resolve,50));
    active--;
    const cors={'Access-Control-Allow-Origin':'*'};
    if(limited) return route.fulfill({status:429,headers:cors,body:''});
    const row=rows[id-1];
    return route.fulfill({headers:cors,json:{id:Number(id),title:row.title,company_name:row.company,absolute_url:row.applyUrl,
      content:text[id].split('\n').map(line=>'<p>'+line+'</p>').join('')}});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(base+'/autopilot/');
  const button=name=>page.getByRole('button',{name,exact:true});
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:autopilot')));
  await page.getByLabel('Resume for review queue').fill(resume);
  await page.getByLabel('Minimum match (%)').fill('70');
  await button('Start review queue').click();
  const check=button('Check 4 Greenhouse descriptions');
  await check.waitFor();
  assert.deepEqual(reads,[]);
  assert.equal(await page.locator('.pending-descriptions h3').last().innerText(),'Warehouse Manager');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Only a real click can start network reads.
  await check.evaluate(node=>node.click());
  await page.waitForTimeout(200);
  assert.deepEqual(reads,[]);

  await check.click();
  await button('Cancel check').click();
  await page.getByText(/Check cancelled/).waitFor();
  assert.ok(reads.length<=1);
  await page.waitForTimeout(2300);
  const first=reads.length;
  assert.ok(first<=1,'A cancelled check cannot continue');

  await page.getByRole('button',{name:/^Check \d Greenhouse descriptions$/}).click();
  await page.getByText(/2 added to Hand-picked jobs/).waitFor({timeout:20000});
  assert.equal(reads.at(-1),1,'The least related title is read last');
  const picks=(await state()).picks;
  assert.deepEqual(picks.map(pick=>pick.id).sort(),['role-2','role-4']);
  assert.ok(picks.every(pick=>pick.capture));
  assert.equal(await page.locator('.pending-descriptions article').count(),2);
  assert.equal(await page.getByRole('button',{name:/^Check \d/}).count(),0);
  assert.ok(await page.evaluate(value=>!JSON.stringify([localStorage,sessionStorage]).includes(value),marker));
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:tracker')),null);
  // The kept text prepares a scored draft without another request.
  const total=reads.length;
  await button('Prepare').first().click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Tailored resume').waitFor();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),'100%');
  assert.equal(await dialog.getByRole('checkbox',{name:/reviewed both documents/}).isChecked(),false);
  await button('Close application').click();
  assert.equal(reads.length,total);
  // Scored board listings are drafted here but never join the queue.
  const boards=page.locator('.board-matches');
  assert.equal(await boards.locator('article').count(),1);
  assert.match(await boards.innerText(),/Job board matches \(1\)[\s\S]*Board 71[\s\S]*100% match[\s\S]*1 more scored between 60% and 69%/);
  assert.equal(await boards.getByRole('link',{name:'View on Jobicy'}).getAttribute('href'),'https://jobicy.com/jobs/71-fixture');
  await boards.getByRole('button',{name:'Prepare documents'}).click();
  await dialog.waitFor();
  assert.match(await dialog.innerText(),/Board 71/);
  await button('Close application').click();
  assert.equal(await boards.locator('article').count(),1);
  assert.ok(!(await state()).waiting.concat((await state()).picks.map(pick=>pick.id)).some(id=>id.startsWith('board')));
  assert.equal(reads.length,total);
  // A rate limit stops the list after one request.
  await button('Refresh queue').click();
  limited=true;
  // Respect the short pause after the previous lookup.
  await page.waitForTimeout(2100);
  await button('Check 2 Greenhouse descriptions').click();
  await page.getByText(/limiting requests/).waitFor();
  await page.waitForTimeout(2300);
  assert.equal(reads.length,total+1);
  assert.deepEqual(errors,[]);
  console.log('Batch lookup passed · click only, sequential, cancel, local score, minimum match, kept text, rate limit and privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
