// Synthetic pages with the control structure observed on public Greenhouse,
// Lever and Ashby forms. No employer text, live request or submission.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fieldPlan } from '../extension/lib.mjs';
import { portalFor } from '../extension/portals.mjs';
import { readPosting } from '../extension/posting.mjs';

const id='11111111-2222-4333-8444-555555555555';
const file=name=>({name:name+'.docx',type:'docx',bytes:Buffer.from('Synthetic '+name).toString('base64')});
const profile={givenName:'Synthetic',familyName:'Applicant',name:'Synthetic Applicant',email:'fixture@example.invalid',tel:'+14165550101',
  city:'Ottawa',country:'Canada',linkedin:'https://example.invalid/in/fixture',portfolio:'https://example.invalid/',answer:'Example answer',
  resume:file('resume'),letter:file('cover')};
const passive=name=>`<iframe src="https://${name}.invalid/captcha" style="visibility:hidden;position:fixed;width:300px;height:80px"></iframe>`;
const upload=(key,text)=>`<div role="group" aria-labelledby="upload-label-${key}"><div id="upload-label-${key}">${text}<span>*</span></div>
  <button type="button">Attach</button><label class="hide" for="${key}">Attach</label><input id="${key}" class="hide" type="file" accept=".pdf,.docx"></div>`;
const select=(key,text)=>`<div><label for="${key}">${text}*</label><input id="${key}" role="combobox" aria-autocomplete="list"><input required tabindex="-1" aria-hidden="true"></div>`;
const question=(text,control)=>`<li class="application-question"><label><div class="application-label">${text}<span>✱</span></div><div class="application-field">${control}</div></label></li>`;
const entry=(key,text,type='text')=>`<div class="ashby-application-form-field-entry"><label for="${key}">${text}</label><input id="${key}" name="${key}" type="${type}"></div>`;
const layouts=[
  {name:'greenhouse',url:'https://job-boards.greenhouse.io/fixture/jobs/123',
    body:`<form action="https://job-boards.greenhouse.io/fixture/jobs/123"><label for="first_name">First Name*</label><input id="first_name">
      <label for="last_name">Last Name*</label><input id="last_name"><label for="email">Email*</label><input id="email">
      ${select('country','Country')}<input type="search" role="combobox" aria-label="Search" aria-autocomplete="list">
      <label for="phone">Phone*</label><input id="phone" type="tel">${select('candidate-location','Location (City)')}
      ${upload('resume','Resume/CV')}${upload('cover_letter','Cover Letter')}
      <label for="q1">Link to LinkedIn Profile*</label><input id="q1">${select('q2','Will you require visa sponsorship?')}
      <div class="grecaptcha-badge" style="width:256px;height:60px">
        <iframe src="https://fixture.invalid/recaptcha/anchor" width="256" height="60"></iframe>
        <textarea name="g-recaptcha-response" style="display:none"></textarea></div></form>`,
    keys:['givenName','familyName','email','tel','resume','letter','linkedin'],manual:['Country','Location (City)','Will you require visa sponsorship?']},
  {name:'lever',url:`https://jobs.lever.co/fixture/${id}/apply`,title:'QA Engineer',
    body:`<div class="posting-header"><h2>QA Engineer</h2></div><form id="application-form"><ul>
      ${question('Resume/CV ','<a href="#"><span>ATTACH RESUME/CV</span><input class="hide" name="resume" type="file" tabindex="-1"></a><span>Couldn\'t auto-read resume.</span>')}
      ${question('Full name','<input name="name" required>')}${question('Email','<input name="email" type="email" required>')}
      ${question('Phone ','<input name="phone" required>')}
      ${question('Current location ','<input class="location-input" id="location-input" name="location"><div>No location found.</div>')}
      ${question('LinkedIn URL','<input name="urls[LinkedIn]">')}${question('Other website','<input name="urls[Other]">')}
      <li class="application-question"><div class="application-label"><div>What tools do you use?</div></div><div class="application-field"><textarea name="cards[x][field0]"></textarea></div></li>
      <li class="application-question"><div class="application-label"><div>Do you require sponsorship?</div></div><ul><li><label><input type="radio" name="cards[x][field1]" value="Yes"><span>Yes</span></label></li><li><label><input type="radio" name="cards[x][field1]" value="No"><span>No</span></label></li></ul></li>
      <li class="application-question"><div class="application-label"><div>Preferred shift?</div></div><ul><li><label><input type="radio" name="cards[x][field2]" value="Day"><span>Day</span></label></li><li><label><input type="radio" name="cards[x][field2]" value="Night"><span>Night</span></label></li></ul></li>
      </ul><div id="h-captcha" class="h-captcha" data-sitekey="synthetic">${passive('widget')}</div><button type="submit" class="hide"></button></form>`,
    keys:['resume','name','email','tel','linkedin','portfolio','answer','answer'],manual:['Current location','Do you require sponsorship?','Do you require sponsorship?']},
  {name:'ashby',url:`https://jobs.ashbyhq.com/fixture/${id}/application`,
    body:`<div id="form" role="tabpanel" aria-labelledby="job-application-form">
      <div role="presentation"><span>Autofill from resume</span><input type="file" class="hide" tabindex="-1"></div>
      ${entry('_systemfield_name','Full Name')}${entry(id,'First Name')}${entry('a'+id,'Last Name / Surname')}${entry('_systemfield_email','Email','email')}
      ${entry('b'+id,'Phone','tel')}
      <div class="ashby-application-form-field-entry"><label for="none">Location</label><div><input role="combobox" aria-autocomplete="list"></div></div>
      ${entry('_systemfield_resume','Resume','file').replace('<input','<button type="button">Upload File</button><input class="hide"')}
      ${entry('c'+id,'Linkedin')}
      <div class="ashby-application-form-field-entry"><label for="d${id}">Are you authorized to work here?</label><div role="group"><button type="button">Yes</button><button type="button">No</button><input type="checkbox" tabindex="-1" name="d${id}"></div></div>
      <button class="submit">Submit Application</button></div>
      <div class="grecaptcha-badge" style="visibility:hidden">${passive('badge')}</div>`,
    keys:['name','givenName','familyName','email','tel','resume','linkedin'],manual:['Location','Are you authorized to work here?']},
];
const lever=layouts.find(row=>row.name==='lever');
layouts.push({...lever,url:lever.url.replace(id,'11111111-2222-4333-8444-555555555555'),body:lever.body.replace('Phone ','Mobile phone number ')});
const style='<style>.hide{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}</style>';
const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND']});
const errors=[];
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  const pages=new Map(layouts.map(row=>[row.url,row.body]));
  let posting='';
  await context.route('**/*',route=>{
    const req=route.request();
    if (req.method()!=='GET' || req.postData()) errors.push(req.method()+' '+req.url());
    const body=pages.get(req.url()) ?? (posting && req.isNavigationRequest() && !req.frame().parentFrame() ? posting : undefined);
    return body===undefined ? route.abort() : route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><title>Fixture</title>'+style+'<body>'+body+'</body>'});
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  const run=(url,values=null)=>page.evaluate(({source,values,url,portal})=>Function('return ('+source+')')()(values,url,portal),
    {source:fieldPlan.toString(),values,url,portal:portalFor(url)});
  const read=(url,provider,allowIncomplete)=>page.evaluate(({source,...input})=>Function('return ('+source+')')()(input),
    {source:readPosting.toString(),url,provider,allowIncomplete});
  for (const {name,url,keys,manual,title} of layouts) {
    await page.goto(url);
    // Record any click so filling can never reach a submit control.
    await page.evaluate(()=>{
      window.clicks=[];window.submits=0;
      document.addEventListener('click',event=>{if(event.target.closest('button'))window.clicks.push(event.target.textContent);},true);
      document.addEventListener('submit',event=>{event.preventDefault();window.submits++;},true);
    });
    const plan=await run(url);
    assert.equal(plan.blocked,false,name);
    assert.deepEqual(plan.matches.map(row=>row.key),keys,name);
    const labels=plan.failures.map(row=>row.label);
    for (const label of manual) assert.ok(labels.includes(label),name+' leaves '+label);
    if (title) assert.equal((await read(url,'Lever',true)).title,title);
    const approved=plan.matches.map(row=>({...row,value:row.kind==='radio' ? 'Day' : profile[row.key]}));
    const result=await run(url,approved);
    assert.deepEqual(result.filled,plan.matches.map(row=>row.index),name);
    const files=await page.locator('input[type=file]').evaluateAll(list=>list.map(el=>el.files[0]?.name ?? ''));
    assert.deepEqual(files,name==='greenhouse' ? ['resume.docx','cover.docx'] : name==='ashby' ? ['','resume.docx'] : ['resume.docx']);
    assert.deepEqual(await page.locator('[role=combobox],.location-input').evaluateAll(list=>list.map(el=>el.value).filter(Boolean)),[],name);
    assert.deepEqual(await page.locator('input:checked').evaluateAll(list=>list.map(el=>el.value)),name==='lever' ? ['Day'] : []);
    assert.deepEqual(await page.evaluate(()=>[window.clicks,window.submits]),[[],0]);

    // A visible challenge still stops a new scan and an approved fill.
    await page.reload();
    const fresh=await run(url);
    await page.evaluate(()=>{const frame=document.createElement('iframe');frame.src='https://fixture.invalid/captcha/challenge';frame.width=300;frame.height=300;document.body.append(frame);});
    const stopped=await run(url,fresh.matches.map(row=>({...row,value:profile[row.key]})));
    assert.equal(stopped.reason,'captcha',name);
    assert.equal((await run(url)).reason,'captcha',name);
    assert.deepEqual(await page.locator('input:not([type=radio]):not([type=checkbox])').evaluateAll(list=>list.map(el=>el.value).filter(Boolean)),[],name);
  }
  // A French form fills only recognized contact fields. Eligibility stays manual.
  posting=`<div id="form" role="tabpanel">${entry('_systemfield_name','Nom')}${entry('_systemfield_email','Adresse e-mail','email')}
    ${entry('fr1','Téléphone','tel')}${entry('fr2','Lien vers ton profil LinkedIn')}${entry('fr3','Nom')}
    ${entry('fr4','Êtes-vous autorisé à travailler au Canada ?')}${entry('fr5','Condamnations criminelles')}${entry('fr6','Statut de résident permanent')}</div>`;
  const frenchUrl=`https://jobs.ashbyhq.com/french/${id}/application`;
  await page.goto(frenchUrl);
  const french=await run(frenchUrl);
  assert.deepEqual(french.matches.filter(row=>row.key!=='answer').map(row=>row.key),['name','email','tel','linkedin']);
  assert.deepEqual(french.matches.filter(row=>row.key==='answer').map(row=>row.label),['Nom']);
  assert.equal(french.failures.filter(row=>row.reason.startsWith('Sensitive')).length,3);
  posting='';

  // Two candidate panels are ambiguous, and any real form takes precedence.
  const ashby=layouts[2];
  await page.goto(ashby.url);
  await page.evaluate(()=>document.body.append(document.querySelector('#form').cloneNode(true)));
  assert.equal((await run(ashby.url)).matches.length,0);
  await page.goto(ashby.url);
  await page.evaluate(()=>document.body.append(document.createElement('form')));
  assert.equal((await run(ashby.url)).matches.length,0);

  const postingUrl=`https://jobs.ashbyhq.com/fixture/${id}`;
  posting='<h1 class="ashby-job-posting-heading">QA Engineer</h1><div class="ashby-job-posting-description-container"><div class="ashby-job-posting-description"><p>Test synthetic releases and report defects clearly.</p></div></div>';
  await page.goto(postingUrl);
  assert.equal((await read(postingUrl,'Ashby',false)).description,'Test synthetic releases and report defects clearly.');
  assert.deepEqual(errors,[]);
  console.log('Real layouts passed · Greenhouse, Lever and Ashby structure, passive badges, visible challenges, list fields, attachments and no submission.');
} finally { await browser.close(); }
