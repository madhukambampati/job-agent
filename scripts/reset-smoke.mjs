// Exercise the built site in separate tabs of one isolated browser profile.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4302';
const preview = spawn('python3',['scripts/local-preview.py','--port','4302'],{stdio:'ignore'});
const marker = 'ckreset' + randomUUID().replaceAll('-','');
const resume = [marker,'QA engineer','Skills','Playwright, SQL','Work experience','• Automated tests with Playwright.'].join('\n');
const button = (page,name) => page.getByRole('button',{name,exact:true});
const focused = async locator => {
  await locator.page().waitForFunction(element => element === document.activeElement,await locator.elementHandle());
};
const errors = [];
let browser;
try {
  for (let i=0;;i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i>30) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context = await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
  context.setDefaultTimeout(8000);
  await context.route('**/*',route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() !== 'GET' || url.origin !== base || url.search || req.url().includes(marker) || req.postData()) {
      errors.push('Unexpected network request');
      return route.abort();
    }
    return route.continue();
  });
  async function open(path) {
    const page = await context.newPage();
    page.on('pageerror',()=>errors.push('Unexpected page error'));
    await page.goto(base+path);
    await page.locator('main h1').waitFor();
    return page;
  }

  const jobs = await open('/jobs/canada/');
  const expectTheme=async(page,theme)=> {
    await page.locator('html[data-theme="'+theme+'"]').waitFor();
    await button(page,theme==='dark'?'Use light mode':'Use dark mode').waitFor();
  };
  // On first use, follow the system without persisting an inferred choice.
  await expectTheme(jobs,'dark');
  await jobs.emulateMedia({colorScheme:'light'});
  await expectTheme(jobs,'light');
  await jobs.emulateMedia({colorScheme:'dark'});
  await expectTheme(jobs,'dark');
  assert.equal(await jobs.evaluate(()=>localStorage.getItem('careerkit:theme')),null);
  await jobs.keyboard.press('Tab');
  await focused(jobs.getByRole('link',{name:'Skip to content'}));
  await jobs.keyboard.press('Enter');
  await focused(jobs.locator('main'));
  await button(jobs,'Use light mode').press('Enter');
  await expectTheme(jobs,'light');
  await jobs.emulateMedia({colorScheme:'light'});
  await jobs.emulateMedia({colorScheme:'dark'});
  await jobs.reload();
  await expectTheme(jobs,'light');
  assert.equal(await jobs.evaluate(()=>localStorage.getItem('careerkit:theme')),'"light"');
  const version = await open('/apply/');
  await expectTheme(version,'light');
  const myResume = version.locator('summary').filter({hasText:'My resume'});
  await myResume.press('Enter');
  await version.getByLabel('Resume text',{exact:true}).fill(resume);
  await version.getByLabel('Resume name',{exact:true}).fill(marker);
  await button(version,'Save resume').press('Enter');
  await button(version,'Update resume').waitFor();

  const review = await open('/apply/');
  const start = button(review,'Start application');
  await review.getByLabel('Job title',{exact:true}).fill('QA Engineer');
  await review.getByLabel('Company',{exact:true}).fill('Sample Company');
  await review.getByLabel('Job description',{exact:true}).fill('Playwright and SQL. ' + marker);
  const draft = review.getByRole('dialog').getByLabel('Tailored resume');
  await start.press('Enter');
  await draft.waitFor();
  await focused(button(review,'Close application'));
  await review.keyboard.press('Tab');
  assert.ok(await review.evaluate(()=>document.activeElement.closest('dialog[open]')));
  await review.keyboard.press('Escape');
  await focused(start);
  await start.press('Enter');
  assert.ok((await draft.inputValue()).includes(marker));

  const tracker = await open('/application-tracker/');
  const add = button(tracker,'Add application');
  await add.press('Enter');
  const editor = tracker.getByRole('dialog');
  await focused(editor.getByLabel('Job title'));
  await tracker.keyboard.press('Escape');
  await focused(add);
  await add.press('Enter');
  await editor.getByLabel('Job title').fill(marker);
  await editor.getByLabel('Company',{exact:true}).fill('Sample Company');
  await button(tracker,'Save application').press('Enter');
  await button(tracker,'Edit').press('Enter');
  assert.equal(await editor.getByLabel('Job title').inputValue(),marker);

  const tabs = [jobs,version,review,tracker];
  const paths = tabs.map(page => page.url());
  await jobs.evaluate(marker => {
    localStorage.setItem('unrelated','keep');
    localStorage.setItem('careerkit:profile',JSON.stringify({name:marker}));
    localStorage.setItem('careerkit:answers',JSON.stringify({answer:marker}));
  },marker);
  for (const [i,page] of tabs.entries()) {
    await page.evaluate(({marker,i}) => {
      sessionStorage.setItem('unrelated',String(i));
      sessionStorage.setItem('careerkit:apply-filters',JSON.stringify({query:marker}));
    },{marker,i});
  }
  await button(jobs,'Privacy & data').press('Enter');
  const clear = button(jobs,'Clear all site data');
  jobs.once('dialog',dialog => dialog.dismiss());
  await clear.press('Enter');
  assert.ok(await jobs.evaluate(marker => ['resumes','tracker','profile','answers'].every(key =>
    localStorage.getItem('careerkit:'+key)?.includes(marker)),marker));
  assert.ok(await draft.isVisible());

  // Each tab must drop its own in-memory state and sessionStorage, including
  // the open editor and unsent application. Clearing localStorage alone fails.
  jobs.once('dialog',dialog => dialog.accept());
  await Promise.all([...tabs.map(page => page.waitForEvent('load')),clear.press('Enter')]);
  async function checkClean() {
    for (const [i,page] of tabs.entries()) {
      await page.locator('main h1').waitFor();
      assert.equal(page.url(),paths[i]);
      const state = await page.evaluate(marker => ({
        local:Object.entries(localStorage).sort(),
        session:Object.entries(sessionStorage),
        theme:document.documentElement.dataset.theme,
        dialog:!!document.querySelector('dialog[open]'),
        stale:document.body.textContent.includes(marker) ||
          [...document.querySelectorAll('input,select,textarea')].some(el=>el.value.includes(marker)),
      }),marker);
      assert.deepEqual(state,{
        local:[['unrelated','keep']],
        session:[['unrelated',String(i)]], theme:'dark', dialog:false, stale:false,
      });
    }
    assert.equal(await version.getByLabel('Resume text',{exact:true}).inputValue(),'');
    assert.equal(await review.getByLabel('Job description',{exact:true}).inputValue(),'');
    assert.equal(await tracker.locator('.tracker-table tbody tr').count(),0);
  }
  await checkClean();
  await Promise.all(tabs.map(page=>page.reload()));
  await checkClean();

  // Playwright may disable bfcache. Simulate its restore event explicitly.
  await review.getByLabel('Job title',{exact:true}).fill(marker);
  await review.evaluate(marker=>sessionStorage.setItem('careerkit:apply-filters',JSON.stringify({query:marker})),marker);
  await Promise.all([
    review.waitForEvent('load'),
    review.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))),
  ]);
  await checkClean();
  assert.deepEqual(errors,[]);
  console.log('Reset smoke passed: keyboard focus, cancellation, four-tab clear, retained unrelated data, reload and simulated bfcache restore.');
} finally {
  await browser?.close();
  preview.kill();
}
