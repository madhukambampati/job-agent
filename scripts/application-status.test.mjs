import test from 'node:test';
import assert from 'node:assert/strict';
import {sendStatus,publicStatus,trackerEvidence} from '../web/lib/send-status.mjs';
import {progressUpdate,recordOneTap} from '../web/lib/track-job.mjs';
import {readLocal,saveLocal} from '../web/lib/local.mjs';
import {listingFor} from '../web/lib/one-tap.mjs';
import {states} from '../cloud/request.mjs';
import {newestAnswers,documentBinding,rememberReview,recallReview,discardReview,pruneReviews} from '../web/lib/reviewed-send.mjs';

test('only an employer-confirmed cloud record reads Sent',()=>{
  for(const state of [...Object.keys(states),'bogus','constructor']) {
    assert.doesNotMatch(sendStatus({state}),/^Sent/);
    assert.doesNotMatch(sendStatus({state,laptop:true}),/^Sent/);
  }
  const record={url:'https://job-boards.greenhouse.io/sample/jobs/123',key:'greenhouse:sample:123',
    state:'submitted',evidence:'greenhouse-receipt',updated:Date.now(),at:Date.now()-100};
  assert.equal(sendStatus(record),'Sent · Employer confirmed');
  for (const change of [{key:'greenhouse:sample:124'},{evidence:'ashby-receipt'},{attempted:true},
    {evidence:undefined},{updated:1},{url:'https://other.example.test'},{updated:Infinity}])
    assert.match(sendStatus({...record,...change}),/^Submission unverified/);
  assert.equal(sendStatus({state:'questions'}),'Needs input · Employer questions');
  assert.match(sendStatus({state:'submitting'}),/^Sending/);
  assert.match(sendStatus({state:'attachment'}),/^Failed/);
  assert.match(sendStatus({state:'code',attempted:true}),/^Submission unverified/);
  assert.match(sendStatus({state:'submitted',attempted:true}),/^Submission unverified/);
  assert.match(sendStatus({state:'unconfirmed'}),/^Submission unverified/);
});

test('an extension fill, blocked form, receipt and applicant report have different evidence',()=>{
  const url='https://jobs.lever.co/sample/55555555-aaaa-4333-9444-555555555555';
  const job={title:'QA',company:'Sample',applyUrl:url};
  const at='2026-01-01T10:00:00.000Z',later='2026-01-01T10:01:00.000Z';
  const details={title:job.title,company:job.company,jobId:'11111111-aaaa-4333-9444-555555555555'};
  const pack={...details,at,sourceUrl:url,baseId:'fixture',resumeVersion:'Sample',template:'classic',
    resumeText:'Synthetic resume',letterText:'Synthetic letter',profile:{},answers:[]};
  const row={...details,url,pack,status:'Ready for review'};
  const progress={kind:'careerkit-extension-progress',version:1,...details,url,portal:'lever',at:later};
  for (const [status,reason,pattern] of [
    ['filled','review',/Filled for review/],['filled','manual',/manual steps/],
    ['verification','mfa',/Verification code/],['failed','attachment',/attachment failed/]
  ]) {
    const update=progressUpdate([row],{...progress,status,reason},Date.parse(later));
    assert.match(publicStatus(job,update.next),pattern);
    assert.doesNotMatch(publicStatus(job,update.next),/Sent|confirmed|Applied/);
  }
  const applied={...row,status:'Applied',timeline:[{kind:'extension',status:'Applied',at:later}]};
  const result=kind=>({...applied,pack:{...pack,confirmation:{kind,at:later}}});
  assert.match(publicStatus(job,[result('observed')]),/Extension receipt recorded/);
  assert.match(publicStatus(job,[result('applicant')]),/Reported by you in the extension/);
  assert.match(trackerEvidence({...applied,timeline:[{kind:'applicant',status:'Applied',at:later}]}),/Reported by you/);
  for(const invalid of [applied,result('clicked'),{...result('observed'),title:'Another role'},
    {...result('observed'),url:url+'/apply'},{...result('observed'),timeline:[]}]) {
    assert.match(trackerEvidence(invalid),/No verified receipt/);
  }
});

test('cloud results never overwrite similar postings, ambiguous records or another cached destination',t=>{
  const saved=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>saved.get(key)??null,setItem:(key,data)=>saved.set(key,data),
  }});
  t.after(()=>{if(previous) Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;});
  const url='https://job-boards.greenhouse.io/sample/jobs/123';
  const other=url+'4';
  const job={title:'QA',company:'Example',applyUrl:url,location:'Canada'};
  const row={id:'sample',title:job.title,company:job.company,url,country:'Canada',status:'Ready for review'};
  saveLocal('oneTapJobs',{test:{applyUrl:other,resumeName:'unrelated.docx'}});
  const listing=listingFor({...job,url,id:'test'});
  assert.equal(listing.applyUrl,url);
  assert.equal(listing.resumeName,undefined);
  for(const rows of [[{...row,url:other}],[row,row],[{...row,title:'Another'}],
    [{...row,pack:{sourceUrl:other}}]]) {
    saveLocal('tracker',rows);
    assert.equal(recordOneTap(job,'submitted'),false);
    assert.deepEqual(readLocal('tracker',[]),rows);
  }
  saveLocal('tracker',[row]);
  assert.equal(recordOneTap(job,'submitted'),true);
  const [result]=readLocal('tracker',[]);
  assert.equal(result.status,'Submission unverified');
  assert.match(trackerEvidence(result),/No confirmation/);
});

test('review approval is scoped to the current device, profile, file and job',async()=>{
  const args=[crypto.randomUUID(),{person:{givenName:'Test'}},{bytes:'example'},'job'];
  const expected=await documentBinding(...args);
  assert.equal(await documentBinding(...structuredClone(args)),expected);
  for(let i=0;i<args.length;i++){
    const copy=structuredClone(args);copy[i]='other';
    assert.notEqual(await documentBinding(...copy),expected);
  }
  // Saved answers are compared one by one in apply instead.
  const remembered=structuredClone(args);remembered[1].answers=[{question:'Tool?',answer:'Playwright'}];
  assert.equal(await documentBinding(...remembered),expected);
});

test('missing, cleared, expired or finished reviews cannot fall back to the regular resume',()=>{
  const original=globalThis.sessionStorage;
  try {
    const store=globalThis.sessionStorage={
      getItem(name){return this[name];},setItem(name,value){this[name]=value;},removeItem(name){delete this[name];}
    };
    const job={key:'sample',reviewedDocuments:true,state:'questions'};
    const docs={resume:{bytes:'example'},binding:'fixture',coverText:'Sample letter'};
    assert.equal(recallReview({}),undefined);
    assert.throws(()=>recallReview(job),/unavailable/);
    rememberReview(job.key,docs);
    pruneReviews([job]);
    assert.equal(recallReview(job).coverText,docs.coverText);
    pruneReviews([{...job,state:'captcha',attempted:true}]);
    assert.equal(recallReview(job).coverText,docs.coverText,'kept to finish the form by hand');
    pruneReviews([{...job,state:'submitted'}]);
    assert.throws(()=>recallReview(job));
    rememberReview(job.key,docs);
    const name=Object.keys(store).find(key=>key.startsWith('careerkit:'));
    store[name]=JSON.stringify({...docs,until:Date.now()-1});
    assert.throws(()=>recallReview(job));
    assert.equal(store[name],undefined);
    rememberReview(job.key,docs);
    discardReview(job.key);
    assert.throws(()=>recallReview(job));
  } finally {
    if(original===undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage=original;
  }
});


test('a local review, a manually edited record and a similar posting never establish receipt',()=>{
  const job={applyUrl:'https://example.test/form',company:'Sample',title:'QA'};
  const row={url:job.applyUrl,company:job.company,title:job.title,pack:{},status:'Ready for review'};
  assert.match(publicStatus(job,[row]),/No receipt/);
  assert.equal(publicStatus({...job,applyUrl:job.applyUrl+'2'},[row]),null);
  assert.match(publicStatus(job,[{...row,status:'Applied'}]),/Recorded in Tracker/);
  assert.match(publicStatus(job,[{...row,status:'Submission unverified'}]),/unverified/);
  assert.match(publicStatus(job,[row,row]),/previous/);
});

test('URL aliases and renamed postings point to history without borrowing a receipt',()=>{
  const url='https://jobs.lever.co/sample/55555555-aaaa-4333-9444-555555555555';
  const job={applyUrl:url,company:'Sample',title:'QA'};
  const row={url,title:job.title,company:job.company,status:'Applied'};
  for (const patch of [{url:url+'/apply'},{url:url+'?utm_source=test'},{title:'New title'},{company:'Other'},
    {url:'https://example.test/edited',pack:{sourceUrl:url}},{pack:{sourceUrl:url+'?ref=old'}}]) {
    assert.equal(publicStatus(job,[{...row,...patch}]),'Check application history');
  }
  assert.equal(publicStatus(job,[row,{...row,url:url+'/apply'}]),'Check previous applications');
  assert.equal(publicStatus(job,[{...row,url:url.slice(0,-1)+'6'}]),null);
  const board={...job,applyUrl:'https://board.example.test/jobs/123'};
  assert.equal(publicStatus(board,[{...row,url:board.applyUrl,status:'Submission unverified'}]),'Submission unverified');
  assert.equal(publicStatus(board,[{...row,url:board.applyUrl+'?source=example'}]),'Check application history');
});

test('undated later stages and prior outcomes remain visible after Tracker edits',()=>{
  const job={applyUrl:'https://example.test/jobs/qa',company:'Sample',title:'QA'};
  const row={url:job.applyUrl,title:job.title,company:job.company,status:'Saved'};
  assert.equal(publicStatus(job,[row]),null);
  for (const status of ['Interview scheduled','Assessment','Offer received','Rejected','Withdrawn','Closed']) {
    assert.equal(publicStatus(job,[{...row,status}]),'Check application history');
    const timeline=[{at:'2026-01-01T10:00:00.000Z',kind:'edited',status}];
    assert.equal(publicStatus(job,[{...row,timeline}]),'Check application history');
  }
});

test('a second question round keeps earlier answers without letting old values override new ones',()=>{
  const current={question:'When can you start?',answer:'May'};
  const previous={question:'Years with C++',answer:'4'};
  assert.deepEqual(newestAnswers([current],[previous],[{question:'When CAN you start *',answer:'June'}]),[current,previous]);
});
