import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {singleGrants} from '../web/lib/single-grants.mjs';
import {canStart,parseCheck,validReceipt,singleTarget,singleHeaders,checkSingle,suggestions,singlePack,sendSingle,withReceipt} from '../web/lib/single-delivery.mjs';
import {trackerEvidence} from '../web/lib/send-status.mjs';

const job={sourceId:'test-101',company:'Example Workshop',title:'Test Analyst',applyUrl:'https://example.test/jobs/test-101'};
const approval='TEST-WEB';
const fields=['name','email','notice','start'];
const good={version:2,job:job.sourceId,company:job.company,title:job.title,approval,step:'ready',fields};
const pack={title:job.title,company:job.company,sourceUrl:job.applyUrl,jobId:'review',baseId:'qa',template:'classic',
  at:new Date().toISOString(),resumeVersion:'QA',resumeText:'Fixture resume',letterText:'Fixture letter',answers:[],profile:{}};
const profile={name:'Casey Example',email:'casey@example.test',notice:'Two weeks',city:'Private',authorization:'Withheld'};
const values={name:profile.name,email:profile.email,notice:profile.notice,start:'After graduation'};

test('the released web intake has no live recipients, POST permission or extra CSP origins',async()=>{
  assert.deepEqual(singleGrants,[]);
  const policy=await readFile('public/_headers','utf8');
  assert.equal(singleHeaders(policy),policy);
  assert.equal(singleTarget(job),undefined);
  await assert.rejects(checkSingle(job,new AbortController().signal),/could not be verified/);
  await assert.rejects(sendSingle({review:good}),/review expired/);
});
test('allow only the exact published role, website permission and supported factual questions',()=>{
  assert.deepEqual(parseCheck(good,job,approval).fields,fields);
  for(const patch of [{company:'Changed'},{approval:'Wrong'},{title:'Different'},{job:'other'},{version:1},
    {url:'https://other.example.test'},{fields:[...fields,'citizenship']},{fields:[...fields,'consent']},
    {fields:[...fields,'verification']},{fields:[...fields,'email']},{fields:['name']},{step:'run'}])
    assert.throws(()=>parseCheck({...good,...patch},job,approval));
  for (const step of ['login','register','verification','questions','declaration','closed'])
    assert.ok(parseCheck({...good,step},job,approval).stop);
});
test('only requested facts appear in the proposed application, without guessing missing answers',()=>{
  const proposed=suggestions(fields,profile,[{question:'When did you graduate?',value:'Do not reuse'}]);
  assert.equal(proposed.start,'');
  assert.throws(()=>singlePack(pack,fields,proposed));
  const filled=suggestions(fields,profile,[{question:'What is your earliest start date?',value:'After graduation'}]);
  assert.deepEqual(filled,values);
  const record=singlePack(pack,fields,filled);
  assert.deepEqual(record.profile,{name:values.name,email:values.email,notice:values.notice});
  assert.equal(record.answers.length,1);
  assert.throws(()=>singlePack(pack,fields,{...values,password:'forbidden'}));
  assert.throws(()=>singlePack(pack,fields,{...values,email:'invalid'}));
});
test('only a receipt bound to this attempt and requisition can produce a confirmation',()=>{
  const response={version:2,attempt:'test-id',job:job.sourceId,receipt:'REF-01'};
  assert.ok(validReceipt(response,job.sourceId,'test-id'));
  for(const patch of [{job:'different'},{attempt:'other'},{receipt:''},{receipt:'test-id'},{receipt:'TEST-ID'},{receipt:job.sourceId},{receipt:'unknown'},{receipt:'0'},{receipt:'APPROVAL-ID'},{receipt:'<link>'},{success:true},{version:1}])
    assert.equal(validReceipt({...response,...patch},job.sourceId,'test-id','approval-id'),false);
});
test('a late receipt cannot overwrite a changed, restored, ambiguous or removed Tracker record',()=>{
  const pending={id:'test',title:job.title,company:job.company,pack,url:job.applyUrl,status:'Submission unverified',
    timeline:[{kind:'intake',at:pack.at,status:'Submission unverified'}]};
  const accept=rows=>withReceipt(rows,pending,'REF-01',new Date().toISOString());
  const [sent]=accept([pending]);
  assert.equal(sent.status,'Applied');assert.equal(trackerEvidence(sent),'Employer receipt · REF-01');
  const restored={...sent,receipt:'null',pack:{...sent.pack,confirmation:{...sent.pack.confirmation,reference:'null'}}};
  assert.match(trackerEvidence(restored),/No verified receipt/);
  assert.equal(pending.status,'Submission unverified');
  for(const rows of [[],[sent],[pending,pending],[{...pending,url:'other'}],[{...pending,notes:'updated'}],
    [{...pending,pack:{...pack,letterText:'changed'}}]]) assert.throws(()=>accept(rows));
});

test('only one untouched bookmark can be upgraded, never a previous attempt disguised as a bookmark',()=>{
  const bookmark={id:'saved',company:job.company,title:job.title,status:'Saved',url:job.applyUrl};
  assert.ok(canStart(job,[]));
  assert.ok(canStart(job,[bookmark]));
  assert.ok(canStart(job,[{...bookmark,status:'Interested'}]));
  assert.equal(canStart(job,[bookmark,bookmark]),false);
  for (const patch of [{company:'Mismatch'},{date:'2026-12-01'},{pack},{method:'Employer intake'},{receipt:'Ref'},
    {timeline:[{kind:'intake',status:'Submission unverified'}]},{timeline:[{kind:'edited',status:'Applied'}]}]) {
    assert.equal(canStart(job,[{...bookmark,...patch}]),false);
  }
});

test('receipt lookup is explicit and cannot be requested by extra employer instructions or a manual handoff',()=>{
  assert.equal(parseCheck(good,job,approval).receiptCheck,false);
  assert.equal(parseCheck({...good,receiptCheck:true},job,approval).receiptCheck,true);
  for(const patch of [{receiptCheck:'yes'},{receiptCheck:false},{receiptCheck:true,url:job.applyUrl},{receiptCheck:true,step:'login'}])
    assert.throws(()=>parseCheck({...good,...patch},job,approval));
  const attempt=crypto.randomUUID(),proof=crypto.randomUUID();
  for(const receipt of [proof,attempt,'id-'+proof.toUpperCase(),'id-'+attempt])
    assert.equal(validReceipt({version:2,job:job.sourceId,attempt,receipt},job.sourceId,attempt,approval,proof),false);
});

test('receipt recovery refuses manual, imported and unknown attempts without an active employer grant',async()=>{
  const {checkReceipt,canCheckReceipt,deliverySupported}=await import('../web/lib/single-delivery.mjs');
  const tab={isSecureContext:true,navigator:{locks:{request(){}},userActivation:{}},crypto,AbortSignal};
  assert.ok(deliverySupported(tab));
  for(const patch of [{isSecureContext:false},{top:{}},{navigator:{}},{crypto:{}},{AbortSignal:{}}])
    assert.equal(deliverySupported({...tab,...patch}),false);
  const row={id:'test',method:'Employer intake',title:job.title,company:job.company,url:job.applyUrl,pack,status:'Submission unverified',
    timeline:[{kind:'intake',at:pack.at,status:'Submission unverified'}]};
  assert.equal(canCheckReceipt(row),false);
  await assert.rejects(checkReceipt(row,new AbortController().signal),/No matching receipt/);
});
