// Exercise the real deployed ZIP against the real built UI, using only a
// loopback server and an isolated browser profile.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173';
const temp = await mkdtemp(join(tmpdir(),'careerkit-package-'));
const directory = join(temp,'extension');
const marker = 'CAREERKIT_CHECK_19384';
const preview = spawn('python3',['scripts/local-preview.py','--port','4173'],{stdio:'ignore'});
let context;
try {
  const zip = unzipSync(await readFile('dist/careerkit-extension.zip'));
  assert.match(new TextDecoder().decode(zip['generated/site.js']), /127\.0\.0\.1:4173/, 'Run the paired check after a local build without CAREERKIT_ORIGIN.');
  for (const [name,bytes] of Object.entries(zip)) {
    assert.ok(!name.includes('..') && !name.startsWith('/'));
    const target = join(directory,name);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,bytes);
  }
  const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,h => String.fromCharCode(97+parseInt(h,16)));
  context = await chromium.launchPersistentContext(join(temp,'user'),{
    channel:'chromium', executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory],
  });
  context.setDefaultTimeout(10000);
  const blocked = [];
  await context.route(/^https?:/,route=>{
    const req = route.request();
    if (req.method() !== 'GET' || !req.url().startsWith(base+'/') || req.url().includes(marker) || req.postData()) {
      blocked.push('Unexpected transmission');
      return route.abort();
    }
    return route.continue();
  });
  const controls = await context.newPage();
  await controls.goto('chrome-extension://'+id+'/options.html');
  const site = await context.newPage();
  // The test never opens a live posting or uses a real applicant.
  const title = 'Fixture QA Engineer';
  const company = 'Example Hiring Fixture';
  await site.goto(base+'/apply/');
  await site.getByLabel('Job title', {exact:true}).fill(title);
  await site.getByLabel('Company', {exact:true}).fill(company);
  await site.getByLabel('Job description', {exact:true}).fill('Required skills include Python and SQL.');
  await site.getByLabel(/Job link/).fill('https://careers.example.test/posting/123');
  await site.getByRole('button',{name:'Start application'}).click();
  const dialog = site.getByRole('dialog');
  await dialog.getByLabel('Standard resume').fill(marker+'\nSkills\nPython, SQL');
  await dialog.getByRole('button',{name:'Prepare both documents'}).click();
  const share = dialog.getByRole('button',{name:'Share with extension'});
  assert.ok(await share.isDisabled());
  const approval = dialog.getByRole('checkbox', {name:/reviewed both documents/i});
  const packet = dialog.locator('#careerkit-approved-application');
  assert.equal(await packet.count(), 0);
  await approval.check();
  await share.click();
  assert.equal(await packet.count(), 1);
  assert.ok(await packet.isHidden(), 'Reviewed JSON must stay out of the layout.');
  const summary = dialog.locator('.share-summary');
  const summaryText = await summary.innerText();
  assert.ok(summaryText.includes(title) && summaryText.includes(company));
  assert.doesNotMatch(summaryText, /careerkit-application|resumeText|letterText|CAREERKIT_CHECK/);
  const expiry = Date.parse(await summary.locator('time').getAttribute('datetime'));
  assert.equal(expiry, Number(await packet.getAttribute('data-expires')));
  assert.ok(expiry > Date.now() && expiry <= Date.now()+60_000);
  await dialog.getByRole('button',{name:'End sharing'}).click();
  assert.equal(await packet.count(), 0);
  await share.click();
  await dialog.getByLabel('Cover letter').fill('A revised test letter for ' + title + '.');
  assert.equal(await packet.count(), 0);
  assert.ok(await share.isDisabled());
  await approval.check();
  await share.click();
  assert.ok(await packet.isHidden());
  const session = () => controls.evaluate(async () => (await chrome.storage.session.get('application')).application);
  assert.equal(await session(),undefined);
  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
  const { targetId } = targetInfos.find(t=>t.url === site.url());
  await cdp.send('Extensions.triggerAction',{id,targetId});
  await controls.waitForFunction(()=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#site')?.hidden === false);
  const popup = await controls.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  const click = selector => popup.evaluate((doc,selector)=>doc.querySelector(selector).click(),selector);
  await click('#import-site');
  await controls.waitForFunction(doc=>!doc.querySelector('#confirm-site').hidden,popup);
  assert.equal(await session(),undefined);
  assert.equal(await popup.evaluate(doc=>doc.querySelector('#import-job').textContent), title + ' · ' + company);
  assert.equal(await popup.evaluate(doc=>Date.parse(doc.querySelector('#import-expiry').dateTime)),
    Number(await packet.getAttribute('data-expires')));
  await click('#accept-site');
  // Wait for the actual popup to show the saved packet. An in-flight
  // chrome.storage read is a Promise and can pass a truthiness check early.
  await controls.waitForFunction(doc=>!doc.querySelector('#packet').hidden,popup);
  const approved = await session();
  assert.ok(approved, 'The confirmed application must be in session storage');
  assert.equal(approved.title,await dialog.locator('h2').textContent());
  assert.equal(approved.resumeText,await dialog.getByLabel('Tailored resume').inputValue());
  assert.equal(approved.letterText,await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue());
  assert.deepEqual(blocked,[]);
  console.log('Built site and extracted ZIP passed hidden packet, expiry, revocation, edited drafts and separate extension approval without external requests.');
} finally {
  preview.kill();
  await context?.close();
  await rm(temp,{recursive:true,force:true});
}
