import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { supportPages } from '../web/lib/support.mjs';
import { jobLanding } from '../web/lib/landing.mjs';

const base = 'http://127.0.0.1:4194';
const preview = spawn('python3',['scripts/local-preview.py','--port','4194'],{stdio:'ignore'});
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (attempt >= 30) throw new Error('Preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const req = route.request();
    requests.push(req.url());
    if (!req.url().startsWith(base+'/') || req.method() !== 'GET' || req.url().includes('?')) {
      errors.push('Unexpected request '+req.method()+' '+req.url());
      return route.abort();
    }
    return route.continue();
  });
  for (const [path,copy] of Object.entries(supportPages)) {
    const response = await page.goto(base+path+'/');
    assert.equal(response.status(),200);
    await page.locator('.support h1').waitFor();
    assert.equal(await page.locator('.support h1').textContent(),copy.title);
    assert.equal(await page.locator('.footer nav a[aria-current]').getAttribute('href'),path+'/');
    // Check both the first layout after a resize and the settled nav.
    for (const width of [320,390,1360]) {
      await page.setViewportSize({width,height:768});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false,path+' at '+width);
      await page.locator(width>1080?'.workspace-bar':'.small-top').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false,path+' after resize to '+width);
    }
    if (path === '/privacy') {
      // Simulate the desktop header persisting until the matchMedia callback.
      // Wider Linux text metrics previously pushed the theme switch to 332px.
      const delayed=await browser.newPage({viewport:{width:1360,height:768}});
      await delayed.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
      await delayed.addInitScript(()=>{
        const original=MediaQueryList.prototype.addEventListener;
        MediaQueryList.prototype.addEventListener=function(type,...rest) {
          if(type==='change' && this.media.includes('1080px')) return;
          return original.call(this,type,...rest);
        };
      });
      await delayed.goto(base+'/privacy/');
      await delayed.locator('.workspace-bar').waitFor();
      await delayed.setViewportSize({width:320,height:768});
      assert.equal(await delayed.locator('.workspace-bar').count(),1);
      assert.ok(await delayed.locator('.workspace-bar').isHidden());
      assert.equal(await delayed.evaluate(()=>document.documentElement.scrollWidth),320);
      await delayed.close();
    }
    if (path === '/faq') {
      await page.locator('.support details summary').first().click();
      await page.locator('.support details p').first().waitFor();
      await page.getByLabel('Use dark mode').click();
    }
  }
  await page.goto(base+'/help/#extension');
  const input = page.getByLabel('Verify extension ZIP');
  await input.waitFor();
  await page.waitForFunction(() => scrollY > 0);
  const access=page.locator('#extension .submission-access');
  await access.locator('summary').click();
  assert.match(await access.innerText(),/No approved employers yet/);
  assert.equal(await access.getByRole('link').getAttribute('rel'),'noopener noreferrer');
  const before = requests.length;
  await input.setInputFiles('dist/aspirantsforyou-extension.zip');
  await page.getByText('Checksum matches this build.').waitFor();
  await input.setInputFiles({name:'marker.zip',mimeType:'application/zip',buffer:Buffer.from('CAREERKIT_TEST_ZIP')});
  await page.getByText(/Checksum mismatch/).waitFor();
  assert.equal(requests.length,before);
  const roles = page.locator('.support-links a[href*="/jobs/role/"]');
  const route = await roles.count() ? await roles.first().getAttribute('href') : null;
  if (route) {
    const defaults = jobLanding(route);
    await page.goto(base+route);
    await page.locator('.job-title').first().waitFor();
    assert.equal(await page.locator('h1').textContent(),defaults.title);
    assert.equal(await page.getByLabel('Job role',{exact:true}).inputValue(),defaults.role);
    assert.ok(requests.some(url=>url.endsWith('/worldwide-search.json')));
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    assert.equal(await page.getByLabel('Job role',{exact:true}).inputValue(),'');
    assert.equal(await page.locator('h1').textContent(),'Find a job worth applying for');
  }
  // The home page motion lands once, never widens the page and respects reduced motion.
  await page.goto(base+'/');
  await page.locator('.hero-plane.landed').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Home motion fits the page');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.reload();
  await page.locator('.hero-plane').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('.hero-plane').getAttribute('class'),'hero-plane');
  await page.emulateMedia({reducedMotion:null});
  assert.deepEqual(errors,[]);
  console.log('Support pages, local ZIP verification and job collection checks passed.',route || 'No published role collection.');
} finally {
  await browser?.close();
  preview.kill();
}
