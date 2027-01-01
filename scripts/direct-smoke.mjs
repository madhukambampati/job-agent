// Only the browser test context knows these synthetic listings. All outbound
// requests are intercepted, including the single approved employer navigation.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import {employerOpenings} from '../web/lib/employer-path.mjs';
import { chromium } from 'playwright';

const port='4192', base='http://127.0.0.1:'+port;
const release='d'.repeat(24), stamp=new Date().toISOString();
const first=release+'/canada-1.json', second=release+'/canada-2.json', index=release+'/canada-search.json';
const employerPage=release+'/canada-employers-1.json';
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
// A source flag and a copied ATS destination do not authenticate a lookalike host.
const impostor={...employer,id:'unverified-01',title:'Unverified opening',atsUrl:employer.applyUrl,
  applyUrl:employer.applyUrl.replace('jobs.lever.co/','jobs.lever.co.example.test/')};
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
  impostor,
];
const portals=[['Ashby',secondPage[1]],['Greenhouse',secondPage[2]],['Workday',secondPage[3]],['Lever',employer]];
const compact=({description,...item},detailPath)=>({...item,detailPath});
const pages=new Map([
  ['/feed/index.json',{release,refreshed:stamp,failedSources:['Remote OK'],segments:{canada:[first,second],worldwide:[release+'/worldwide-1.json']},
    employerPages:{canada:[employerPage]},
    indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
  ['/feed/'+employerPage,secondPage],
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
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:700},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  context.setDefaultTimeout(9000);
  const errors=[], feedRequests=[];
  let allow=false, visits=0, manualUrl='';
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket opened');return socket.close();});
  await context.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url()), headers=req.headers();
    if (req.method()!=='GET' || req.postData() || url.search || headers.cookie ||
      (req.url()+JSON.stringify(headers)).toUpperCase().includes(marker)) {
      errors.push('Unexpected method, cookies or private data');return route.abort();
    }
    if (url.origin!==base) {
      if (manualUrl && req.url()===manualUrl && req.isNavigationRequest() && !headers.referer) {
        manualUrl='';
        return route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><h1>Mock Pinpoint</h1><form><input name="email"><input type="file"></form>'});
      }
      if (allow && req.url()===employer.applyUrl+'/apply' && req.isNavigationRequest() && !headers.referer) {
        allow=false; visits++;
        return route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><h1>Controlled employer page</h1>'});
      }
      errors.push('Unapproved outside request');return route.abort();
    }
    if (pages.has(url.pathname)) {
      feedRequests.push(url.pathname);
      return route.fulfill({json:pages.get(url.pathname)});
    }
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
  const titles=()=>cards.locator('.job-title').allTextContents();
  const sources=button('Listing sources');
  const directOnly=async()=>{
    if(await sources.getAttribute('aria-expanded')==='false')await sources.click();
    await cards.getByText(employer.title,{exact:true}).waitFor();
    assert.equal(await button('Direct to employer').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await titles(),['Cloud Engineer',employer.title,'Developer','Test Engineer']);
    assert.equal(await cards.locator('.direct-link').count(),4);
  };
  // An ordinary mobile visit must not need a hash, a filter click, the
  // aggregate page or the complete regional index to see employer openings.
  await directOnly();
  assert.deepEqual(feedRequests,['/feed/index.json','/feed/'+employerPage]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await sources.click();
  const quick=button('Employer links only');
  assert.equal(await quick.getAttribute('aria-pressed'),'true');
  await quick.click();
  await cards.getByRole('link',{name:/View on /}).first().waitFor();
  await quick.click();
  await directOnly();
  // If a regional employer page fails, recover from the ordinary index.
  // The first ordinary page contains only the job board, never show it
  // as an employer, even during recovery.
  pages.set('/feed/'+employerPage,{error:'temporarily unavailable'});
  await page.reload();
  await directOnly();
  assert.ok(feedRequests.includes('/feed/'+index));
  pages.set('/feed/'+employerPage,secondPage);
  for (const [portal,item] of portals) {
    await button(portal).click();
    await cards.getByText(item.title,{exact:true}).waitFor();
    assert.deepEqual(await titles(),[item.title]);
    assert.equal(await cards.getByRole('link',{name:'Direct · '+portal,exact:true}).getAttribute('href'),item.applyUrl);
    const action=cards.locator('.job-apply');
    assert.equal(await action.locator('button, a').count(),2);
    assert.equal(await action.getByRole('button',{name:'Apply',exact:true}).getAttribute('aria-haspopup'),'dialog');
    if (portal==='Lever' || portal==='Workday') {
      const link=action.getByRole('link',{name:'Open form',exact:true});
      assert.equal(await link.getAttribute('href'),item.applyUrl+(portal==='Lever'?'/apply':''));
      assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
      assert.match(await action.innerText(),portal==='Lever'?/manually.*extension/i:/Apply manually on Workday/);
    } else {
      const link=action.getByRole('link',{name:'Open form',exact:true});
      assert.equal(await link.getAttribute('href'),item.applyUrl+(portal==='Ashby'?'/application':''));
      assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
      assert.match(await action.innerText(),new RegExp('Apply manually on '+portal));
      assert.equal(await action.locator('button.one-tap').count(),0);
    }
  }
  const query=page.getByLabel('Job title, skill, or company');
  await query.fill(marker);
  await button('Search jobs').click();
  const fallback=page.locator('.related-banner');
  await fallback.waitFor();
  assert.match(await fallback.innerText(),/without the search words/i);
  assert.deepEqual(await titles(),[employer.title]);
  assert.ok(!page.url().includes(marker));
  await privateDraft();
  await query.fill('Cloud Engineer');
  await button('Search jobs').click();
  await fallback.waitFor();
  assert.deepEqual(await titles(),[employer.title]);
  await button('Back to search').click();
  await page.locator('#no-match-heading').waitFor();
  assert.deepEqual(await titles(),[]);
  await button('Workday').click();
  await cards.getByText('Cloud Engineer',{exact:true}).waitFor();
  assert.equal(await query.inputValue(),'Cloud Engineer');
  assert.deepEqual(await titles(),['Cloud Engineer']);
  await button('Reset').click();
  await directOnly();
  assert.equal(await query.inputValue(),'');
  await button('All sources').click();
  const boardCard=cards.filter({hasText:board.title});
  await boardCard.waitFor();
  await boardCard.getByRole('button',{name:'Save',exact:true}).click();
  await boardCard.getByRole('button',{name:'Unsave',exact:true}).waitFor();
  await button('Lever').click();
  await button('Reset').click();
  await directOnly();
  await button('Saved').click();
  await boardCard.waitFor();
  await boardCard.getByRole('button',{name:'Unsave',exact:true}).click();
  await button('Latest jobs').click();
  await directOnly();
  await button('All sources').click();
  await boardCard.waitFor();
  await cards.getByText(employer.title,{exact:true}).waitFor();
  const unverified=cards.filter({hasText:impostor.title});
  await unverified.getByText('External listing — no direct apply',{exact:true}).waitFor();
  assert.equal(await unverified.locator('.direct-link').count(),0);
  assert.equal(await unverified.getByRole('button',{name:'Add to Autopilot'}).count(),0);
  assert.equal(await cards.getByText('Closed role',{exact:true}).count(),0);
  await boardCard.getByRole('button',{name:'Prepare documents',exact:true}).click();
  await button('Show direct jobs instead').click();
  await directOnly();
  await button('Direct to employer').click();
  await boardCard.waitFor();
  await button('Direct to employer').click();
  await directOnly();
  await page.goto(base+'/jobs/canada/#direct');
  await page.reload();
  await sources.click();
  await button('Direct to employer').waitFor();
  assert.equal(await button('Direct to employer').getAttribute('aria-pressed'),'true');
  await cards.getByText(employer.title,{exact:true}).waitFor();
  assert.equal(await page.locator('.feed-stale').count(),0);
  // Prefer the only dated job with a description.
  assert.deepEqual(await cards.locator('.job-title').allTextContents(),['Cloud Engineer',employer.title,'Developer','Test Engineer']);
  assert.equal(await cards.getByRole('link',{name:'Open form',exact:true}).count(),4);
  assert.equal(await cards.locator('.job-apply').getByRole('button',{name:'Prepare documents',exact:true}).count(),0);
  assert.equal(await cards.getByRole('button',{name:'Apply',exact:true}).count(),4);
  await cards.getByText(employer.title,{exact:true}).click();
  const detail=page.locator('.detail.visible');
  await detail.getByText(/description and requirements are unavailable/).waitFor();
  const posting=detail.getByRole('link',{name:'Open employer listing',exact:true});
  assert.equal(await posting.getAttribute('href'),employer.applyUrl);
  assert.equal(await posting.getAttribute('rel'),'noopener noreferrer');
  assert.deepEqual(await detail.locator('.description-warning a, .decision-action a').allTextContents().then(text=>text.map(s=>s.trim())),['Open employer listing','Open form']);
  await button('Back to results').click();
  await button('More filters').click();
  const destination=page.getByRole('combobox',{name:'Application site'});
  assert.equal(await destination.inputValue(),'direct');
  for (const [portal,item] of portals) {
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
  await cards.getByLabel('More job actions').click();
  await cards.getByRole('button',{name:'Prepare documents',exact:true}).click();

  const dialog=page.getByRole('dialog');
  const apply=button('Open Lever form');
  const approval=dialog.getByRole('checkbox',{name:/reviewed both documents/});
  const roleDraft=dialog.getByRole('region',{name:'Role-based drafts'});
  const details=dialog.getByRole('region',{name:'Application details'});
  const letterField=dialog.getByRole('textbox',{name:'Cover letter',exact:true});
  const filesReady=dialog.getByText(/Resume and cover letter ready as DOCX files on this device/);
  async function docxText(label) {
    const [file]=await Promise.all([page.waitForEvent('download'),button(label).click()]);
    assert.match(file.suggestedFilename(),/\.docx$/);
    const xml=unzipSync(await readFile(await file.path()))['word/document.xml'];
    return new TextDecoder().decode(xml).replace(/<[^>]*>/g,' ');
  }
  // No extension, no employer request and no copied description. The
  // existing resume is enough for a clearly labelled, unscored first draft.
  await roleDraft.waitFor();
  assert.match(await roleDraft.innerText(),/no match score yet/);
  assert.equal(await dialog.locator('.match-panel').count(),0);
  assert.equal(await button('Recalculate match').count(),0);
  assert.equal(await dialog.getByText('Use this description in Autopilot').count(),0);
  assert.ok((await dialog.getByRole('textbox',{name:'Resume draft',exact:true}).inputValue()).includes(marker));
  assert.ok((await letterField.inputValue()).includes(employer.title+' position at Veeva'));
  assert.doesNotMatch(await letterField.inputValue(),/your posting|Kubernetes/i);
  assert.equal(await details.getByLabel('Full name',{exact:true}).inputValue(),'Taylor Rivers');
  assert.equal(await details.getByLabel('Email',{exact:true}).inputValue(),marker+'@example.test');
  const phone=details.getByLabel('Phone',{exact:true});
  assert.equal(await phone.inputValue(),'');
  await filesReady.waitFor();
  assert.ok(await apply.isDisabled());
  assert.ok(await button('Resume DOCX').isDisabled());
  assert.ok(await button('Cover letter DOCX').isDisabled());
  await approval.check();
  await dialog.getByRole('link',{name:'Open Lever form'}).waitFor();
  await phone.fill('555-0108');
  assert.ok(!await approval.isChecked());
  assert.ok(await apply.isDisabled());
  await approval.check();
  const edit='Thank you for reviewing my application.';
  await letterField.fill((await letterField.inputValue()).replace('Dear hiring team,','Dear hiring team,\n\n'+edit));
  assert.ok(!await approval.isChecked());
  assert.ok(await apply.isDisabled());
  assert.ok(await button('Cover letter DOCX').isDisabled());
  await filesReady.waitFor();
  await approval.check();
  assert.ok((await docxText('Resume DOCX')).includes(marker));
  const editedLetter=await docxText('Cover letter DOCX');
  assert.ok(editedLetter.includes(edit) && editedLetter.includes('Veeva'));
  assert.deepEqual(await records(),[]);
  assert.equal(visits,0);
  await privateDraft();
  page.once('dialog',prompt=>prompt.accept());
  await button('Change resume or job description').click();
  const jd=dialog.locator('#employer-description');
  await jd.waitFor();
  assert.equal(await jd.inputValue(),'');
  const descriptionLink=dialog.getByRole('link',{name:'Open job on Lever'});
  assert.equal(await descriptionLink.getAttribute('href'),employer.applyUrl);
  assert.equal(await descriptionLink.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await dialog.getByLabel('Standard resume').inputValue(),resume);
  assert.equal(await dialog.locator('.match-panel').count(),0);
  assert.ok(await button('Draft from job title').isEnabled());
  await jd.fill('   ');
  assert.equal(await button('Prepare both documents').count(),0);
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
  assert.ok(!letter.includes(edit));
  assert.equal(await phone.inputValue(),'');
  assert.equal(await roleDraft.count(),0);
  assert.ok(await apply.isDisabled());
  assert.ok(!await approval.isChecked());
  assert.doesNotMatch(draft,/Kubernetes/);
  const answers=dialog.locator('.answer-review');
  await answers.getByText('Review answers · Private').click();
  assert.match(await answers.innerText(),/From your resume/);
  assert.match(await answers.innerText(),/Taylor Rivers/);
  assert.ok((await answers.innerText()).includes(marker+'@example.test'));
  assert.equal(await button('Include reviewed answers').getAttribute('aria-pressed'),'false');
  await privateDraft();
  await button('Include reviewed answers').click();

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
  await dialog.getByRole('link',{name:'Open Lever form'}).waitFor();
  assert.deepEqual(await records(),[]);
  assert.equal(visits,0);
  allow=true;
  const [form]=await Promise.all([context.waitForEvent('page'),dialog.getByRole('link',{name:'Open Lever form'}).click()]);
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
  await cards.filter({hasText:'Developer'}).getByLabel('More job actions').click();
  await cards.filter({hasText:'Developer'}).getByRole('button',{name:'Prepare documents',exact:true}).click();
  await roleDraft.waitFor();
  assert.match(await letterField.inputValue(),/Developer position at Ramp/);
  assert.ok(await button('Open Ashby form').isDisabled());
  await button('Change resume or job description').click();
  assert.equal(await dialog.getByLabel('Standard resume').inputValue(),resume);
  await button('Forget session resume').click();
  await jd.fill(description);
  assert.ok(await button('Prepare both documents').isDisabled());
  await dialog.locator('input[type=file]').setInputFiles(file);
  await dialog.locator('.proof-header strong').waitFor();
  assert.ok((await dialog.getByLabel('Tailored resume').inputValue()).includes(marker));
  assert.equal(await roleDraft.count(),0);
  // A job expiring between preparation and approval cannot open a posting
  // or save a second pack, even when the browser tab has remained open.
  await page.clock.setFixedTime(new Date(Date.parse(employer.expiresAt)+1000));
  await approval.check();
  await dialog.getByText('This job has expired.').waitFor();
  assert.ok(await button('Open Ashby form').isDisabled());
  assert.equal(visits,1);
  assert.deepEqual(await records(),saved);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(errors,[]);
  // Replay the link-only bookmark in its original verification window.
  // The form is served entirely by Playwright. There is no public ATS call.
  const time=new Date('2026-12-30T14:00:00Z');
  const [bookmark]=employerOpenings('canada',time.getTime());
  assert.ok(bookmark);
  await page.clock.setFixedTime(time);
  pages.get('/feed/index.json').employerBookmarks=[bookmark.id];
  pages.get('/feed/index.json').refreshed=time.toISOString();
  await page.goto(base+'/jobs/canada/');
  await query.fill('SDET');
  await query.press('Enter');
  const card=cards.filter({hasText:bookmark.title});
  await card.getByText(/Pinpoint · Manual only/).waitFor();
  await card.getByRole('button',{name:'Apply',exact:true}).click();
  await roleDraft.waitFor();
  assert.match(await dialog.locator('.app-next').innerText(),/opens blank/);
  assert.equal(await dialog.locator('#careerkit-send-job,#careerkit-read-job,.proof-header').count(),0);
  assert.equal(await details.getByRole('textbox',{name:'Email',exact:true}).inputValue(),marker+'@example.test');
  assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  assert.deepEqual(await records(),saved);
  await approval.check();
  assert.ok((await docxText('Resume DOCX')).includes(marker));
  manualUrl=bookmark.applyUrl+'/applications/new';
  const [blank]=await Promise.all([context.waitForEvent('page'),dialog.getByRole('link',{name:'Open form',exact:true}).click()]);
  await blank.getByText('Mock Pinpoint').waitFor();
  assert.equal(await blank.locator('[name=email]').inputValue(),'');
  assert.equal(await blank.locator('[type=file]').evaluate(el=>el.files.length),0);
  assert.equal(await blank.evaluate(()=>document.referrer),'');
  await blank.close();
  await page.bringToFront();
  const row=async()=>(await records()).find(item=>item.url===bookmark.applyUrl);
  assert.equal((await row()).status,'Ready for review');
  assert.equal((await row()).pack.confirmation,undefined);
  assert.equal((await row()).pack.resumeText.includes(marker),true);
  await dialog.getByLabel('What happened on the employer site?').selectOption('unverified');
  await button('Save outcome').click();
  assert.equal((await row()).status,'Submission unverified');
  assert.equal((await row()).pack.confirmation,undefined);
  assert.equal((await records()).length,saved.length+1);
  assert.deepEqual(errors,[]);
  console.log('Pinpoint mobile · manual disclosure, local details and DOCX, mock blank form, draft then unverified, no automatic receipt.');
  console.log('Direct employer passed · default page, all sources, portal shortcuts, lookalike rejection, filters, upload, paste, saved default, automatic drafts, contact consent, mobile Apply, original destination, Tracker, expiry and privacy.');
} finally { await browser?.close(); preview.kill(); }
