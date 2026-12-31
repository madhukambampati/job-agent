// A synthetic multi-page-index search. No traffic to an actual job board.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const base='http://127.0.0.1:4193';
const stamp=new Date().toISOString(), release='f'.repeat(24);
const first=release+'/canada-1.json', later=release+'/canada-2.json', index=release+'/canada-search.json';
const row={
  id:'example-01',company:'Example Hiring Fixture',title:'QA Analyst',posted:stamp,verified:stamp,source:'Jobicy',
  workplace:'remote',type:'full-time',countries:['canada'],location:'Canada',sponsorship:{status:'unknown'},
  description:'Required skills include SQL.',skills:['SQL'],applyUrl:'https://jobicy.com/jobs/fixture-01',
};
const job={
  ...row,id:'example-02',title:'Senior SDET, Agentic Quality',source:'Himalayas',
  description:'4+ years in test automation using tools such as Playwright, Cypress or Selenium. Required skills include TypeScript, end-to-end testing, SQL, and Git. Build agentic QA tools. Preferred experience with Docker.',
  skills:['Playwright','TypeScript','Git','SQL'],salary:{min:50,max:53,interval:'hour',currency:'CAD'},salaryText:'CAD 50–53 / hour',
  location:'Canada, Anguilla, Argentina, Aruba, Australia, Bahamas, Barbados, Belgium',
  applyUrl:'https://himalayas.app/companies/example/jobs/fixture-02'
};
const compact=({description,...rest},detailPath)=>({...rest,detailPath});
const pages=new Map([
  ['/feed/index.json',{release,refreshed:stamp,segments:{canada:[first,later],worldwide:[release+'/worldwide-1.json']},
    indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
  ['/feed/'+first,[row]],['/feed/'+index,[compact(row,first),compact(job,later)]],['/feed/'+later,[job]],
]);
const pdf=await PDFDocument.create(),sheet=pdf.addPage([612,792]);
const lines=['Taylor Rivers','CAREERKIT_PRIVATE_409@example.test','Professional Summary',
  'Quality engineer with 8+ years in test automation building reusable',
  'automation that gives engineers confidence in releases.',
  'Skills','SQL, Git, Playwright, TypeScript, Test Automation Framework',
  'Professional Experience','Example Team | 2024 - Present',
  '- Coordinated training for new team members.',
  '- Built Playwright and TypeScript E2E tests for mobile checkout.',
  '- Validated payment reports using SQL and Git.',
  'Previous Team | 2014 - 2018','- Performed legacy DB2 validation.',
  'Projects','- Developed agentic AI tools for quality reviews.'];
lines.forEach((line,i)=>sheet.drawText(line,{x:40,y:750-i*18,size:11}));
const preview=spawn('python3',['scripts/local-preview.py','--port','4193'],{stdio:'ignore'});
let browser;
try {
  for (let i=0;;i++) {
    try {if ((await fetch(base)).ok) break;} catch {}
    if (i>40) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  const page=await context.newPage(), errors=[];
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  let requested=false,allowSource=false;
  await context.route(/^https?:/,route=>{
    const req=route.request(),url=new URL(req.url());
    if (req.method()!=='GET'||req.postData()||req.url().includes('CAREERKIT_PRIVATE')||url.search||req.headers().cookie) {
      errors.push('Unexpected request');return route.abort();
    }
    if (allowSource && req.isNavigationRequest() && req.url()===job.applyUrl && !req.headers().referer) {
      allowSource=false;
      return route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,"><h1>Controlled source</h1>'});
    }
    if (url.origin!==base) {
      errors.push('Unexpected outside request');return route.abort();
    }
    if (url.pathname==='/feed/'+later) requested=true;
    if (pages.has(url.pathname)) return route.fulfill({json:pages.get(url.pathname)});
    return route.continue();
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(base+'/jobs/canada/');
  await page.locator('.spotlight .job-title').filter({hasText:'QA Analyst'}).waitFor();
  assert.equal(await page.locator('.spotlight .job-estimate').count(),0);
  await page.getByLabel('Job title, skill, or company').fill('SDET');
  // The desktop preview still resolves details in the background. Open the
  // full-width reading view explicitly, just as a visitor would.
  await page.locator('.detail .excerpt').getByText(/agentic QA/).waitFor({state:'attached'});
  assert.ok(requested);
  assert.deepEqual(await page.locator('.job-title').allTextContents(),[job.title,row.title]);
  await button('Listing sources').click();
  const sources = page.locator('.employer-sites');
  await sources.locator('summary').click();
  const links = sources.locator('.directory a');
  assert.equal(await links.count(),4);
  for (const [i,host] of ['manulife.wd3.myworkdayjobs.com','job-boards.greenhouse.io','jobs.ashbyhq.com','jobs.lever.co'].entries()) {
    const link=links.nth(i), url=new URL(await link.getAttribute('href'));
    assert.equal(url.hostname,host);
    assert.equal(url.protocol,'https:');
    assert.ok(!url.search && !url.hash && !url.href.includes('SDET'));
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
  }
  assert.equal(await sources.locator('.add-outside').getAttribute('href'),'/apply/#single');
  await page.setViewportSize({width:320,height:690});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await sources.locator('summary').click();
  await page.setViewportSize({width:1366,height:900});
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:recent')),null);
  await button('View role').click();
  await page.locator('.detail.visible .excerpt').getByText(/agentic QA/).waitFor();
  assert.match(await page.locator('.detail .job-meta').innerText(),/Canada, Anguilla, Argentina \+5 more/);
  assert.match(await page.locator('.detail').innerText(),/full-time schedule with hourly pay/);
  await page.getByText('View all locations',{exact:true}).click();
  assert.match(await page.locator('.detail').innerText(),/Barbados, Belgium/);
  await button('Back to results').click();
  for (const width of [600,390,320]) {
    await page.setViewportSize({width,height:840});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await page.locator('.job .multi-place').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  const card=page.locator('.job').filter({hasText:job.title});
  const prepare=card.getByRole('button',{name:'Prepare documents',exact:true});
  await prepare.click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('.board-notice').getByText(/External listing — no direct apply/).first().waitFor();
  await dialog.locator('input[type=file]').setInputFiles({name:'upload-0123456789abcdef.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
  const resume=await dialog.getByLabel('Tailored resume').inputValue();
  const estimate=await dialog.locator('.proof-header strong').innerText();
  assert.match(estimate,/^\d+%$/);
  for(const selector of ['.job.current','.detail']) {
    const shown=await page.locator(selector+' .job-estimate').textContent();
    assert.ok(shown.startsWith(estimate+' estimated resume-to-job match'),shown);
  }
  assert.doesNotMatch(await page.locator('.job.current').textContent(),/% skill overlap/);
  const letter=await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue();
  assert.match(resume,/building reusable\s+automation that gives engineers confidence in releases\.\s+Selected work/);
  assert.match(letter,/Playwright and TypeScript E2E tests/);
  assert.match(letter,/developed agentic AI tools for quality reviews/);
  assert.doesNotMatch(letter,/DB2|Docker|trace a change/);
  assert.doesNotMatch(await dialog.innerText(),/upload-01234567|Playwright or Cypress/);
  assert.match(await dialog.locator('.match-terms p').first().innerText(),/End-to-end testing/);
  assert.match(await dialog.locator('.document-review').innerText(),/Imported resume/);
  await dialog.getByText('What changed in these drafts?',{exact:true}).click();
  const refs=dialog.locator('.source-line');
  assert.ok(await refs.count()>5);
  assert.equal(await dialog.locator('.source-line:visible').count(),5);
  await dialog.locator('.change-list summary').filter({hasText:'More changes'}).click();
  assert.ok(await dialog.locator('.source-line:visible').count()>5);
  await dialog.locator('.change-list > summary').click();
  assert.equal(await dialog.locator('label.check svg').count(),0);
  assert.equal(await button('Apply via Himalayas').count(),0);
  assert.equal(await page.locator('.job').getByRole('button',{name:'Add to Autopilot'}).count(),0);
  assert.equal(await dialog.getByLabel('Employer application link (optional)').count(),0,'Himalayas links cannot be replaced');
  const listing=dialog.getByRole('link',{name:'View on Himalayas',exact:true});
  assert.equal(await listing.getAttribute('href'),job.applyUrl);
  assert.equal(await listing.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await listing.getAttribute('target'),'_blank');
  const apply=dialog.getByRole('button',{name:'Save documents in Tracker',exact:true});
  const consent=dialog.getByRole('checkbox');
  const visibleAction=async()=> {
    assert.ok(await listing.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const panel=el.closest('dialog').getBoundingClientRect();
      return rect.y>=panel.y && rect.bottom<=panel.bottom && rect.bottom<=innerHeight &&
        rect.height>=44 && el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    }));
  };
  for(const width of [1366,600,320,390]){
    await page.setViewportSize({width,height:width<400?670:900});
    await dialog.evaluate(el=>el.scrollTop=0);
    await visibleAction();
    await button('Review first').click();
    assert.ok(await consent.evaluate(el=>el===document.activeElement));
    assert.ok(!await consent.isChecked());
    assert.ok(await apply.isDisabled());
    await consent.check();
    assert.ok(await apply.isEnabled());
    await visibleAction();
    assert.equal(await button('Share with extension').count(),0);
    assert.equal(await button('Export for extension').count(),0);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth===el.clientWidth));
    if (width!==390) await consent.uncheck();
  }
  // Following the source is independent from saving a local review, and cannot
  // leak the document or the referrer or imply a submission.
  allowSource=true;
  const [source]=await Promise.all([context.waitForEvent('page'),listing.click()]);
  await source.getByRole('heading',{name:'Controlled source'}).waitFor();
  assert.equal(await source.evaluate(()=>document.referrer),'');
  await source.close();
  assert.equal(allowSource,false);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')||'[]')),[]);
  const [docx]=await Promise.all([page.waitForEvent('download'),button('Resume DOCX').click()]);
  const body=Buffer.from(unzipSync(await readFile(await docx.path()))['word/document.xml']).toString().replace(/<[^>]*>/g,' ');
  assert.match(body,/building reusable\s+automation that gives engineers confidence in releases\.\s+Selected work/);
  await apply.click();
  await dialog.getByText('Draft only · Nothing sent.',{exact:true}).waitFor();
  await visibleAction();
  assert.equal(context.pages().length,1);
  const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0]);
  assert.equal(record.pack.resumeText,resume.trim());
  assert.equal(record.status,'Ready for review');
  assert.equal(record.url,job.applyUrl);
  assert.equal(await dialog.getByRole('link',{name:'Reopen posting'}).count(),0);
  assert.equal(await dialog.getByRole('button',{name:'Save outcome'}).count(),0);
  const tracker=dialog.getByRole('link',{name:/In Tracker/});
  const trackerUrl=await tracker.getAttribute('href');
  await button('Done').click();
  const action=card.locator('.job-apply');
  await action.getByText('Draft saved · No receipt yet',{exact:true}).waitFor();
  assert.equal(await action.getByRole('link',{name:'Check application'}).getAttribute('href'),'/application-tracker/');
  await prepare.click();
  await dialog.getByText(/You already saved documents/).waitFor();
  await visibleAction();
  assert.equal(await apply.count(),0);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))),[record]);
  await page.setViewportSize({width:1366,height:900});
  await page.goto(base+trackerUrl);
  await page.locator('.tracker-table tbody tr').first().waitFor();
  assert.equal(await page.getByRole('columnheader',{name:'Match'}).count(),1);
  assert.match(await page.locator('.tracker-table tbody').innerText(),new RegExp(record.score+'%'));
  await button('Edit').click();
  await page.getByText('Reviewed application',{exact:true}).click();
  assert.doesNotMatch(await page.getByRole('dialog').innerText(),/upload-01234567| · [a-f0-9]{8}\b/);
  // A later attempt replaces the draft path with a history check only.
  await page.evaluate(row=>localStorage.setItem('careerkit:tracker',JSON.stringify([
    {...row,status:'Submission unverified'},
  ])),record);
  await page.goto(base+'/jobs/canada/');
  await page.getByLabel('Job title, skill, or company').fill('SDET');
  await action.getByText('Submission unverified',{exact:true}).waitFor();
  assert.equal(await action.getByRole('link',{name:'Check application'}).count(),1);
  assert.equal(await action.getByRole('button').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Round 3 passed · automatic details, locations, recorded hourly schedule, PDF import, summary, examples, evidence, board warning, DOCX and Tracker.');
} finally {await browser?.close();preview.kill();}
