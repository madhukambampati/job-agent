// Only the browser test context knows these synthetic listings. All outbound
// requests are intercepted, including the single approved employer navigation.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port='4192', base='http://127.0.0.1:'+port;
const release='d'.repeat(24), stamp=new Date().toISOString();
const first=release+'/canada-1.json', second=release+'/canada-2.json', index=release+'/canada-search.json';
const board={
  id:'board-01',title:'QA Analyst',company:'Board fixture',source:'Jobicy',verified:stamp,posted:stamp,
  applyUrl:'https://jobicy.com/jobs/1-sample',location:'Canada',countries:['canada'],workplace:'remote',
  sponsorship:{status:'unknown'},skills:['SQL'],description:'SQL required.',
};
const employer={
  id:'direct-01',title:'Software Development Engineer in Test',company:'Sample Employer',source:'CleanFeeds',
  applyUrl:'https://jobs.lever.co/sample/10000000-0000-4000-8000-000000000000',
  metadataOnly:true,directEmployer:true,description:'',skills:[],verified:stamp,sourceSnapshot:stamp,
  expiresAt:new Date(Date.now()+48*3600_000).toISOString(),location:'Canada',countries:['canada'],sponsorship:{status:'unknown'},
};
const secondPage=[
  employer,
  {...employer,id:'direct-02',title:'Developer',applyUrl:'https://jobs.ashbyhq.com/sample/20000000-0000-4000-8000-000000000000'},
  {...employer,id:'direct-04',title:'Test Engineer',applyUrl:'https://job-boards.greenhouse.io/sample/jobs/987654321'},
  {...employer,id:'direct-05',title:'Cloud Engineer',source:'JobTech',metadataOnly:false,description:'Cloud platform work.',
    applyUrl:'https://sample.wd3.myworkdayjobs.com/sample/job/Toronto/Cloud-Engineer_R1000'},
  {...employer,id:'direct-03',title:'Closed role',expiresAt:new Date(Date.now()-3600_000).toISOString(),
    applyUrl:'https://jobs.lever.co/sample/30000000-0000-4000-8000-000000000000'},
];
const compact=({description,...item},detailPath)=>({...item,detailPath});
const pages=new Map([
  ['/feed/index.json',{release,refreshed:stamp,failedSources:['Remote OK'],segments:{canada:[first,second],worldwide:[release+'/worldwide-1.json']},
    indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
  ['/feed/'+first,[board]],['/feed/'+second,secondPage],
  ['/feed/'+index,[compact(board,first),...secondPage.map(item=>compact(item,second))]],
]);
const marker='CK_PRIVATE_DIRECT_5817';
const resume='Taylor Rivers\n'+marker+'@example.test\nSkills\nSQL, Playwright, TypeScript\nExperience\n- Built Playwright tests for checkout.';
const description='Required skills include Playwright, SQL and TypeScript. Preferred experience with Kubernetes. Reference '+marker+'.';
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
let browser;
try {
  for (let i=0;;i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i>40 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:700},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  context.setDefaultTimeout(9000);
  const errors=[];
  let allow=false, visits=0;
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket opened');return socket.close();});
  await context.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url()), headers=req.headers();
    if (req.method()!=='GET' || req.postData() || url.search || headers.cookie ||
      (req.url()+JSON.stringify(headers)).toUpperCase().includes(marker)) {
      errors.push('Unexpected method, cookies or private data');return route.abort();
    }
    if (url.origin!==base) {
      if (allow && req.url()===employer.applyUrl && req.isNavigationRequest() && !headers.referer) {
        allow=false; visits++;
        return route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><h1>Controlled employer page</h1>'});
      }
      errors.push('Unapproved outside request');return route.abort();
    }
    if (pages.has(url.pathname)) return route.fulfill({json:pages.get(url.pathname)});
    if (!/^\/(?:jobs\/canada\/|application-tracker\/|assets\/[\w.-]+|favicon\.svg|flight\.svg)$/.test(url.pathname)) {
      errors.push('Unexpected local request');return route.abort();
    }
    return route.continue();
  });
  const page=await context.newPage();
  const button=name=>page.getByRole('button',{name,exact:true});
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker') || '[]'));
  await page.goto(base+'/jobs/canada/');
  const cards=page.locator('.job');
  await cards.getByText(board.title,{exact:true}).waitFor();
  await cards.getByRole('button',{name:'Prepare application'}).click();
  await button('Show direct jobs instead').click();
  await cards.getByText(employer.title,{exact:true}).waitFor();
  assert.equal(await button('Direct to employer').getAttribute('aria-pressed'),'true');
  await button('Direct to employer').click();
  await cards.getByText(board.title,{exact:true}).waitFor();
  await button('Direct to employer').click();
  await cards.getByText(employer.title,{exact:true}).waitFor();
  await page.goto(base+'/jobs/canada/#direct');
  await page.reload();
  await button('Direct to employer').waitFor();
  assert.equal(await button('Direct to employer').getAttribute('aria-pressed'),'true');
  await cards.getByText(employer.title,{exact:true}).waitFor();
  assert.equal(await page.locator('.feed-stale').count(),0);
  assert.deepEqual(await cards.locator('.job-title').allTextContents(),[employer.title,'Developer','Test Engineer','Cloud Engineer']);
  await button('More filters').click();
  const destination=page.getByRole('combobox',{name:'Application site'});
  assert.equal(await destination.inputValue(),'direct');
  for (const [portal,item] of [['Ashby',secondPage[1]],['Greenhouse',secondPage[2]],['Workday',secondPage[3]],['Lever',employer]]) {
    await destination.selectOption({label:portal});
    assert.deepEqual(await cards.locator('.job-title').allTextContents(),[item.title]);
    const direct=cards.getByRole('link',{name:'Direct · '+portal,exact:true});
    assert.equal(await direct.getAttribute('href'),item.applyUrl);
    assert.equal(await direct.getAttribute('rel'),'noopener noreferrer');
  }
  await button('Show jobs').click();
  assert.equal(await cards.count(),1);
  assert.match(await cards.innerText(),/Date unconfirmed/);
  assert.doesNotMatch(await cards.locator('.job-meta').innerText(),/Remote|Hybrid|Onsite/);
  const credit=page.locator('.results > .job-credits');
  assert.match(await credit.innerText(),/CleanFeeds/);
  assert.equal(await credit.getByText('CC BY 4.0').getAttribute('href'),'https://creativecommons.org/licenses/by/4.0/');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await cards.getByRole('button',{name:'Prepare application'}).click();

  const dialog=page.getByRole('dialog');
  const jd=dialog.locator('#employer-description');
  await jd.waitFor();
  assert.equal(await jd.inputValue(),'');
  const descriptionLink=dialog.getByRole('link',{name:'Open job on Lever'});
  assert.equal(await descriptionLink.getAttribute('href'),employer.applyUrl);
  assert.equal(await descriptionLink.getAttribute('rel'),'noopener noreferrer');
  await dialog.locator('input[type=file]').setInputFiles({name:'resume.txt',mimeType:'text/plain',buffer:Buffer.from(resume)});
  await page.waitForFunction(text=>[...document.querySelectorAll('dialog textarea')].some(el=>el.value===text),resume);
  const generate=button('Prepare both documents');
  assert.equal(await dialog.locator('.match-panel').count(),0);
  assert.ok(await generate.isDisabled());
  await jd.fill('   ');
  assert.ok(await generate.isDisabled());
  await jd.fill(description);
  await generate.click();
  const score=await dialog.locator('.proof-header strong').innerText();
  assert.match(score,/^\d+%$/);
  assert.match(await dialog.locator('.match-terms').innerText(),/Kubernetes/);
  const draft=await dialog.getByLabel('Tailored resume').inputValue();
  const letter=await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue();
  assert.match(draft,/Playwright/);
  assert.match(letter,/Sample Employer/);
  assert.doesNotMatch(draft,/Kubernetes/);

  const apply=button('Apply on Lever');
  const approval=dialog.getByRole('checkbox',{name:/reviewed both documents/});
  assert.ok(await apply.isDisabled());
  assert.ok(!await approval.isChecked());
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:670});
    await dialog.evaluate(el=>el.scrollTop=0);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
    assert.ok(await apply.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return box.height>=44 && box.bottom<=innerHeight && el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    }),'Apply visible on '+width+'px screen');
  }
  await button('Review first').click();
  await approval.check();
  assert.ok(await apply.isEnabled());
  assert.deepEqual(await records(),[]);
  assert.equal(visits,0);
  allow=true;
  const [form]=await Promise.all([context.waitForEvent('page'),apply.click()]);
  await form.getByRole('heading',{name:'Controlled employer page'}).waitFor();
  assert.equal(form.url(),employer.applyUrl);
  assert.equal(await form.evaluate(()=>document.referrer),'');
  await form.close();
  assert.equal(visits,1);
  const saved=await records();
  assert.equal(saved.length,1);
  const [item]=saved;
  assert.equal(item.status,'Ready for review');
  assert.equal(item.date,'');
  assert.equal(item.url,employer.applyUrl);
  assert.equal(item.score+'%',score);
  assert.equal(item.pack.sourceUrl,employer.applyUrl);
  assert.equal(item.pack.resumeText,draft.trim());
  assert.equal(item.pack.letterText,letter.trim());
  assert.equal(item.pack.confirmation,undefined);
  await dialog.getByRole('link',{name:/In Tracker/}).click();
  await page.locator('.tracker-table tbody tr').filter({hasText:employer.title}).getByText('Ready for review',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Direct employer passed · regional filter, Lever, local description and resume, approval, mobile Apply, original destination, unsubmitted Tracker copy and privacy.');
} finally { await browser?.close(); preview.kill(); }
