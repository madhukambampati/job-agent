import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { strFromU8, unzipSync } from 'fflate';

const base = 'http://127.0.0.1:4198';
const preview = spawn('python3',['scripts/local-preview.py','--port','4198'],{stdio:'ignore'});
const marker = 'CAREERKIT_TRACKER_PRIVATE_1729';
const url = 'https://example.test/postings/'.padEnd(2048,'x');
let browser;
try {
  for (let i=0; ; i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i > 30) throw new Error('Local preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const page = await browser.newPage({viewport:{width:360,height:800},timezoneId:'UTC'});
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-13T17:00:00Z'));
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.route('**/*',route => {
    const request = route.request();
    if (!request.url().startsWith(base+'/') || request.method() !== 'GET' || request.url().includes(marker) || request.url().includes('?')) {
      errors.push('Unexpected request'); return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole('button',{name,exact:true});
  const upload = (name,data) => page.getByLabel(name,{exact:true}).setInputFiles({
    name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
  });
  const confirm = () => page.once('dialog',d => d.accept());
  const dialog = page.getByRole('dialog');
  const row = page.locator('.tracker-table tbody tr');
  const fits = async selector => assert.ok(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth));
  const download = async name => {
    const file = page.waitForEvent('download');
    await button(name).click();
    return readFile(await (await file).path(),'utf8');
  };
  async function add() {
    await button('Add application').click();
    await dialog.getByLabel('Job title').fill(marker);
    await dialog.getByLabel('Company',{exact:true}).fill('Synthetic company');
    await button('Save application').click();
  }
  await page.goto(base+'/application-tracker/');
  await page.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
  for (const width of [320,390,768,360]) {
    await page.setViewportSize({width,height:800});
    await fits('body');
    await fits('.tr-views');
    const bounds = await page.locator('.tr-views button').evaluateAll(items => items.map(item => item.getBoundingClientRect()));
    assert.equal(bounds.length,3);
    assert.ok(bounds.every(item => item.top === bounds[0].top && item.height <= 44), 'All view labels fit on one line');
  }
  assert.equal(await dialog.count(),0);
  await add();
  await row.filter({hasText:marker}).waitFor();
  await page.reload();
  await row.filter({hasText:marker}).waitFor();
  await add();
  await dialog.getByText('An application for this job already exists.').waitFor();
  await page.keyboard.press('Escape');
  await button('Edit').click();
  await dialog.getByRole('combobox',{name:'Status',exact:true}).selectOption('Interested');
  await dialog.getByText('More details').click();
  await dialog.getByLabel('Follow-up date').fill('2026-12-13');
  await dialog.getByLabel('Application link').fill(url);
  await dialog.getByLabel('Notes').fill('=SUM(1,2)');
  await dialog.getByLabel('Job source').fill('Example local board');
  await dialog.getByLabel('Salary and currency').fill('CAD 80,000 / year');
  await dialog.getByLabel('Submission method').fill('Manual');
  await dialog.getByLabel('Receipt reference').fill('=TEST()');
  await dialog.getByLabel('Next action').fill('Review the posting');
  await fits('.tr-editor');
  await button('Save application').click();
  await row.filter({hasText:'Interested'}).waitFor();
  await page.getByText('Due today').waitFor();
  await fits('.tracker-table');
  await fits('html');
  await page.getByLabel('Search records').fill('missing');
  await page.getByText('No matching applications').waitFor();
  await button('Clear filters').click();
  await page.getByLabel('Filter status').selectOption('Applied');
  await button('Clear filters').click();
  await button('Board').click();
  await page.locator('.tr-board').getByText(marker).waitFor();
  await button('Calendar').click();
  await page.locator('.tr-event').filter({hasText:marker}).waitFor();
  await fits('.calendar');
  await button('Next month').click();
  await page.getByText('No interviews or follow-ups this month.').waitFor();
  await button('List').click();
  await page.getByText('Backup and import').click();
  await fits('html');
  assert.match(await download('Export CSV'),/"'=SUM/);
  const backup = JSON.parse(await download('Backup JSON'));
  assert.equal(backup.records[0].title,marker);
  assert.equal(backup.records[0].url,url);
  assert.equal(backup.records[0].salary,'CAD 80,000 / year');
  assert.equal(backup.records[0].source,'Example local board');
  assert.deepEqual(backup.records[0].timeline.map(step=>step.status),['Saved','Interested']);
  assert.match(await download('Export CSV'),/"'=TEST\(\)"/);
  for (const status of ['Human verification required','Failed']) {
    await button('Edit').click();
    await dialog.getByRole('combobox',{name:'Status',exact:true}).selectOption(status);
    await dialog.getByLabel('Failure reason').fill('Synthetic issue');
    await button('Save application').click();
    await row.filter({hasText:status}).waitFor();
  }
  await button('Edit').click();
  await dialog.getByText('Application timeline').click();
  assert.equal(await dialog.locator('.tr-history li').count(),4);
  assert.equal(await dialog.getByLabel('Failure reason').inputValue(),'Synthetic issue');
  await fits('.tr-editor');
  await button('Cancel').click();
  confirm();
  await upload('Restore JSON',backup);
  await row.filter({hasText:'Interested'}).waitFor();
  await upload('Import extension outcomes',{version:1,kind:'careerkit-extension-outcomes',outcomes:[{title:marker,url,status:'confirmed'}]});
  await page.getByText(/extension outcome file is invalid/).waitFor();
  await row.filter({hasText:'Interested'}).waitFor();
  confirm();
  await upload('Import extension outcomes',{version:1,kind:'careerkit-extension-outcomes',outcomes:[{title:marker,url,status:'unverified'}]});
  await row.filter({hasText:'Submission unverified'}).waitFor();
  const legacyName='upload-acdc08567bc65432';
  const pack = {
    jobId:'synthetic-149',title:marker,company:'Synthetic company',sourceUrl:url,template:'modern',
    resumeText:'Test A\nSynthetic resume\n<script>Private</script>',letterText:'Synthetic letter',resumeVersion:legacyName+' · cafefeed',
    profile:{name:'Test Applicant'},answers:[{question:'Preferred shift?',value:'Morning'}],
    baseId:'abc123',at:'2026-12-13T13:00:00.000Z',
  };
  const reviewed = {version:1,records:[{...backup.records[0],pack,resume:legacyName,score:'0',status:'Ready for review'}]};
  confirm();
  await upload('Restore JSON',reviewed);
  await row.filter({hasText:'Ready for review'}).waitFor();
  // A receipt takes priority over a stale review label.
  assert.equal(await row.locator('.tr-ready').count(),0);
  assert.match(await row.innerText(),/Match 0%/);
  await page.setViewportSize({width:768,height:800});
  await page.getByRole('columnheader',{name:'Match',exact:true}).waitFor();
  assert.match(await row.innerText(),/0%/);
  await fits('.tracker-table');
  await page.setViewportSize({width:360,height:800});
  assert.match(await download('Export CSV'),/"Imported resume"/);
  await button('Edit').click();
  await dialog.getByText('More details').click();
  assert.equal(await dialog.getByLabel('Resume version').inputValue(),'Imported resume');
  assert.equal(await dialog.getByLabel('Application link').inputValue(),url);
  await dialog.getByText('Reviewed application',{exact:true}).click();
  await dialog.getByText('Listing source · example.test').waitFor();
  // This one may already have gone out, so Tracker does not ask for a new draft.
  assert.equal(await dialog.getByText(/This older draft says/).count(),0);
  assert.equal(await dialog.getByRole('link',{name:/Reopen posting/}).count(),0);
  assert.match(await dialog.innerText(),/Imported resume/);
  assert.doesNotMatch(await dialog.innerText(),/upload-|cafefeed/);
  assert.equal(await dialog.getByLabel('Reviewed resume').inputValue(),pack.resumeText);
  assert.equal(await dialog.getByLabel('Reviewed cover letter').inputValue(),pack.letterText);
  assert.equal(await dialog.getByLabel('Preferred shift?').inputValue(),'Morning');
  assert.equal(await dialog.getByLabel('Full name').inputValue(),'Test Applicant');
  assert.equal(await dialog.locator('script').count(),0);
  await fits('.tr-editor');
  await button('Save application').click();
  const at = '2026-12-13T14:00:00.000Z';
  const receipt = {kind:'observed',at};
  const outcome = {title:marker,url,status:'confirmed',jobId:pack.jobId,company:pack.company,at,confirmation:receipt,letterText:pack.letterText};
  async function importOutcome(data, message) {
    await upload('Import extension outcomes',{version:1,kind:'careerkit-extension-outcomes',outcomes:[data]});
    await page.getByText(message).waitFor();
  }
  await importOutcome({...outcome,jobId:'another-job'},/No matching tracker records/);
  await importOutcome({...outcome,confirmation:{kind:'click',at}},/extension outcome file is invalid/);
  await importOutcome({...outcome,letterText:'Different review'},/No matching tracker records/);
  await upload('Restore JSON',{version:1,records:[{...reviewed.records[0],pack:{...pack,confirmation:{kind:'observed',at:'Tuesday'}}}]});
  await page.getByText(/Check the reviewed application/).waitFor();
  await importOutcome({title:marker,url,status:'confirmed'},/No matching tracker records/);
  await row.filter({hasText:'Ready for review'}).waitFor();
  confirm();
  await importOutcome(outcome,'Extension outcomes imported.');
  await row.filter({hasText:'Applied'}).waitFor();
  await row.getByText('Extension receipt recorded').waitFor();
  const confirmed = JSON.parse(await download('Backup JSON'));
  assert.deepEqual(confirmed.records[0].pack,{...pack,confirmation:receipt});
  assert.equal(confirmed.records[0].resume,legacyName);
  assert.equal(confirmed.records[0].date,'2026-12-13');
  assert.equal(confirmed.records[0].notes,'=SUM(1,2)');
  assert.equal(confirmed.records[0].timeline.at(-1).kind,'extension');
  assert.equal(confirmed.records[0].timeline.at(-1).status,'Applied');
  assert.equal(confirmed.records[0].nextAction,'Review the posting');
  confirm();
  await upload('Restore JSON',confirmed);
  await page.getByText('Backup restored.').waitFor();
  await button('Edit').click();
  await dialog.getByText('Reviewed application',{exact:true}).click();
  await dialog.getByText(/Employer confirmation observed/).waitFor();
  await button('Cancel').click();
  // A restored, paused application needs a distinct, later receipt. No OTP,
  // browser tab reference or raw employer text is part of its timeline.
  const jobId='11111111-2222-4333-8444-555555555555';
  const publicUrl='https://jobs.lever.co/sample/66666666-7777-4888-8999-111111111111';
  const paused={
    ...reviewed.records[0],url:publicUrl,receipt:'',status:'Human verification required',
    pack:{...pack,sourceUrl:publicUrl,jobId},nextAction:'Enter the code on the employer site only.',
    timeline:[{kind:'progress',portal:'lever',reason:'mfa',status:'Human verification required',at:'2026-12-13T13:30:00.000Z'}],
  };
  // Manual handoff and file export must work from the list without opening Edit.
  const ready={...reviewed.records[0],source:'Lever',url:publicUrl,receipt:'',pack:paused.pack};
  confirm();
  await upload('Restore JSON',{version:1,records:[ready]});
  const form=page.locator('.tr-ready').getByRole('link',{name:'Open form'});
  await form.waitFor();
  assert.equal(await form.getAttribute('href'),publicUrl+'/apply');
  assert.equal(await form.getAttribute('rel'),'noopener noreferrer');
  assert.match(await row.innerText(),/No submission recorded/);
  assert.match(await row.innerText(),/Draft saved · No receipt yet/);
  assert.match(await row.innerText(),/without filling it/);
  const savedRecords=()=>page.evaluate(()=>localStorage.getItem('careerkit:tracker'));
  const before=await savedRecords();
  for (const width of [320,768,1280,360]) {
    await page.setViewportSize({width,height:800});
    await fits('.tracker-table');
    await fits('body');
  }
  assert.match(await download('Resume PDF'),/^%PDF/);
  assert.match(await download('Cover letter PDF'),/^%PDF/);
  const file=page.waitForEvent('download');
  await button('Resume DOCX').click();
  const docx=unzipSync(await readFile(await (await file).path()));
  const text=strFromU8(docx['word/document.xml']);
  assert.match(text,/Synthetic resume/);
  assert.doesNotMatch(text,/Synthetic letter|Preferred shift|Test Applicant/);
  await button('Board').click();
  assert.equal(await form.getAttribute('href'),publicUrl+'/apply');
  await fits('body');
  await button('List').click();
  assert.equal(await savedRecords(),before);
  await row.getByText('Already submitted?').click();
  await button('I submitted without confirmation').click();
  await row.getByText('Submission unverified').waitFor();
  assert.equal(await row.locator('.tr-ready').count(),0);
  assert.equal(JSON.parse(await savedRecords())[0].pack.confirmation,undefined);
  assert.doesNotMatch(await row.innerText(),/Sent|Applied/);
  const pinpoint='https://example.pinpointhq.com/en/postings/66666666-7777-4888-8999-111111111111';
  for (const [suffix,label] of [['','Open employer listing'],['/applications/new','Open form']]) {
    const destination=pinpoint+suffix;
    confirm();
    await upload('Restore JSON',{version:1,records:[{...ready,source:'Pinpoint',url:destination,pack:{...pack,sourceUrl:destination}}]});
    assert.equal(await row.getByRole('link',{name:label,exact:true}).getAttribute('href'),destination);
    assert.match(await row.innerText(),/Finish on Pinpoint/);
    assert.equal(await row.getByRole('button',{name:'Apply',exact:true}).count(),0);
  }
  await row.getByText('Already submitted?').click();
  await button('I received confirmation').click();
  await row.getByText('Reported by you').waitFor();
  assert.doesNotMatch(await row.innerText(),/Sent|Employer confirmed/);
  assert.equal(JSON.parse(await savedRecords())[0].pack.confirmation.kind,'applicant');
  assert.equal(await row.locator('.tr-ready').count(),0);
  const boardUrl='https://himalayas.app/companies/synthetic/jobs/example';
  confirm();
  await upload('Restore JSON',{version:1,records:[{...ready,source:'Himalayas',url:boardUrl,pack:{...pack,sourceUrl:boardUrl}}]});
  assert.equal(await row.getByRole('link',{name:'View on Himalayas'}).getAttribute('href'),boardUrl);
  assert.equal(await row.getByRole('link').count(),1);
  confirm();
  await upload('Restore JSON',{version:1,records:[{...ready,url,source:'Unknown',pack}]});
  await button('Copy title and company').waitFor();
  assert.equal(await row.getByRole('link').count(),0);
  await fits('.tracker-table');
  for (const host of ['himalayas.app','remoteok.com']) {
    const sourceUrl='https://'+host+'/jobs/sample';
    confirm();
    await upload('Restore JSON',{version:1,records:[{...reviewed.records[0],url:sourceUrl,pack:{...pack,sourceUrl}}]});
    await row.filter({hasText:'Ready for review'}).waitFor();
    await button('Edit').click();
    await dialog.getByText('Reviewed application',{exact:true}).click();
    await dialog.getByText('Listing source · '+host).waitFor();
    assert.equal(await dialog.locator('a').count(),0);
    await button('Cancel').click();
  }
  await upload('Restore JSON',{version:1,records:[paused,{title:'Alternate title',company:'Sample',status:'Saved',url:publicUrl+'/apply'}]});
  await page.getByText(/duplicates an earlier record/).waitFor();
  confirm();
  await upload('Restore JSON',{version:1,records:[paused]});
  await row.filter({hasText:'Human verification required'}).waitFor();
  await row.getByText('Lever · Verification code needed').waitFor();
  await button('Edit').click();
  await dialog.getByText('Application timeline').click();
  await dialog.getByText(/Lever · Verification code needed/).waitFor();
  await dialog.getByText('Reviewed application',{exact:true}).click();
  // Its draft carries a shortened name, so Tracker says to prepare it again.
  await dialog.getByText(/This older draft says Test A\. New drafts use your full name, Test Applicant\./).waitFor();
  const reopen=dialog.getByRole('link',{name:'Reopen posting on jobs.lever.co'});
  assert.equal(await reopen.getAttribute('href'),publicUrl+'/apply');
  assert.equal(await reopen.getAttribute('rel'),'noopener noreferrer');
  await button('Cancel').click();
  const report={...outcome,url:publicUrl,jobId};
  const earlier='2026-12-13T13:20:00.000Z';
  await importOutcome({...report,at:earlier,confirmation:{kind:'observed',at:earlier}},/No matching tracker records/);
  confirm();
  await importOutcome(report,'Extension outcomes imported.');
  await row.filter({hasText:'Applied'}).waitFor();
  const resolved=JSON.parse(await download('Backup JSON')).records[0];
  assert.deepEqual(resolved.timeline.map(event=>event.kind),['progress','extension']);
  assert.equal(resolved.nextAction,'');
  assert.deepEqual(resolved.pack.confirmation,receipt);
  const restore = fields => upload('Restore JSON',{version:1,records:[{title:marker,company:'Example',status:'Saved',...fields}]});
  await restore({timeline:[{kind:'extension',status:'Applied',at:'Tuesday'}]});
  await page.getByText(/Check the application timeline/).waitFor();
  await restore({url:'javascript:alert(1)'});
  await page.getByText(/unsafe application links/).waitFor();
  await restore({url:url+'x'});
  await page.getByText(/Application link exceeds 2048/).waitFor();
  await restore({url:url.slice(0,-1)+'é'});
  await page.getByText(/encoded application link exceeds 2048/).waitFor();
  await restore({followup:'9999-02-06'});
  await page.getByText(/Follow-up date.*four-digit year/).waitFor();
  await restore({score:101});
  await page.getByText(/Estimated match.*between 0 and 100/).waitFor();
  for (const score of [null,'']) {
    confirm();
    await restore({score});
    await page.getByText('Backup restored.').waitFor();
    await row.filter({hasText:'Example'}).waitFor();
    assert.match(await row.innerText(),/Match —/);
  }
  await page.setViewportSize({width:1280,height:800});
  await button('Edit').click();
  confirm();
  await button('Delete').click();
  await page.getByText('No applications yet').waitFor();
  confirm();
  await upload('Restore JSON',backup);
  await row.filter({hasText:'Synthetic company'}).waitFor();
  confirm();
  await button('Clear records').click();
  await page.getByText('No applications yet').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('careerkit:tracker')),'[]');
  await page.evaluate(() => localStorage.setItem('careerkit:tracker','[1,"bad",null]'));
  await page.reload();
  await page.getByText('No applications yet').waitFor();
  // Existing local versions may have been saved with a browser-generated upload ID.
  await page.evaluate(name=>localStorage.setItem('careerkit:resumes',JSON.stringify([
    {id:'old-version',name,text:'Synthetic resume for checking imported names.'}
  ])),legacyName);
  await page.goto(base+'/apply/');
  await page.locator('summary',{hasText:'My resume'}).first().click();
  const name=page.getByLabel('Resume name',{exact:true});
  const saved=page.getByLabel('Saved version');
  assert.equal(await name.inputValue(),'Imported resume');
  assert.equal(await saved.inputValue(),'old-version');
  assert.equal(await saved.locator('option:checked').textContent(),'Imported resume');
  await name.fill('QA Engineer');
  await button('Update resume').click();
  await page.getByText('Resume saved in this browser.').waitFor();
  assert.equal(await name.inputValue(),'QA Engineer');
  assert.equal(await saved.inputValue(),'old-version');
  const importResume = file=>page.getByLabel('Import a file').setInputFiles({
    name:file,mimeType:'text/plain',buffer:Buffer.from(marker+' synthetic resume.')
  });
  await importResume('upload-12345678.txt');
  await page.getByText(/The file has a generated name/).waitFor();
  assert.equal(await name.inputValue(),'Imported resume');
  await importResume('QA résumé.txt');
  await page.getByText(/Review the extracted text/).waitFor();
  assert.equal(await name.inputValue(),'QA résumé.txt');
  // A leftover draft of an applied job can be merged into it, after a question.
  await page.evaluate(()=>{
    const row=(id,status,more)=>({id,title:'Duplicate Analyst',company:'Fixture Board Inc',country:'Toronto',url:'https://'+id+'.example.test/job',status,
      resume:'',score:'',date:'',interview:'',followup:'',notes:'',recruiter:'',offer:'',source:'',salary:'',sponsorship:'',method:'',failureReason:'',nextAction:'',receipt:'',timeline:[],...more});
    localStorage.setItem('careerkit:tracker',JSON.stringify([row('board','Ready for review',{notes:'Ask about hours'}),row('employer','Applied',{company:'Fixture Board',date:'2026-12-30'})]));
  });
  await page.goto(new URL('/application-tracker/',page.url()).href);
  await page.getByText('Same job twice?').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  page.once('dialog',dialog=>dialog.accept());
  await button('Keep the Applied one').click();
  await page.getByText('Merged. One record left for this job.').waitFor();
  const merged=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.deepEqual(merged.map(row=>[row.id,row.status,row.notes]),[['employer','Applied','Ask about hours']]);
  assert.equal(await page.getByText('Same job twice?').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Tracker passed: editing, duplicate checks, filters, mobile list, board, calendar, CSV, restore, handoffs, local files, extension outcomes and privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
