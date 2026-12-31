// Offline contracts only. No live ATS URLs, credentials, emails or submissions.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fieldPlan } from '../extension/lib.mjs';
import { portalFor } from '../extension/portals.mjs';
import { readPosting } from '../extension/posting.mjs';

const fixtures=[
  {
    name:'workday',provider:'Workday',path:'/fixture/job/Toronto/QA_108/apply',
    nameKey:'legalNameSection_firstName',cityKey:'addressSection_city',resumeKey:'resumeUpload',letterKey:'coverLetterUpload',
    title:'data-automation-id="jobPostingHeader"',description:'data-automation-id="jobPostingDescription"',company:'data-automation-id="companyName"',
  },
  {
    name:'smartrecruiters',provider:'SmartRecruiters',path:'/fixture/209-qa/apply',
    nameKey:'firstName',cityKey:'city',resumeKey:'resumeFile',letterKey:'coverLetterFile',
    title:'class="job-title"',description:'id="st-jobDescription"',company:'class="company-name"',
  },
  {
    name:'icims',provider:'iCIMS',path:'/fixture/jobs/310/qa/apply',
    nameKey:'person_firstname',cityKey:'person_city',resumeKey:'person_resume',letterKey:'person_coverLetter',
    title:'class="iCIMS_JobTitle"',description:'class="iCIMS_JobDescription"',company:'class="iCIMS_CompanyName"',
  },
];
const urls=fixtures.map(({name,path})=>'https://'+name+'.careerkit.test'+path);
const browser=await chromium.launch({
  executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
  args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND'],
});
const file=name=>({name:name+'.docx',type:'docx',bytes:Buffer.from('Synthetic '+name).toString('base64')});
const profile={givenName:'Synthetic',city:'Ottawa',country:'Canada',answer:'4',resume:file('resume'),letter:file('cover')};
const approved=plan=>plan.matches.map(field=>({...field,value:profile[field.key]}));
const step=name=>'<div data-automation-id="progressBarActiveStep">'+name+'</div>';
const requests=[];
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const req=route.request();
    requests.push([req.method(),req.url()]);
    return req.method()==='GET' && urls.includes(req.url()) && req.isNavigationRequest()
      ? route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture</title>'}) : route.abort();
  });
  const page=await context.newPage();
  for (const [i,fixture] of fixtures.entries()) {
    const {name,provider,nameKey,cityKey,resumeKey,letterKey,title,description,company}=fixture;
    const url=urls[i], portal=portalFor(url);
    await page.goto(url);
    assert.equal(portal.fixture,true);
    assert.equal(portal.name,name);
    const render=content=>page.setContent('<!doctype html><body>'+content+'</body>');
    // Only local, imported extension functions cross this bridge.
    const run=(values=null)=>page.evaluate(({source,values,url,portal})=>
      Function('return ('+source+')')()(values,url,portal), {source:fieldPlan.toString(),values,url,portal});
    const extract=()=>page.evaluate(({source,url,provider})=>
      Function('return ('+source+')')()({url,provider}),{source:readPosting.toString(),url,provider});
    await render('<h1 '+title+'>QA tester</h1><div '+company+'>Fixture</div><div '+description+'>'+
      'Test software releases and review reports.<form>Excluded field</form><span hidden>Do not copy</span></div>');
    assert.deepEqual(await extract(),{title:'QA tester',company:'Fixture',description:'Test software releases and review reports.',validUntil:null});

    for(const [reason,marker] of [
      ['login','<input type="password">'],['login','<input autocomplete="username">'],
      ['mfa','<input data-automation-id="verificationCode">'],['mfa','<label>Email verification code<input></label>'],
      ['mfa','<label><span>Enter verification code</span><input></label>'],
      ['mfa','<span id="hint"><strong>Email verification code</strong></span><input aria-labelledby="hint">'],
      ['mfa','<span id="part">Verification</span><span id="end">code</span><input aria-labelledby="part end">'],
      ['captcha','<div class="g-recaptcha"></div>'],
    ]) {
      await render('<form>'+marker+'<input name="email"></form>');
      await page.evaluate(()=>document.querySelectorAll('input').forEach(el=>
        Object.defineProperty(el,'value',{get(){throw new Error('Accessed an authentication field');}})));
      const result=await run();
      assert.equal(result.reason,reason);
      assert.equal(result.blocked,true);
      assert.equal(result.matches.length,0);
    }
    // The applicant advances between steps. The extension cannot click Next.
    const workday=name==='workday';
    await render((workday ? step('My Information') : '')+'<form>'+
      '<input data-automation-id="'+nameKey+'">'+
      '<label>City<input data-automation-id="'+cityKey+'"></label>'+
      '<label>Country<select><option></option><option value="CA">Canada</option></select></label></form>');
    let plan=await run();
    assert.deepEqual(plan.matches.map(f=>f.key),['givenName','city','country']);
    if(workday) {
      assert.equal(plan.step,'Workday · My information');
      await page.locator('div').evaluate(el=>{el.textContent='My Experience';});
      const changed=await run(approved(plan));
      assert.equal(changed.retryable,true);
      assert.equal(changed.filled.length,0);
      assert.equal(await page.locator('input').first().inputValue(),'');
      await page.locator('div').evaluate(el=>{el.textContent='My Information';});
      plan=await run();
    }
    assert.deepEqual((await run(approved(plan))).filled,[0,1,2]);
    assert.deepEqual(await page.locator('input,select').evaluateAll(list=>list.map(x=>x.value)),['Synthetic','Ottawa','CA']);

    await render((workday ? step('My experience') : '')+'<form>'+
      '<input data-automation-id="'+resumeKey+'" type="file" accept=".docx">'+
      '<input data-automation-id="'+letterKey+'" type="file" accept=".docx"></form>');
    plan=await run();
    assert.deepEqual(plan.matches.map(f=>f.key),['resume','letter']);
    assert.deepEqual((await run(approved(plan))).filled,[0,1]);
    assert.deepEqual(await page.locator('input').evaluateAll(list=>Promise.all(list.map(async el=>
      [el.files[0].name,await el.files[0].text()]))),[['resume.docx','Synthetic resume'],['cover.docx','Synthetic cover']]);

    await render((workday ? step('Application questions') : '')+'<form>'+
      '<label>Years of QA experience?<input type="number" max="20" required></label>'+
      '<label>Consent<input type="checkbox" required></label></form>');
    plan=await run();
    assert.deepEqual(plan.matches.map(f=>f.key),['answer']);
    assert.equal(plan.failures[0].label,'Consent');
    assert.match(plan.failures[0].reason,/decision/);
    assert.deepEqual((await run(approved(plan))).filled,[0]);
    assert.equal(await page.locator('input[type=number]').inputValue(),'4');
    assert.equal(await page.locator('input[type=checkbox]').isChecked(),false);
    if(workday) for(const stage of ['Voluntary disclosures','Self-identify','Review','Unknown step']) {
      await render(step(stage)+'<form><input data-automation-id="emailAddress"></form>');
      assert.equal((await run()).matches.length,0);
    }
    if(workday) {
      await render(step('My Information')+'<form><input data-automation-id="'+nameKey+'"><label>City<input></label></form>');
      plan=await run();
      await page.locator('input').first().evaluate(el=>el.addEventListener('input',()=>{
        document.querySelector('div').textContent='Review';
      }));
      const redirected=await run(approved(plan));
      assert.equal(redirected.reason,'changed');
      assert.ok(!redirected.retryable);
      assert.equal(await page.locator('label input').inputValue(),'');
    }
    for(const markup of [
      '<form action="/another-tenant/jobs/'+portal.job+'"><label>City<input></label></form>',
      '<form><label>City<input></label><button formaction="/other-application">Continue</button></form>',
    ]) {
      await render(markup);
      const unsafe=await run();
      assert.equal(unsafe.matches.length,0);
      assert.match(unsafe.failures[0].reason,/different job/);
    }
    // A rejected upload before any write can be safely reviewed again.
    await render('<form><input type="file" accept=".pdf" data-automation-id="'+resumeKey+'"></form>');
    let result=await run(approved(await run()));
    assert.equal(result.retryable,true);
    assert.equal(result.failures[0].label,'Resume');
    assert.match(result.failures[0].reason,/does not accept/);
    // Even a rejected write may have disclosed an answer to the page.
    await render('<form><label>Years of QA experience?<input type="number" max="2"></label></form>');
    result=await run(approved(await run()));
    assert.equal(result.retryable,false);
    assert.equal(result.failures[0].label,'Years of QA experience?');
    assert.match(result.failures[0].reason,/field requirements/);

    await render('<form><input data-automation-id="'+nameKey+'"><label>City<input></label></form>');
    plan=await run();
    await page.locator('input').first().evaluate(el=>el.addEventListener('input',()=>{
      const code=document.createElement('input');
      code.autocomplete='one-time-code';
      el.form.append(code);
    }));
    result=await run(approved(plan));
    assert.equal(result.reason,'mfa');
    assert.ok(!result.retryable);
    assert.equal(await page.locator('label input').inputValue(),'');
    console.log(provider+' controlled fixture passed. Public text, user-driven steps, authentication pause, uploads, screening, failures and retry safety.');
  }
  assert.deepEqual(requests,urls.map(url=>['GET',url]));
  await context.close();
} finally {
  await browser.close();
}
