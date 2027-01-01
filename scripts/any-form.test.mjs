import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formSite,planAny} from '../extension/any-form.mjs';
import {formAddress,formChoices} from '../extension/form-log.mjs';
import {siteProfile} from '../extension/site-profile.mjs';

test('the form filler is offered only on known application sites',()=>{
  for(const url of ['https://fixture.bamboohr.com/careers/1','https://apply.workable.com/x/j/1/apply/','https://jobs.smartrecruiters.com/x/1','https://careers-x.icims.com/jobs/1/job','https://x.wd3.myworkdayjobs.com/a','https://x.fa.ca2.oraclecloud.com/hcmUI/']) assert.ok(formSite(url),url);
  for(const url of ['http://fixture.bamboohr.com/','https://bamboohr.com.evil.example/','https://notbamboohr.com/','https://job-boards.greenhouse.io/x/jobs/1','https://www.linkedin.com/jobs','https://user@fixture.bamboohr.com/','https://fixture.bamboohr.com:8443/','',null]) assert.equal(formSite(url),'',String(url));
});
const field=(n,label,more={})=>({n,label,name:'',required:true,kind:'text',has:false,...more});
const profile={givenName:'Synthetic',familyName:'Applicant',email:'fixture@example.invalid',city:'Toronto',country:'Canada',salary:'85000',notice:'2 weeks'};
test('only saved details are proposed and personal questions always stay with the applicant',()=>{
  const yesNo={kind:'select',options:['Yes','No']};
  const {choices,left}=planAny([field(0,'Full name'),field(1,'Email'),field(2,'Salary expectations'),field(3,'Years with Playwright?'),field(4,'Are you authorized to work in Canada?',yesNo),
    field(5,'Gender',yesNo),field(6,'Legal first name'),field(7,'City',{has:true}),field(8,'Resume',{kind:'file',accept:'.pdf'}),field(9,'I agree to the terms',{kind:'checkbox',options:['I agree to the terms'],checked:false}),field(10,'City',{kind:'combo'}),field(11,'',{})],
  {profile,resume:{name:'Resume.pdf',type:'pdf'},answers:[{question:'Years with Playwright?',value:'4'},{question:'Are you authorized to work in Canada?',value:'Yes'},{question:'Gender',value:'No'}]});
  assert.deepEqual(choices.map(item=>[item.n,item.text]),[[0,'Synthetic Applicant'],[1,'fixture@example.invalid'],[2,'85000'],[3,'4'],[8,'Resume.pdf'],[10,'Toronto']]);
  assert.deepEqual(left.sort(),['Are you authorized to work in Canada?','Gender','I agree to the terms','Legal first name','Unlabelled question']);
});
test('labels read from real Workable and Jobvite forms are recognised',()=>{
  const person={...profile,tel:'+14165550101'};
  const {choices,left}=planAny([field(0,'*First name'),field(1,'Cell Phone'),field(2,'Mobile phone number'),field(3,'Resume Choose file',{kind:'file',accept:'.pdf,.doc'}),
    field(4,'Citizenship Status',{kind:'select',options:['U.S. Citizen','Green Card Holder']}),field(5,'Sms Consent',{kind:'select',options:['Yes','No']}),field(6,'*Postal / Zip Code')],
  {profile:person,resume:{name:'Resume.pdf',type:'pdf'},answers:[{question:'Citizenship Status',value:'U.S. Citizen'},{question:'Sms Consent',value:'Yes'}]});
  assert.deepEqual(choices.map(item=>[item.n,item.text]),[[0,'Synthetic'],[1,'+14165550101'],[2,'+14165550101'],[3,'Resume.pdf']]);
  assert.deepEqual(left.sort(),['Postal / Zip Code','Citizenship Status','Sms Consent'].sort());
});
test('an upload that refuses the file type stays with the applicant',()=>{
  const {choices,left}=planAny([field(0,'Resume',{kind:'file',accept:'.pdf'})],{profile,resume:{name:'Resume.docx',type:'docx'}});
  assert.deepEqual(choices,[]);assert.deepEqual(left,['Resume']);
  assert.deepEqual(planAny([field(0,'Resume',{kind:'file',accept:''})],{profile}).left,['Resume']);
});

test('address details are written the way each form asks',()=>{
  const extras={street:'1 Test Street',province:'ON',postalCode:'M5V 0A1'},list=options=>({kind:'select',options});
  const plan=(fields,more={})=>planAny(fields,{profile,extras:{...extras,...more}});
  const {choices,left}=plan([field(0,'*Address 1'),field(1,'*Province / State (abbreviated)'),field(2,'*Postal / Zip Code'),field(3,'Province'),field(4,'State',list(['Alaska','Alabama'])),
    field(5,'Province',list(['Select','Alberta','Ontario'])),field(6,'State/Province',list(['AB','ON'])),field(7,'Email address'),field(8,'Address 2',{required:false}),field(9,'Zip Code')]);
  assert.deepEqual(choices.map(item=>[item.n,item.text]),[[0,'1 Test Street'],[1,'ON'],[2,'M5V 0A1'],[3,'Ontario'],[5,'Ontario'],[6,'ON'],[7,'fixture@example.invalid'],[9,'M5V 0A1']]);
  assert.deepEqual(left,['State'],'a list without the saved province stays with the applicant');
  assert.equal(plan([field(0,'Province',list(['Québec','Ontario']))],{province:'quebec'}).choices[0].text,'Québec');
  assert.deepEqual(planAny([field(0,'Address'),field(1,'Province')],{profile}).left,['Address','Province'],'nothing is guessed');
});
test('the website profile is checked before it is copied',()=>{
  const found=siteProfile({label:'QA',bank:{givenName:'Synthetic',familyName:'Applicant',email:'fixture@example.invalid',authorization:'Open work permit',screening:'Favourite tool? | Playwright\nAre you authorized to work in Canada? | Yes\nbroken line'},
    details:{street:'1 Test Street',postalCode:'M5V 0A1',education:'Synthetic'},person:{province:'Ontario',city:'Toronto'},
    answers:[{question:'Tools',answer:['A','B']},{question:'Gender',answer:'X'},{question:'Citizenship status',answer:'Y'},{question:'Empty',answer:''}],file:{name:'Resume.pdf',bytes:'c3ludGhldGlj'}});
  assert.deepEqual(found.profile,{givenName:'Synthetic',familyName:'Applicant',name:'Synthetic Applicant',email:'fixture@example.invalid',city:'Toronto'});
  assert.deepEqual(found.extras,{street:'1 Test Street',province:'Ontario',postalCode:'M5V 0A1'});
  assert.deepEqual(found.answers,[{question:'Favourite tool?',value:'Playwright'},{question:'Tools',value:['A','B']}]);
  assert.deepEqual(found.resume,{id:'website',name:'Resume.pdf',type:'pdf',bytes:'c3ludGhldGlj'});
  assert.equal(siteProfile(null),null);assert.equal(siteProfile({bank:{}}),null);
  assert.equal(siteProfile({bank:{email:'a@b.invalid'},file:{name:'x.exe',bytes:'AAAA'}}).resume,null);
  assert.equal(siteProfile({bank:{email:'a@b.invalid'},file:{name:'x.pdf',bytes:'<script>'}}).resume,null);
});
test('a form keeps one address across its steps and only submitted ones are offered to Tracker',()=>{
  const first='https://fixture.wd3.myworkdayjobs.com/en-US/careers/job/Toronto/QA_1';
  for(const url of [first,first+'/apply',first+'/apply/applyManually?source=x',first+'?utm_source=y#top']) assert.equal(formAddress(url),first);
  assert.equal(formAddress('https://fixture.successfactors.com/career?career_job_req_id=12&utm_source=z'),'https://fixture.successfactors.com/career?career_job_req_id=12');
  assert.equal(formAddress('http://fixture.bamboohr.com/1'),'');assert.equal(formAddress(''),'');
  const at='2026-12-30T10:00:00.000Z',rows=formChoices([{id:'a',url:first,title:'QA',at},{id:'b',url:first+'2',title:'SDET',at,sent:at}]);
  assert.deepEqual(rows.map(row=>row.id),['b']);assert.deepEqual(JSON.parse(rows[0].receipt),{version:1,kind:'careerkit-form-record',title:'SDET',url:first+'2',at});
});
test('a list drawn by the site gets the saved value and the ways it may be written',()=>{
  const combo={kind:'combo'};
  const {choices,left}=planAny([field(0,'Country',combo),field(1,'Province',combo),field(2,'City',combo),field(3,'Gender',combo),field(4,'Citizenship Status',combo),field(5,'Country',{...combo,has:true}),field(6,'Phone Device Type',combo)],
    {profile,extras:{province:'ON'},answers:[{question:'Gender',value:'X'},{question:'Citizenship Status',value:'Y'}]});
  assert.deepEqual(choices.map(({n,value,also,place})=>[n,value,also,place]),[[0,'Canada',undefined,undefined],[1,'Ontario',['ON','Ontario'],undefined],[2,'Toronto',undefined,['Canada','Ontario']]]);
  assert.deepEqual(left.sort(),['Citizenship Status','Gender','Phone Device Type']);
  assert.deepEqual(planAny([field(0,'Province',combo)],{profile}).left,['Province'],'nothing is guessed');
});
