import test from 'node:test';
import assert from 'node:assert/strict';
import { packAllowed, progressFor, progressReceipt, queueAllowed, retryCount, vacancy } from '../extension/attempts.mjs';
import { claimReview, finishFill, priorReview, recordOutcome, trackerChoices } from '../extension/reviews.mjs';

const url='https://job-boards.greenhouse.io/sample/jobs/441';
const mirror='https://boards.greenhouse.io/sample/jobs/441?gh_jid=441';
const role={title:'Synthetic role',company:'Sample',source:new URL(url).origin,jobId:'5ea7c853-38b4-49d0-9d84-cc1de9250847'};
const application={...role,template:'classic',resumeText:'Private marker',letterText:'Private marker',resumeVersion:'One'};
const approved=[{kind:'file',key:'resume',index:1},{kind:'textarea',key:'answer',label:'Example',value:'Private marker',index:2}];
const attempt={url,application,posting:url,approved,auto:true,id:'attempt'};

test('pack approval requires the exact retained ATS posting and a permitted form',()=>{
  assert.equal(packAllowed(url,application,url),true);
  assert.equal(packAllowed(url+'?ref=origin',application,url),true);
  assert.equal(packAllowed(url,application),false);
  assert.equal(packAllowed(url.replace('sample','another'),application,url),false);
  assert.equal(packAllowed(url+'?gh_jid=55',application,url),false);
  for (const unsafe of [
    'https://himalayas.app/jobs/441','https://remoteok.com/441','https://jobs.lever.co/sample/account',
    'https://jobs.ashbyhq.com.example.test/sample/441','https://careers.example.test/441',
    url+'?redirect=https://other.example',url+'#fragment',
  ]) {
    assert.equal(queueAllowed(unsafe),false);
    assert.equal(packAllowed(url,application,unsafe),false);
  }
  const workday='https://sample.wd1.myworkdayjobs.com/External/job/City/Test_R2401';
  assert.equal(queueAllowed(workday),true);
  assert.equal(packAllowed(workday,{...application,source:new URL(workday).origin},workday),false);
});

test('ATS aliases, trailing slashes, posting and form links cannot bypass the duplicate guard',()=>{
  const record = {assisted:true,status:'unverified',url};
  assert.equal(vacancy(url+'/'),vacancy(mirror));
  assert.equal(priorReview([record],mirror,{...role,jobId:'new',title:'New title'}),record);
  assert.equal(priorReview([record],url.replace('sample','another')),undefined);
  for (const [origin,suffix] of [['https://jobs.lever.co','/apply'],['https://jobs.ashbyhq.com','/application']]) {
    const posting=origin+'/sample/'+role.jobId;
    const form=posting+suffix;
    assert.equal(packAllowed(form,{...role,source:origin},posting),true);
    assert.equal(priorReview([{...record,url:form}],posting).url,form);
    assert.equal(retryCount([{employerPath:form}],posting),1);
  }
});

test('only canonical progress metadata crosses the explicit Tracker handoff',()=>{
  const row={...application,id:'example',status:'review',url,assisted:true,progress:progressFor(url,'filled','manual')};
  const receipt=JSON.parse(progressReceipt(row));
  assert.deepEqual(Object.keys(receipt).sort(),['at','company','jobId','kind','portal','reason','status','title','url','version']);
  assert.equal(receipt.portal,'greenhouse');
  assert.doesNotMatch(JSON.stringify(receipt),/Private marker/);
  for (const change of [{status:'submitted'},{status:['filled']},{reason:['manual']},{reason:'Private marker'},{at:'invalid'},{portal:'lever'}])
    assert.equal(progressReceipt({...row,progress:{...row.progress,...change}}),null);
  const paused={...row,id:'check',progress:progressFor(url,'verification','mfa')};
  assert.equal(trackerChoices({queue:[row],checks:[paused]})[0].status,'verification');
  const final={...row,status:'unverified',at:row.progress.at};
  const choices=trackerChoices({queue:[final],pastFills:[row],checks:[paused]});
  assert.equal(choices.length,1);
  assert.equal(JSON.parse(choices[0].receipt).outcomes[0].status,'unverified');
});

function localStore(t) {
  const state={};
  const original=Object.getOwnPropertyDescriptor(globalThis,'chrome');
  t.after(()=>{if (original) Object.defineProperty(globalThis,'chrome',original); else delete globalThis.chrome;});
  globalThis.chrome={storage:{local:{
    get:async keys=>structuredClone(Object.fromEntries([keys].flat().filter(key=>key in state).map(key=>[key,state[key]]))),
    set:async update=>Object.assign(state,structuredClone(update)),
  }}};
  return state;
}

test('a no-write failure allows three fresh approvals, never an automatic replay or a refunded charge',async t=>{
  const state=localStore(t);
  for (let n=0;n<4;n++) {
    assert.equal(await claimReview(attempt),'');
    assert.equal(state.queue[0].progress.reason,'interrupted');
    assert.match(await claimReview({...attempt,id:'concurrent'}),/Already tracked/);
    assert.equal(await finishFill(attempt.id,{filled:[],retryable:true,cause:'changed'},approved),3-n);
    assert.deepEqual(state.queue,[]);
    assert.equal(state.pastFills.at(-1).progress.reason,'changed');
    assert.doesNotMatch(JSON.stringify(state.pastFills),/Private marker|resumeText|answers/);
  }
  assert.equal(state.daily.attempts.length,4);
  assert.match(await claimReview({...attempt,url:mirror}),/Retry limit/);
  assert.match(await claimReview({...attempt,auto:false}),/Retry limit/);
});

test('partial or uncertain fills remain guarded and a later outcome takes precedence',async t=>{
  const state=localStore(t);
  assert.equal(await claimReview(attempt),'');
  await finishFill(attempt.id,{filled:[2],manual:['Resume'],retryable:true},approved);
  assert.equal(state.queue[0].progress.reason,'attachment');
  assert.equal(trackerChoices(state)[0].status,'failed');
  assert.match(await claimReview(attempt),/Already tracked/);
  assert.equal(await recordOutcome(state.queue[0],'unverified'),true);
  assert.equal(trackerChoices(state)[0].status,'unverified');
  assert.equal(await recordOutcome(state.queue[0],'cancel'),false);
  assert.match(await claimReview(attempt),/Already tracked/);
});
