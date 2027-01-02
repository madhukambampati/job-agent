// "Fill this form" from the real toolbar popup on synthetic employer pages.
// No employer site is contacted and no application is sent.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cp,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

const profile={givenName:'Synthetic',familyName:'Applicant',email:'fixture@example.invalid',tel:'+14165550101',city:'Toronto',country:'Canada',linkedin:'https://example.invalid/in/fixture',notice:'2 weeks'};
const watch=`<script>window.sent=0;addEventListener('submit',e=>{e.preventDefault();sent++;},true);document.addEventListener('click',e=>{if(e.target.closest('[type=submit],.send'))sent++;},true);</script>`;
const pages={
  // Labels tied with for and id, a file button, a declaration and a prefilled field.
  labels:['https://fixture.bamboohr.com/careers/12',`<header><form role="search"><input aria-label="Email" id="top"></form></header><form>
    <label for="f">First Name *</label><input id="f" required><label for="l">Last Name *</label><input id="l" required>
    <label for="e">Email *</label><input id="e" type="email" required><label for="c">City</label><input id="c" value="Ottawa">
    <label for="co">Country</label><select id="co"><option value="">Select</option><option value="1">Canada</option><option value="2">France</option></select>
    <fieldset><legend>Resume *</legend><label>Choose file<input id="r" type="file" accept=".pdf,.docx" required></label></fieldset>
    <label for="a">Are you legally authorized to work in Canada? *</label><select id="a" required><option value="">Select</option><option>Yes</option><option>No</option></select>
    <label for="ln">Legal first name</label><input id="ln"><label><input type="checkbox" id="ok" required> I agree to the privacy policy</label>
    <label for="n">What is your notice period?</label><input id="n"><button type="submit">Submit</button></form>`],
  // Questions named through aria-labelledby, without a form element.
  aria:['https://apply.workable.com/fixture/j/ABC/apply/',`<main><span id="q1">First name *</span><input aria-labelledby="q1" id="f"><span id="q2">Email</span><input aria-labelledby="q2" id="e">
    <span id="q3">Phone</span><input type="tel" aria-labelledby="q3" id="p"><div role="radiogroup" aria-labelledby="q4"><span id="q4">Do you have a car? *</span><label><input type="radio" name="x" required>Yes</label><label><input type="radio" name="x">No</label></div>
    <button class="send">Submit application</button></main>`],
  // Web components with an open shadow root.
  shadow:['https://jobs.smartrecruiters.com/oneclick-ui/company/Fixture/publication/1',`<main><x-input label="First name *"></x-input><x-input label="Last name *"></x-input><x-input label="Email *"></x-input><button class="send">Next</button></main>
    <script>customElements.define('x-input',class extends HTMLElement{connectedCallback(){this.attachShadow({mode:'open'}).innerHTML='<input>';}});</script>`],
  // The form sits in a same-site frame. Another site's frame is out of reach.
  frame:['https://careers-fixture.icims.com/jobs/10/qa/candidate',`<input aria-label="Keyword"><iframe src="https://careers-fixture.icims.com/inner"></iframe><iframe src="https://elsewhere.example/widget"></iframe>`],
  information:['https://fixture.wd3.myworkdayjobs.com/en-US/careers/job/Toronto/QA_3/apply',`<div data-automation-id="progressBarActiveStep">My Information</div>
    <form><label>First name (required)<input id="first"></label><label>Confirm email address<input id="again"></label>
    <label>City / Town<input id="city"></label><label>Country / Region<select id="country"><option>France</option><option>Canada</option></select></label>
    <label for="countryPicker">Country</label><button type="button" id="countryPicker" aria-haspopup="listbox" onclick="document.querySelector('#unsafe').hidden=false">Select</button>
    <button type="submit" role="option" hidden id="unsafe">Canada</button></form>`],
  login:['https://fixture.wd3.myworkdayjobs.com/en-US/careers/job/Toronto/QA_1/apply','<label>Email<input id="e"></label><label>Password<input type="password"></label>'],
  identity:['https://fixture.wd3.myworkdayjobs.com/en-US/careers/job/Toronto/QA_2/apply','<ul data-automation-id="progressBar"><li aria-current="step">Self Identify</li></ul><label>Name<input id="e"></label>'],
  // Lists drawn by the site: a button, a typed search, a place search and a
  // personal question. Submit-like buttons count as a send.
  lists:['https://fixture.bamboohr.com/careers/13',`<form><label for="co">Country *</label><button type="button" id="co" aria-haspopup="listbox" aria-expanded="false">Select One</button>
    <label for="pr">Province *</label><div class="box"><span id="prv"></span><input id="pr" role="combobox" aria-expanded="false" autocomplete="off"></div>
    <label for="ci">City *</label><input id="ci" role="combobox" aria-controls="cil"><div id="cil" role="listbox"></div>
    <span id="gl">Gender</span><div id="ge" role="combobox" tabindex="0" aria-labelledby="gl ge">Select</div>
    <label for="ph">Phone Type *</label><button type="button" id="ph" aria-haspopup="listbox">Mobile</button>
    <label for="no">Notice period</label><button type="button" id="no" aria-haspopup="listbox">Select One</button>
    <label for="bad">LinkedIn</label><button id="bad" aria-haspopup="listbox">Select</button>
    <button type="submit">Submit</button></form><div id="pop"></div><script>
    const $=id=>document.getElementById(id),menu=(host,names,pick)=>{host.innerHTML='<ul role="listbox">'+names.map(name=>'<li role="option">'+name+'</li>').join('')+'</ul>';
      for(const li of host.querySelectorAll('li'))li.onclick=()=>{host.innerHTML='';pick(li.textContent);};};window.opened=[];
    for(const [id,names] of [['co',['Canada (French)','Canada','Cameroon']],['no',['1 month','3 months']],['ge',['X','Y']],['bad',['a']]])$(id).addEventListener('click',()=>{opened.push(id);
      if($('pop').innerHTML){$('pop').innerHTML='';$(id).setAttribute('aria-expanded','false');return;}
      $(id).setAttribute('aria-expanded','true');setTimeout(()=>menu($('pop'),names,name=>{$(id).textContent=name;$(id).setAttribute('aria-expanded','false');}),150);});
    $('pr').addEventListener('input',()=>{const found=['Ontario','Quebec'].filter(name=>name.toLowerCase().startsWith($('pr').value.toLowerCase()));if($('pr').value)menu($('pop'),found,name=>{$('prv').textContent=name;$('pr').value='';});else $('pop').innerHTML='';});
    $('ci').addEventListener('input',()=>{if($('ci').value)setTimeout(()=>menu($('cil'),['Toronto, Ohio, United States','Toronto, Ontario, Canada'],name=>{$('ci').value=name;}),300);else $('cil').innerHTML='';});</script>`],
  none:['https://fixture.bamboohr.com/careers','<h1>Jobs</h1>'],
  // The website with a saved profile, and a stand-in for its Tracker page.
  site:['http://127.0.0.1:4173/profile/',`<h1>Profile</h1><script>
    const save=(key,value)=>localStorage.setItem('careerkit:'+key,JSON.stringify(value));
    save('profile',{givenName:'Website',familyName:'Applicant',email:'site@example.invalid',city:'Toronto',authorization:'Private note',screening:'Do you have a car? | No'});
    save('profiles',{version:1,activeId:'local',items:[{id:'local',label:'QA',details:{street:'1 Test Street',province:'Ontario',postalCode:'M5V 0A1'}}]});
    save('oneTap',{person:{},answers:[{question:'Gender',answer:'X'}],binding:{profileId:'local'}});save('oneTapResume',{name:'Site resume.pdf',bytes:btoa('site file')});</script>`],
  tracker:['http://127.0.0.1:4173/application-tracker/',`<h1>Tracker</h1><script>window.records=[];document.addEventListener('careerkit:tracker-ready',e=>e.preventDefault());
    document.addEventListener('careerkit:receipt',e=>{records.push(JSON.parse(e.detail));e.preventDefault();});</script>`],
  address:['https://apply.workable.com/fixture/j/DEF/apply/?utm_source=x',`<title>QA Analyst - Fixture</title><form><label>Email *<input id="e" required></label><label>*Address 1<input id="a" required></label>
    <label>*Province / State (abbreviated)<input id="p" required></label><label>*Postal / Zip Code<input id="z" required></label>
    <fieldset><legend>Do you have a car? *</legend><label><input type="radio" name="car" value="y" required>Yes</label><label><input type="radio" name="car" value="n" id="no">No</label></fieldset>
    <label for="r">Resume Choose file</label><input id="r" type="file" accept=".pdf" required></form>`],
};
const inner='<form><label>First name<input id="f"></label><label>Email<input id="e"></label><label>Why this job?<textarea required></textarea></label><button type="submit">Send</button></form>';
const folder=await mkdtemp(join(tmpdir(),'afy-any-')),directory=join(folder,'extension');
const id=createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,hex=>String.fromCharCode(97+parseInt(hex,16)));
let context;
try {
  await cp(resolve('extension'),directory,{recursive:true});
  await writeFile(join(directory,'generated/site.js'),"export const siteOrigin='http://127.0.0.1:4173';");
  context=await chromium.launchPersistentContext(folder,{channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory]});
  context.setDefaultTimeout(10_000);
  const strange=[],errors=[];
  await context.route(/^https?:/,route=>{
    const request=route.request(),url=request.url(),body=Object.values(pages).find(page=>page[0]===url)?.[1]??(url.endsWith('/inner')?inner:url==='https://elsewhere.example/widget'?'<label>Email<input id="e"></label>':null);
    if(request.method()!=='GET'||body===null){strange.push(url);return route.abort();}
    return route.fulfill({contentType:'text/html',body:body+watch});
  });
  const settings=await context.newPage();settings.on('pageerror',error=>errors.push(error.message));
  await settings.goto('chrome-extension://'+id+'/options.html');
  await settings.evaluate(async profile=>{await chrome.storage.local.set({profile,resumes:[{id:'r1',name:'My resume.pdf',type:'pdf',bytes:btoa('synthetic file')}]});},profile);
  const cdp=await context.browser().newBrowserCDPSession();
  const open=async name=>{
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pages[name][0]);await page.bringToFront();
    await settings.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
    await settings.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    await cdp.send('Extensions.triggerAction',{id,targetId:targetInfos.find(item=>item.url===pages[name][0]).targetId});
    await settings.waitForFunction(()=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#extension-tools')?.hidden===false);
    const popup=await settings.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
    const wait=text=>settings.waitForFunction(([doc,text])=>doc.querySelector('#fill-form-status').textContent.includes(text),[popup,text]);
    return {page,popup,wait,click:selector=>popup.evaluate((doc,selector)=>doc.querySelector(selector).click(),selector),
      shown:()=>popup.evaluate(doc=>[...doc.querySelectorAll('#fill-form-list label')].map(el=>el.querySelector('b').textContent+': '+el.querySelector('span').lastChild.textContent)),
      left:()=>popup.evaluate(doc=>[...doc.querySelectorAll('#fill-form-left li')].map(el=>el.textContent))};
  };
  const sent=page=>page.evaluate(()=>window.sent);

  let t=await open('information');
  await t.click('#fill-form-read');await t.wait('Check each value');
  assert.equal((await t.shown()).length,4);
  await t.page.locator('#city').evaluate(el=>el.labels[0].firstChild.data='Government identifier');
  await t.click('#fill-form-go');await t.wait('Filled 2 of 4');
  assert.equal(await t.page.locator('#first').inputValue(),profile.givenName);
  assert.equal(await t.page.locator('#again').inputValue(),profile.email);
  assert.equal(await t.page.locator('#city').inputValue(),'');
  assert.equal(await t.page.locator('#country').inputValue(),'France');
  assert.equal(await sent(t.page),0);await t.page.close();

  t=await open('labels');
  assert.deepEqual(await t.popup.evaluate(doc=>['fill-form','unsupported'].map(id=>doc.getElementById(id).hidden)),[false,true]);
  assert.equal(await t.page.locator('#f').inputValue(),'','nothing is read or written before the click');
  await t.click('#fill-form-read');await t.wait('Check each value');
  assert.deepEqual(await t.shown(),['First Name: Synthetic','Last Name: Applicant','Email: fixture@example.invalid','Country: Canada','Resume: My resume.pdf','What is your notice period?: 2 weeks']);
  assert.deepEqual(await t.left(),['Are you legally authorized to work in Canada?','I agree to the privacy policy']);
  assert.equal(await t.page.locator('#f').inputValue(),'','reading does not fill');
  await t.popup.evaluate(doc=>{doc.querySelectorAll('#fill-form-list input')[1].checked=false;});
  await t.click('#fill-form-go');await t.wait('Filled 5 of 5');
  assert.deepEqual(await t.page.evaluate(()=>['top','f','l','e','c','co','a','ln','n'].map(id=>document.getElementById(id).value)),['','Synthetic','','fixture@example.invalid','Ottawa','1','','','2 weeks']);
  assert.deepEqual(await t.page.evaluate(async()=>{const file=document.querySelector('#r').files[0];return [file.name,file.type,await file.text(),document.querySelector('#ok').checked];}),['My resume.pdf','application/pdf','synthetic file',false]);
  assert.equal(await sent(t.page),0,'nothing is submitted');await t.page.close();

  t=await open('aria');await t.click('#fill-form-read');await t.wait('Check each value');
  assert.deepEqual(await t.left(),['Do you have a car?']);
  await t.click('#fill-form-go');await t.wait('Filled 3 of 3');
  assert.deepEqual(await t.page.evaluate(()=>['f','e','p'].map(id=>document.getElementById(id).value)),['Synthetic','fixture@example.invalid','+14165550101']);
  assert.equal(await sent(t.page),0);await t.page.close();

  t=await open('shadow');await t.click('#fill-form-read');await t.wait('Check each value');
  await t.click('#fill-form-go');await t.wait('Filled 3 of 3');
  assert.deepEqual(await t.page.evaluate(()=>[...document.querySelectorAll('x-input')].map(el=>el.shadowRoot.querySelector('input').value)),['Synthetic','Applicant','fixture@example.invalid']);
  assert.equal(await sent(t.page),0);await t.page.close();

  t=await open('frame');await t.click('#fill-form-read');await t.wait('Check each value');
  assert.deepEqual(await t.left(),['Why this job?']);
  await t.click('#fill-form-go');await t.wait('Filled 2 of 2');
  const frame=address=>t.page.frames().find(item=>item.url()===address);
  assert.equal(await frame('https://careers-fixture.icims.com/inner').locator('#e').inputValue(),'fixture@example.invalid');
  assert.equal(await frame('https://elsewhere.example/widget').locator('#e').inputValue(),'','another site is never filled');await t.page.close();

  // A drawn list gets only an exact option. Unknown, personal and answered ones stay.
  await settings.evaluate(()=>chrome.storage.local.set({formExtras:{province:'ON'}}));
  t=await open('lists');await t.click('#fill-form-read');await t.wait('Check each value');
  assert.deepEqual(await t.shown(),['Country: Canada','Province: Ontario','City: Toronto','Notice period: 2 weeks','LinkedIn: https://example.invalid/in/fixture']);
  assert.deepEqual(await t.page.evaluate(()=>opened),[],'reading opens nothing');
  await t.click('#fill-form-go');await t.wait('Filled 3 of 5');
  assert.deepEqual(await t.page.evaluate(()=>[$('co').textContent,$('prv').textContent,$('pr').value,$('ci').value,$('ge').textContent,$('ph').textContent,$('no').textContent,$('no').getAttribute('aria-expanded'),$('pop').innerHTML,opened]),
    ['Canada','Ontario','','Toronto, Ontario, Canada','Select','Mobile','Select One','false','',['co','no','no']]);
  assert.deepEqual(await t.left(),['Notice period','LinkedIn']);assert.equal(await sent(t.page),0);await t.page.close();
  await settings.evaluate(()=>chrome.storage.local.remove('formExtras'));

  // A control replaced after the review is not filled.
  t=await open('labels');await t.click('#fill-form-read');await t.wait('Check each value');
  await t.page.evaluate(()=>{const old=document.querySelector('#e'),copy=old.cloneNode();old.replaceWith(copy);});
  await t.click('#fill-form-go');await t.wait('Filled 5 of 6');assert.equal(await t.page.locator('#e').inputValue(),'');assert.ok((await t.left()).includes('Email'));await t.page.close();

  for(const [name,text] of [['login','Sign in on the page yourself'],['identity','Complete the other steps yourself'],['none','No form was found']]) {
    t=await open(name);await t.click('#fill-form-read');await t.wait(text);
    assert.deepEqual(await t.shown(),[],name);if(name!=='none')assert.equal(await t.page.locator('#e').inputValue(),'');await t.page.close();
  }
  // The website profile reaches the extension only after its own review and save.
  const stored=()=>settings.evaluate(()=>chrome.storage.local.get(['profile','resumes','formExtras','formAnswers','forms']));
  t=await open('site');
  assert.deepEqual(await t.popup.evaluate(doc=>['copy-site','fill-form','copy-site-review'].map(id=>doc.getElementById(id).hidden)),[false,true,true]);
  await t.click('#copy-site-read');
  await settings.waitForFunction(doc=>!doc.querySelector('#copy-site-review').hidden,t.popup);
  assert.deepEqual(await t.popup.evaluate(doc=>[...doc.querySelectorAll('#copy-site-list li')].map(el=>el.textContent)),
    ['First name: Website','Last name: Applicant','Full name: Website Applicant','Email: site@example.invalid','City: Toronto','Street address: 1 Test Street','Province: Ontario','Postal code: M5V 0A1','1 saved answer','Resume: Site resume.pdf']);
  assert.equal((await stored()).profile.givenName,'Synthetic','nothing changes before Save');
  await t.click('#copy-site-save');await settings.waitForFunction(doc=>doc.querySelector('#copy-site-status').textContent.startsWith('Saved in this extension'),t.popup);
  const copied=await stored();
  assert.equal(copied.profile.givenName,'Website');assert.ok(!JSON.stringify(copied).includes('Private note'));assert.ok(!JSON.stringify(copied).includes('Gender'));
  assert.deepEqual(copied.resumes.map(item=>item.name),['Site resume.pdf','My resume.pdf']);await t.page.close();

  t=await open('address');await t.click('#fill-form-read');await t.wait('Check each value');
  assert.deepEqual(await t.shown(),['Email: site@example.invalid','Address 1: 1 Test Street','Province / State (abbreviated): ON','Postal / Zip Code: M5V 0A1','Do you have a car?: No','Resume: Site resume.pdf']);
  await t.click('#fill-form-go');await t.wait('Filled 6 of 6');
  assert.deepEqual(await t.page.evaluate(()=>[...['e','a','p','z'].map(id=>document.getElementById(id).value),document.querySelector('#no').checked]),['site@example.invalid','1 Test Street','ON','M5V 0A1',true]);
  const marks=()=>t.popup.evaluate(doc=>[doc.querySelector('#fill-form-known').textContent,doc.querySelector('#fill-form-sent').hidden,doc.querySelector('#fill-form-tracker').hidden]);
  await settings.waitForFunction(doc=>!doc.querySelector('#fill-form-sent').hidden,t.popup);
  await t.click('#fill-form-sent');await t.wait('Saved. To add it to your Tracker');
  let marked=await marks();assert.match(marked[0],/^You marked this application as submitted on .+ Do not send it again\.$/);assert.deepEqual(marked.slice(1),[true,false]);
  await t.page.close();t=await open('address');marked=await marks();assert.match(marked[0],/Do not send it again/,'the same job is recognised later');await t.page.close();

  t=await open('tracker');await settings.waitForFunction(doc=>!doc.querySelector('#tracker').hidden,t.popup);
  assert.deepEqual(await t.popup.evaluate(doc=>[...doc.querySelectorAll('#tracker-list option')].map(el=>el.textContent)),['Select an application','QA Analyst - Fixture · apply.workable.com · You submitted it']);
  await t.popup.evaluate(doc=>{const list=doc.querySelector('#tracker-list');list.selectedIndex=1;list.onchange();});await t.click('#send-receipt');
  await t.page.waitForFunction(()=>records.length===1);
  const [record]=await t.page.evaluate(()=>records);
  assert.deepEqual({...record,at:''},{version:1,kind:'careerkit-form-record',title:'QA Analyst - Fixture',url:'https://apply.workable.com/fixture/j/DEF',at:''});await t.page.close();
  assert.deepEqual(errors,[]);assert.deepEqual(strange,[]);
  console.log('Fill this form: labelled, aria, web component and framed forms filled after review. Nothing submitted.');
} finally { await context?.close();await rm(folder,{recursive:true,force:true}); }
