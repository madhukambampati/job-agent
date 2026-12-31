// Simulate missing route bundles. No employer, submission or feed access.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';

async function checkApply(page,base,blocked) {
  const button = name=>page.getByRole('button',{name,exact:true});
  const field = name=>page.getByRole('textbox',{name,exact:true});
  const ready = async()=>{
    await field('Job title').waitFor();
    assert.equal(await button('One job').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('main h1').textContent(),'Apply');
  };
  await page.goto(base+'/apply/');
  await ready();
  await page.reload();
  await ready();
  assert.equal(blocked.size,0,'Apply requested an optional feature on startup');
  await button('Review queue').click();
  await page.getByText('Review queue is unavailable',{exact:true}).waitFor();
  assert.ok(blocked.has('auto-apply'));
  await button('Back to one job').click();
  await ready();

  const fields = {'Job title':'QA Analyst',Company:'Example Fixture','Job description':'Test the example checkout.'};
  for (const [label,value] of Object.entries(fields)) await field(label).fill(value);
  await button('Start application').click();
  await page.getByText('Application editor is unavailable',{exact:true}).waitFor();
  assert.ok(blocked.has('apply'));
  await button('Back to job').click();
  await ready();
  for (const [label,value] of Object.entries(fields)) assert.equal(await field(label).inputValue(),value);
}

const server = spawn('python3',['scripts/local-preview.py','--port','0'],{stdio:['ignore','pipe','ignore']});
let browser;
try {
  const lines = createInterface({input:server.stdout});
  const {value} = await lines[Symbol.asyncIterator]().next();
  const base = value?.match(/^AspirantsForYou preview: (http:\/\/127\.0\.0\.1:\d+)\/$/)?.[1];
  assert.ok(base,'Failed to start the loopback preview');
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});

  for (const scenario of ['delayed','failed','apply']) {
    const context = await browser.newContext({viewport:{width:1366,height:800},serviceWorkers:'block'});
    const errors = [];
    const blocked = new Set();
    const gate = Promise.withResolvers();
    let recovering = false, documents = 0, intercepted = 0, restored = 0;
    context.setDefaultTimeout(14000);
    context.on('weberror',event=>errors.push(event.error().message));
    await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close();});
    await context.route('**/*',async route=>{
      const req = route.request(), url = new URL(req.url());
      if (url.origin!==base || url.search || req.method()!=='GET' || req.postData() || req.headers().cookie ||
          !/^\/(?:autopilot\/|apply\/|assets\/[\w.-]+|favicon\.svg|flight\.svg)$/.test(url.pathname)) {
        errors.push('Unexpected request');
        return route.abort();
      }
      if (req.isNavigationRequest()) documents++;
      const optional = url.pathname.match(/^\/assets\/(auto-apply|apply|support)-[\w-]+\.js$/);
      if (scenario==='apply' && optional) {
        blocked.add(optional[1]);
        return route.abort('failed');
      }
      if (/^\/assets\/autopilot-page-[\w-]+\.js$/.test(url.pathname)) {
        if (recovering) restored++;
        else {
          intercepted++;
          if (scenario==='failed') return route.abort('failed');
          await gate.promise;
        }
      }
      return route.continue();
    });
    try {
      const page = await context.newPage();
      if (scenario==='apply') {
        await checkApply(page,base,blocked);
        assert.equal(documents,2,'Only the requested Apply reload should navigate');
        assert.deepEqual(errors,[]);
        assert.deepEqual(await context.cookies(),[]);
        console.log('Apply startup passed. Job entry survived unavailable queue and editor bundles.');
        continue;
      }
      const nav = page.getByRole('navigation',{name:'Main navigation'});
      const reload = page.getByRole('button',{name:'Reload Autopilot',exact:true});
      const setup = page.locator('main .autopilot .auto-grid');
      if (scenario==='delayed') await page.clock.install();
      await page.goto(base+'/autopilot/',{waitUntil:'commit'});
      if (scenario==='delayed') {
        await page.getByText('Loading Autopilot…',{exact:true}).waitFor();
        // Step past five seconds with the request still pending, then past six.
        await page.clock.fastForward(5000);
        assert.equal(await reload.isVisible(),false);
        await page.clock.fastForward(1100);
        await page.getByText('Autopilot is taking longer than usual',{exact:true}).waitFor();
      } else {
        await page.getByText('Couldn’t open Autopilot',{exact:true}).waitFor();
      }
      await reload.waitFor();
      assert.ok(intercepted>0);
      assert.ok(await reload.isEnabled());
      assert.ok(await nav.getByRole('link',{name:'Jobs',exact:true}).isVisible());
      await nav.getByRole('button',{name:'More tools'}).click();
      assert.equal(await nav.getByRole('link',{name:'Autopilot'}).getAttribute('aria-current'),'page');
      await page.keyboard.press('Escape');
      assert.equal(await setup.isVisible(),false);
      assert.equal(documents,1,'Unexpected automatic reload');

      if (scenario==='delayed') {
        // Complete the original request without clicking anything.
        gate.resolve();
      } else {
        await page.evaluate(()=>localStorage.setItem('careerkit:strongThreshold','83'));
        recovering = true;
        await Promise.all([page.waitForEvent('domcontentloaded'),reload.click()]);
      }
      await setup.waitFor();
      assert.equal(await reload.isVisible(),false);
      assert.equal(await page.locator('main h1').textContent(),'Autopilot');
      assert.equal(documents,scenario==='failed'?2:1);
      if (scenario==='failed') {
        assert.ok(restored>0,'Reload did not request a fresh route module');
        assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:strongThreshold')),'83');
      }
      assert.deepEqual(errors,[]);
      assert.deepEqual(await context.cookies(),[]);
    } finally {
      gate.resolve();
      await context.close();
    }
  }
  console.log('Autopilot startup passed. Delayed import recovered in place, failed import retained navigation and reloaded on request.');
} finally {
  await browser?.close();
  server.kill();
}
