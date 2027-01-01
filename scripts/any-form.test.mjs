import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formSite,planAny} from '../extension/any-form.mjs';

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
  assert.deepEqual(choices.map(item=>[item.n,item.text]),[[0,'Synthetic Applicant'],[1,'fixture@example.invalid'],[2,'85000'],[3,'4'],[8,'Resume.pdf']]);
  assert.deepEqual(left.sort(),['Are you authorized to work in Canada?','City','Gender','I agree to the terms','Legal first name','Unlabelled question']);
});
test('labels read from real Workable and Jobvite forms are recognised',()=>{
  const person={...profile,tel:'+14165550101'};
  const {choices,left}=planAny([field(0,'*First name'),field(1,'Cell Phone'),field(2,'Mobile phone number'),field(3,'Resume Choose file',{kind:'file',accept:'.pdf,.doc'}),
    field(4,'Citizenship Status',{kind:'select',options:['U.S. Citizen','Green Card Holder']}),field(5,'Sms Consent',{kind:'select',options:['Yes','No']}),field(6,'*Postal / Zip Code')],
  {profile:person,resume:{name:'Resume.pdf',type:'pdf'},answers:[{question:'Citizenship Status',value:'U.S. Citizen'},{question:'Sms Consent',value:'Yes'}]});
  assert.deepEqual(choices.map(item=>[item.n,item.text]),[[0,'Synthetic'],[1,'+14165550101'],[2,'+14165550101'],[3,'Resume.pdf']]);
  assert.deepEqual(left.sort(),['*Postal / Zip Code','Citizenship Status','Sms Consent']);
});
test('an upload that refuses the file type stays with the applicant',()=>{
  const {choices,left}=planAny([field(0,'Resume',{kind:'file',accept:'.pdf'})],{profile,resume:{name:'Resume.docx',type:'docx'}});
  assert.deepEqual(choices,[]);assert.deepEqual(left,['Resume']);
  assert.deepEqual(planAny([field(0,'Resume',{kind:'file',accept:''})],{profile}).left,['Resume']);
});
