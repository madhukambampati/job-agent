import test from 'node:test';
import assert from 'node:assert/strict';
import {sendStatus,publicStatus} from '../web/lib/send-status.mjs';
import {states} from '../cloud/request.mjs';
import {newestAnswers,documentBinding,rememberReview,recallReview,discardReview,pruneReviews} from '../web/lib/reviewed-send.mjs';

test('only an employer-confirmed cloud record reads Sent',()=>{
  for(const state of [...Object.keys(states),'bogus','constructor']) {
    assert.equal(sendStatus({state}).startsWith('Sent'),state==='submitted');
    assert.doesNotMatch(sendStatus({state,laptop:true}),/^Sent/);
  }
  assert.match(sendStatus({state:'questions'}),/^Needs input/);
  assert.match(sendStatus({state:'submitting'}),/^Sending/);
  assert.match(sendStatus({state:'attachment'}),/^Failed/);
  assert.match(sendStatus({state:'code',attempted:true}),/^Submission unverified/);
  assert.match(sendStatus({state:'unconfirmed'}),/^Submission unverified/);
});

test('review approval is scoped to the current device, profile, file and job',async()=>{
  const args=[crypto.randomUUID(),{person:{givenName:'Test'}},{bytes:'example'},'job'];
  const expected=await documentBinding(...args);
  assert.equal(await documentBinding(...structuredClone(args)),expected);
  for(let i=0;i<args.length;i++){
    const copy=structuredClone(args);copy[i]='other';
    assert.notEqual(await documentBinding(...copy),expected);
  }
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

test('a second question round keeps earlier answers without letting old values override new ones',()=>{
  const current={question:'When can you start?',answer:'May'};
  const previous={question:'Years with C++',answer:'4'};
  assert.deepEqual(newestAnswers([current],[previous],[{question:'When CAN you start *',answer:'June'}]),[current,previous]);
});
