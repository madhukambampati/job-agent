import {test} from 'node:test';
import assert from 'node:assert/strict';
import {siteMessage, connectedJob} from '../extension/direct.mjs';

const origin='https://careerkit.example.test', now=1700000000000;
const sender={origin,frameId:0,tab:{active:true,id:9},documentId:'sheet-1',url:origin+'/jobs/canada/'};
const id='7d9afed6-103c-4135-b785-66ca5b22e776';
const read={kind:'read',id,until:now+8000,url:'https://jobs.lever.co/sample/'+id,title:'QA',company:'Sample'};
const prepare={kind:'prepare',id,until:read.until,packet:{
  kind:'careerkit-application',version:2,sourceUrl:read.url,jobId:id,title:read.title,company:read.company,
  resumeText:'QA testing',letterText:'Test letter',resumeVersion:'Fixture',template:'modern',profile:{},answers:[]
}};
test('the local Jobs bridge only accepts the exact origin, active top-level document, route, schema and short activation',()=>{
  const result=siteMessage(read,sender,origin,now);
  assert.ok(siteMessage(read,{...sender,url:origin+'/autopilot/'},origin,now));
  assert.ok(siteMessage(read,{...sender,url:origin+'/apply/'},origin,now));
  const practice={kind:'practice',id,until:now+8000};
  assert.deepEqual(siteMessage(practice,sender,origin,now),{kind:'practice'});
  assert.equal(siteMessage({...practice,url:read.url},sender,origin,now),undefined);
  assert.equal(siteMessage(practice,{...sender,origin:'https://evil.test'},origin,now),undefined);
  assert.equal(siteMessage(practice,{...sender,frameId:1},origin,now),undefined);
  assert.equal(result.request.tabId,9);
  assert.equal(result.request.documentId,'sheet-1');
  assert.equal(result.request.link,read.url);
  assert.ok(result.request.expires<=now+600000);
  assert.equal(siteMessage(read,sender,'',now),undefined);
  for(const change of [{origin:'https://evil.test'},{frameId:1},{tab:{active:false,id:9}},{tab:{}},{documentId:''},
      {url:origin+'.invalid/jobs/'},{url:origin+'/application-tracker/'},{url:origin+'/apply/unknown/'}]){
    assert.equal(siteMessage(read,{...sender,...change},origin,now),undefined);
  }
  for (const change of [{kind:'submit'},{kind:'fill'},{id:'foo'},{until:now-1},{until:now+10001},{selector:'input'},{tabId:22},{title:'one\ntwo'}]) {
    assert.equal(siteMessage({...read,...change},sender,origin,now),undefined);
  }
});
test('the bridge derives only an exact employer form from a recognized posting and cannot redirect elsewhere',()=>{
  assert.equal(connectedJob(read.url).form,read.url+'/apply');
  const ashby='https://jobs.ashbyhq.com/sample/'+id;
  assert.equal(connectedJob(ashby).form,ashby+'/application');
  const gh='https://boards.greenhouse.io/sample/jobs/42';
  assert.equal(connectedJob(gh+'?gh_jid=42').form,gh);
  for(const url of [gh+'?gh_jid=43',gh+'#redirect',read.url+'?token=123',read.url+'/apply',read.url.replace('.co/','.co.evil.test/'),
    'https://himalayas.app/jobs/sample','javascript:void(0)','https://example.test/']) {
    assert.equal(connectedJob(url),null);
    assert.equal(siteMessage({...read,url},sender,origin,now),undefined);
  }
});
test('require a complete v2 packet without scripts, privileged options, sensitive declarations or unknown fields',()=>{
  const result=siteMessage(prepare,sender,origin,now);
  assert.equal(result.posting,read.url);
  assert.equal(result.application.source,'https://jobs.lever.co');
  assert.equal(result.application.jobId,id);
  assert.equal(result.target.form,read.url+'/apply');
  for(const change of [{version:1},{sourceUrl:'https://sample.wd1.myworkdayjobs.com/careers/job/Toronto/QA_R12345'},
      {jobId:'inject'},{template:'styled'},{resumeText:''},{form:'https://elsewhere.invalid'},{submit:true},
      {profile:{passport:'no'}},{answers:[{question:'Require visa sponsorship?',value:'No'}]},{answers:[{question:'test',value:'yes',action:'submit'}]}]){
    assert.equal(siteMessage({...prepare,packet:{...prepare.packet,...change}},sender,origin,now),undefined);
  }
});

test('intake handoff can open only an approved local review and strips private fields',async()=>{
  const {validatePartners}=await import('../extension/employer-target.mjs');
  const employer={origin:'https://hiring.example.test',company:'Sample',approval:'A1',expires:'2099-01-01T00:00:00.000Z'};
  const registry=validatePartners([employer],true);
  const profile={name:'Casey Example',email:'casey@example.test',city:'Private'};
  const message={...prepare,kind:'review',packet:{...prepare.packet,sourceUrl:employer.origin+'/jobs/sample',profile}};
  const evaluate=(data,context=sender)=>siteMessage(data,context,origin,now,registry);
  const review=evaluate(message);
  assert.equal(review.kind,'review');
  assert.deepEqual(review.packet.profile,{name:profile.name,email:profile.email});
  assert.equal(review.packet.sourceUrl,message.packet.sourceUrl);
  assert.equal(siteMessage(message,sender,origin,now),undefined);
  assert.equal(siteMessage(message,sender,origin,Date.parse(employer.expires),registry),undefined);
  for (const changes of [{url:origin+'/other/'},{frameId:1},{origin:'https://unrelated.test'},{tab:{id:42,active:false}}])
    assert.equal(evaluate(message,{...sender,...changes}),undefined);
  for (const change of [{kind:'send'},{kind:'submit'},{kind:'claim-review'},{consent:true},{until:now},{endpoint:employer.origin}])
    assert.equal(evaluate({...message,...change}),undefined);
  for (const change of [{sourceUrl:read.url},{sourceUrl:employer.origin+'/jobs/sample?t'},{company:'Other'},
    {answers:[{question:'Skills?',value:'Private'}]},{auto:true},{jobId:'wrong'},{profile:{}}])
    assert.equal(evaluate({...message,packet:{...message.packet,...change}}),undefined);
});
