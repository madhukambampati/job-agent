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
  id:'direct-01',title:'Software Development Engineer in Test',company:'Veeva',source:'CleanFeeds',sourceId:'lever:veeva:10000000-0000-4000-8000-000000000000',
  applyUrl:'https://jobs.lever.co/veeva/10000000-0000-4000-8000-000000000000',
  metadataOnly:true,directEmployer:true,description:'',skills:[],verified:stamp,sourceSnapshot:stamp,
  expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(),location:'Canada',countries:['canada'],sponsorship:{status:'unknown'},
};
const secondPage=[
  employer,
  {...employer,id:'direct-02',title:'Developer',company:'Ramp',sourceId:'ashby:ramp:20000000-0000-4000-8000-000000000000',applyUrl:'https://jobs.ashbyhq.com/ramp/20000000-0000-4000-8000-000000000000'},
  {...employer,id:'direct-04',title:'Test Engineer',company:'Reddit',sourceId:'greenhouse:reddit:987654321',applyUrl:'https://job-boards.greenhouse.io/reddit/jobs/987654321'},
  {...employer,id:'direct-05',title:'Cloud Engineer',source:'JobTech',sourceId:'91000000',company:'Hitachi Energy Sweden AB',metadataOnly:false,
    location:'Sweden',posted:stamp,descriptionTruncated:true,expiresAt:new Date(Date.parse(stamp)+3600000).toISOString(),
    description:'How you’ll make an impact\nDevelop Playwright tests and document defects in the test environment.\nYour background\nExperience in software testing and automation.',
    applyUrl:'https://hitachi.wd1.myworkdayjobs.com/hitachi/job/Sweden/Fixture-Tester_R0000000'},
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
      if (allow && req.url()===employer.applyUrl+'/apply' && req.isNavigationRequest() && !headers.referer) {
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
  const start=page.getByRole('region',{name:'Resume for job applications'});
  const file={name:'resume.txt',mimeType:'text/plain',buffer:Buffer.from(resume)};
  const privateDraft=async()=>assert.ok(await page.evaluate(text=>
    !JSON.stringify([localStorage,sessionStorage]).includes(text) &&
    !localStorage.getItem('careerkit:resumes') && !localStorage.getItem('careerkit:defaultResumeId')
  ,marker),'No saved copy before explicit consent');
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
  // Each of these jobs is undated. Prefer the only one with a description.
  assert.deepEqual(await cards.locator('.job-title').allTextContents(),['Cloud Engineer',employer.title,'Developer','Test Engineer']);
  assert.equal(await cards.getByText('Job description needed',{exact:true}).count(),2);
  assert.equal(await cards.getByText('Load description when preparing',{exact:true}).count(),1);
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
  await start.getByLabel('Upload resume').setInputFiles({...file,buffer:Buffer.alloc(0)});
  await start.getByRole('alert').waitFor();
  await start.getByLabel('Upload resume').setInputFiles(file);
  await button('Save as default').waitFor();
  assert.equal(await start.getByRole('alert').count(),0);
  assert.match(await start.innerText(),/This tab only/);
  await privateDraft();
  await cards.getByRole('button',{name:'Prepare application'}).click();

  const dialog=page.getByRole('dialog');
  const jd=dialog.locator('#employer-description');
  await jd.waitFor();
  assert.equal(await jd.inputValue(),'');
  const descriptionLink=dialog.getByRole('link',{name:'Open job on Lever'});
  assert.equal(await descriptionLink.getAttribute('href'),employer.applyUrl);
  assert.equal(await descriptionLink.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await dialog.getByLabel('Standard resume').inputValue(),resume);
  const generate=button('Prepare both documents');
  assert.equal(await dialog.locator('.match-panel').count(),0);
  assert.ok(await generate.isDisabled());
  await jd.fill('   ');
  assert.ok(await generate.isDisabled());
  await jd.fill('');
  // Exercise the clipboard paste event without handing a private fixture to
  // the OS clipboard. The match and documents should appear with no extra tap.
  await jd.evaluate((el,text)=>{
    const clipboardData=new DataTransfer();
    clipboardData.setData('text/plain',text);
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
  },description);
  const score=await dialog.locator('.proof-header strong').innerText();
  assert.match(score,/^\d+%$/);
  assert.match(await dialog.locator('.match-terms').innerText(),/Kubernetes/);
  const draft=await dialog.getByLabel('Tailored resume').inputValue();
  const letter=await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue();
  assert.match(draft,/Playwright/);
  assert.match(letter,/Veeva/);
  assert.doesNotMatch(draft,/Kubernetes/);
  const answers=dialog.locator('.answer-review');
  await answers.getByText('Review answers · Private').click();
  assert.match(await answers.innerText(),/From your resume/);
  assert.match(await answers.innerText(),/Taylor Rivers/);
  assert.ok((await answers.innerText()).includes(marker+'@example.test'));
  assert.equal(await button('Include reviewed answers').getAttribute('aria-pressed'),'false');
  await privateDraft();
  await button('Include reviewed answers').click();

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
  assert.equal(form.url(),employer.applyUrl+'/apply');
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
  assert.deepEqual(item.pack.profile,{name:'Taylor Rivers',email:marker+'@example.test'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:profile')),null);
  await dialog.getByRole('link',{name:/In Tracker/}).click();
  await page.locator('.tracker-table tbody tr').filter({hasText:employer.title}).getByText('Ready for review',{exact:true}).waitFor();
  await page.goto(base+'/jobs/canada/#direct');
  await button('Paste resume').click();
  await start.getByLabel('Paste resume text').fill(resume);
  await button('Use this resume').click();
  await button('Save as default').click();
  await start.getByLabel('Resume name').fill('Test automation');
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:resumes')),null);
  await button('Save and set default').click();
  await start.getByText('Default in this browser').waitFor();
  await page.reload();
  await start.getByText('Test automation').waitFor();
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:resumes'))[0].id===
    JSON.parse(localStorage.getItem('careerkit:defaultResumeId'))));
  await cards.filter({hasText:'Developer'}).getByRole('button',{name:'Prepare application'}).click();
  assert.equal(await dialog.getByLabel('Standard resume').inputValue(),resume);
  await button('Forget session resume').click();
  await dialog.locator('input[type=file]').setInputFiles(file);
  await page.waitForFunction(text=>[...document.querySelectorAll('dialog textarea')].some(el=>el.value===text),resume);
  await jd.fill(description);
  await generate.click();
  await dialog.locator('.proof-header strong').waitFor();
  // A job expiring between preparation and approval cannot open a posting
  // or save a second pack, even when the browser tab has remained open.
  await page.clock.setFixedTime(new Date(Date.parse(employer.expiresAt)+1000));
  await approval.check();
  await dialog.getByText('This job has expired.').waitFor();
  assert.ok(await button('Apply on Ashby').isDisabled());
  assert.equal(visits,1);
  assert.deepEqual(await records(),saved);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log('Direct employer passed · portal filters, upload, paste, saved default, automatic drafts, contact consent, mobile Apply, original destination, Tracker, expiry and privacy.');
} finally { await browser?.close(); preview.kill(); }
