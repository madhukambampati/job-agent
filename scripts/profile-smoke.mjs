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
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',()=>errors.push('Unexpected page error'));
  await context.route('**/*',route=>{
    const request=route.request();
    const url=new URL(request.url());
    if (request.method()!=='GET' || url.origin!==base || url.search || request.postData() ||
        !/^\/(?:(?:profile|apply|autopilot|jobs|jobs\/canada|resume-studio)\/|(?:assets|feed)\/[\w./-]+|(?:favicon|flight)\.svg)$/.test(url.pathname) ||
        request.url().includes(marker) || JSON.stringify(request.headers()).includes(marker)) {
      errors.push('Unexpected request');return route.abort();
    }
    return route.continue();
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const label=name=>page.getByLabel(name,{exact:true});
  const select=name=>page.getByRole('combobox',{name,exact:true});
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
  // A default save in one tab must not reload a different applicant's
  // temporary editor or wipe its pending private session state.
  await page.goto(base+'/autopilot/');
  const queueText=page.getByRole('textbox',{name:'Resume for review queue',exact:true});
  await queueText.fill('Temporary version for '+marker);
  await page.evaluate(()=>sessionStorage.setItem('careerkit:temporary-check','keep'));
  const neighbor=await context.newPage();
  await neighbor.goto(base+'/jobs/');
  await neighbor.getByRole('button',{name:'Paste resume',exact:true}).click();
  await neighbor.getByLabel('Paste resume text').fill('Synthetic saved example');
  for (const name of ['Use this resume','Save as default','Save and set default']) {
    await neighbor.getByRole('button',{name,exact:true}).click();
  }
  await page.locator('.auto-resume select').first().locator('option').filter({hasText:'Pasted resume'}).waitFor({state:'attached'});
  assert.equal(await stored('profiles'),null);
  assert.equal(await queueText.inputValue(),'Temporary version for '+marker);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('careerkit:temporary-check')),'keep');
  await neighbor.close();
  await page.evaluate(()=>{
    sessionStorage.removeItem('careerkit:temporary-check');
    localStorage.removeItem('careerkit:defaultResumeId');
    localStorage.removeItem('careerkit:resumes');
  });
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
  await select('Job country').selectOption('canada');
  await select('Role family').selectOption('devops');
  await select('Work mode').selectOption('flexible');
  await select('Employment type').selectOption('full-time');
  await label('Minimum pay').fill('85000');
  await label('Pay currency').fill('cad');
  await label('Salary expectation with currency').fill('CAD 95000/year');
  await label('Notice period').fill('Two weeks');
  await label('Preferred locations').fill('Toronto, Canada');
  await label('Preferred job titles').fill('QA Engineer, DevOps Engineer');
  await label('Work authorization').fill('Review at application time');
  // A Jobs change wins on the same field, but keeps unrelated draft edits.
  const jobsTab=await context.newPage();
  await jobsTab.goto(base+'/jobs/canada/');
  await jobsTab.getByLabel('Job role',{exact:true}).selectOption('qa');
  await page.locator('#preferences option[value="qa"]:checked').waitFor({state:'attached'});
  await jobsTab.close();
  assert.equal(await label('Email').inputValue(),email);
  assert.equal(await label('Minimum pay').inputValue(),'85000');
  assert.equal(await label('Notice period').inputValue(),'Two weeks');
  assert.equal(await select('Work mode').inputValue(),'flexible');
  await summary('Screening answers').click();
  await page.getByRole('textbox',{name:'Screening answers',exact:true}).fill('What is your passport number? | Never store');
  await button('Save profile').click();
  await page.getByRole('alert').filter({hasText:/sensitive/}).waitFor();
  assert.equal(await stored('profile'),null);
  await page.getByRole('textbox',{name:'Screening answers',exact:true}).fill('Preferred shift? | Morning');
  await button('Save profile').click();
  await page.getByText('Profile details saved. Your resume is still temporary in this tab.',{exact:true}).waitFor();
  assert.equal((await stored('profile')).email,email);
  assert.equal((await stored('jobPreferences')).role,'qa');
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
  assert.equal(await label('Job role').inputValue(),'qa');
  assert.equal((await stored('jobPreferences')).workplace,'flexible');
  assert.equal((await stored('jobPreferences')).minSalary,'85000');
  assert.equal((await stored('focusCountry')),'canada');
  await page.goto(base+'/autopilot/');
  assert.equal(await queueText.inputValue(),resume);
  assert.equal(await page.getByRole('combobox',{name:'Country',exact:true}).inputValue(),'canada');
  assert.equal(await label('Job role').inputValue(),'qa');
  assert.equal(await label('City or region').inputValue(),'Toronto');
  await page.locator('.rs-suggestions summary').click();
  await button('DevOps Engineer').click();
  assert.equal(await label('Job role').inputValue(),'devops');
  await page.goto(base+'/apply/');
  await page.locator('.apply-preferences').filter({hasText:'Remote or hybrid'}).waitFor();
  await summary('Answer bank').click();
  assert.equal(await label('Canada work authorization').inputValue(),'Review at application time');
  assert.equal(await label('Salary expectation with currency').inputValue(),'CAD 95000/year');
  assert.equal(await label('Notice period').inputValue(),'Two weeks');
  assert.equal(await label('Email').inputValue(),email);
  await page.goto(base+'/profile/');
  await summary('Backup and privacy').click();
  const pending=page.waitForEvent('download');
  await button('Export profiles').click();
  const backup=JSON.parse(await readFile(await (await pending).path(),'utf8'));
  assert.equal(backup.items.length,2);
  await summary('Encrypted backup for another device').click();
  const phrase=crypto.randomUUID();
  await label('Backup passphrase').fill(phrase);
  await label('Repeat for export').fill(phrase);
  const encrypted=page.waitForEvent('download');
  await button('Save encrypted backup').click();
  const bytes=await readFile(await (await encrypted).path());
  assert.equal(bytes.includes(email),false);
  await page.getByText('Encrypted backup created from saved profiles.').waitFor();
  assert.equal(await label('Backup passphrase').inputValue(),'');
  await label('Backup passphrase').fill(phrase);
  await label('Unlock a backup').setInputFiles({name:'backup.afy',mimeType:'application/octet-stream',buffer:bytes});
  await page.getByText('Unlocked. Review profiles before restoring.').waitFor();
  await page.getByRole('heading',{name:'Review profile backup'}).waitFor();
  assert.equal(await page.evaluate(value=>JSON.stringify(localStorage).includes(value),phrase),false);
  await button('Cancel import').click();
  await summary('Encrypted backup for another device').click();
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
  // The second profile has no default. Importing via the drop zone or
  // switching preparation mode must not silently save a candidate's text.
  await page.goto(base+'/autopilot/');
  assert.equal(await queueText.inputValue(),'');
  const dropped='Synthetic Candidate\nSkills\nSQL, Jenkins, Docker, '+marker;
  await page.locator('.auto-resume .rs-drop').evaluate((element,text)=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.items.add(new File([text],'Release QA.txt',{type:'text/plain'}));
    element.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
  },dropped);
  await page.locator('.auto-resume').getByText('Release QA.txt',{exact:true}).waitFor();
  assert.equal(await queueText.inputValue(),dropped);
  await button('One job').click();
  await summary('My resume').click();
  assert.equal(await page.getByRole('textbox',{name:'Resume text',exact:true}).inputValue(),dropped);
  await button('Review queue').click();
  assert.equal(await queueText.inputValue(),dropped);
  assert.equal(await stored('resumes'),null);
  await button('Save as default').click();
  assert.equal(await label('Default resume name').inputValue(),'Release QA.txt');
  await button('Save and set default').click();
  await page.locator('.rs-inline time').waitFor();
  assert.equal((await stored('resumes'))[0].text,dropped);
  await page.setViewportSize({width:320,height:750});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await button('Save preferences').click();
  await page.getByText('Preferences saved in this browser.').waitFor();
  assert.ok(!JSON.stringify(await stored('autopilot')).includes(marker));
  await page.reload();
  assert.equal(await queueText.inputValue(),dropped);
  await page.goto(base+'/jobs/');
  await page.locator('.resume-start').getByText('Release QA.txt',{exact:true}).waitFor();
  await page.goto(base+'/apply/#single');
  await summary('My resume').click();
  assert.equal(await page.getByRole('textbox',{name:'Resume text',exact:true}).inputValue(),dropped);
  // A confirmed upload from each entry point changes one profile default.
  // A second visit consumes only its saved text, leaving other versions intact.
  const uploadDefault=async (file,name,text)=>{
    const approval=page.waitForEvent('dialog');
    page.once('dialog',dialog=>dialog.accept());
    await file.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)});
    assert.match((await approval).message(),/Profile default/);
    await page.waitForFunction(name=>{
      const id=JSON.parse(localStorage.getItem('careerkit:defaultResumeId'));
      return JSON.parse(localStorage.getItem('careerkit:resumes')).find(item=>item.id===id)?.name===name;
    },name);
  };
  await uploadDefault(page.getByLabel('Import a file'),'apply.txt',resume);
  await page.getByText(/Profile default saved/).waitFor();
  await page.goto(base+'/resume-studio/');
  assert.equal(await page.getByRole('textbox',{name:'Resume text',exact:true}).inputValue(),resume);
  await button('Change resume').click();
  await uploadDefault(label('Upload resume'),'studio.txt',resume+'\nStudio');
  await page.locator('.rs-shared').waitFor();
  await page.goto(base+'/profile/#resume');
  await page.locator('.rs-heading').filter({hasText:'studio.txt'}).waitFor();
  await button('Change resume').click();
  await uploadDefault(label('Upload resume'),'profile.txt',resume+'\nProfile');
  await page.locator('.rs-shared').waitFor();
  await page.goto(base+'/apply/#single');
  await summary('My resume').click();
  assert.equal(await page.getByRole('textbox',{name:'Resume text',exact:true}).inputValue(),resume+'\nProfile');
  assert.equal(await select('Saved version').inputValue(),await stored('defaultResumeId'));
  assert.deepEqual(await page.context().cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log('Profile passed. Explicit contact review, saved defaults, two isolated profiles, Apply handoff, safe backup and restore, deletion, mobile widths and local-only network checks.');
} finally {
  await browser?.close();
  server.kill();
}
