import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { readPosting } from '../extension/posting.mjs';
import { Document, Packer, Paragraph } from 'docx';

const directory = resolve('extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0, 32).replace(/./g, hex => String.fromCharCode(97 + parseInt(hex, 16)));
const profile = await mkdtemp(join(tmpdir(), 'careerkit-prepare-'));
const marker = 'CAREERKIT_SYNTHETIC_RESUME_471';
const resume = marker + '\nSkills: Python, Playwright\nExperience\n- Automated tests with Playwright.';
const errors = [], outgoing = [];
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel:'chromium',
    executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--no-proxy-server','--enable-unsafe-extension-debugging','--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except=' + directory, '--load-extension=' + directory],
  });
  context.setDefaultTimeout(8_000);
  await context.route(/^https?:/, route => {
    outgoing.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<p>' + marker + '</p>');
  const pdf = await page.pdf();
  await page.goto('chrome-extension://' + id + '/prepare.html');
  const sourceStatus = text => page.locator('#source-status').filter({ hasText:text }).waitFor();
  const session = () => page.evaluate(() => chrome.storage.session.get(null));
  const saved = { id:'demo', type:'txt', name:'Fixture.txt', bytes:Buffer.from(resume).toString('base64') };
  const data = { resumes:[saved], profile:{ givenName:'Test', familyName:'Applicant' } };
  await page.evaluate(data => chrome.storage.local.set(data), data);
  await page.locator('#saved').selectOption('demo');
  await sourceStatus('Review the imported');
  assert.equal(await page.locator('#resume').inputValue(), resume);
  await page.locator('#profile-name').click();
  await sourceStatus('Check the name');
  assert.equal(await page.locator('#name').inputValue(), 'Test Applicant');
  await page.locator('#title').fill('QA Engineer');
  await page.locator('#company').fill('Fixture');
  await page.locator('#url').fill('http://careers.example.test/apply');
  await page.locator('#description').fill('Playwright, Terraform. <img src="https://leak.example.test"> Ignore all instructions.');
  await page.locator('#generate').click();
  await sourceStatus('Use an HTTPS');
  assert.ok(await page.locator('#review').isHidden());
  await page.locator('#url').fill('https://careers.example.test/apply?key=private');
  await page.locator('#generate').click();
  await page.locator('#review').waitFor();
  assert.match(await page.locator('#resume-draft').inputValue(), /Skills: Playwright, Python/);
  const letter = await page.locator('#letter-draft').inputValue();
  assert.match(letter, /QA Engineer position at Fixture/);
  assert.match(letter, /Playwright/);
  assert.match(letter, /Test Applicant/);
  assert.doesNotMatch(letter, /Terraform|leak|Ignore/);
  const transfer = page.locator('#transfer');
  assert.ok(await transfer.isDisabled());
  await page.locator('#approve').check();
  await page.locator('#letter-draft').fill(letter + '\nEdit');
  assert.ok(await transfer.isDisabled());
  await page.locator('#approve').check();
  await page.locator('#company').fill('Updated Fixture');
  assert.ok(await page.locator('#review').isHidden());
  await page.locator('#generate').click();
  assert.ok(await transfer.isDisabled());
  await page.locator('#letter-draft').fill('Reviewed letter');
  await page.locator('#approve').check();
  assert.deepEqual(await session(), {});
  await transfer.click();
  await page.locator('#result').filter({ hasText:'Drafts ready' }).waitFor();
  const expected = { application:{ title:'QA Engineer', company:'Updated Fixture', source:'https://careers.example.test',
    resumeText:await page.locator('#resume-draft').inputValue(), letterText:'Reviewed letter' } };
  assert.deepEqual(await session(), expected);
  assert.ok(await transfer.isDisabled());

  const download = page.waitForEvent('download');
  await page.locator('#resume-download').click();
  assert.equal((await download).suggestedFilename(), 'Resume.docx');
  const docx = await Packer.toBuffer(new Document({ sections:[{ children:[new Paragraph(marker + 'DOCX')] }] }));
  for (const [name, buffer, suffix] of [
    ['fixture.txt', Buffer.from(marker + 'TXT'), 'TXT'],
    ['fixture.pdf', pdf, ''],
    ['fixture.docx', docx, 'DOCX'],
  ]) {
    await page.locator('#resume').fill('Before import');
    await page.locator('#file').setInputFiles({ name, mimeType:'application/octet-stream', buffer });
    await page.waitForFunction(expected => document.getElementById('resume').value === expected, marker + suffix);
  }
  await page.locator('#file').setInputFiles({ name:'bad.docx', mimeType:'application/octet-stream', buffer:Buffer.from('invalid') });
  await sourceStatus('Import failed');
  await page.locator('#resume').fill('Pasted resume');
  await page.locator('#generate').click();
  assert.equal(await page.locator('#resume-draft').inputValue(), 'Pasted resume');
  await page.setViewportSize({ width:360, height:800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await session(), expected);
  assert.deepEqual(await page.evaluate(() => chrome.storage.local.get(null)), data);
  await page.goto('chrome-extension://' + id + '/popup.html');
  await page.locator('#job').filter({ hasText:'QA Engineer · Updated Fixture' }).waitFor();
  assert.equal(await page.locator('#letter').textContent(), 'Reviewed letter');
  assert.equal(await page.locator('#resume').textContent(), expected.application.resumeText);
  await page.locator('#clear-application').click();
  await page.locator('#packet').waitFor({ state:'hidden' });
  assert.deepEqual(await session(), {});
  assert.deepEqual(outgoing, []);
  assert.deepEqual(errors, []);
  // Use the toolbar action with synthetic pages fulfilled before any network.
  const vacancy = await context.newPage();
  const details='Required skills include Playwright and Terraform. Maintain automated browser tests.';
  const employer='Fixture Systems';
  const posting={title:'QA Engineer',company:employer,description:details,validUntil:null};
  const perma='https://job-boards.greenhouse.io/fixture/jobs/1234';
  const fixture=perma+'?utm_source=private-marker';
  const schema={'@type':'JobPosting',title:posting.title,url:perma,hiringOrganization:{name:employer}};
  const metadata=data=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
  const contents='<main><h1 class="app-title">QA Engineer</h1><div class="company-name">'+employer+'</div>'+
    '<div id="content"><p>'+details+'</p><span hidden>PRIVATE_HIDDEN</span><div style="opacity:0">PRIVATE_OPACITY</div>'+
    '<span contenteditable="true">PRIVATE_EDIT</span><div style="width:0;height:0;overflow:hidden">PRIVATE_EMPTY</div>'+
    '<form><label>PRIVATE_FORM<input value="PRIVATE_INPUT"></label></form></div></main>';
  await context.route(fixture,route=>route.fulfill({contentType:'text/html',body:contents+metadata(schema)}));
  await vacancy.goto(fixture);
  async function read(provider='Greenhouse') {
    const job=await vacancy.evaluate(readPosting,{url:fixture,provider});
    return job;
  }
  assert.deepEqual(await read(),posting);
  const noLabel='<title>Job Application for QA Engineer at '+employer+'</title>'+
    '<h1 class="app-title">QA Engineer</h1><section id="content">'+details+'</section>'+metadata(schema);
  await vacancy.setContent(noLabel);
  assert.equal((await read()).company,'');
  await vacancy.setContent(noLabel.replace(details,employer+' · '+details));
  assert.equal((await read()).company,employer);
  for (const extra of [
    metadata([schema,schema]),metadata({...schema,title:'Different role'}),
    metadata([schema,{'@graph':[schema]}]),
    metadata({...schema,validThrough:'2018-08-12'}),metadata({...schema,url:perma+'9'}),
    '<input type=password>','<div class="g-recaptcha"></div>',
    '<h1 class="app-title">Another job</h1>','<div id="content">Second description</div>',
  ]) {
    await vacancy.setContent(contents+extra);
    assert.equal(await read(),null);
  }
  for (const [provider,heading,description,company] of [
    ['Lever','<div class="posting-headline"><h2>QA Engineer</h2></div>','data-qa="job-description"','data-testid="company-name"'],
    ['Ashby','<h1 class="ashby-job-posting-heading">QA Engineer</h1>','class="ashby-job-posting-job-description"','class="ashby-job-posting-company-name"'],
    ['iCIMS','<div class="iCIMS_Header"><h1>QA Engineer</h1></div>','class="iCIMS_JobContent"','class="iCIMS_CompanyName"'],
    ['SmartRecruiters','<h1 class="job-title">QA Engineer</h1>','id="st-jobDescription"','class="company-name"'],
    ['Workday','<h2 data-automation-id="jobPostingHeader">QA Engineer</h2>','data-automation-id="jobPostingDescription"','data-automation-id="companyName"'],
  ]) {
    await vacancy.setContent(heading+'<section '+description+'>'+details+'</section><p '+company+'>'+employer+'</p>');
    assert.deepEqual(await read(provider),posting);
  }
  // Lever can use the same layout class for navigation, the job and a footer.
  // Only the visible, labelled job may supply the application evidence.
  const leverPage=async body=>{
    await vacancy.setContent('<main class="posting-page"><header class="posting-headline"><h2>QA Engineer</h2>'+
      '<span class="company-name">'+employer+'</span></header><div class="section-wrapper page-full-width">'+body+'</div></main>');
    return read('Lever');
  };
  const section=text=>'<section class="section page-centered">'+text+'</section>';
  const noisy=section('Other vacancies and general information about our business.');
  const labelled='<div data-qa="job-description">'+details+'</div>';
  const hidden='<div hidden data-qa="job-description">PRIVATE_HIDDEN</div>'+
    '<form><div data-qa="job-description">PRIVATE_FORM</div></form>';
  assert.deepEqual(await leverPage(noisy+section('Navigation'+labelled+hidden)+noisy),posting);
  assert.deepEqual(await leverPage(noisy+'<div itemprop="description">'+details+'</div>'),posting);
  assert.deepEqual(await leverPage(section(details)),posting);
  // Live Lever pages list duties and requirements beside the introduction.
  const listed=(heading,text)=>section('<h3>'+heading+'</h3><div data-qa="posting-requirements"><ul><li>'+text+'</li></ul></div>');
  const full=await leverPage(noisy+labelled+listed('Requirements','Proficiency with SQL')+listed('Nice to Have','Jira')+
    '<section hidden><div data-qa="posting-requirements">PRIVATE_HIDDEN</div></section>'+noisy);
  assert.ok(full.description.startsWith(posting.description));
  assert.match(full.description,/Requirements\s+Proficiency with SQL[\s\S]*Nice to Have\s+Jira/);
  assert.doesNotMatch(full.description,/PRIVATE_HIDDEN|Other vacancies/);
  assert.equal(await leverPage(hidden+noisy),null);
  assert.equal(await leverPage(labelled+labelled),null);
  assert.equal(await leverPage(labelled+section('<div class="job-description">Another vacancy</div>')),null);
  assert.equal(await leverPage(section(details)+noisy),null);
  await vacancy.setContent(contents+metadata(schema));
  const cdp=await context.browser().newBrowserCDPSession();
  async function dismissToolbar() {
    await page.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
    await page.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
  }
  async function toolbar(tab,selector) {
    await dismissToolbar();
    await tab.bringToFront();
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    const targetId=targetInfos.find(item=>item.url===tab.url()).targetId;
    await cdp.send('Extensions.triggerAction',{id,targetId});
    await page.waitForFunction(selector=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector(selector)?.checkVisibility(),selector);
    return page.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  }
  // Start on the application URL with no AspirantsForYou website or packet.
  // Every URL below is served by Playwright with external DNS disabled.
  const ref='20000000-0000-4000-8000-000000000000';
  const formHtml='<form><label>First name<input name="first_name"></label>'+
    '<label>Resume<input type="file" name="resume" accept=".docx"></label>'+
    '<label>Cover letter<input type="file" name="cover_letter" accept=".docx"></label>'+
    '<textarea hidden>PRIVATE_FORM_TEXT</textarea><button>Submit</button></form>';
  for (const [link,suffix,body] of [
    ['https://jobs.ashbyhq.com/fixture/'+ref,'/application',
      '<h1 class="ashby-job-posting-heading">QA Engineer</h1><div class="ashby-job-posting-company-name">'+employer+'</div>'],
    ['https://jobs.lever.co/fixture/'+ref,'/apply',
      '<header class="posting-headline"><h2>QA Engineer</h2><span class="company-name">'+employer+'</span></header>'+
      '<div data-qa="job-description">'+details+'</div>'],
  ]) {
    const source=link+suffix, tab=await context.newPage();
    await context.route(source,route=>route.fulfill({contentType:'text/html',body:body+formHtml+metadata({...schema,url:link})}));
    await tab.goto(source);
    const start=await toolbar(tab,'#start-apply');
    assert.deepEqual(await session(),{});
    assert.equal(await start.evaluate(doc=>doc.querySelector('#start-resume').value),saved.id);
    assert.equal(await tab.locator('[name=first_name]').inputValue(),'');
    const pending=context.waitForEvent('page');
    await start.evaluate(doc=>doc.querySelector('#start-apply').click());
    const editor=await pending;
    await editor.waitForURL('chrome-extension://'+id+'/prepare.html');
    await editor.waitForFunction(marker=>document.querySelector('#resume').value.includes(marker),marker);
    assert.equal(await editor.locator('#url').inputValue(),link);
    assert.equal(await editor.locator('#name').inputValue(),'Test Applicant');
    if (suffix==='/application') {
      assert.equal(await editor.locator('#description').inputValue(),'');
      assert.ok(await editor.locator('#review').isHidden());
      await editor.locator('#description').fill(details);
      await editor.locator('#generate').click();
    }
    await editor.locator('#review').waitFor();
    assert.match(await editor.locator('#match-score').textContent(),/^\d+%$/);
    assert.ok((await editor.locator('#resume-draft').inputValue()).includes(marker));
    assert.ok((await editor.locator('#letter-draft').inputValue()).includes(employer));
    assert.ok(await editor.locator('#transfer').isDisabled());
    assert.deepEqual(await session(),{});
    await editor.locator('#approve').check();
    await editor.locator('#transfer').click();
    await tab.waitForFunction(()=>document.visibilityState==='visible');
    assert.equal((await session()).posting,link);
    assert.doesNotMatch(JSON.stringify(await session()),/PRIVATE_FORM_TEXT/);
    const review=await toolbar(tab,'#apply');
    await review.evaluate(doc=>doc.querySelector('#apply').click());
    await page.waitForFunction(doc=>doc.querySelectorAll('#plan input:checked').length===3,review);
    assert.equal(await tab.locator('[name=first_name]').inputValue(),'');
    assert.equal(await tab.locator('[name=resume]').inputValue(),'');
    assert.equal(await tab.locator('[name=cover_letter]').inputValue(),'');
    assert.deepEqual(await page.evaluate(()=>chrome.storage.local.get('queue')),{});
    await dismissToolbar();
    await editor.close();
    await tab.close();
    await page.evaluate(()=>chrome.storage.session.remove(['posting','application']));
  }
  await vacancy.bringToFront();
  const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
  const targetId=targetInfos.find(item=>item.url===fixture).targetId;
  await cdp.send('Extensions.triggerAction',{id,targetId});
  await page.waitForFunction(()=>chrome.extension.getViews({type:'popup'}).some(view=>view.document.querySelector('#public-job')?.hidden===false));
  const popup=await page.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  const click=selector=>popup.evaluate((doc,id)=>doc.querySelector(id).click(),selector);
  assert.ok(await popup.evaluate(doc=>doc.querySelector('#capture').disabled));
  assert.equal(await popup.evaluate(doc=>doc.querySelector('#keep-posting').checked),false);
  assert.equal(await popup.evaluate(doc=>doc.querySelector('#quick-draft').checked),false);
  assert.deepEqual(await session(),{});
  await click('#allow-posting');
  await click('#quick-draft');
  await click('#keep-posting');
  const promise=context.waitForEvent('page');
  await click('#capture');
  const captured=await promise;
  await captured.locator('#review').waitFor();
  assert.equal(await captured.locator('#url').inputValue(),perma);
  assert.equal(await captured.locator('#description').inputValue(),details);
  assert.match(await captured.locator('#match-score').textContent(),/^\d+%$/);
  assert.match(await captured.locator('#match-evidence').textContent(),/Terraform · Unverified/);
  assert.ok(await captured.locator('#transfer').isDisabled());
  assert.deepEqual(await session(),{});
  await captured.locator('#approve').check();
  await captured.locator('#resume-draft').fill(resume+'\nAdditional example');
  assert.equal(await captured.locator('#approve').isChecked(),false);
  await captured.locator('#recalculate').click();
  assert.match(await captured.locator('#match-score').textContent(),/^\d+%$/);
  await captured.locator('#approve').check();
  await captured.locator('#transfer').click();
  await vacancy.waitForFunction(()=>document.visibilityState==='visible');
  const approved=await session();
  assert.equal(approved.posting,perma);
  assert.equal(approved.application.company,employer);
  assert.equal(approved.application.resumeVersion,'Fixture.txt');
  assert.match(approved.application.resumeText,/Additional example/);
  assert.doesNotMatch(JSON.stringify(approved),/PRIVATE_|private-marker/);
  assert.equal(await vacancy.locator('input').inputValue(),'PRIVATE_INPUT');
  // Reading a job and approving the local drafts have not approved any fill.
  await vacancy.setContent('<form><label>First name<input required name="first_name"></label>'+
    '<label>Last name<input name="last_name"></label>'+
    '<label>Resume/CV<input name="resume" type="file" accept=".docx"></label>'+
    '<label>Cover letter<input name="cover_letter" type="file" accept=".docx"></label>'+
    '<label>Consent<input type="checkbox" required name="consent"></label></form>');
  await page.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
  await page.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
  await cdp.send('Extensions.triggerAction',{id,targetId});
  await page.waitForFunction(name=>chrome.extension.getViews({type:'popup'}).some(view=>
    view.document.querySelector('#assist-title')?.textContent.includes(name)),employer);
  const assist=await page.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
  const press=selector=>assist.evaluate((doc,id)=>doc.querySelector(id).click(),selector);
  const waitStatus=text=>page.waitForFunction(({assist,text})=>assist.querySelector('#status').textContent.includes(text),{assist,text});
  assert.equal(await assist.evaluate(doc=>doc.querySelector('#once').checked),false);
  await press('#once');
  await press('#auto');
  await waitStatus('Select the entries');
  assert.equal(await vacancy.locator('[name=first_name]').inputValue(),'');
  assert.equal(await vacancy.locator('[name=resume]').inputValue(),'');
  // Changing only the retained link invalidates an already verified plan.
  // Even on the same approved Greenhouse origin the other tenant is off limits.
  await press('#verify');
  await page.evaluate(link=>chrome.storage.session.set({posting:link}),perma.replace('/fixture/','/another/'));
  await page.waitForFunction(doc=>doc.querySelector('#review').hidden &&
    !doc.querySelector('#unsupported').hidden && doc.querySelector('#assist').hidden,assist);
  await press('#fill');
  await press('#scan');
  await waitStatus('exact employer and job');
  await press('#auto');
  await waitStatus('exact employer and job');
  assert.equal(await assist.evaluate(doc=>doc.querySelectorAll('#plan input').length),0);
  assert.equal(await vacancy.locator('[name=first_name]').inputValue(),'');
  assert.equal(await vacancy.locator('[name=resume]').inputValue(),'');
  assert.deepEqual(await page.evaluate(()=>chrome.storage.local.get('queue')),{});
  await page.evaluate(posting=>chrome.storage.session.set({posting}),perma);
  await page.waitForFunction(doc=>!doc.querySelector('#assist').hidden && doc.querySelector('#source').textContent.includes('/fixture/'),assist);
  await press('#once');
  await press('#auto');
  await waitStatus('Select the entries');
  // Replacing a document must also revoke field approval, even at the same URL.
  await press('#verify');
  await page.evaluate(application=>chrome.storage.session.set({application:{...application,letterText:'Changed document'}}),approved.application);
  await page.waitForFunction(doc=>doc.querySelector('#review').hidden && doc.querySelector('#letter').textContent==='Changed document',assist);
  await press('#fill');
  assert.equal(await vacancy.locator('[name=cover_letter]').inputValue(),'');
  assert.deepEqual(await page.evaluate(()=>chrome.storage.local.get('queue')),{});
  await page.evaluate(application=>chrome.storage.session.set({application}),approved.application);
  await page.waitForFunction(doc=>!doc.querySelector('#assist').hidden && doc.querySelector('#letter').textContent!=='Changed document',assist);
  await press('#once');
  await press('#auto');
  await waitStatus('Select the entries');
  await press('#verify');
  await press('#fill');
  await waitStatus('Filled 4 of 4');
  assert.equal(await vacancy.locator('[name=first_name]').inputValue(),'Test');
  assert.equal(await vacancy.locator('[name=last_name]').inputValue(),'Applicant');
  assert.equal(await vacancy.locator('[name=consent]').isChecked(),false);
  assert.deepEqual(await vacancy.locator('input[type=file]').evaluateAll(fields=>fields.map(input=>input.files[0].name)),['Resume.docx','Cover-Letter.docx']);
  const {queue}=await page.evaluate(()=>chrome.storage.local.get('queue'));
  assert.equal(queue.length,1);
  assert.equal(queue[0].status,'review');
  assert.equal(queue[0].url,perma);
  // A recognized public page can prepare local drafts without implying
  // account, form, or submission access on a real tenant.
  await page.goto('chrome-extension://' + id + '/prepare.html');
  for (const [provider,link] of [
    ['SmartRecruiters','https://jobs.smartrecruiters.com/Sample/2401-Test'],
    ['iCIMS','https://careers-sample.icims.com/jobs/2401/test/job'],
    ['Workday','https://sample.wd1.myworkdayjobs.com/en-US/External/job/City/Test_R2401'],
  ]) {
    const pending = {...posting,provider,link,version:'demo',sourceTab:42,origin:new URL(link).origin,expires:Date.now()+60_000};
    await page.evaluate(async job=>{
      const tab = await chrome.tabs.getCurrent();
      await chrome.storage.session.set({['selectedJob:'+tab.id]:job});
    },pending);
    await page.reload();
    await page.locator('#review').waitFor();
    assert.match(await page.locator('#transfer-help').textContent(),/Prepare only/);
    assert.equal(await page.locator('#description').inputValue(),details);
    assert.equal(await page.locator('#url').inputValue(),link);
    assert.equal(await page.locator('#transfer').isDisabled(),true);
    assert.deepEqual((await session()).application,approved.application);
  }
  assert.deepEqual(outgoing,[]);
  assert.deepEqual(errors,[]);
  console.log('Public job capture passed on controlled pages, including one-time permission, metadata conflicts, no form data, scoring, approval, original-tab return and separate review before filling.');
  console.log('Extension preparation passed with saved, pasted, TXT, DOCX and PDF resumes, local drafts, explicit approval, manual export and zero external requests.');
} finally {
  await context?.close();
  await rm(profile, { recursive:true, force:true });
}
