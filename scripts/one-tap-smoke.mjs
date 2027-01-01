import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import {chromium,devices} from 'playwright';
import worker,{ApplyQueue} from '../cloud/worker.mjs';
import {ashby,greenhouse} from './cloud-fixtures.mjs';
import {fixtureFeed,fixtureBrowser} from './one-tap-fixtures.mjs';
import {starters} from '../web/lib/one-tap-boards.mjs';

// The real Worker, page and form scripts together. Employer pages are synthetic.
const base='http://127.0.0.1:4274', code=crypto.randomUUID(), shots=process.env.ONE_TAP_SHOTS;
const preview=spawn('python3',['scripts/local-preview.py','--port','4274'],{stdio:'ignore'});
const {files,lever,stamp}=fixtureFeed();

const data=new Map();let alarmAt=null;
const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
  delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),
  getAlarm:async()=>alarmAt,setAlarm:async at=>{alarmAt=at;}};
// The Worker's requests for employer lists stay inside this test.
const network=globalThis.fetch,boardCalls=[];let newJob=false,everyone=false;
const posting=(id,title,location,host='https://job-boards.greenhouse.io/fixtureco')=>({id,title,location:{name:location},absolute_url:host+'/jobs/'+id,first_published:stamp});
globalThis.fetch=async(input,options)=>{
  const url=String(input?.url??input);
  if(!/^https:\/\/(?:boards-api\.greenhouse\.io|api\.ashbyhq\.com)\//.test(url)) return network(input,options);
  if(url==='https://boards-api.greenhouse.io/v1/boards/fixtureco/jobs/4000001') return Response.json({id:4000001,title:'QA Engineer',
    content:'&lt;p&gt;You will own Playwright and SQL automation tests for our payment service. Kubernetes experience is required.&lt;/p&gt;'});
  boardCalls.push(url);
  if(!(everyone&&url.includes('greenhouse'))&&url!=='https://boards-api.greenhouse.io/v1/boards/fixtureco/jobs') return new Response('{}',{status:404});
  const detailed={...posting(4000003,'Senior SDET','Toronto, Ontario, Canada'),
    metadata:[{name:'Employment type',value:'Full-time'},{name:'Work mode',value:'Hybrid'}],
    pay_input_ranges:[{currency_type:'CAD',min_cents:9900000,max_cents:11400000,interval:'year'}]};
  return Response.json({jobs:[detailed,posting(9,'QA Engineer','Austin, Texas'),posting(8,'Accountant','Toronto, Canada'),
    posting(7,'QA Analyst','Remote, Canada','https://careers.example.com'),...(newJob?[posting(4000004,'QA Lead','Vancouver, Canada')]:[])]});
};
let browser;
try {
  for(let i=0;!(await fetch(base+'/').catch(()=>null));i++){if(i>40||preview.exitCode!==null)throw Error('No preview');await new Promise(done=>setTimeout(done,100));}
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const {forms,submits,BROWSER}=fixtureBrowser(browser,{acceptLetter:true});
  const env={PAIR_HASH:createHash('sha256').update(code).digest('hex'),BROWSER};
  const queue=new ApplyQueue({storage},env);env.QUEUE={idFromName:name=>name,get:()=>queue};
  const alarm=async()=>{alarmAt=null;await queue.alarm();assert.equal(forms.size,0,'every cloud browser is closed');};

  const context=await browser.newContext({...devices['Pixel 7'],reducedMotion:'reduce',serviceWorkers:'block'});
  const requests=[],releaseFirstTap=Promise.withResolvers();
  const errors=[],cloudCalls=[];context.setDefaultTimeout(9000);context.on('weberror',e=>errors.push(e.error().message));
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==base){errors.push('Unexpected host '+url.origin);return route.abort();}
    if(url.pathname.startsWith('/cloud/')){
      cloudCalls.push(request.method()+' '+url.pathname);const body=request.postData();
      if(url.pathname==='/cloud/jobs' && request.method()==='POST'){
        requests.push(JSON.parse(body).url);
        if(requests.length===1)await releaseFirstTap.promise;
      }
      if(url.pathname==='/cloud/board')assert.deepEqual(Object.keys(JSON.parse(body)).sort(),['board','provider']);
      const headers={...await request.allHeaders()};for(const key of Object.keys(headers))if(key.startsWith(':'))delete headers[key];
      const response=await worker.fetch(new Request(request.url(),{method:request.method(),headers:{...headers,...(request.method()==='GET'?{}:{origin:base,'content-length':String(body?.length??0)})},...(body&&{body})}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    if(files.has(url.pathname))return route.fulfill({json:files.get(url.pathname)});
    return route.continue();
  });
  const page=await context.newPage(),shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+name+'.png',fullPage:false});};
  await page.goto(base+'/jobs/canada/');
  await page.getByRole('button',{name:'QA Engineer',exact:true}).waitFor();
  const card=title=>page.locator('article.job').filter({has:page.getByRole('button',{name:title,exact:true})});
  for(const title of ['QA Engineer','QA Automation Engineer']) {
    await card(title).getByRole('link',{name:'Open form',exact:true}).waitFor();
    assert.equal(await card(title).getByRole('button',{name:'Apply',exact:true}).getAttribute('aria-haspopup'),'dialog');
  }
  const external=card('QA Engineer in Test');
  assert.equal(await external.getByRole('link',{name:'Open form'}).getAttribute('href'),lever+'/apply');
  await external.getByText(/Apply manually/).waitFor();
  assert.equal(await page.locator('article.job button.one-tap').count(),0,'visitors never see a private submission button');
  assert.equal(await page.locator('nav[aria-label="Main navigation"] a[href="/apply/"]').innerText(),'Apply');
  assert.deepEqual(cloudCalls,[],'visitors never contact the private service');
  // A public application starts with a local draft. No owner route, receipt
  // or submission is implied by opening it or switching tailoring modes.
  await page.evaluate(()=>{
    localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'visitor',name:'Sample.txt',text:'Test Applicant\nSkills\nSQL, Playwright\nExperience\n- Automated checkout tests with Playwright.'}]));
    localStorage.setItem('careerkit:defaultResumeId',JSON.stringify('visitor'));
    localStorage.setItem('careerkit:profile',JSON.stringify({email:'test@example.invalid',years:'SQL | 2'}));
  });
  await page.reload();
  await card('QA Engineer').getByRole('button',{name:'Apply',exact:true}).click();
  const draft=page.getByRole('dialog');
  await draft.getByText('Draft ready · Nothing sent').waitFor();
  assert.equal(await draft.getByRole('textbox',{name:'Email',exact:true}).inputValue(),'test@example.invalid');
  await draft.getByText('Reusable answers (1)').click();
  assert.equal(await draft.getByRole('textbox',{name:/years of experience do you have with SQL/}).inputValue(),'2');
  await draft.getByRole('button',{name:'Off',exact:true}).click();
  await draft.locator('button[aria-pressed=true]').filter({hasText:/^Off$/}).waitFor();
  assert.ok((await draft.getByLabel('Resume draft').inputValue()).startsWith('Test Applicant'));
  assert.match(await draft.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue(),/Fixture Co/);
  await draft.getByRole('button',{name:'Close application'}).click();
  assert.deepEqual(cloudCalls,[],'local review cannot call the owner service');
  await page.evaluate(()=>{localStorage.removeItem('careerkit:resumes');localStorage.removeItem('careerkit:defaultResumeId');});
  await page.evaluate(()=>localStorage.setItem('careerkit:profile',JSON.stringify({salary:'94000 CAD',notice:'3 weeks',authorization:'Check permit conditions',sponsorship:'Check with employer'})));

  // Use an existing saved profile. Creating or switching the profile
  // directory itself deliberately reloads other tabs to clear private drafts.
  await page.goto(base+'/profile/');
  await page.getByRole('button',{name:'Save profile',exact:true}).click();
  await page.getByText(/Profile saved\./).waitFor();
  // Jobs can already be open when the owner uses an invitation in another tab.
  const openJobs=await context.newPage();
  await openJobs.goto(base+'/jobs/canada/');
  const openCard=openJobs.locator('article.job').filter({has:openJobs.getByRole('button',{name:'QA Engineer',exact:true})});
  await openCard.getByRole('link',{name:'Open form'}).waitFor();
  let navigations=0;
  openJobs.on('framenavigated',frame=>{if(frame===openJobs.mainFrame())navigations++;});
  await page.goto(base+'/one-tap/');
  const connection=page.locator('.ot-page');
  await connection.waitFor();
  assert.equal(await connection.locator('input').count(),0,'no code prompt without an invitation');
  assert.equal(await connection.getByRole('button',{name:/^Connect/}).count(),0);
  assert.doesNotMatch(await connection.innerText(),/private invitation|private code|create link/i);
  await connection.getByRole('link',{name:'Browse jobs'}).waitFor();
  await page.goto(base+'/one-tap/#'+code);
  await page.getByRole('heading',{name:'Apply directly from Jobs'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Connect this device'}).count(),0,'no extra connect screen');
  assert.equal(new URL(page.url()).hash,'','the invitation must leave the address bar before consent');
  assert.equal(await page.evaluate(value=>document.documentElement.outerHTML.includes(value),code),false);
  assert.deepEqual(cloudCalls,[],'opening the link cannot authorize pairing or contact the service');
  assert.equal(await page.getByLabel('Salary expectation with currency').inputValue(),'94000 CAD');
  assert.equal(await page.getByLabel('Notice period').inputValue(),'3 weeks');
  const pdf=await PDFDocument.create();
  pdf.addPage().drawText('Alex Example\nQA Engineer\nSkills\nPlaywright, SQL and automation tests');
  const original=Buffer.from(await pdf.save());
  const dialogs=[];
  page.once('dialog',async dialog=>{dialogs.push(dialog.type());await dialog.dismiss();});
  await page.getByLabel('Upload resume',{exact:true}).setInputFiles({name:'alex-example.pdf',mimeType:'application/pdf',buffer:original});
  await page.locator('#direct').getByText('alex-example.pdf',{exact:true}).waitFor();
  assert.deepEqual(dialogs,[],'a single save covers the original and the default text');
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:oneTapResume')),null);
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:resumes')),null,'no persistence before approval');
  for(const [label,value] of [['First name','Alex'],['Last name','Example'],['Email','alex@example.com'],['Phone','4165550100'],['City','Toronto'],['Province','Ontario'],['Country','Canada']])
    await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByText('Optional answers for employer forms').click();
  assert.equal(await page.getByRole('checkbox',{name:/authorized to work in Canada/}).isChecked(),false);
  assert.equal(await page.getByRole('checkbox',{name:/do not need visa sponsorship/}).isChecked(),false);
  for(const name of [/authorized to work in Canada/,/do not need visa sponsorship/,/Accept required privacy/,/press Submit for me/]) await page.getByRole('checkbox',{name}).check();
  await shot('setup');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Profile fits a phone');
  assert.deepEqual(cloudCalls,[],'all review stays local');
  const enable=page.getByRole('button',{name:'Save profile & enable Apply'});
  await enable.click();
  await page.waitForURL(base+'/jobs/');
  await openCard.getByRole('button',{name:'Apply',exact:true}).waitFor();
  await openJobs.getByRole('navigation',{name:'Main navigation'}).locator('a[href="/one-tap/"]').waitFor();
  assert.equal(await openJobs.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Apply',exact:true}).getAttribute('href'),'/one-tap/');
  assert.doesNotMatch(await openJobs.locator('body').innerText(),/\b(?:1|one)[ -]tap\b/i);
  assert.equal(navigations,0,'an existing Jobs tab updates without a reload');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:oneTapResume')).bytes)===original.toString('base64'),true);
  assert.equal(cloudCalls.filter(item=>item==='POST /cloud/pair').length,1);
  assert.equal(cloudCalls.includes('POST /cloud/jobs'),false,'Profile activation cannot send a job');
  // An owner who disabled direct submission can reapprove from any eligible job.
  await page.goto(base+'/one-tap/#settings');
  await page.getByRole('button',{name:'Turn off Apply'}).click();
  await page.waitForURL(base+'/profile/');
  await openCard.getByRole('link',{name:'Complete profile'}).waitFor();
  await openJobs.close();
  await page.goto(base+'/jobs/canada/');
  await card('QA Engineer').getByRole('link',{name:'Complete profile'}).click();
  await page.waitForURL(base+'/profile/#resume');
  assert.equal(await page.getByLabel('First name',{exact:true}).inputValue(),'Alex');
  await page.locator('#direct').getByText('alex-example.pdf',{exact:true}).waitFor();
  await page.getByRole('checkbox',{name:/press Submit for me/}).check();
  await enable.click();
  await page.waitForURL(base+'/one-tap/#jobs');
  await page.getByRole('heading',{name:'Apply',exact:true}).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/\b(?:1|one)[ -]tap\b/i);
  const tab=name=>page.getByRole('group',{name:'Apply',exact:true}).getByRole('button',{name});
  for(const name of ['Jobs','Applications','Settings']) await tab(name).waitFor();
  const selected=page.getByRole('region',{name:'Selected job'});
  await selected.getByText('QA Engineer',{exact:true}).waitFor();
  await selected.getByRole('button',{name:'Apply',exact:true}).waitFor();
  assert.equal(await selected.getByRole('link',{name:'Read job'}).getAttribute('href'),greenhouse.url);
  assert.equal(cloudCalls.includes('POST /cloud/jobs'),false,'saving setup cannot submit the selected job');
  await selected.getByRole('button',{name:'Dismiss selected job'}).click();
  await selected.waitFor({state:'detached'});
  // The suggested employers are ready without any setup.
  await page.getByRole('heading',{name:'0 jobs ready to apply'}).waitFor();await page.getByText('12 company lists did not open.').waitFor();
  assert.equal(new Set(boardCalls).size,starters.length);
  await tab('Settings').click();assert.equal(await page.getByRole('button',{name:/^Remove /}).count(),starters.length);
  for(let left=starters.length;left;left--) await page.getByRole('button',{name:/^Remove /}).first().click();
  await page.getByRole('heading',{name:'Companies (0)'}).waitFor();

  await page.goto(base+'/jobs/canada/');
  await card('QA Engineer').getByRole('button',{name:'Apply',exact:true}).waitFor();await card('QA Engineer').scrollIntoViewIfNeeded();await shot('jobs');
  for(const title of ['QA Engineer','QA Automation Engineer']) {
    await card(title).getByText(/devices off.*Duplicate checks.*10 browser minutes/).waitFor();
    assert.equal(await card(title).getByRole('link',{name:'Open form'}).count(),0);
    assert.equal(await card(title).locator('.job-apply').getByRole('button',{name:'Prepare documents'}).count(),0);
  }
  assert.equal(await page.locator('article.job').first().getByRole('button',{name:'Apply',exact:true}).count(),1,
    'an eligible role ranks ahead of a manual form on the paired browser');
  // A slow connection must not allow a second tap to enqueue the same job.
  const send=card('QA Engineer').getByRole('button',{name:'Apply',exact:true});
  const sheet=page.getByRole('dialog'),approve=sheet.getByLabel(/I reviewed these details/);
  // These flows use the shorter choice. owner-login-smoke covers the completed form.
  await page.evaluate(()=>localStorage.setItem('careerkit:oneTapShowForm','false'));
  const deliver=sheet.getByRole('button',{name:'Approve and send'});
  const progress=page.getByRole('dialog',{name:'Application progress'});
  const dismiss=()=>progress.getByRole('button',{name:'Close progress'}).click();
  const startOriginal=async button=>{
    await button.click();
    await sheet.getByRole('button',{name:'Off',exact:true}).click();
    await approve.check();
    await deliver.evaluate(el=>el.click());
    assert.ok(await deliver.isEnabled(),'non-user clicks do not authorize cloud delivery');
    await deliver.click();
  };
  // A posting that arrives with only a title loads its public description
  // through the private service. The draft may use it but cannot claim more.
  await send.click();
  await sheet.getByText(/Estimated resume match · \d+%/).waitFor();
  assert.match(await sheet.getByLabel('Job description').inputValue(),/^You will own Playwright and SQL/);
  assert.equal(await sheet.getByRole('button',{name:'Honest',exact:true}).getAttribute('aria-pressed'),'true');
  assert.doesNotMatch(await sheet.locator('pre').first().innerText(),/Kubernetes/,'an unproven requirement never enters the resume');
  assert.equal(cloudCalls.includes('POST /cloud/jobs'),false,'reading a posting sends nothing');
  await sheet.getByRole('button',{name:'Close review'}).click();
  try {
    await startOriginal(send);
    assert.equal(await send.isDisabled(),true);
    await send.evaluate(button=>button.click());
  } finally { releaseFirstTap.resolve(); }
  await card('QA Engineer').getByText('Applying…').waitFor();
  assert.deepEqual(requests,[greenhouse.url]);
  // Measure the worker's undo window from admission, independent of browser speed.
  const [queued]=await queue.list();
  assert.equal(alarmAt-queued.at,10_000,'ten seconds to undo the first job');
  assert.equal(await page.getByText('Save documents in Tracker',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')??'[]').some(row=>row.status==='Applied')),false,'queue admission is not employer confirmation');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  await progress.getByText(/Waiting for the private service/).waitFor();
  await dismiss();
  const ashbyButton=card('QA Automation Engineer').getByRole('button',{name:'Apply',exact:true});
  await startOriginal(ashbyButton);
  await progress.getByRole('button',{name:'Undo'}).click();
  await ashbyButton.click();
  await approve.waitFor();
  assert.ok(await deliver.isDisabled());
  await approve.check();
  await sheet.getByRole('button',{name:'Aggressive'}).click();
  assert.equal(await approve.isChecked(),false,'changing the selected file invalidates approval');
  await sheet.getByLabel('Include cover letter').check();
  const reviewedText=await sheet.getByRole('textbox',{name:'Cover letter'}).inputValue();
  assert.ok(reviewedText.includes('FixtureCo'));
  assert.equal(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth),true,'mobile review fits');
  assert.equal((await queue.list()).length,1,'review does not submit');
  await approve.check();
  await deliver.click();
  await card('QA Automation Engineer').getByText('Applying…').waitFor();
  const waitingJob=(await queue.list()).find(job=>job.reviewedDocuments);
  const reviewed=data.get('data:'+waitingJob.id);
  assert.equal(reviewed.resume.name,'Resume.docx');
  assert.equal(reviewed.coverText,reviewedText);
  assert.equal(reviewed.cover.name,'Cover-Letter.docx');
  // A local change after queueing must not replace the first application's file.
  await page.evaluate(()=>{
    const key='careerkit:oneTapResume',resume=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({...resume,name:'updated-example.pdf'}));
  });
  // The website is closed while the service works.
  await page.goto('about:blank');await alarm();await alarm();
  assert.equal(submits.length,1);
  assert.deepEqual(submits[0],{first:'Alex',last:'Example',email:'alex@example.com',phone:'4165550100',country:'Canada +1',work:'Yes',sponsor:'No',file:'alex-example.pdf',size:original.length});
  assert.doesNotMatch(JSON.stringify([...data]),/alex@example|4165550100/,'personal data is gone from the service');

  // Go straight to Tracker after reopening. It can read outcomes without
  // uploading local history. The Ashby question is still awaiting a decision.
  const beforeTracker=cloudCalls.length;
  await page.goto(base+'/application-tracker/');
  const records=page.locator('.tracker-table tbody tr');
  await records.filter({hasText:'Fixture Co'}).getByText('Applied',{exact:true}).waitFor();
  await records.filter({hasText:'Fixture Co'}).getByText(/Greenhouse confirmation observed · /).waitFor();
  assert.equal(await records.count(),1,'only the confirmed Greenhouse application is Applied');
  await page.locator('a[href="/one-tap/#needs"]').waitFor();
  assert.equal(cloudCalls.slice(beforeTracker).some(call=>call.startsWith('POST ')),false,'opening Tracker is read-only');

  await page.goto(base+'/one-tap/');await page.getByRole('link',{name:/1 application needs you/}).waitFor();await shot('home');
  await page.getByRole('link',{name:/1 application needs you/}).click();
  await page.locator('article[data-state=submitted]').waitFor();
  const waiting=page.locator('article[data-state=questions]');
  await waiting.getByText(/Needs input/).waitFor();
  // A stopped form can be finished by hand with the approved files, or sent without the letter.
  {
    const saved=structuredClone(data.get('job:'+waitingJob.id)),kept=await page.evaluate(()=>JSON.stringify({...sessionStorage}));
    const show=async change=>{data.set('job:'+waitingJob.id,{...saved,questions:undefined,...change});await page.reload();};
    await show({state:'attachment'});
    const refused=page.locator('article[data-state=attachment]');
    assert.equal(await refused.getByRole('button',{name:'Try again',exact:true}).count(),0);
    // The changed file above must still block this. Put the approved one back first.
    const rename=name=>page.evaluate(name=>{const key='careerkit:oneTapResume';localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)),name}));},name);
    await rename('alex-example.pdf');
    const tracker=await page.evaluate(()=>localStorage.getItem('careerkit:tracker')),before=new Map(data),alarmBefore=alarmAt;
    await refused.getByRole('button',{name:'Try again without the cover letter'}).click();await refused.waitFor({state:'detached'});
    const again=(await queue.list()).find(job=>job.reviewedDocuments&&job.state==='queued'),sent=data.get('data:'+again.id);
    assert.ok(sent.resume.bytes===reviewed.resume.bytes);assert.equal(sent.cover,undefined);assert.equal(sent.coverText,undefined);
    data.clear();for(const [key,value] of before)data.set(key,value);alarmAt=alarmBefore;
    await page.evaluate(items=>{sessionStorage.clear();for(const [key,value] of Object.entries(JSON.parse(items)))sessionStorage.setItem(key,value);},kept);
    await show({state:'captcha',attempted:true});
    const stopped=page.locator('article[data-state=captcha]');
    await stopped.getByText(/human check after Submit, so this was probably not sent/).waitFor();
    assert.equal(await stopped.getByRole('link',{name:'Open form'}).getAttribute('href'),ashby.url+'/application');
    assert.equal(await stopped.getByRole('button',{name:/Try again/}).count(),0,'a submitted form is never retried');
    await stopped.getByText('Complete the human check and press Submit.').waitFor();
    await show({state:'code',attempted:true});
    const code=page.locator('article[data-state=code]');
    await code.getByText(/type the newest one from your email/).waitFor();await code.getByText('alex@example.com').waitFor();
    assert.equal(await code.locator('input').count(),0,'the app never asks for the code');
    await code.getByRole('button',{name:'Download this resume'}).waitFor();await shot('email-code');
    await show({state:'captcha',attempted:true});
    const [file]=await Promise.all([page.waitForEvent('download'),stopped.getByRole('button',{name:'Download this resume'}).click()]);
    assert.equal(file.suggestedFilename(),'Resume.docx');await stopped.getByRole('button',{name:'Download this cover letter'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');await shot('human-check');
    data.clear();for(const [key,value] of before)data.set(key,value);data.set('job:'+waitingJob.id,saved);await rename('updated-example.pdf');
    await page.evaluate(value=>localStorage.setItem('careerkit:tracker',value),tracker);
    await page.evaluate(items=>{sessionStorage.clear();for(const [key,value] of Object.entries(JSON.parse(items)))sessionStorage.setItem(key,value);},kept);
    await page.reload();
  }
  await waiting.getByLabel(/impediments to travelling/).selectOption('No');await shot('needs-you');
  await waiting.getByRole('button',{name:'Approve answers and send'}).click();
  await waiting.getByText(/profile, resume or connection changed/).waitFor();
  assert.equal(submits.length,1,'a changed file cannot silently replace the reviewed copy');
  await page.evaluate(()=>{
    const key='careerkit:oneTapResume',resume=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({...resume,name:'alex-example.pdf'}));
  });
  // Reopen the exact job from Jobs. Continue in the same progress dialog.
  await page.goto(base+'/jobs/canada/');
  await card('QA Automation Engineer').getByRole('button',{name:'Answer questions'}).click();
  assert.ok(await progress.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile questions fit');
  await shot('job-questions');
  await progress.getByLabel(/impediments to travelling/).selectOption('No');
  await progress.getByRole('button',{name:'Approve answers and send'}).click();
  await progress.getByText(/Waiting for the private service/).waitFor();
  const resumed=(await queue.list()).find(job=>job.reviewedDocuments);
  const resent=data.get('data:'+resumed.id);
  assert.ok(resent.resume.bytes===reviewed.resume.bytes && resent.cover.bytes===reviewed.cover.bytes);
  await alarm();
  await progress.getByRole('button',{name:'Check status'}).click();
  await progress.getByText(/Receipt page observed on Ashby/).waitFor();
  assert.equal(await progress.getByRole('link',{name:'Check Inbox'}).getAttribute('href'),'/application-tracker/#inbox');
  assert.ok(await progress.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile receipt fits');
  await shot('job-receipt');
  await progress.getByRole('link',{name:'View in Tracker'}).click();
  await page.locator('.tracker-table tbody tr').filter({hasText:'FixtureCo'}).getByText(/Ashby confirmation observed/).waitFor();
  await page.goto(base+'/one-tap/#applications');
  await page.getByRole('heading',{name:'Submitted (2)'}).waitFor();await shot('done');
  assert.equal(await page.getByText(/Sent · Employer confirmed/).count(),2);
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('careerkit:reviewed-send:'))),false);
  assert.equal(submits.length,2);assert.equal(submits[1].travel,'No');assert.equal(submits[1].location,'Toronto, Ontario, Canada');
  const tracker=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.deepEqual(tracker.map(row=>[row.company,row.status,row.method]).sort(),[['Fixture Co','Applied','One-tap Apply'],['FixtureCo','Applied','One-tap Apply']]);
  const confirmed=tracker.find(row=>row.url===greenhouse.url);
  assert.equal(confirmed.timeline.at(-1).kind,'cloud');
  assert.equal(confirmed.resume,submits[0].file,'Tracker records the file actually sent');
  assert.equal(confirmed.pack,undefined,'direct submission needs no local reviewed pack');
  await page.goto(base+'/application-tracker/');await page.getByText('Fixture Co').first().waitFor();
  await page.goto(base+'/one-tap/');
  await page.getByLabel(/Paste its Greenhouse/).fill('https://example.com/job');
  await page.getByRole('button',{name:'Apply',exact:true}).click();await page.getByText('Other sites are not supported.').waitFor();
  await page.getByLabel(/Paste its Greenhouse/).fill(greenhouse.url.replace('4000001','4000002'));
  await page.getByLabel('This job is in Canada').check();await page.getByRole('button',{name:'Apply',exact:true}).click();
  await page.getByText('Applying. The result appears in Applications.').waitFor();await alarm();await page.reload();await tab('Applications').click();
  await page.getByRole('heading',{name:'Submitted (3)'}).waitFor();
  await page.getByText('QA Tester at Fixture').waitFor();assert.equal(submits.length,3);
  // Lever refuses cloud browsers, so it never gets a 1-tap button.
  await page.goto(base+'/jobs/canada/');
  await card('QA Engineer').getByRole('link',{name:'Sent · Employer confirmed',exact:true}).waitFor();
  assert.equal(await send.count(),0,'a confirmed job must not offer an Apply action again');
  assert.equal(requests.filter(url=>url===greenhouse.url).length,1,'returning to Jobs cannot resubmit');
  await card('QA Engineer in Test').getByRole('link',{name:'Open form'}).waitFor();
  assert.equal(await page.getByText('Apply on laptop').count(),0);
  assert.equal(await card('QA Engineer in Test').getByRole('button',{name:'Apply',exact:true}).getAttribute('aria-haspopup'),'dialog');
  await page.getByRole('button',{name:'Apply here only'}).click();
  await card('QA Engineer in Test').waitFor({state:'detached'});await card('QA Engineer').waitFor();await shot('tap-only');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  await page.getByRole('link',{name:'Followed companies',exact:true}).click();await page.locator('#companies').waitFor();
  await page.waitForFunction(()=>document.getElementById('companies').getBoundingClientRect().top<innerHeight);
  await page.getByLabel(/Paste its Greenhouse/).fill(lever);await page.getByRole('button',{name:'Apply',exact:true}).last().click();
  await page.getByText(/Lever and Workday require the employer’s form/).waitFor();assert.equal(submits.length,3);
  const company=page.locator('.ot-companies'),follow=page.locator('.ot-follow');await tab('Settings').click();
  await follow.getByLabel(/Add a company/).fill('Nobody Here');await follow.getByRole('button',{name:'Add company'}).click();
  await follow.getByText(/No Greenhouse or Ashby job page was found/).waitFor();
  await follow.getByLabel(/Add a company/).fill('FixtureCo Inc.');await follow.getByRole('button',{name:'Add company'}).click();
  await follow.getByText(/Added FixtureCo/).waitFor();await tab('Jobs').click();
  await company.getByRole('heading',{name:'2 jobs ready'}).waitFor();
  assert.equal(await company.getByText('New to your list',{exact:true}).count(),0,'the first visit marks nothing as new');
  const row=title=>company.locator('article').filter({hasText:title});
  await row('QA Analyst').getByRole('button',{name:'Apply',exact:true}).waitFor();assert.equal(await row('QA Analyst').getByRole('link',{name:'Read job'}).getAttribute('href'),'https://careers.example.com/jobs/7');
  await company.getByText('Filters',{exact:true}).click();await company.getByLabel('Canada only').uncheck();await company.getByText('1 already applied, hidden.').waitFor();
  await company.getByLabel('Canada only').check();await company.scrollIntoViewIfNeeded();await shot('companies');
  // The same followed job is discoverable on the public Jobs screen of a paired
  // device. Only a confirmed fit is actionable. Search text stays local.
  const countBefore=cloudCalls.filter(call=>call==='POST /cloud/jobs').length;
  const before=await page.evaluate(()=>{
    const previous=localStorage.getItem('careerkit:jobPreferences');
    localStorage.setItem('careerkit:jobPreferences',JSON.stringify({jobCountry:'canada',role:'qa',
      workplace:'flexible',type:'full-time',currency:'CAD',minSalary:'98000',payPeriod:'year'}));
    return previous;
  });
  const browse=await context.newPage();
  await browse.goto(base+'/');
  const match=browse.locator('article.job').filter({hasText:'Senior SDET'});
  await match.getByRole('button',{name:'Apply',exact:true}).waitFor();
  assert.match(await match.innerText(),/99,000/);
  assert.equal(await browse.locator('article.job').count(),1);
  const boardRequests=boardCalls.length;
  await browse.getByLabel('Job title, skill, or company').fill('SDET QA Automation');
  await browse.getByRole('button',{name:'Apply here only'}).click();
  await match.getByRole('button',{name:'Senior SDET'}).waitFor();
  assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await match.getByText(/External listing/).count(),0);
  await match.getByRole('button',{name:'Senior SDET'}).click();
  await browse.getByRole('link',{name:'Open employer listing'}).first().waitFor();
  assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await browse.setViewportSize({width:1366,height:850});
  await browse.getByRole('link',{name:'Open employer listing'}).first().waitFor();
  assert.equal(await browse.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(boardCalls.length,boardRequests,'filtering must not re-fetch the boards');
  await browse.getByRole('link',{name:'Review unconfirmed jobs'}).click();
  const privateList=browse.locator('#companies');
  await privateList.getByRole('heading',{name:'1 job ready to apply'}).waitFor();
  await privateList.getByText('Review 1 unconfirmed job',{exact:true}).click();
  await privateList.getByText('Not listed: employment type, pay',{exact:true}).waitFor();
  assert.equal(await privateList.locator('article').filter({hasText:'QA Analyst'}).getByRole('button').count(),0);
  assert.equal(cloudCalls.filter(call=>call==='POST /cloud/jobs').length,countBefore);
  await browse.close();
  await page.evaluate(old=>{
    if(old===null)localStorage.removeItem('careerkit:jobPreferences');
    else localStorage.setItem('careerkit:jobPreferences',old);
  },before);
  await startOriginal(row('Senior SDET').getByRole('button',{name:'Apply',exact:true}));await row('Senior SDET').getByText('Applying…').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  newJob=true;await alarm();await page.reload();
  await row('QA Lead').getByText('New to your list',{exact:true}).waitFor();assert.equal(await company.getByText('New to your list',{exact:true}).count(),1);
  await tab('Applications').click();await page.getByRole('heading',{name:'Submitted (4)'}).waitFor();assert.equal(submits.length,4);
  assert.ok(boardCalls.every(url=>!/alex|resume/i.test(url)));
  // A list from another tool. It names one job by link and one by title.
  const past=page.locator('.ot-history');await past.getByText('Import or clear the list').click();
  await past.locator('input[type=file]').setInputFiles({name:'applied.csv',mimeType:'text/csv',buffer:Buffer.from('company,title,url,date,source\nFixtureCo,QA Lead,'+greenhouse.url.replace('4000001','4000004')+',2026-10-01,Other tool\nFixtureco,Quality Assurance Analyst,,2026-10-02,Other tool\n,,,2026-10-02,Other tool\n')});
  await past.getByText(/Added 2 of 2 applications.* 1 row had no/).waitFor();
  await tab('Jobs').click();await row('QA Lead').waitFor({state:'detached'});await company.getByText(/already applied, hidden/).waitFor();
  await company.getByText('Filters',{exact:true}).click();await company.getByLabel('Hide jobs I already applied to').uncheck();
  await row('QA Lead').getByText('Already applied').waitFor();assert.equal(await row('QA Lead').getByRole('button').count(),0,'the same posting cannot be sent again');
  await row('QA Analyst').getByText('Same title applied').waitFor();await row('QA Analyst').getByRole('button',{name:'Apply anyway'}).waitFor();
  await row('QA Lead').getByText('Already applied').click();await past.getByLabel('Search the list').fill('lead');await past.locator('article').getByText('QA Lead').waitFor();await past.scrollIntoViewIfNeeded();await shot('history');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  await tab('Jobs').click();await page.locator('.ot-auto').getByRole('button',{name:'Set up Auto-apply'}).click();
  await page.locator('.ot-auto').getByText('0 jobs match now').waitFor();await page.locator('.ot-auto').getByText('Skipped, already applied (2)').waitFor();
  await page.locator('.ot-auto').getByRole('button',{name:'Not now'}).click();
  await tab('Applications').click();
  for(const name of ['lead','analyst']){await past.getByLabel('Search the list').fill(name);await past.locator('article').getByRole('button',{name:'Remove from list'}).click();await past.getByText('Removed.').waitFor();}
  await tab('Jobs').click();await row('QA Lead').getByRole('button',{name:'Apply',exact:true}).waitFor();
  // Auto-apply. Nothing starts before the owner sees the matches and confirms.
  const auto=page.locator('.ot-auto');
  await auto.getByText('Options',{exact:true}).click();await auto.getByLabel(/Skip job titles/).waitFor();
  await auto.getByLabel('Lowest pay, CAD a year (optional)').fill('90,000');await auto.getByLabel('Remote',{exact:true}).check();await auto.getByLabel('Hybrid',{exact:true}).check();await auto.getByLabel('Full-time').check();
  await auto.scrollIntoViewIfNeeded();await shot('auto-options');
  await auto.getByText('Options',{exact:true}).click();assert.equal(data.has('auto'),false);
  await auto.getByRole('button',{name:'Set up Auto-apply'}).click();
  // One application for each company in 30 days. The rest of this test starts after that time.
  await auto.getByText(/You applied here recently, so these wait: Fixture ?Co/).waitFor();await auto.getByRole('heading',{name:'0 jobs match now'}).waitFor();await auto.getByRole('button',{name:'Not now'}).click();
  const lastMonth=Date.now()-31*86_400_000;
  for(const [key,value] of data){if(key.startsWith('job:'))data.set(key,{...value,at:lastMonth});if(key==='past')data.set(key,value.map(entry=>({...entry,date:entry.date&&new Date(lastMonth).toISOString().slice(0,10)})));}
  await auto.getByRole('button',{name:'Set up Auto-apply'}).click();
  await auto.getByRole('heading',{name:'2 jobs match now'}).waitFor();assert.equal(data.has('auto'),false);await auto.scrollIntoViewIfNeeded();await shot('auto-preview');
  await auto.locator('article').filter({hasText:'QA Analyst'}).getByRole('button',{name:'Skip this job'}).click();
  await auto.getByRole('heading',{name:'1 job matches now'}).waitFor();
  // Asking first is the default. The form waits, and turning it off deletes it.
  assert.equal(await auto.getByLabel(/Ask me first/).isChecked(),true);
  await auto.getByRole('button',{name:'Start auto-apply'}).click();await auto.getByText(/Nothing is submitted until you approve it/).waitFor();await auto.scrollIntoViewIfNeeded();await shot('auto-ask');
  assert.equal(data.get('auto').ask,true);data.set('auto',{...data.get('auto'),due:Date.now()});await alarm();await alarm();
  const prepared=[...data.values()].find(job=>job?.auto&&job.state==='review');assert.ok(prepared,'a form waits for approval');assert.equal(submits.length,4,'nothing was submitted');
  await page.reload();await tab('Applications').click();await page.locator('article[data-state=review]').getByRole('button',{name:'Approve and submit'}).waitFor();
  await tab('Jobs').click();await auto.getByRole('button',{name:'Turn off'}).click();await auto.getByRole('button',{name:'Set up Auto-apply'}).waitFor();
  assert.equal(data.has('job:'+prepared.id),false);assert.doesNotMatch(JSON.stringify([...data]),/alex@example/);data.delete('tried:'+prepared.key);
  await auto.getByLabel(/Submit without asking/).check();await auto.getByRole('button',{name:'Set up Auto-apply'}).click();
  await auto.getByRole('heading',{name:'1 job matches now'}).waitFor();await auto.getByText(/It does not ask you before each one/).waitFor();
  await auto.getByRole('button',{name:'Start auto-apply'}).click();await auto.getByRole('button',{name:'Turn off'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  // The dashboard shows the same counts and can pause.
  await page.goto(base+'/dashboard/');
  const overview=page.locator('.ot-overview'),tiles=page.getByLabel('Application status');
  await overview.getByText('Auto-apply: on').waitFor();assert.match(await tiles.innerText(),/Applied\s*4[\s\S]*In progress\s*0[\s\S]*Needs you\s*0[\s\S]*Failed\s*0/);await shot('dashboard');
  await overview.getByRole('button',{name:'Pause'}).click();await overview.getByText('Auto-apply: paused').waitFor();assert.equal(data.get('auto').paused,true);assert.ok(data.has('auto:data'));
  data.set('auto',{...data.get('auto'),due:Date.now()});await alarm();assert.equal(submits.length,4,'nothing is sent while paused');
  await overview.getByRole('button',{name:'Resume'}).click();await overview.getByText('Auto-apply: on').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
  await page.goto('about:blank');data.set('auto',{...data.get('auto'),due:Date.now()});await alarm();await alarm();
  assert.equal(submits.length,5,'a job was submitted with no tap and no open page');
  await page.goto(base+'/one-tap/#applications');await page.getByRole('heading',{name:'Submitted (5)'}).waitFor();
  await page.locator('article[data-state=submitted]').filter({hasText:'Auto-apply'}).waitFor();
  for(const [name,job] of data) if(name.startsWith('job:')&&job.auto) data.set(name,{...job,match:82});
  await page.reload();await page.locator('article[data-state=submitted]').filter({hasText:'Auto-apply · 82% match'}).waitFor();
  // A job stopped by the owner must say so, and never blame the employer's form.
  const stoppedJob={...[...data].find(([key,job])=>key.startsWith('job:')&&job.auto)[1],id:'stopped-fixture',title:'Stopped Role',state:'manual',stopped:true};
  data.set('job:stopped-fixture',stoppedJob);await page.reload();
  await page.locator('article').filter({hasText:'Stopped Role'}).getByText(/Auto-apply was changed or stopped before this was sent\. Nothing was submitted/).waitFor();
  data.delete('job:stopped-fixture');await page.reload();await page.getByRole('heading',{name:'Submitted (5)'}).waitFor();
  await tab('Jobs').click();await auto.scrollIntoViewIfNeeded();await shot('auto-on');
  await tab('Settings').click();await shot('settings');await page.getByLabel('City',{exact:true}).fill('Ottawa');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  for(let i=0;data.get('auto:data').person.city!=='Ottawa';i++){if(i>40)throw Error('Setup change did not reach auto-apply');await new Promise(done=>setTimeout(done,100));}
  await tab('Jobs').click();await auto.getByRole('button',{name:'Turn off'}).click();await auto.getByRole('button',{name:'Set up Auto-apply'}).waitFor();
  assert.doesNotMatch(JSON.stringify([...data]),/alex@example|4165550100/,'turning it off removes the resume and contact details');
  await tab('Settings').click();await follow.getByRole('button',{name:/Remove FixtureCo/}).click();await tab('Jobs').click();await company.getByText(/You follow no companies/).waitFor();
  // An employer hiring testers is offered with its opening, never followed by itself.
  const hiring=page.locator('.ot-hiring');
  const index=[...files.keys()].find(path=>path.endsWith('/canada-search.json')),shown=files.get(index);
  files.set(index,[...shown,{...shown[1],id:'nine',title:'Payments SDET',applyUrl:'https://job-boards.greenhouse.io/fixtureco/jobs/4000009',sourceId:'greenhouse:fixtureco:4000009'}]);
  await page.reload();await tab('Jobs').click();await hiring.getByText('1 more company is hiring testers in Canada').click();
  await hiring.getByText('Payments SDET').waitFor();assert.doesNotMatch(await hiring.innerText(),/QA (?:Automation )?Engineer/,'jobs already applied to are not offered');await hiring.scrollIntoViewIfNeeded();await shot('hiring');
  await hiring.getByRole('button',{name:'Add Fixture Co'}).click();await company.getByText(/Added Fixture Co/).waitFor();await hiring.waitFor({state:'detached'});
  files.set(index,shown);await tab('Settings').click();await follow.getByRole('button',{name:/Remove Fixture Co/}).click();await tab('Jobs').click();await company.getByText(/You follow no companies/).waitFor();
  assert.equal(await row('QA Lead').count(),0);await tab('Applications').click();if(!await past.locator('input[type=file]').isVisible())await past.getByText('Import or clear the list').click();
  // Employers from the private list are read once. Only a match is followed.
  await past.locator('input[type=file]').setInputFiles({name:'more.csv',mimeType:'text/csv',buffer:Buffer.from('company,title,url,date,source\nFixtureCo,Old Job,https://job-boards.greenhouse.io/fixtureco/jobs/4999999,2026-10-01,Other tool\nGone Co,Old Job,https://job-boards.greenhouse.io/goneco/jobs/4999998,2026-10-01,Other tool\n')});
  await past.getByText(/Added 2 of 2 applications/).waitFor();
  await tab('Settings').click();await follow.getByRole('button',{name:/Check 2 companies|Check 3 companies/}).click();await follow.getByText(/Added FixtureCo/i).waitFor();
  await follow.scrollIntoViewIfNeeded();await shot('past-companies');await follow.getByRole('button',{name:/Remove FixtureCo/i}).click();
  everyone=true;await follow.getByRole('button',{name:'Add all'}).click();
  await follow.getByText(/Added StackAdapt .*Capco .*Thinkific\. No Greenhouse/).waitFor();
  assert.equal(await follow.getByRole('button',{name:/^Remove /}).count(),starters.length-1);assert.equal(await follow.getByRole('button',{name:'Thinkific',exact:true}).count(),1);
  // One switch stops everything, says so on every tab and can be turned on again.
  await page.getByRole('button',{name:'Stop everything'}).click();
  await page.getByText('All applying is stopped.',{exact:true}).waitFor();
  assert.ok(await data.get('stopped'));
  await page.reload();await page.getByText('All applying is stopped.',{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('p.notice').getByRole('button',{name:'Turn on again'}).click();
  await page.getByText('All applying is stopped.',{exact:true}).waitFor({state:'detached'});
  assert.equal(await data.get('stopped'),undefined);
  assert.deepEqual(errors,[]);
  console.log('One-tap smoke passed');
} finally { globalThis.fetch=network;await browser?.close();preview.kill(); }
