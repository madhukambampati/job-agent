import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {singleGrants} from '../web/lib/single-grants.mjs';
import {canStart,parseCheck,validReceipt,singleTarget,singleHeaders,checkSingle,suggestions,singlePack,sendSingle,withReceipt} from '../web/lib/single-delivery.mjs';
import {trackerEvidence} from '../web/lib/send-status.mjs';

const job={sourceId:'test-101',company:'Example Workshop',title:'Test Analyst',applyUrl:'https://example.test/jobs/test-101'};
const approval='TEST-WEB';
const fields=['name','email','notice','start'];
const good={version:2,job:job.sourceId,company:job.company,title:job.title,approval,step:'ready',processing:'employer-docx-v1',fields};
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
  const {processing,...stopped}=good;
  for (const step of ['login','register','verification','questions','declaration','closed'])
    assert.ok(parseCheck({...stopped,step},job,approval).stop);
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
  assert.equal(trackerEvidence(row),'No confirmation saved in Tracker.');
  assert.equal(canCheckReceipt(row),false);
  await assert.rejects(checkReceipt(row,new AbortController().signal),/No matching receipt/);
});

test('a receipt already recorded for another posting at this employer cannot confirm a second job',()=>{
  const pending={id:'new',pack,url:job.applyUrl,status:'Submission unverified',
    timeline:[{at:pack.at,kind:'intake',status:'Submission unverified'}]};
  const other={id:'other',url:'https://example.test/jobs/another',receipt:'REF-0001'};
  const accept=other=>withReceipt([pending,other],pending,'REF-0001',new Date().toISOString());
  assert.throws(()=>accept(other),/Do not send/);
  assert.throws(()=>accept({...other,url:'',receipt:'',pack:{sourceUrl:other.url,confirmation:{reference:other.receipt}}}));
  assert.equal(accept({...other,url:'https://another.example.test/jobs/another'})[0].status,'Applied');
});

test('only benign edits can precede an explicit lookup, never a reopened or changed outcome',()=>{
  const pending={id:'test',title:job.title,company:job.company,pack,url:job.applyUrl,status:'Submission unverified',
    timeline:[{kind:'intake',at:pack.at,status:'Submission unverified'}]};
  const accept=patch=>{
    const updated={...pending,notes:'Preserve',timeline:[...pending.timeline,{kind:'edited',at:pack.at,status:pending.status,...patch}]};
    return withReceipt([updated],updated,'REF-123',new Date().toISOString())[0];
  };
  assert.equal(accept({}).notes,'Preserve');
  for(const status of ['Applied','Failed','Ready for review','Closed']) assert.throws(()=>accept({status}));
  for(const kind of ['applicant','extension','cloud','review']) assert.throws(()=>accept({kind}));
});

test('Tracker differentiates the intake, extension, reported and inconsistent evidence sources',async()=>{
  const {confirmationSource}=await import('../web/lib/send-status.mjs');
  const row={id:'test',title:job.title,company:job.company,url:job.applyUrl,receipt:'REF-321',
    pack:{...pack,confirmation:{kind:'observed',at:pack.at,reference:'REF-321'}},
    timeline:[{at:pack.at,kind:'intake',status:'Applied'}]};
  assert.equal(confirmationSource(row),'Employer receipt');
  assert.match(confirmationSource({...row,receipt:'different'}),/unverified/);
  assert.match(confirmationSource({...row,timeline:[]}),/unverified/);
  assert.match(confirmationSource({...row,timeline:[{at:pack.at,kind:'extension',status:'Applied'}]}),/extension/);
  assert.match(confirmationSource({...row,pack:{...pack,confirmation:{kind:'applicant',at:pack.at}}}),/applicant/);
});

test('manual handoff is limited to genuine unsupported steps, never caps, closures or uncertain sends',async()=>{
  const {manualFallback,stops,browserStop}=await import('../web/lib/single-delivery.mjs');
  for(const stop of [browserStop,stops.login,stops.register,stops.declaration,stops.questions,stops.verification])
    assert.ok(manualFallback(stop));
  for(const blocked of [stops.closed,'Daily limit reached','Already tracked','Submission unverified',''])
    assert.equal(manualFallback(blocked),false);
});

test('tab maintenance drops expired, resolved, malformed and orphaned proof records without modifying unrelated storage',async t=>{
  const {pruneReceiptChecks}=await import('../web/lib/local.mjs');
  const url=job.applyUrl;
  const rows=['keep','old','future','done','broken','wrong'].map(id=>({
    id,url,method:'Employer intake',pack:{sourceUrl:url},title:'Example',company:'Test',
    status:id==='done'?'Applied':'Submission unverified',
  }));
  const prefix='careerkit:receipt-check:';
  const now=Date.now(),tab={getItem(k){return this[k]},removeItem(k){delete this[k]},unrelated:'keep'};
  for (const id of [...rows.map(r=>r.id),'orphan']) {
    tab[prefix+id]=id==='broken'?'bad':JSON.stringify({url:id==='wrong'?url+'2':url,
      until:id==='future'?now+90000000:id==='old'?now:now+120000});
  }
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:key=>key==='careerkit:tracker'?JSON.stringify(rows):null},configurable:true});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  pruneReceiptChecks(now,tab);
  assert.deepEqual(Object.keys(tab).filter(k=>k.startsWith(prefix)),[prefix+'keep']);
  assert.equal(tab.unrelated,'keep');
});

test('an extension result cannot stand in for a pending employer or private service receipt', async()=>{
  const {outcomeUpdates}=await import('../web/lib/outcome-updates.mjs');
  const {outstandingReview}=await import('../web/lib/track-job.mjs');
  const at=new Date().toISOString();
  const item={title:job.title,company:job.company,url:job.applyUrl,pack,status:'Submission unverified'};
  const outcome={title:item.title,company:item.company,url:item.url,jobId:pack.jobId,status:'confirmed',at,
    confirmation:{kind:'observed',at,reference:'EXT-01'}};
  const update=row=>outcomeUpdates([row],{version:1,kind:'careerkit-extension-outcomes',outcomes:[outcome]});
  assert.equal(update(item).confirmations,1);
  for(const record of [{method:'Employer intake'},{method:'One-tap Apply'},{method:'Laptop report'},
    ...['intake','cloud'].map(kind=>({timeline:[{at,kind,status:item.status}]}))]){
    const row={...item,...record};
    assert.equal(update(row).matches,0);
    assert.equal(outstandingReview({...row,status:'Ready for review'}),false);
  }
});

test('a ready offer must declare recognized processing and cannot ask for extra Lever fields',()=>{
  const {processing:ignored,...legacy}=good;
  assert.throws(()=>parseCheck(legacy,job,approval));
  const lever={...legacy,fields:['name','email','tel'],processing:'lever-comments-v1'};
  assert.equal(parseCheck(lever,job,approval).processing,'lever-comments-v1');
  for(const patch of [{processing:'unrecognized'},{processing:null},{processing:true},{step:'login'},
    {fields:['name','email','notice']},{fields:['name','email','tel','city']}])
    assert.throws(()=>parseCheck({...lever,...patch},job,approval));
});
