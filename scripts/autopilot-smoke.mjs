// Controlled UI run. All job descriptions, IDs and dates are synthetic.
// Intercept the approved posting at browser-context level, including its first navigation.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { resolveAtsUrl } from './ats-url.mjs';
import { scoreResume } from '../web/lib/scoring.mjs';

const marker = 'CAREERKIT_PRIVATE_AUTOPILOT_3927';
const now = Date.now();
const iso = minutesAgo => new Date(now - minutesAgo * 60000).toISOString();
const load = async path => JSON.parse(await readFile('public/feed/' + path,'utf8'));
const feed = await load('index.json');
const skill = 'Python';
const resume = [marker,'Skills',skill,'Experience','- Used '+skill+' to review test results.'].join('\n');
const about = 'About the role\nDevelop and maintain reliable tools for the reporting team. Review the results with colleagues and investigate discrepancies.';
const rows = [
  ['Hitachi Energy Sweden AB', 'hitachi.wd1', 'hitachi'],
  ['Lyten AB', 'lyten.wd503', 'Lyten_EU_Career_Site'],
  ['Aktiebolaget Sandvik Coromant', 'sandvik.wd3', 'coromant-jobs'],
  ['Husqvarna AB', 'husqvarnagroup.wd3', 'External_Career_Site'],
].map(([company,tenant,board],i)=>({
  id:String(i+1).repeat(24),source:'JobTech',sourceId:'9100000'+i,title:'QA Engineer '+i,company,
  location:'Sweden',directEmployer:true,descriptionTruncated:true,availability:'active',sponsorship:{status:'unknown'},
  applyUrl:'https://'+tenant+'.myworkdayjobs.com/'+board+'/job/Sweden/Fixture-Tester_R000000'+i,
  description:about+'\nRequired Python.',skills:[skill],
  posted:iso(i+5),firstDiscovered:iso(3),verified:iso(1),sourceSnapshot:iso(1),expiresAt:iso(-1200),
}));
assert.ok(rows.every(job=>resolveAtsUrl(job)===job.applyUrl));
const score = job => scoreResume(resume, job.description, job.title).score;
const [tracked, first, second] = [...rows].sort((a,b) => score(b) - score(a) || Date.parse(b.posted) - Date.parse(a.posted));
const initial = { id:'existing', title:tracked.title, company:tracked.company, url:tracked.applyUrl, status:'Applied' };
// This repost would take the second slot if deduplication checked IDs alone.
rows.push({...first,id:'ffffffffffffffffffffffff'});
// A newer board-only listing with a forged atsUrl must not take a queue slot.
rows.push({...first,id:'eeeeeeeeeeeeeeeeeeeeeeee',company:'Board Fixture',source:'Jobicy',sourceId:'101',
  posted:iso(2),applyUrl:'https://jobicy.com/jobs/101-example',atsUrl:first.applyUrl});
const detailPath = feed.release + '/worldwide-1.json';
const indexPath = feed.release + '/worldwide-search.json';
const fixtures = new Map([
  ['/feed/index.json',{...feed, refreshed:iso(1), newestPosted:rows[0].posted, failedSources:[],
    sourceChecks:Object.fromEntries(feed.sources.map(source => [source,iso(1)])),
    segments:{worldwide:[detailPath]}, indexes:{worldwide:indexPath}}],
  ['/feed/'+indexPath,rows.map(({description,...job}) => ({...job,detailPath}))],
  ['/feed/'+detailPath,rows],
]);

const base = 'http://127.0.0.1:4195';
const preview = spawn('python3',['scripts/local-preview.py','--port','4195'],{stdio:'ignore'});
let browser;
try {
  for (let i=0; ; i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i > 30) throw new Error('Local preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  context.setDefaultTimeout(8000);
  const errors = [], opened = [];
  let permitted = false, checks = 0, offline = false;
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET' || request.postData() || (url.href + JSON.stringify(request.headers())).includes(marker)) {
      errors.push('Unexpected request method, payload or private marker');
      return route.abort();
    }
    if (url.origin !== base) {
      if (!permitted || url.href !== new URL(first.applyUrl).href || !request.isNavigationRequest()) {
        errors.push('Unapproved external request');
        return route.abort();
      }
      permitted = false;
      opened.push(url.href);
      return route.fulfill({contentType:'text/html', body:'<title>Controlled source</title><link rel="icon" href="data:,">'});
    }
    if (fixtures.has(url.pathname) && !url.search) {
      if (url.pathname === '/feed/index.json') {
        checks++;
        if (offline) return route.fulfill({status:503});
      }
      return route.fulfill({json:fixtures.get(url.pathname)});
    }
    if (url.search || !/^\/(?:apply\/|autopilot\/|assets\/[a-z0-9_.-]+|favicon\.svg)$/i.test(url.pathname)) {
      errors.push('Unexpected static request');
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror',error => errors.push(error.message));
  await page.clock.setFixedTime(now);
  await page.addInitScript(({origin,record}) => {
    if (location.origin === origin && !localStorage.getItem('careerkit:tracker')) {
      localStorage.setItem('careerkit:tracker',JSON.stringify([record]));
    }
  },{origin:base,record:initial});
  await page.goto(base+'/apply/');
  const button = name => page.getByRole('button',{name,exact:true});
  const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('careerkit:tracker')));
  const dialog = page.getByRole('dialog');
  const review = button('Review');
  const open = dialog.getByRole('button',{name:'Open Workday posting',exact:true});
  const ready = dialog.getByRole('link',{name:'Open Workday posting',exact:true});
  const consent = dialog.getByRole('checkbox');
  await button('Review queue').click();
  const access=page.locator('.submission-access');
  await access.getByText(/No approved employers yet/).click();
  assert.equal(await access.getByRole('link').getAttribute('href'),'/help/#extension');
  assert.equal(await access.getByRole('button').count(),0);
  await access.locator('summary').click();
  await page.getByRole('textbox',{name:'Resume for review queue'}).fill(resume);
  assert.equal(await page.getByLabel('Minimum match (%)').inputValue(),'70');
  assert.equal(await page.getByLabel('Daily limit').inputValue(),'5');
  assert.equal(await page.getByLabel(/Check hourly/).isChecked(),false);
  assert.equal(await page.getByLabel(/Pause when/).isChecked(),true);
  await page.getByLabel('Minimum match (%)').fill('0');
  await page.getByLabel('Queue size').fill('2');
  await button('Start review queue').click();
  await review.nth(1).waitFor();
  assert.equal(await review.count(),2);
  assert.match(await page.locator('.auto-count').innerText(),/1 without a direct ATS link/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const items=page.locator('.queue-select');
  const detail=page.locator('#queue-detail');
  assert.equal(await items.count(),2);
  await items.nth(1).click();
  assert.equal(await detail.locator('h3').textContent(),second.title);
  assert.equal(await items.nth(1).getAttribute('aria-pressed'),'true');
  await detail.locator('.queue-checklist summary').last().click();
  await detail.locator('details[open] pre').last().waitFor();
  assert.ok((await detail.locator('pre').last().innerText()).includes(second.company));
  await items.first().click();
  assert.equal(await detail.locator('h3').textContent(),first.title);
  assert.equal(await detail.locator('details[open]').count(),0);
  // Wait for the mobile focus transfer before sending a key to the summary.
  await detail.locator('#queue-job:focus').waitFor();
  await detail.locator('.queue-checklist summary').first().press('Enter');
  await detail.locator('details[open] pre').first().waitFor();
  const firstPreview=await detail.locator('pre').first().innerText();
  assert.ok(firstPreview.includes(marker));
  assert.deepEqual(opened,[]);
  assert.deepEqual(await records(),[initial]);
  const why = page.locator('.proof').first();
  await why.locator('summary').click();
  await why.getByText('Your resume',{exact:true}).first().waitFor();
  assert.ok((await why.locator('.proof-point').first().innerText()).includes(skill));
  await button('Pause').click();
  assert.equal(await button('Review application').count(),0);
  assert.ok(await review.first().isDisabled());
  const beforeFailure=checks;
  offline = true;
  await button('Continue queue').click();
  await page.getByText(/Could not refresh the review queue/).waitFor();
  assert.ok(await review.first().isDisabled());
  assert.equal(checks-beforeFailure,3);
  await button('View prepared documents').first().click();
  assert.ok((await dialog.getByLabel('Tailored resume').inputValue()).includes(marker));
  assert.equal(await open.count(),0);
  assert.equal(await dialog.locator('.form-help .actions button').count(),0);
  await button('Close application').click();
  offline = false;
  await page.reload();
  await button('Continue queue').waitFor();
  assert.equal(await page.getByLabel('Resume for review queue').inputValue(),'');
  assert.equal(await page.getByLabel('Queue size').inputValue(),'2');
  await page.getByLabel('Resume for review queue').fill(resume);
  const previousChecks = checks;
  await button('Continue queue').click();
  await button('Review application').click();
  assert.ok(checks > previousChecks, 'Resume must refresh the public feed before review.');
  const tailored = dialog.getByLabel('Tailored resume');
  const letter = dialog.getByRole('textbox',{name:'Cover letter',exact:true});
  await tailored.waitFor();
  assert.equal(await tailored.inputValue(),firstPreview);
  assert.ok((await letter.inputValue()).includes(first.title));
  assert.ok((await letter.inputValue()).includes(first.company));
  assert.ok((await letter.inputValue()).includes(skill));
  assert.ok(await open.isDisabled());
  assert.equal(await consent.isChecked(),false);
  await consent.check();
  assert.ok(await ready.isVisible());
  await letter.fill((await letter.inputValue())+'\nReviewed.');
  assert.equal(await consent.isChecked(),false);
  assert.ok(await open.isDisabled());
  assert.deepEqual(opened,[]);
  assert.deepEqual(await records(),[initial]);
  await consent.check();
  permitted = true;
  const popup = context.waitForEvent('page');
  await ready.click();
  const posting = await popup;
  await posting.waitForLoadState('domcontentloaded');
  assert.equal(await posting.title(),'Controlled source');
  await posting.close();
  assert.deepEqual(opened,[new URL(first.applyUrl).href]);
  let after = await records();
  assert.equal(after.length,2);
  assert.equal(after.find(row => row.url === tracked.applyUrl)?.status,'Applied');
  assert.equal(after.find(row => row.url === first.applyUrl)?.status,'Ready for review');
  assert.ok(await button('Save outcome').isEnabled());
  await dialog.getByRole('combobox',{name:'What happened on the employer site?'}).selectOption('unverified');
  await button('Save outcome').click();
  await dialog.getByText(/You recorded this application/).waitFor();
  after = await records();
  assert.equal(after.find(row => row.url === first.applyUrl)?.status,'Submission unverified');
  const discard = async d => {
    if (d.type() === 'confirm' && /discard/i.test(d.message())) return d.accept();
    errors.push('Unexpected dialog on editor close');
    return d.dismiss();
  };
  page.on('dialog', discard);
  if (await dialog.isVisible()) await button('Close application').click();
  page.off('dialog', discard);

  // Finishing a handoff opens the next draft. It starts unapproved, and
  // closing it without a handoff returns to the list.
  await page.waitForFunction(title=>[...document.querySelectorAll('dialog textarea')].some(el=>el.value.includes(title)),second.title);
  await tailored.waitFor();
  assert.equal(opened.length,1);
  assert.ok((await letter.inputValue()).includes(second.title));
  assert.ok((await letter.inputValue()).includes(second.company));
  assert.equal(await consent.isChecked(),false);
  assert.ok(await open.isDisabled());
  await button('Close application').click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(await review.count(),1);
  await review.first().click();
  await consent.check();
  await page.evaluate(row => {
    const records = JSON.parse(localStorage.getItem('careerkit:tracker'));
    localStorage.setItem('careerkit:tracker',JSON.stringify([...records,row]));
  },{id:'concurrent',title:second.title,company:second.company,url:second.applyUrl,status:'Submission unverified'});
  await ready.click();
  await dialog.getByText(/already in Tracker/).waitFor();
  assert.equal(opened.length,1);
  await button('Close application').click();
  await page.evaluate(value=>localStorage.setItem('careerkit:tracker', JSON.stringify(value)),after);
  await button('Skip').first().click();
  let confirmed = false;
  page.once('dialog',d => {
    confirmed = d.type() === 'confirm';
    return d.accept();
  });
  await button('Clear queue').click();
  assert.ok(confirmed,'Clearing a queue requires confirmation.');
  await review.first().waitFor({state:'hidden'});
  assert.deepEqual(await records(),after);
  // Explicitly tracked documents survive clearing a queue. No other browser
  // key or transient session should contain any part of the resume.
  assert.ok(after.find(row => row.url===first.applyUrl).pack.resumeText.includes(marker));
  assert.equal(await page.evaluate(value => JSON.stringify([Object.entries(localStorage).filter(([key])=>key!=='careerkit:tracker'),sessionStorage]).includes(value),marker),false);
  // An opt-in, all-day schedule checks the public feed once per hour.
  // Exercise local count notifications without using the OS or a push service.
  await page.evaluate(()=>{
    window.counts=[];
    window.Notification=class {
      static permission='default';
      static async requestPermission() {return this.permission='granted';}
      constructor(_,options){window.counts.push(options.body);}
    };
  });
  await page.getByLabel(/Check hourly/).check();
  await page.getByLabel('Check from').fill('00:00');
  await page.getByLabel('Until',{exact:true}).fill('00:00');
  await page.getByLabel(/local count notification/).check();
  await page.getByLabel('Minimum match (%)').fill('0');
  await button('Start review queue').click();
  await page.waitForFunction(()=>window.counts.length===1);
  const hourly=checks;
  await page.clock.setFixedTime(now+3599_000);
  await page.evaluate(()=>dispatchEvent(new Event('online')));
  await page.clock.setFixedTime(now+3600_000);
  await page.evaluate(()=>dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>window.counts.length===2);
  assert.equal(checks,hourly+1);
  await page.evaluate(()=>{
    const records=JSON.parse(localStorage.getItem('careerkit:tracker'));
    records[0].status='Interview scheduled';
    localStorage.setItem('careerkit:tracker',JSON.stringify(records));
    dispatchEvent(new StorageEvent('storage',{key:'careerkit:tracker'}));
  });
  await button('Continue queue').waitFor();
  await page.clock.setFixedTime(now+7200_000);
  await page.evaluate(()=>dispatchEvent(new Event('online')));
  await button('Continue queue').click();
  await page.getByRole('alert').filter({hasText:/Interview scheduled/}).waitFor();
  assert.equal(checks,hourly+1);
  await button('Stop').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:autopilot')),null);
  assert.equal(await page.evaluate(()=>window.counts.some(message=>message.includes('CAREERKIT_'))),false);
  // Keep testing with a fresh tracker and no active interview. Saving a plan
  // cannot enable a scan or silently keep an unsaved resume.
  await page.evaluate(row=>localStorage.setItem('careerkit:tracker',JSON.stringify([row])),initial);
  await page.goto(base+'/autopilot/');
  await page.getByRole('heading',{name:'Autopilot',exact:true}).waitFor();
  const mode=page.getByLabel('Run mode');
  assert.equal(await mode.inputValue(),'review');
  const countBefore=checks;
  await mode.selectOption('dry');
  await page.getByLabel('Per company per day').fill('1');
  await page.getByLabel('Minimum match (%)').fill('0');
  await page.getByLabel(/Check hourly/).check();
  await page.getByLabel('Schedule time zone').selectOption('America/Toronto');
  await page.getByLabel('Resume for review queue').fill(resume);
  await button('Save preferences').click();
  await page.getByText('Preferences saved in this browser.').waitFor();
  await page.reload();
  await button('Start review queue').waitFor();
  assert.equal(await mode.inputValue(),'dry');
  assert.equal(await page.getByLabel('Per company per day').inputValue(),'1');
  assert.equal(await page.getByLabel('Schedule time zone').inputValue(),'America/Toronto');
  assert.equal(await page.getByLabel('Resume for review queue').inputValue(),'');
  assert.equal(checks,countBefore);
  await page.getByLabel('Resume for review queue').fill(resume);
  await button('Start review queue').click();
  await review.first().click();
  await dialog.getByText(/Dry run · Review your drafts locally/).waitFor();
  await consent.check();
  assert.equal(await open.count(),0);
  assert.equal(await dialog.getByRole('link').filter({hasText:/posting|employer/i}).count(),0);
  assert.equal(await button('Share with extension').count(),0);
  assert.equal(await button('Export for extension').count(),0);
  assert.deepEqual(await records(),[initial]);
  assert.equal(opened.length,1);
  await button('Close application').click();
  await page.locator('.pilot-log summary').click();
  await page.locator('.pilot-log').getByText('Dry run checked').waitFor();
  assert.ok(await page.evaluate(()=>!localStorage.getItem('careerkit:autopilot').includes('CAREERKIT_PRIVATE_')));
  await button('Stop').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:autopilot')),null);
  // The closest otherwise eligible role misses 70%. A one-time preview
  // must never lower the saved threshold or turn on employer handoff.
  const {description:unused,...near}={...rows[3],title:'QA Engineer',skills:['Python','Playwright','SQL','Git']};
  fixtures.set('/feed/'+indexPath,[{...near,detailPath}]);
  fixtures.set('/feed/'+detailPath,[{...near,description:about+'\nRequired Python, Playwright, SQL and Git. Preferred Docker, Java, Excel.'}]);
  await page.goto(base+'/autopilot/');
  const input=page.getByLabel(/Import PDF, DOCX or TXT/);
  await input.setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)});
  await page.getByRole('alert').filter({hasText:/Choose a file between 1 byte and 5 MB/}).waitFor();
  const sampleResume=marker+'\nQA Engineer\nPython, Playwright, SQL, Excel';
  await input.setInputFiles({name:'example.txt',mimeType:'text/plain',buffer:Buffer.from(sampleResume)});
  await page.waitForFunction(value=>[...document.querySelectorAll('textarea')].some(t=>t.value===value),sampleResume);
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:autopilot')));
  const previewOnce=button('Preview from 68% once');
  assert.equal(await page.getByLabel('Minimum match (%)').inputValue(),'70');
  await button('Start review queue').click();
  await previewOnce.waitFor();
  assert.equal(await review.count(),0);
  assert.deepEqual((await state()).waiting,[]);
  const notice=await page.locator('.close-match').innerText();
  assert.match(notice,/Best match · 68%/);
  assert.match(notice,/QA Engineer · Husqvarna AB/);
  assert.match(notice,/Unverified in your resume · Git/);
  await button('Pause').click();
  assert.ok(await previewOnce.isDisabled());
  await button('Continue queue').click();
  await page.waitForFunction(()=>document.querySelector('.close-match button')?.disabled===false);
  const beforePreview=checks;
  await previewOnce.click();
  await review.first().waitFor();
  assert.equal(checks,beforePreview+1);
  const {filters,waiting}=await state();
  assert.equal(filters.minMatch,'70');
  assert.equal(filters.dryRun,false);
  assert.deepEqual(waiting,[]);
  assert.equal(await page.locator('.auto-score').innerText(),'68% match');
  await review.first().click();
  await dialog.getByText(/Dry run · Review your drafts locally/).waitFor();
  await consent.check();
  assert.equal(await open.count(),0);
  assert.equal(await button('Share with extension').count(),0);
  assert.equal(await button('Export for extension').count(),0);
  assert.equal(await dialog.getByRole('link').filter({hasText:/posting|employer/i}).count(),0);
  assert.deepEqual(await records(),[initial]);
  assert.equal(opened.length,1);
  await button('Close application').click();
  await button('Refresh queue').click();
  await previewOnce.waitFor();
  assert.equal(await review.count(),0);
  assert.deepEqual((await state()).waiting,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await button('Stop').click();
  // Reproduce an overly restrictive preview CSP. This is a local matcher
  // failure and must not trigger network retries or an employer action.
  await page.goto(base+'/autopilot/');
  await page.getByLabel('Resume for review queue').fill(resume);
  await page.evaluate(()=>{
    const meta=document.createElement('meta');
    meta.httpEquiv='Content-Security-Policy';
    meta.content="worker-src 'none'";
    document.head.append(meta);
  });
  const before=checks;
  await button('Start review queue').click();
  await page.getByText(/couldn’t run matching in this browser/).waitFor();
  assert.equal(checks,before+1);
  assert.equal(opened.length,1);
  assert.deepEqual(await records(),[initial]);
  assert.deepEqual(errors,[]);
  console.log('Review queue passed: queue limit, duplicates, tracked exclusions, pause, refresh, documents, approval, controlled posting, tracker, skip, clear, one-time preview and privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
