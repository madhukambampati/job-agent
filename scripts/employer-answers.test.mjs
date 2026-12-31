import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decideAnswers} from '../extension/form-reader.mjs';
import {fetchQuestions,readQuestions,validIds} from '../cloud/boards.mjs';
import {answersAt,validateEmployers} from '../cloud/request.mjs';
import {ApplyQueue} from '../cloud/worker.mjs';

const person={givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100',province:'Ontario',country:'Canada',linkedin:'https://www.linkedin.com/in/alex'};
const all={workCanada:'Yes',sponsorship:'No',livesCanada:'Yes',anyEmployer:'Yes',referred:'No',employer:'Example Inc',workedBefore:'No'};
const ask=(label,facts=all,more={})=>{
  const {actions,missing}=decideAnswers([{n:0,label,name:'',kind:'combo',required:true}],{person,facts,answers:[],canada:true,...more});
  assert.equal(actions.length+missing.length,1);return actions[0]?.value ?? '';
};

test('one saved fact answers the real wording of employers and nothing broader',()=>{
  for(const [label,value,fact] of [
    ['Are you legally authorized to work in the country the job you are applying for is primarily located?','Yes','workCanada'],
    ['Are you legally eligible to work in the country in which you are applying?','Yes','workCanada'],
    ['Are you currently authorized to work in the Canada?','Yes','workCanada'],
    ['Are you legally entitled to work for any employer in Canada?','Yes','anyEmployer'],
    ['Are you legally eligible to work in Canada for any employer?','Yes','anyEmployer'],
    ['Do you have the unrestricted right to work in the country where this role is located?','Yes','anyEmployer'],
    ['Are you legally authorized to work in Canada, i.e. citizen, PR, or open work permit?','Yes','anyEmployer'],
    ['Do you now or will you in the future require StackAdapt to sponsor you for authorization to work in the country the job you are applying for is primarily located?','No','sponsorship'],
    ['Do you now, or will you in the future, require immigration sponsorship to work for Affirm in Canada?','No','sponsorship'],
    ['Do you now or will you at any time in the future require sponsorship?','No','sponsorship'],
    ['Are you referred by an existing employee of the company?','No','referred'],
    ['Have you been referred by someone at Capco?','No','referred'],
    ['Who is your current or most recent employer?','Example Inc','employer'],
    ['Please provide the name of your current (or most recent) company','Example Inc','employer'],
  ]) {
    assert.equal(ask(label),value,label);
    const {[fact]:gone,...rest}=all;assert.equal(ask(label,rest),'',label+' without '+fact);
  }
  const both='Are you eligible to work in the country you are applying for without requiring any sponsorship?';
  assert.equal(ask(both),'Yes');assert.equal(ask(both,{workCanada:'Yes'}),'');assert.equal(ask(both,{sponsorship:'No'}),'');
  const home='Are you legally authorized to work in the country you reside?';
  assert.equal(ask(home),'Yes');assert.equal(ask(home,{workCanada:'Yes'}),'','the country must be known');
  assert.equal(ask('What is your current country of residence?'),'Canada');assert.equal(ask('Which U.S. State or Canadian Province do you reside in?'),'Ontario');
  assert.equal(ask('LinkedIn Profile (N/A if not available)'),person.linkedin);assert.equal(ask('Preferred Name'),'Alex');
});
test('near matches, other countries and declarations still go to the owner',()=>{
  for(const label of [
    'Are you legally authorized to work in the United States?','Are you legally authorized to work in the US for any employer?',
    'Are you legally eligible to work in the country in which you are applying and do you hold security clearance?',
    'Are you not authorized to work in Canada?','Are you legally authorized to work in Canada as a permanent resident?',
    'Do you now or will you in the future require sponsorship to work in the United States?','Do you know anyone who requires sponsorship?',
    'Have you been referred by someone at Capco or do you have relatives there?','Were you referred by a government official?',
    'Who referred you?','Who is your current or most recent employer and why did you leave?',
    'Have you been convicted, pleaded guilty or no contest to a crime?','Do you have family members at Okta?','Do you have a clean driving record?',
    'Are you fully bilingual in French and English?','What is your base salary range expectation for this position?',
  ]) assert.equal(ask(label),'',label);
  for(const label of ['Are you legally eligible to work in the country in which you are applying?','Do you now or will you at any time in the future require sponsorship?'])
    assert.equal(ask(label,all,{canada:false}),'','only a Canadian posting makes the country known');
  assert.equal(ask('Are you legally entitled to work for any employer in Canada?',{workCanada:'Yes'}),'','a tied permit is not an open one');
});

const form={questions:[
  {label:'First Name',required:true,fields:[{name:'first_name',type:'input_text',values:[]}]},
  {label:'Resume/CV',required:true,fields:[{name:'resume',type:'input_file',values:[]},{name:'resume_text',type:'textarea',values:[]}]},
  {label:'Have you been convicted\n of a crime?',required:true,fields:[{name:'question_1',type:'multi_value_single_select',values:[{value:0,label:'No'},{value:1,label:'Yes'}]}]},
  {label:'Tools',required:false,fields:[{name:'question_2',type:'multi_value_multi_select',values:[{value:1,label:'A'},{value:2,label:'B'}]}]},
  {label:'Hidden',required:true,fields:[{name:'x',type:'input_hidden'}]},null,{label:'Empty',fields:[]}]};
test('employer forms are read from the public list with strict job numbers',async()=>{
  const fields=readQuestions(form);
  assert.deepEqual(fields.map(item=>[item.label,item.kind,item.required]),[['First Name','text',true],['Resume/CV','file',true],['Have you been convicted of a crime?','combo',true],['Tools','checkbox',false]]);
  assert.deepEqual(fields[2].options,['No','Yes']);assert.throws(()=>readQuestions({}),/unexpected format/);
  const seen=[];
  const got=await fetchQuestions({board:'maple'},['1','2'],async url=>{seen.push(url);return url.includes('/2?')?new Response('',{status:404}):Response.json(form);});
  assert.equal(got.length,1);assert.deepEqual(seen,['1','2'].map(id=>'https://boards-api.greenhouse.io/v1/boards/maple/jobs/'+id+'?questions=true'));
  assert.ok(validIds(['1']));for(const ids of [[],['1/../2'],[1],Array(6).fill('1'),'1',null]) assert.ok(!validIds(ids));
});

test('answers for one employer reach only that employer',async()=>{
  const crime='Have you been convicted of a crime?',employers={'greenhouse:maple':[{question:crime,answer:'No'}]};
  const general=[{question:'have you been convicted of a crime',answer:'old'},{question:'Tools',answer:'A'}];
  assert.deepEqual(answersAt(employers,'greenhouse:Maple:1',general).map(item=>item.answer),['No','A']);
  assert.deepEqual(answersAt(employers,'greenhouse:cedar:1',[]),[]);assert.deepEqual(answersAt(undefined,'greenhouse:maple:1',general),general);assert.deepEqual(answersAt(employers,undefined,[]),[]);
  const decide=options=>decideAnswers([{n:0,label:crime,name:'',kind:'select',required:true,options}],{person,facts:{},answers:employers['greenhouse:maple']});
  assert.equal(decide(['Yes','No']).actions[0].value,'No');assert.equal(decide(['Never','Once']).missing.length,1,'new choices are asked again');

  const companies=[{provider:'greenhouse',board:'Maple',name:'Maple'}];
  assert.equal(validateEmployers(employers,companies),employers);assert.deepEqual(validateEmployers(undefined,companies),{});
  for(const bad of [{'greenhouse:cedar':[]},{'greenhouse:maple':'x'},{'greenhouse:maple':[{question:'',answer:'No'}]},{'greenhouse:maple':[{question:'Q',answer:'No',extra:1}]},[],
    {'greenhouse:maple':Array.from({length:100},(_,i)=>({question:'Q'+i,answer:'x'.repeat(5000)}))}]) assert.throws(()=>validateEmployers(bad,companies),/Check your answers/);

  const data=new Map([['auto',{on:true,revision:'r',perDay:3}],['auto:data',{person,facts:{},answers:[{question:'Tools',answer:'A'}],resume:{},employers}]]);
  const queue=new ApplyQueue({storage:{get:async key=>data.get(key),list:async()=>new Map(),put:async()=>{}}},{});
  const sent=[];queue.open=async found=>({jobs:found});queue.enqueue=async input=>{sent.push(input);return [202];};
  await queue.autoQueue(data.get('auto'),[['maple','Maple'],['cedar','Cedar']].map(([board,company])=>({key:'greenhouse:'+board+':1',url:'u',title:'QA',company,canada:true})));
  assert.deepEqual(sent.map(item=>item.answers.length),[2,1]);assert.ok(sent.every(item=>!('employers' in item)));
});

test('approved details fill common wordings, and nothing close to them',async()=>{
  const {decideAnswers}=await import('../extension/form-reader.mjs');
  const person={givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100',city:'Ottawa',province:'Ontario',country:'Canada',location:'Ottawa, Ontario, Canada'};
  const facts={salary:'95000 CAD per year',start:'2 weeks',sponsorship:'No'};
  const ask=(label,data={},kind='text')=>decideAnswers([{n:0,name:'q',label,kind,required:true}],{person,facts,...data});
  for(const [label,value] of [['First & Last Name','Alex Example'],['Preferred Full Name','Alex Example'],['First Name | Prénom','Alex'],['Last Name | Nom de famille *','Example'],
    ['Email | Adresse courriel','alex@example.com'],['Personal Email','alex@example.com'],['City, Province/State, Country','Ottawa, Ontario, Canada'],
    ['What is your availability to start?','2 weeks'],['How much notice would you need to give your current employer before starting in this role?','2 weeks'],
    ['What are your salary expectations (annually)?','95000 CAD per year'],['What are you looking for as a base salary?','95000 CAD per year']])
    assert.equal(ask(label).actions[0]?.value,value,label);
  for(const label of ['Legal Full Name','First Name | Nom de famille','Email | Prénom | Courriel','Work email of your manager','What are your salary expectations (hourly)?',
    'What is your availability to start interviews?','Company, Province/State, Country']) assert.equal(ask(label).missing.length,1,label);
  assert.equal(ask('City, Province/State, Country',{person:{...person,province:''}}).missing.length,1);
  assert.equal(ask('City, Province/State, Country',{},'combo').actions[0].kind,'place');
  assert.equal(ask('What are your salary expectations (annually)?',{facts:{salary:'95000'}}).missing.length,1);
  const choice=label=>decideAnswers([{n:0,name:'q',label,kind:'radio',options:['Yes','No'],required:true}],{person,facts});
  assert.deepEqual(choice('Will you now or in the future require sponsorship for employment visa status to work in Canada?').actions[0]?.picks,[1]);
  assert.equal(choice('Will you now or in the future require sponsorship for employment visa status to work in the US?').missing.length,1);
});
