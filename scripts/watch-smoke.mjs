// Single-application acceptance test. All career data is synthetic and the
// employer URL is fulfilled in the browser context before any network visit.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { validateApplication } from '../extension/validation.mjs';

const base = 'http://127.0.0.1:4203';
// Keep the long-link stress case, using only a synthetic board and role.
const employer = 'https://job-boards.greenhouse.io/fixture-'+'x'.repeat(415)+'/jobs/123';
const marker = 'ckwatch' + randomUUID().replaceAll('-','').slice(0,12);
const manual = 'Manual Canada check ' + marker;
const sponsorship = 'Manual sponsorship check ' + marker;
const email = marker + '@example.test';
const answer = 'My example ' + marker;
const title = 'Quality Assurance Engineer';
const company = 'Fixture Systems';
const description = 'Required: Playwright, SQL, Docker, Python, JavaScript and API testing.\nPreferred: Gatling.\nReference ' + marker;
const resume = [
  'Morgan Fields', email, 'Professional Summary', 'QA engineer with 6 years in QA.',
  'Skills', 'Excel, SQL, Playwright, Docker, Python, JavaScript, API tests',
  'Experience', 'QA Engineer · Example Lab',
  '• Built 42 Playwright tests for the checkout flow.',
  '• Automated SQL checks in Python for daily releases.',
  '• Created Docker environments for API tests.',
  '• Learning Gatling.',
].join('\n');
const baseId = createHash('sha256').update(resume).digest('hex');
const preview = spawn('python3',['scripts/local-preview.py','--port','4203'],{stdio:'ignore'});
let browser;
try {
  for (let i=0;;i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i>30 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context = await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block',acceptDownloads:true});
  context.setDefaultTimeout(10000);
  const failures = [];
  let allowed = false, opened = 0;
  context.on('weberror',()=>failures.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{failures.push('WebSocket opened');return socket.close();});
  await context.route('**/*',route=>{
    const request = route.request(), url = new URL(request.url()), headers = request.headers();
    if (request.method()!=='GET' || request.postData() || url.search || url.hash ||
        (request.url()+JSON.stringify(headers)).toLowerCase().includes(marker)) {
      failures.push('Private data, payload or unexpected request method');
      return route.abort();
    }
    if (request.url()===employer && allowed && !opened && request.isNavigationRequest() && !headers.referer && !headers.cookie) {
      opened++;
      return route.fulfill({status:200,contentType:'text/html',body:'<h1>Controlled application page</h1>'});
    }
    if (url.origin!==base || !/^\/(?:apply\/|application-tracker\/|assets\/[\w.-]+|favicon\.svg)$/.test(url.pathname)) {
      failures.push('Unexpected destination');
      return route.abort();
    }
    return route.continue();
  });

  const page = await context.newPage();
  const button = name=>page.getByRole('button',{name,exact:true});
  const records = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker') || '[]'));
  async function download(name,suffix) {
    const [file] = await Promise.all([page.waitForEvent('download'),button(name).click()]);
    assert.ok(file.suggestedFilename().endsWith(suffix));
    const bytes = await readFile(await file.path());
    await file.delete();
    return bytes;
  }

  await page.goto(base+'/apply/');
  await button('Use dark mode').click();
  await page.locator('html[data-theme="dark"]').waitFor();
  const bank = page.locator('.answer-bank');
  await bank.locator('summary').click();
  await bank.getByLabel('Import answer bank').setInputFiles({
    name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"profile":false}'),
  });
  await bank.getByRole('alert').waitFor();
  assert.match(await bank.getByRole('alert').innerText(),/valid AspirantsForYou answer bank/);
  for (const [name,value] of [
    ['Full name','Morgan Fields'],['Email',email],['Phone','555-0100'],['Canada work authorization',manual],
    ['Sponsorship needs',sponsorship],['Years per skill','Playwright | 4'],
    ['Reusable screening answers','Are you authorized to work in Canada? | Yes'],
  ]) await bank.getByLabel(name,{exact:true}).fill(value);
  await button('Save answers').click();
  assert.match(await bank.getByRole('alert').innerText(),/legal|eligibility/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:profile')),null);
  await bank.getByLabel('Reusable screening answers').fill('Which project are you proud of? | '+answer);
  await button('Save answers').click();
  await bank.getByRole('status').waitFor();
  await bank.locator('summary').click();

  await page.getByLabel('Job title',{exact:true}).fill(title);
  await page.getByLabel('Company',{exact:true}).fill(company);
  await page.getByLabel('Job description',{exact:true}).fill(description);
  await page.getByLabel('Job link').fill(employer);
  await button('Start application').click();
  const dialog = page.getByRole('dialog');
  const draft = dialog.getByRole('textbox',{name:'Tailored resume'});
  const letter = dialog.getByRole('textbox',{name:'Cover letter',exact:true});
  const approve = dialog.getByRole('checkbox',{name:/reviewed both documents/});
  const launch = button('Open Greenhouse form');
  await dialog.locator('input[type="file"]').setInputFiles({
    name:'damaged.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from('not an archive'),
  });
  await dialog.getByRole('alert').waitFor();
  assert.match(await dialog.getByRole('alert').innerText(),/Try pasting/);
  assert.ok(await button('Prepare both documents').isDisabled());
  await dialog.getByLabel('Standard resume').fill(resume);
  await button('Prepare both documents').click();
  await draft.waitFor();
  const resumeText = await draft.inputValue();
  const letterText = await letter.inputValue();
  assert.match(resumeText,/42 Playwright/);
  assert.match(letterText,/Fixture Systems/);
  assert.match(letterText,/Playwright|SQL|Docker/);
  assert.match(letterText,/Morgan Fields/);
  assert.doesNotMatch(letterText,/Gatling|ISTQB/);
  const report = dialog.locator('.match-panel');
  await report.getByText('Why this match?',{exact:true}).click();
  assert.ok(await report.locator('.match-evidence').count()>=6);
  assert.match(await report.innerText(),/Mentioned, verify the requirement · Learning Gatling/);
  const score = parseInt(await report.locator('.proof-header strong').innerText());
  const path=dialog.getByRole('list',{name:'Application progress'});
  assert.equal(await path.getByRole('button').count(),4);
  const jump=async (label,step)=>{
    const link=path.getByRole('button',{name:label,exact:true});
    await link.press('Enter');
    assert.equal(await link.getAttribute('aria-current'),'step');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.reviewStep),step);
  };
  await jump('Step 2 · Drafts','drafts');
  await jump('Step 1 · Match','match');
  await jump('Step 3 · Preview','preview');
  const finish=path.getByRole('button',{name:'Step 4 · Apply'});
  assert.ok(await finish.isDisabled());
  assert.ok(!await approve.isChecked());
  assert.deepEqual(await records(),[]);
  assert.equal(opened,0);
  const handoff=dialog.getByRole('region',{name:'Application preview'});
  assert.equal(await handoff.locator('dd').count(),0);
  assert.deepEqual(await handoff.locator('pre').allTextContents(),[resumeText.trim(),letterText.trim()]);
  assert.ok(score>70 && score<100);
  await report.getByText('Why this match?',{exact:true}).click();

  await dialog.locator('.form-help summary').first().click();
  for (const name of ['Resume PDF','Cover letter PDF','Export for extension','Open Greenhouse form']) assert.ok(await button(name).isDisabled());
  assert.equal(await approve.isChecked(),false);
  await approve.check();
  await button('Modern').click();
  const notice=dialog.getByText(/Template changed. Check the new layout/);
  await notice.waitFor();
  assert.equal(await approve.isChecked(),false);
  assert.ok(await launch.isDisabled());
  await dialog.locator('.doc-paper.modern').waitFor();
  await approve.check();
  await notice.waitFor({state:'hidden'});
  assert.match(await dialog.locator('#extension-storage').innerText(),/locked review in Tracker/);
  assert.deepEqual(await records(),[]);
  const restoreTracker=items=>page.evaluate(rows=>{
    if (!rows.length) localStorage.removeItem('careerkit:tracker');
    else localStorage.setItem('careerkit:tracker',JSON.stringify(rows));
  },items);
  // A user changing status in another page can pause a transfer before
  // files are generated. The ordinary document paths stay available.
  await restoreTracker([{id:'i',title:'Another job',company:'Another company',status:'Interview scheduled'}]);
  await button('Export for extension').click();
  await dialog.getByText(/Interview scheduled. Update its status/).waitFor();
  assert.ok(await button('Resume DOCX').isEnabled());
  assert.equal((await records()).length,1);
  await restoreTracker([]);
  assert.equal(await handoff.locator('dd').count(),0);
  assert.equal(await draft.isEditable(),true);

  const answers = dialog.locator('.answer-review');
  await answers.locator('summary').click();
  assert.ok((await answers.innerText()).includes(manual));
  assert.ok((await answers.innerText()).includes(sponsorship));
  await button('Omit Email').click();
  await button('Omit Phone').click();
  await button('Omit Which project are you proud of?').click();
  await button('Include reviewed answers').click();
  assert.equal(await approve.isChecked(),false);
  await approve.check();
  assert.deepEqual(await handoff.locator('dd').allTextContents(),['Morgan Fields','4']);
  await answers.locator('summary').click();
  await button('Restore Email').click();
  await button('Restore Which project are you proud of?').click();
  await answers.locator('summary').click();
  assert.equal(await approve.isChecked(),false);
  assert.ok(await launch.isDisabled());
  for (const width of [390,320,1366]) {
    await page.setViewportSize({width,height:900});
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),'Dialog overflow at '+width);
    assert.ok(await dialog.locator('.doc-paper').evaluate(el=>el.scrollWidth<=el.clientWidth),'Preview overflow at '+width);
  }
  await approve.check();
  for (const name of ['Resume PDF','Cover letter PDF']) {
    const bytes = await download(name,'.pdf');
    assert.equal(bytes.toString('ascii',0,5),'%PDF-');
    const pdf = await PDFDocument.load(bytes);
    assert.ok(pdf.getPageCount()>=1);
    assert.equal(pdf.getCreator(),'AspirantsForYou');
  }
  assert.deepEqual(await records(),[],'Ordinary document downloads must not create an application');
  const packet = JSON.parse(await download('Export for extension','.json'));
  const answersShown=await handoff.locator('dd').allTextContents();
  assert.deepEqual(answersShown,[...Object.values(packet.profile),...packet.answers.map(({value})=>value)]);
  assert.ok(!answersShown.includes(manual) && !answersShown.includes(sponsorship));
  await jump('Step 4 · Apply','finish');
  assert.equal(opened,0,'Step navigation must never launch an employer form');
  assert.equal(packet.version,2);
  assert.equal(validateApplication(packet).source,new URL(employer).origin);
  assert.ok(packet.jobId);
  assert.equal(await draft.isEditable(),false);
  assert.equal(await letter.isEditable(),false);
  assert.equal(packet.template,'modern');
  assert.equal(packet.resumeText,resumeText.trim());
  assert.equal(packet.letterText,letterText.trim());
  assert.ok(packet.resumeVersion.endsWith(baseId.slice(0,8)));
  assert.deepEqual(packet.profile,{name:'Morgan Fields',email});
  assert.deepEqual(packet.answers.map(item=>item.value),['4',answer]);
  assert.doesNotMatch(JSON.stringify(packet),/Manual Canada check|Manual sponsorship check|authorized to work/);
  assert.equal(opened,0);
  const reserved=await records();
  assert.equal(reserved.length,1);
  assert.equal(reserved[0].status,'Ready for review');
  assert.equal(reserved[0].pack.jobId,packet.jobId);
  assert.deepEqual(JSON.parse(await download('Export for extension','.json')),packet);
  assert.deepEqual(await records(),reserved,'Re-export must preserve the original reviewed record');
  await restoreTracker([{...reserved[0],status:'Submission unverified'}]);
  await button('Export for extension').click();
  await dialog.getByText(/This handoff has changed/).waitFor();
  await restoreTracker(reserved);
  assert.deepEqual(failures,[]);

  allowed = true;
  const [tab] = await Promise.all([context.waitForEvent('page'),dialog.getByRole('link',{name:'Open Greenhouse form'}).click()]);
  await tab.getByRole('heading',{name:'Controlled application page'}).waitFor();
  await tab.close();
  allowed = false;
  assert.equal(opened,1);
  const pending = await records();
  assert.equal(pending.length,1);
  assert.equal(pending[0].url,employer);
  assert.equal(await dialog.getByRole('link',{name:'Reopen posting'}).getAttribute('href'),employer);
  assert.equal(await launch.count(),0);
  assert.equal(pending[0].status,'Ready for review');
  assert.equal(pending[0].date,'');
  assert.equal(pending[0].score,String(score));
  const {at,baseId:storedId,...snapshot} = pending[0].pack;
  assert.equal(storedId,baseId);
  assert.ok(Number.isFinite(Date.parse(at)));
  const {kind,version,...sent} = packet;
  assert.deepEqual(snapshot,sent);
  assert.equal(await draft.isEditable(),false);
  assert.equal(await letter.isEditable(),false);
  assert.equal(await dialog.getByLabel('What happened on the employer site?').inputValue(),'reviewing');
  await button('Save outcome').click();
  await dialog.getByText(/Saved as Ready for review in Tracker/).waitFor();
  const [reviewing] = await records();
  assert.equal(reviewing.status,'Ready for review');
  assert.equal(reviewing.date,'');
  assert.equal(reviewing.timeline.at(-1).kind,'applicant');
  assert.deepEqual(reviewing.pack,pending[0].pack);
  assert.ok(await button('Save outcome').isDisabled());
  await dialog.getByLabel('What happened on the employer site?').selectOption('confirmed');
  await button('Save outcome').click();
  await dialog.getByText('You recorded this application as Applied.',{exact:true}).waitFor();
  const [confirmed] = await records();
  assert.equal(confirmed.status,'Applied');
  assert.match(confirmed.date,/^\d{4}-\d{2}-\d{2}$/);
  const {confirmation,...prior} = confirmed.pack;
  assert.equal(confirmation.kind,'applicant');
  assert.ok(Date.parse(confirmation.at)>=Date.parse(at));
  assert.deepEqual(prior,pending[0].pack);
  await dialog.getByRole('link',{name:/In Tracker/}).click();
  await page.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
  assert.deepEqual(await records(),[confirmed]);
  assert.deepEqual(failures,[]);
  console.log('One-job acceptance passed with scoped answers, local evidence, approval resets, mobile dark mode, both PDFs, v2 export, controlled handoff and applicant-reported receipt. No private requests.');
} finally {
  await browser?.close();
  preview.kill();
}
