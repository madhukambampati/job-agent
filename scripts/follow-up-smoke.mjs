import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,devices} from 'playwright';

// Hiring manager follow-up and reply alerts, with synthetic data only. Links to
// other sites are checked by address and never opened.
const base='http://127.0.0.1:4276', shots=process.env.FOLLOW_UP_SHOTS;
const preview=spawn('python3',['scripts/local-preview.py','--port','4276'],{stdio:'ignore'});
const key='k'.repeat(43), at=Date.now()-3_600_000;
const tracked={id:'a1',title:'QA Engineer',company:'Maple Example',country:'Canada',url:'',status:'Applied',date:'2026-12-01'};
const job={id:'00000000-0000-4000-8000-000000000001',key:'greenhouse:maple:1',title:'Senior SDET',company:'Maple Example',url:'https://job-boards.greenhouse.io/maple/jobs/1',state:'submitted',evidence:'greenhouse-receipt',at,updated:at};
const postingReads=[],named='7fd242fc-0000-4000-8000-277208aa5689',postings={'https://api.ashbyhq.com/posting-api/job-board/birch':{jobs:[
  {id:named,title:'Staff SDET',descriptionHtml:'<p>Reports To: Robin Vale, Director, Engineering</p><p>Test the release.</p><p>Requirements: Playwright and SQL.</p><p>Recruiter: Sam Roe, careers@birch.example</p>'}]},
  'https://boards-api.greenhouse.io/v1/boards/maple/jobs/1':{id:1,title:'Senior SDET',content:'&lt;p&gt;Test the release with the team.&lt;/p&gt;'}};
let browser;
try {
  for(let i=0;!(await fetch(base+'/').catch(()=>null));i++){if(i>40||preview.exitCode!==null)throw Error('No preview');await new Promise(done=>setTimeout(done,100));}
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const errors=[],open=async(device,store,answers={})=>{
    const context=await browser.newContext({...device,reducedMotion:'reduce',serviceWorkers:'block'});context.setDefaultTimeout(9000);
    context.on('weberror',event=>errors.push(event.error().message));
    const calls=[];
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      // The public posting is the only other address this window may read.
      if(postings[url.href]){postingReads.push([url.href,request.method(),request.headers().cookie]);return route.fulfill({json:postings[url.href],headers:{'access-control-allow-origin':'*'}});}
      if(url.origin!==base){errors.push('Unexpected host '+url.origin);return route.abort();}
      if(!url.pathname.startsWith('/cloud/')) return route.continue();
      const call=request.method()+' '+url.pathname.slice(7);calls.push(call);
      const answer=answers[call];return answer?route.fulfill({json:typeof answer==='function'?answer(request):answer}):route.fulfill({status:404,json:{error:'Not found.'}});
    });
    await context.addInitScript(values=>{
      if(!location.protocol.startsWith('http')) return;
      if(!sessionStorage.getItem('seeded')) for(const [name,value] of Object.entries(values)) localStorage.setItem('careerkit:'+name,JSON.stringify(value));
      sessionStorage.setItem('seeded','1');
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
    },store);
    return {context,calls,page:await context.newPage()};
  };
  const wide=page=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  // Text cut off inside the window does not make the page itself wider.
  const clipped=box=>box.evaluate(node=>[node,...node.querySelectorAll('p,h2,h3,li')].filter(item=>item.scrollWidth>item.clientWidth+1).length);

  const linked={id:'a'.repeat(64),sender:'Jamie Sample <sender@example.test>',subject:'Recruiter response',body:'Could we speak this week?',date:'',read:false,category:'Recruiter',applicationId:'a1'};
  const {page,calls,context}=await open(devices['Pixel 7'],{inbox:[linked,{...linked,id:'e'.repeat(64),subject:'A different role',applicationId:'a2'}],tracker:[tracked,{...tracked,id:'a2',title:'SDET',company:'Cedar Example',status:'Saved'}],profile:{name:'Alex Example'}});
  await page.goto(base+'/application-tracker/');
  const find=page.getByRole('button',{name:'Search for hiring manager'});
  await find.waitFor();assert.equal(await find.count(),1,'a saved job has nobody to follow up with yet');
  await find.click();
  const sheet=page.getByRole('dialog',{name:'Follow up'});
  assert.equal(await sheet.getByText('From linked recruiter messages').count(),0,'the sender stays hidden until reviewed');
  await sheet.getByRole('button',{name:'Close'}).click();
  await page.getByRole('button',{name:'Review recruiter messages'}).click();
  const messages=page.getByRole('group',{name:'Messages',exact:true});
  await messages.getByText('Recruiter response',{exact:true}).waitFor();
  assert.equal(await messages.getByRole('button').count(),1);
  assert.equal(await page.getByRole('button',{name:'Unread',exact:true}).getAttribute('aria-pressed'),'true');
  await messages.getByText('Recruiter response',{exact:true}).click();
  await page.getByText('Could we speak this week?',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Inbox',exact:true}).click();
  await messages.getByText('A different role',{exact:true}).waitFor();
  assert.equal(await messages.getByRole('button').count(),2,'Inbox clears the recruiter shortcut filters');
  await page.getByRole('button',{name:'Applications',exact:true}).click();
  await find.click();
  const useSender=sheet.getByRole('button',{name:'Use Jamie Sample in draft'});
  await useSender.waitFor();
  assert.equal(await sheet.getByLabel('Their name or profile link').inputValue(),'');
  await useSender.click();
  assert.match(await sheet.getByLabel('Message',{exact:true}).inputValue(),/^Hi Jamie,/);
  assert.ok(await useSender.isDisabled());
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('careerkit:tracker')),/Jamie|sender@/);
  assert.equal(await clipped(sheet),0);
  if(shots) await page.screenshot({path:shots+'/recruiter.png'});
  await sheet.getByLabel('Their name or profile link').fill('');
  const links=await sheet.getByRole('link').evaluateAll(items=>items.map(item=>[item.href,item.rel,item.target]));
  assert.equal(links.length,3);
  for(const [href,rel,target] of links){assert.ok(['www.linkedin.com','www.google.com'].includes(new URL(href).hostname));assert.equal(rel,'noopener noreferrer');assert.equal(target,'_blank');assert.doesNotMatch(href,/Alex|Jamie|sender/);}
  await sheet.getByText('Check a hiring-team export').click();
  await sheet.getByLabel('Official company domain').fill('maple.example');
  const person={basic_profile:{name:'Sam Example'},experience:{employment_details:{current:[
    {name:'Maple Example',company_website:'maple.example',title:'QA Manager'}]}}};
  await sheet.getByLabel('Review contacts locally').setInputFiles({name:'team.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({profiles:[person]}))});
  await sheet.getByText(/Possible contacts only/).waitFor();
  assert.equal(await clipped(sheet),0);
  await sheet.getByRole('button',{name:'Use Sam Example in draft'}).click();
  assert.equal(await sheet.getByLabel('Their name or profile link').inputValue(),'Sam Example, QA Manager');
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/Sam Example/);
  await sheet.getByText('Check a hiring-team export').click();
  await sheet.getByLabel('Their name or profile link').fill('Sam Lee, QA Manager');
  assert.match(await sheet.getByLabel('Message',{exact:true}).inputValue(),/^Hi Sam, I applied for the QA Engineer role at Maple Example\./);
  assert.equal(await clipped(sheet),0);assert.equal(await sheet.evaluate(node=>getComputedStyle(node).whiteSpace),'normal');
  if(shots) await page.screenshot({path:shots+'/follow-up.png'});
  await sheet.getByRole('button',{name:'Email'}).click();assert.match(await sheet.getByLabel('Message',{exact:true}).inputValue(),/on December 1/);
  await sheet.getByRole('button',{name:'Copy message'}).click();await sheet.getByText('Copied.').waitFor();assert.match(await page.evaluate(()=>window.copied),/^Hi Sam,/);
  assert.ok(await wide(page)<=0);
  await sheet.getByLabel('Follow up on').fill('2027-02-03');await sheet.getByRole('button',{name:'Save to Tracker'}).click();
  await page.getByText('Follow-up saved for Maple Example.').waitFor();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')).find(row=>row.id==='a1'));
  assert.equal(saved.recruiter,'Sam Lee, QA Manager');assert.equal(saved.followup,'2027-02-03');assert.equal(saved.status,'Applied','following up never changes the status');
  // Recording a sent message keeps the status, clears the date and is shown next time.
  await find.click();await sheet.getByRole('button',{name:'I sent it'}).click();await page.getByText('Recorded your follow-up with Maple Example.').waitFor();
  const followed=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')).find(row=>row.id==='a1'));
  assert.equal(followed.timeline.at(-1).kind,'followup');assert.equal(followed.followup,'');assert.equal(followed.status,'Applied');
  await find.click();await sheet.getByText(/You recorded a follow-up on/).waitFor();await sheet.getByRole('button',{name:'Close'}).click();

  // A person named in the employer's posting is shown and can still be corrected.
  await page.evaluate(url=>{const rows=JSON.parse(localStorage.getItem('careerkit:tracker'));localStorage.setItem('careerkit:tracker',JSON.stringify([{...rows[0],id:'a3',title:'Staff SDET',company:'Birch Example',recruiter:'',followup:'',url}]));},'https://jobs.ashbyhq.com/birch/'+named);
  await page.reload();assert.equal(postingReads.length,0,'nothing is read before the window opens');await find.click();
  await sheet.getByText('Robin Vale',{exact:true}).waitFor();assert.equal(postingReads.length,1);assert.deepEqual(postingReads[0].slice(1),['GET',undefined]);
  assert.equal(await sheet.getByLabel('Their name or profile link').inputValue(),'Robin Vale, Director, Engineering');
  assert.match(await sheet.getByLabel('Message',{exact:true}).inputValue(),/^Hi Robin,/);
  await sheet.getByText('The job posting says: “Recruiter: Sam Roe, careers@birch.example”').waitFor();
  const draft=new URL(await sheet.getByRole('link',{name:'Open an email draft'}).getAttribute('href'));
  assert.equal(draft.protocol+draft.pathname,'mailto:careers@birch.example');assert.match(draft.searchParams.get('body'),/^Hi Sam,/);
  assert.equal(await clipped(sheet),0);if(shots) await page.screenshot({path:shots+'/follow-up-person.png'});
  assert.match(new URL(await sheet.getByRole('link',{name:'Robin Vale on LinkedIn'}).getAttribute('href')).searchParams.get('keywords'),/^"Robin Vale" "Birch Example"$/);
  assert.equal(await clipped(sheet),0);assert.ok(await wide(page)<=0);if(shots) await page.screenshot({path:shots+'/stated.png'});
  await sheet.getByLabel('Their name or profile link').fill('');assert.match(await sheet.getByLabel('Message',{exact:true}).inputValue(),/^Hi there,/,'a cleared name stays cleared');
  await sheet.getByRole('button',{name:'Close'}).click();
  await page.evaluate(rows=>localStorage.setItem('careerkit:tracker',JSON.stringify(rows)),[saved]);await page.reload();

  // Anyone can use the alerts without a connection to the site.
  await page.getByRole('button',{name:'Inbox'}).click();
  await page.getByText('Set it up (about 5 minutes').click();
  await page.getByRole('button',{name:'Copy the script'}).click();await page.getByText('Script copied.').waitFor();
  let script=await page.evaluate(()=>window.copied);
  assert.match(script,/"key": ""/);assert.match(script,/"Maple Example"/);assert.doesNotMatch(script,/__SETTINGS__|Cedar|Alex/);
  await page.getByRole('button',{name:'Copy the permissions'}).click();await page.getByText('Permissions copied.').waitFor();
  assert.match(await page.evaluate(()=>window.copied),/gmail\.readonly/);
  assert.equal(await clipped(page.locator('#reply-alerts')),0);
  if(shots) await page.locator('#reply-alerts').screenshot({path:shots+'/alerts.png'});
  assert.ok(await wide(page)<=0);assert.deepEqual(calls,[]);await context.close();

  // The owner's connected browser also shows the replies.
  const asked=[];
  let replies=[{id:'b'.repeat(64),company:'Maple Example',kind:'Interview',at}];
  const owner=await open(devices['Pixel 7'],{oneTapKey:key,tracker:[tracked],
    oneTap:{person:{givenName:'Alex',familyName:'Example',email:'alex@example.com',tel:'4165550100'},facts:{},answers:[],approved:true},
    resumes:[{id:'sample',name:'resume.pdf',text:'Alex Example\nExperience\n- Automated the payment checks in Java with Playwright for two releases.',updatedAt:1}],oneTapResume:{name:'resume.pdf',type:'application/pdf',bytes:'JVBERi0='},oneTapCompanies:[{provider:'greenhouse',board:'maple',name:'Maple Example'}]},{
    'POST board':{jobs:[{title:'QA Engineer',location:'Toronto, Ontario, Canada',url:'https://job-boards.greenhouse.io/maple/jobs/77',posted:new Date(at).toISOString()}]},
    'POST questions':request=>{asked.push(request.postDataJSON());return {forms:[[{n:0,label:'First Name',name:'first_name',required:true,kind:'text'},
      {n:1,label:'Have you been convicted of a crime?',name:'question_1',required:true,kind:'combo',options:['Yes','No']},{n:2,label:'Describe your Playwright experience',name:'question_2',required:true,kind:'textarea'}]]};},
    'GET jobs':{jobs:[job],laptop:0,past:0},'GET history':{past:[],turn:0},'POST history':{added:0,total:0},'GET auto':{on:false},
    'GET replies':()=>({on:true,checked:at,replies}),'POST replies/done':()=>{replies=[];return {};},'POST replies/key':{key:'r'.repeat(43)},
  });
  await owner.page.goto(base+'/one-tap/#replies');
  const panel=owner.page.locator('#replies');
  await panel.getByText('Interview · Maple Example').waitFor();
  assert.equal(new URL(await panel.getByRole('link',{name:'Open in Gmail'}).getAttribute('href')).hostname,'mail.google.com');
  await owner.page.getByRole('button',{name:'Search for hiring manager'}).click();
  await owner.page.getByText('The job posting does not say who this role reports to.').waitFor();
  await owner.page.getByRole('dialog',{name:'Follow up'}).getByRole('button',{name:'Close'}).click();
  if(shots) await owner.page.screenshot({path:shots+'/replies.png'});
  await panel.getByRole('button',{name:'Done'}).click();await panel.getByText('No replies yet.').waitFor();
  await owner.page.getByRole('button',{name:'Settings'}).click();
  // Employer questions are read on request, answered once and kept for that employer.
  assert.equal(asked.length,0);
  await owner.page.getByRole('button',{name:'Find questions'}).click();
  await owner.page.getByText('1 employer needs answers.').waitFor();assert.deepEqual(asked,[{provider:'greenhouse',board:'maple',ids:['77']}]);
  const employer=owner.page.locator('.ot-employers > details');
  await employer.locator('> summary').click();
  assert.equal(await employer.getByText('First Name').count(),0,'saved contact details are not asked again');
  assert.equal(await employer.getByLabel('Have you been convicted of a crime?').inputValue(),'','nothing is preselected');
  await employer.getByLabel('Have you been convicted of a crime?').selectOption('No');
  await employer.getByRole('button',{name:'Save for Maple Example'}).click();await employer.getByText('1 question',{exact:true}).waitFor();
  // Resume lines are offered on request, fill the box only when chosen, and stay editable.
  const about=employer.getByLabel('Describe your Playwright experience');assert.equal(await about.inputValue(),'');
  assert.equal(await employer.getByText('From your resume').count(),1,'a personal declaration gets no reminder');
  await employer.getByText('From your resume').click();if(shots) await owner.page.locator('.ot-employers').screenshot({path:shots+'/hint.png'});
  await employer.getByRole('button',{name:'Use as a draft'}).click();
  assert.equal(await about.inputValue(),'Automated the payment checks in Java with Playwright for two releases.');
  assert.equal(await employer.getByRole('button',{name:'Use as a draft'}).count(),0,'a written answer is never replaced');
  assert.ok(await owner.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await about.fill('Testing payments.');if(shots) await owner.page.locator('.ot-employers').screenshot({path:shots+'/questions.png'});
  await employer.getByRole('button',{name:'Save for Maple Example'}).click();await employer.getByText('Ready').waitFor();await owner.page.getByText('All ready.').waitFor();
  const setup=await owner.page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:oneTap')));
  assert.deepEqual(Object.keys(setup.employers),['greenhouse:maple']);assert.equal(setup.employers['greenhouse:maple'].length,2);assert.deepEqual(setup.answers,[],'declarations never join the reusable answers');assert.equal(setup.approved,true);
  // Suggestions never join the list by themselves.
  await owner.page.getByText('More employers hiring in Canada').click();await owner.page.getByRole('button',{name:'Cohere',exact:true}).waitFor();
  assert.equal(await owner.page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:oneTapCompanies')).length),1);assert.equal(owner.calls.filter(call=>call==='POST board').length,1);
  if(shots) await owner.page.locator('.ot-follow').screenshot({path:shots+'/employers.png'});
  await owner.page.getByText('Set it up (about 5 minutes').click();
  await owner.page.getByRole('button',{name:'Copy the script'}).click();await owner.page.getByText('Script copied.').waitFor();
  script=await owner.page.evaluate(()=>window.copied);assert.match(script,new RegExp('"key": "r{43}"'));assert.doesNotMatch(script,/k{43}/,'the device key never leaves the browser');
  if(shots) await owner.page.locator('#reply-alerts').screenshot({path:shots+'/owner-alerts.png'});
  assert.ok(await wide(owner.page)<=0);
  // A pasted public link fills the form. What the applicant typed stays.
  const paste=await open(devices['Pixel 7'],{}), before=postingReads.length;
  await paste.page.goto(base+'/apply/');
  await paste.page.getByLabel('Job link').fill('https://jobs.ashbyhq.com/birch/'+named);
  await paste.page.getByText('Filled in from the posting.').waitFor();
  assert.equal(await paste.page.getByLabel('Job title',{exact:true}).inputValue(),'Staff SDET');
  assert.equal(await paste.page.getByLabel('Company',{exact:true}).inputValue(),'Birch');
  assert.match(await paste.page.getByRole('textbox',{name:/^Job description/}).inputValue(),/Requirements: Playwright and SQL\./);
  await paste.page.getByLabel('Company',{exact:true}).fill('Birch Example');
  await paste.page.getByLabel('Job link').fill('https://job-boards.greenhouse.io/maple/jobs/1');
  await paste.page.waitForFunction(()=>document.querySelector('.add-job textarea').value.includes('with the team'));
  assert.equal(await paste.page.getByLabel('Job title',{exact:true}).inputValue(),'Senior SDET');
  assert.equal(await paste.page.getByLabel('Company',{exact:true}).inputValue(),'Birch Example');
  await paste.page.getByLabel('Job link').fill('https://example.com/job');await paste.page.waitForTimeout(600);
  assert.equal(await paste.page.getByLabel('Job title',{exact:true}).inputValue(),'','details of the last link never stay beside a new one');
  assert.equal(await paste.page.getByLabel('Company',{exact:true}).inputValue(),'Birch Example');
  assert.equal(postingReads.length,before+2,'only the two public boards are read');
  for(const [,method,cookie] of postingReads.slice(before)){assert.equal(method,'GET');assert.equal(cookie,undefined);}
  assert.ok(await wide(paste.page)<=0);
  if(shots) await paste.page.screenshot({path:shots+'/paste-link.png',fullPage:true});
  // A typed value can match the import exactly. Clearing the URL should
  // reset only the imported fields, even if the read completed later.
  const pastedLink=paste.page.getByLabel('Job link');
  const typedCompany=paste.page.getByLabel('Company',{exact:true});
  await typedCompany.fill('Birch');
  await pastedLink.fill('https://jobs.ashbyhq.com/birch/'+named);
  await paste.page.getByText('Filled in from the posting.').waitFor();
  await pastedLink.fill('');
  await paste.page.waitForFunction(()=>!document.querySelector('.add-job textarea').value);
  assert.equal(await paste.page.getByLabel('Job title',{exact:true}).inputValue(),'');
  assert.equal(await typedCompany.inputValue(),'Birch');
  await pastedLink.fill('https://jobs.lever.co/birch/'+named);
  await paste.page.getByText(/Lever restricts website imports/).waitFor();
  assert.equal(postingReads.length,before+3);
  assert.equal(await typedCompany.inputValue(),'Birch');
  // Two lines of a posting show the terms found, never a percentage.
  await paste.page.getByLabel('Job link').fill('');await paste.page.getByLabel('Job title',{exact:true}).fill('SDET');
  await paste.page.getByRole('textbox',{name:/^Job description/}).fill('Test our app with Playwright.');
  await paste.page.getByRole('button',{name:'Start application'}).click();
  const editor=paste.page.getByRole('dialog');
  await editor.locator('input[type="file"]').setInputFiles({name:'QA.txt',mimeType:'text/plain',buffer:Buffer.from('Alex Example\nQA Engineer\nExperience\nQA Engineer | Sample A | 2020 - Present\n• Built Playwright checks for the checkout page.\n• Ran the regression suite for every release.')});
  await editor.locator('.match-panel').getByText('too short for a match score').waitFor();
  assert.equal(await editor.locator('.proof-header strong').innerText(),'Unscored');
  assert.deepEqual(errors,[]);
  console.log('Follow-up passed. Hiring manager searches, message limits, Tracker save, reply alerts with and without a connection, and no outside requests.');
} finally { await browser?.close(); preview.kill(); }
