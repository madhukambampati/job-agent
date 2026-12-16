// Controlled local profile, answer bank and default resume checks. Use only
// synthetic applicants in an isolated browser. No external requests allowed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const base='http://127.0.0.1:4263';
const server=spawn('python3',['scripts/local-preview.py','--port','4263'],{stdio:'ignore'});
const marker='CK_PROFILE_PRIVATE_1729';
const email='fixture+'+marker+'@example.test';
const resume='Taylor Rivers\n'+email+' | +1 (416) 555-0112\nToronto, ON | linkedin.com/in/ck-fixture | github.com/ck-fixture\nSkills\nPlaywright, SQL\nExperience\n• Built SQL checks for '+marker+'.';
let browser;
try {
  for(let i=0;;i++) {
    try { if ((await fetch(base+'/profile/')).ok) break; } catch {}
    if(i>30) throw new Error('Profile preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',()=>errors.push('Unexpected page error'));
  await page.route('**/*',route=>{
    const request=route.request();
    const url=new URL(request.url());
    if (request.method()!=='GET' || url.origin!==base || url.search || request.postData() ||
        !/^\/(?:(?:profile|apply|jobs)\/|(?:assets|feed)\/[\w./-]+|(?:favicon|flight)\.svg)$/.test(url.pathname) ||
        request.url().includes(marker) || JSON.stringify(request.headers()).includes(marker)) {
      errors.push('Unexpected request');return route.abort();
    }
    return route.continue();
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const label=name=>page.getByLabel(name,{exact:true});
  const summary=name=>page.locator('summary').filter({hasText:name});
  const stored=key=>page.evaluate(key=>JSON.parse(localStorage.getItem('careerkit:'+key)),key);
  const confirm=()=>page.once('dialog',dialog=>dialog.accept());
  // A click that opens window.confirm can return to Playwright before the
  // event handler finishes. Observe the result of the transaction as well.
  const saved=message=>page.locator('.pf-save [role=status]').filter({hasText:message}).waitFor();
  const backupInput=page.locator('.pf-import input');
  const restore=data=>backupInput.setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  const fits=async()=>{
    for (const selector of ['html','.profile-page','.pf-editor']) {
      assert.ok(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector+' overflows');
    }
  };
  await page.goto(base+'/profile/');
  await page.getByRole('heading',{name:'Profile',exact:true}).waitFor();
  await label('Profile label').fill('Quality engineering');
  await label('Upload resume').setInputFiles({name:'tiny.txt',mimeType:'text/plain',buffer:Buffer.from('Taylor Rivers\nSQL')});
  const notices=page.locator('.resume-start .notice');
  await notices.filter({hasText:/looks incomplete/}).waitFor();
  assert.ok(await button('Save as default').isEnabled());
  const letter=await PDFDocument.create();
  letter.addPage().drawText('Dear Hiring Manager,\nI am applying for the analyst role.\nTaylor Rivers',{x:50,y:700});
  await button('Change resume').click();
  await label('Upload resume').setInputFiles({name:'untitled.pdf',mimeType:'application/pdf',buffer:Buffer.from(await letter.save())});
  await notices.filter({hasText:/looks like a cover letter/}).waitFor();
  assert.equal(await stored('resumes'),null);
  await button('Change resume').click();
  await label('Upload resume').setInputFiles({name:'qa.txt',mimeType:'text/plain',buffer:Buffer.from(resume)});
  await notices.waitFor({state:'detached'});
  await summary(/Review details found/).click();
  assert.equal(await label('Email').inputValue(),'');
  await button('Use full name').click();
  await button('Use email').click();
  await button('Use phone').click();
  for (const [field,value] of [['City','Toronto'],['LinkedIn URL','https://linkedin.com/in/ck-fixture'],['GitHub URL','https://github.com/ck-fixture']]) {
    assert.equal(await label(field).inputValue(),'');
    await button('Use '+field.toLowerCase()).click();
    assert.equal(await label(field).inputValue(),value);
  }
  assert.equal(await label('Full name').inputValue(),'Taylor Rivers');
  assert.equal(await label('Email').inputValue(),email);
  assert.equal(await stored('profile'),null);
  assert.equal(await stored('resumes'),null);
  await summary('Career history').click();
  await label('Employment history').fill(marker+' — <script>privateText()</script>');
  await label('Skills').fill('SQL, Playwright');
  await summary('Job preferences').click();
  await label('Preferred locations').fill('Toronto');
  await label('Work authorization').fill('Review at application time');
  await summary('Screening answers').click();
  await page.getByRole('textbox',{name:'Screening answers',exact:true}).fill('What is your passport number? | Never store');
  await button('Save profile').click();
  await page.getByRole('alert').filter({hasText:/sensitive/}).waitFor();
  assert.equal(await stored('profile'),null);
  await page.getByRole('textbox',{name:'Screening answers',exact:true}).fill('Preferred shift? | Morning');
  await button('Save profile').click();
  await page.getByText(/Profile saved/).waitFor();
  assert.equal((await stored('profile')).email,email);
  assert.equal((await stored('profile')).employment,undefined);
  assert.equal(await stored('resumes'),null,'Profile save must not persist a session-only resume.');
  async function saveResume(name) {
    await button('Save as default').click();
    await label('Resume name').fill(name);
    await button('Save and set default').click();
    await page.getByText('Default in this browser',{exact:true}).waitFor();
  }
  await saveResume('QA version');
  const first=await stored('defaultResumeId');
  assert.ok(first);
  await button('Change resume').click();
  await button('Paste resume').click();
  await label('Paste resume text').fill(resume+'\nData project');
  await button('Use this resume').click();
  await saveResume('Data version');
  assert.equal((await stored('resumes')).length,2);
  assert.notEqual(await stored('defaultResumeId'),first);
  await button('Change resume').click();
  await page.getByRole('combobox',{name:'Saved resume',exact:true}).selectOption(first);
  await button('Set as default').click();
  assert.equal(await stored('defaultResumeId'),first);
  for (const width of [1366,768,390,320]) {
    await page.setViewportSize({width,height:820});
    await fits();
  }
  await page.setViewportSize({width:1280,height:900});
  await button('Use dark mode').click();
  await fits();
  await button('New profile').click();
  assert.equal(await label('Profile label').evaluate(input=>input===document.activeElement),true);
  assert.equal(await label('Email').inputValue(),'');
  await label('Profile label').fill('Second profile');
  await label('Full name').fill('Casey Example');
  assert.equal(await label('Profile label').inputValue(),'Second profile');
  assert.equal(await label('Full name').inputValue(),'Casey Example');
  assert.equal(await label('Full name').evaluate(input=>input===document.activeElement),true);
  confirm();
  await button('Save and use profile').click();
  await saved('Profile saved.');
  assert.equal((await stored('profile')).name,'Casey Example');
  assert.equal(await stored('resumes'),null);
  assert.equal(await stored('defaultResumeId'),null);
  confirm();
  await page.getByRole('button',{name:/Quality engineering/}).click();
  await saved('Active profile changed.');
  assert.equal(await label('Email').inputValue(),email);
  assert.equal(await stored('defaultResumeId'),first);
  await page.goto(base+'/jobs/');
  await page.locator('.resume-start').getByText('QA version',{exact:true}).waitFor();
  await page.goto(base+'/apply/');
  await summary('Answer bank').click();
  assert.equal(await label('Email').inputValue(),email);
  await page.goto(base+'/profile/');
  await summary('Backup and privacy').click();
  const pending=page.waitForEvent('download');
  await button('Export profiles').click();
  const backup=JSON.parse(await readFile(await (await pending).path(),'utf8'));
  assert.equal(backup.items.length,2);
  confirm();
  await button('Delete all profiles').click();
  await saved('All local profiles removed.');
  for (const key of ['profiles','profile','resumes','defaultResumeId']) assert.equal(await stored(key),null);
  await restore({...backup,activeId:'missing'});
  await page.getByRole('alert').filter({hasText:/Invalid profile/}).waitFor();
  await restore(backup);
  await button('Restore profiles').waitFor();
  assert.equal(await stored('profile'),null,'Previewing an import must not write any answers.');
  await page.locator('.pf-backup summary').first().click();
  assert.equal(await page.locator('.pf-backup script').count(),0);
  confirm();
  await button('Restore profiles').click();
  await saved('Profiles restored.');
  assert.equal(await label('Email').inputValue(),email);
  assert.equal(await stored('defaultResumeId'),first);
  assert.equal((await stored('resumes')).length,2);
  confirm();
  await button('Delete profile').click();
  await saved('Profile removed.');
  assert.equal((await stored('profile')).name,'Casey Example');
  assert.equal(await stored('defaultResumeId'),null);
  assert.equal(await stored('resumes'),null);
  assert.ok(!JSON.stringify(await stored('profiles')).includes(marker));
  assert.deepEqual(await page.context().cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log('Profile passed. Explicit contact review, saved defaults, two isolated profiles, Apply handoff, safe backup and restore, deletion, mobile widths and local-only network checks.');
} finally {
  await browser?.close();
  server.kill();
}
