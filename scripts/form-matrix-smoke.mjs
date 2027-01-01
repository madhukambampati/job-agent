import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserScript} from '../cloud/form.mjs';
import {validateRequest} from '../cloud/request.mjs';
import {ashby,combo,entry,facts as savedFacts,greenhouse,person as contact,resume,text} from './cloud-fixtures.mjs';
import {leverForm,leverUrl,question,radios} from './laptop-fixtures.mjs';

// Thirty-three made-up forms, eleven for each system, and one more for each with a
// question that has no approved answer. Each form asks for the same approved
// facts in other words, controls and order. Counts required fields that end up
// with the approved value.
const person={...contact,street:'1 Test Street',postalCode:'M5V 0A1'};
const facts={...savedFacts,workedBefore:'No',adult:'Yes',livesCanada:'Yes',source:'Company website',start:'2 weeks',employer:'Fixture Labs'};
const answers=[{question:'Are you legally authorized to work in Canada for any employer (on a full-time basis)?',answer:'Yes'}];
const unanswered='Describe a project you are proud of.';
const wordings=[
  {work:'Are you legally authorized to work in Canada?',sponsor:'Will you require sponsorship to work in Canada?',more:[['Have you previously worked for Fixture Co?','No']]},
  {work:'Are you eligible to work in Canada?',sponsor:'Do you need sponsorship to work in Canada?',more:[['Are you at least 18 years of age?','Yes']]},
  {work:'Are you currently authorized to work in Canada?',sponsor:'Will you now or in the future require sponsorship?',more:[['Do you currently reside in Canada?','Yes'],['Have you ever worked for Fixture Co?','No']]},
  {work:'Are you legally entitled to work in Canada?',sponsor:'Do you require visa sponsorship to work in Canada?',more:[]},
  {work:'Are you authorised to work in Canada?',sponsor:'Will you require employment sponsorship to work in Canada?',more:[['Are you located in Canada?','Yes'],['Are you 18 years of age or older?','Yes']]},
  {work:'Are you permitted to work in Canada?',sponsor:'Do you currently require sponsorship to work in Canada?',more:[['Were you previously employed by Fixture Co?','No']]},
  {work:'Are you legally eligible to work in Canada?',sponsor:'Will you need sponsorship to work in Canada?',more:[['Do you live in Canada?','Yes']],typed:[['What is your notice period?','2 weeks']]},
  {work:'Are you currently eligible to work in Canada?',sponsor:'Do you require work permit sponsorship in Canada?',more:[],typed:[['How did you hear about this job?','Company website'],['Current or most recent employer','Fixture Labs']]},
  {work:'Are you currently legally authorized to work in Canada?',sponsor:'Will you require immigration sponsorship to work in Canada?',more:[['Have you formerly worked for Fixture Co?','No'],['Are you based in Canada?','Yes']],typed:[['When can you start?','2 weeks']]},
  {work:'Are you currently entitled to work in Canada?',sponsor:'Will you require visa sponsorship to work in Canada?',more:[['Did you previously work for Fixture Co?','No'],['Are you currently located in Canada?','Yes']]},
  // A French form with an address and a province list in both languages.
  {work:'Êtes-vous légalement autorisé(e) à travailler au Canada ?',sponsor:"Dans l'avenir, aurez-vous besoin d'un parrainage de l'employeur pour travailler là où cet emploi est offert?",
    more:[['Place of residence province/state','Ontario / Ontario',['Alberta / Alberta','Colombie-Britannique / British Columbia','Ontario / Ontario']]],
    typed:[['Street Address','1 Test Street'],['Postal Code','M5V 0A1'],['Comment avez-vous entendu parler de nous ?','Company website']]},
  {work:'Are you legally authorized to work in Canada?',sponsor:'Will you require sponsorship to work in Canada?',more:[],open:true},
];
const same=(found,wanted)=>String(found??'').trim()===wanted;
const swap=(html,pairs)=>pairs.reduce((value,[from,to])=>{assert.ok(value.includes(from),from);return value.replace(from,to);},html);
// The order of the answers also changes, so a position can never stand for a value.
const order=n=>n%2?['No','Yes']:['Yes','No'];

const systems={
  Greenhouse(n,row) {
    const extra=row.more.map(([label,,options],i)=>combo('extra_'+i,label,options??order(n))).join('')+(row.typed??[]).map(([label],i)=>text('typed_'+i,label)).join('')+(row.open?text('open',unanswered):'');
    const html=swap(greenhouse.html({extra}),[['Are you legally authorized to work in Canada?',row.work],['Will you require sponsorship to work in Canada?',row.sponsor]]);
    return {url:greenhouse.url,html,wanted:{first_name:person.givenName,last_name:person.familyName,email:person.email,phone:person.tel,country:'Canada +1',resume:resume.name,question_1:'Yes',question_2:'No','question_3[]':'on',
      ...Object.fromEntries(row.more.map(([,answer],i)=>['extra_'+i,answer])),...Object.fromEntries((row.typed??[]).map(([,answer],i)=>['typed_'+i,answer]))},
      read:()=>Object.fromEntries([...document.querySelectorAll('input')].filter(el=>el.type!=='file').map(el=>[el.id||el.name,el.type==='checkbox'?(el.checked?'on':''):el.dataset.picked??el.value]).concat([['resume',window.kept?.resume?.name]]))};
  },
  Ashby(n,row) {
    const buttons=answers=>'<div>'+answers.map(answer=>'<button type="button">'+answer+'</button>').join('')+'<input type="checkbox" tabindex="-1"></div>';
    // Ashby shows two answers as buttons and a longer list as radio buttons.
    const choices=(label,name,options)=>'<div data-field-path="'+name+'"><fieldset><label class="ashby-application-form-question-title _required_x" for="'+name+'">'+label+'</label>'+options.map((option,i)=>'<div><input type="radio" id="'+name+i+'" name="'+name+'"><label for="'+name+i+'">'+option+'</label></div>').join('')+'</fieldset></div>';
    const extra=entry(row.work,buttons(order(n)))+row.more.map(([label,,options],i)=>options?choices(label,'choice_'+i,options):entry(label,buttons(order(n+1)))).join('')+(row.typed??[]).map(([label],i)=>entry(label,'<input name="typed_'+i+'" type="text" required>')).join('')+(row.open?entry(unanswered,'<input name="open" type="text" required>'):'');
    const html=swap(ashby.html(),[['Do you require sponsorship to work in Canada?',row.sponsor],['  </div><button class="ashby-application-form-submit-button"',extra+'</div><button class="ashby-application-form-submit-button"'],
      ['Do you have any impediments to travelling internationally?','Have you ever been employed by Fixture Co?'],["b.onclick=()=>{answer=b.textContent;}","b.onclick=()=>{b.closest('.ashby-application-form-field-entry').dataset.picked=b.textContent;}"]]);
    return {url:ashby.url,html,wanted:{Name:person.name,Email:person.email,Phone:person.tel,Resume:resume.name,Location:'Toronto, Ontario, Canada','Have you ever been employed by Fixture Co?':'No',[row.sponsor]:'No',[row.work]:'Yes',
      ...Object.fromEntries(row.more.map(([label,answer])=>[label,answer])),...Object.fromEntries(row.typed??[])},
      read:()=>Object.fromEntries([...document.querySelectorAll('.ashby-application-form-question-title')].map(title=>{const box=title.closest('.ashby-application-form-field-entry')??title.closest('fieldset'),file=box.querySelector('[type=file]'),radio=[...box.querySelectorAll('[type=radio]')];
        return [title.textContent,file?file.files[0]?.name:radio.length?radio.find(el=>el.checked)?.parentElement.textContent:box.dataset.picked??box.querySelector('input')?.value];}))};
  },
  Lever(n,row) {
    const extra=row.more.map(([label,,options],i)=>question(label,true,options||i%2||n%3===0?'<select name="extra_'+i+'" required><option value="">Select...</option>'+(options??order(n)).map(answer=>'<option>'+answer+'</option>').join('')+'</select>':radios('extra_'+i,order(n)))).join('')+
      (row.typed??[]).map(([label],i)=>question(label,true,'<input type="text" name="typed_'+i+'" required>')).join('')+(row.open?question(unanswered,true,'<textarea name="open" required></textarea>'):'');
    const html=swap(leverForm(),[['Are you legally authorized to work in Canada for any employer (on a full-time basis)?',row.work],['Do you require work permit sponsorship in Canada?',row.sponsor],['</ul></div>\n<div data-qa="consent-section">',extra+'</ul></div>\n<div data-qa="consent-section">']]);
    return {url:leverUrl('11111111-2222-4333-8444-0000000000'+String(n).padStart(2,'0'))+'/apply',html,wanted:{name:person.name,email:person.email,resume:resume.name,'cards[1][field0]':'Yes','cards[1][field1]':'No',
      ...Object.fromEntries(row.more.map(([,answer],i)=>['extra_'+i,answer])),...Object.fromEntries((row.typed??[]).map(([,answer],i)=>['typed_'+i,answer]))},
      read:()=>{const data=Object.fromEntries(new FormData(document.querySelector('form')));return {...data,resume:data.resume?.name};}};
  },
};

// The extension code runs unchanged. Only Chrome's own calls are replaced.
const tabs=new Map();
globalThis.chrome=new Proxy({storage:{local:{},session:{}},tabs:{get:async id=>({url:tabs.get(id).url(),status:'complete'})},
  scripting:{executeScript:async({target,func,args})=>[{result:await tabs.get(target.tabId).evaluate(({source,args})=>Function('return ('+source+')')()(...args),{source:func.toString(),args})}]}},
  {get:(object,key)=>object[key]??new Proxy(()=>{},{get:(_,name)=>name==='then'?undefined:new Proxy(()=>{},{get:()=>()=>{}})})});
const {lever}=await import('../extension/laptop.mjs');
const compile=source=>(0,eval)('('+source+')');
const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
const results=[];
async function fill(system,n) {
  const row=wordings[n],form=systems[system](n,row),context=await browser.newContext(),page=await context.newPage(),writes=[];
  await context.route('**/*',route=>{const request=route.request();if(request.method()!=='GET')writes.push(request.url());return route.fulfill({contentType:'text/html',body:request.isNavigationRequest()&&request.url().includes('fixtureco')?form.html:''});});
  let state,filled;
  if(system==='Lever') {
    const data={url:form.url,provider:'lever',canada:true,person,facts,answers,resume,hasResume:true},id=n+1;
    await page.goto(form.url);tabs.set(id,page);
    const result=await lever(id,data,async()=>{filled=await page.evaluate(form.read);throw new Error('stop before Submit');}).catch(error=>{assert.equal(error.message,'stop before Submit');return {state:'ready'};});
    state=result;
  } else {
    const {data}=validateRequest({url:form.url,title:'QA',company:'Fixture',canada:true,person,facts,answers,resume});
    state=await compile(browserScript('prepare',data))({page});
  }
  filled??=await page.evaluate(form.read);
  assert.deepEqual(writes,[],'nothing is sent');assert.equal(await page.evaluate(()=>window.submits??0),0);
  const names=Object.keys(form.wanted),wrong=names.filter(name=>!same(filled[name],form.wanted[name]));
  results.push({system,form:n+1,state:state.state,required:names.length,correct:names.length-wrong.length,wrong:wrong.map(name=>[name,filled[name]??null]),open:!!row.open,questions:state.questions?.map(item=>item.question)});
  await context.close();
}
try {
  const work=Object.keys(systems).flatMap(system=>wordings.map((_,n)=>[system,n]));
  await Promise.all([0,1,2,3,4].map(async()=>{for(let next;(next=work.shift());)await fill(...next);}));
  const totals=Object.keys(systems).map(system=>{const rows=results.filter(row=>row.system===system&&!row.open);return {system,forms:rows.length,required:rows.reduce((sum,row)=>sum+row.required,0),correct:rows.reduce((sum,row)=>sum+row.correct,0)};});
  if(process.env.MATRIX_REPORT){await mkdir(process.env.MATRIX_REPORT,{recursive:true});await writeFile(process.env.MATRIX_REPORT+'/matrix.json',JSON.stringify({totals,results},null,1));}
  for(const row of results.filter(row=>row.open)) assert.deepEqual([row.state,row.questions],['questions',[unanswered]],row.system+' stops at an unanswered question');
  const failed=results.filter(row=>!row.open&&(row.state!=='ready'||row.wrong.length));
  for(const {system,required,correct} of totals) assert.ok(correct/required>=.95,system+' '+correct+'/'+required+' '+JSON.stringify(failed));
  assert.ok(results.filter(row=>!row.open).every(row=>row.state!=='ready'||!row.wrong.length),'a form with a wrong value is never ready: '+JSON.stringify(failed));
  console.log('Form matrix passed: '+totals.map(row=>row.system+' '+row.correct+'/'+row.required+' required fields on '+row.forms+' forms').join(', '));
} finally { await browser.close(); }
