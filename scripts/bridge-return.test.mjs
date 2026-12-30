import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeOffer, reportStage, returnAddress, shareOutcome } from '../extension/bridge-return.mjs';

const posting='https://jobs.lever.co/sample/10000000-0000-4000-8000-000000000000';
const jobId='20000000-0000-4000-8000-000000000000';
const tab={id:11,url:posting+'/apply'};
const application={jobId,title:'SDET',company:'Sample',template:'classic',resumeVersion:'Example',
  resumeText:'private resume',letterText:'private letter',answers:[{question:'Which project?',value:'private answer'}]};
const originalReview={id:'handoff',tabId:7,documentId:'source-document',employerTabId:tab.id,jobId,expires:Date.now()+600_000};
const session={originalReview,application,posting};
const at=new Date().toISOString();
const row={...application,id:'local',assisted:true,employerPath:tab.url,url:posting,
  status:'confirmed',at,confirmation:{kind:'observed',at}};

function fake({active=tab,state=session,outcome=row,accepted=true}={}) {
  const messages=[],updates=[];
  return {
    storage:{session:{get:async()=>state},local:{get:async()=>({queue:[outcome]})}},
    tabs:{
      query:async()=>[active],
      sendMessage:async(...args)=>{messages.push(args);return {accepted};},
      update:async(...args)=>{updates.push(args);},
    },
    messages,updates,
  };
}

test('paired progress returns only a stage to this review, never a Sent claim or form data',async()=>{
  const api=fake(),context={tabId:tab.id,url:tab.url,application};
  for (const stage of ['review','blocked','filled','unverified','confirmed','sent']) await reportStage(context,stage,api);
  assert.deepEqual(api.messages,['review','blocked','filled','unverified'].map(stage=>
    [7,{id:'handoff',jobId,stage,kind:'careerkit-return-stage'},{documentId:'source-document'}]));
  assert.deepEqual(api.updates,[]);
  for (const active of [{...tab,id:27},{...tab,url:tab.url+'?ref=other'},{...tab,url:posting}]) {
    const other=fake({active});
    await reportStage(context,'filled',other);
    assert.deepEqual(other.messages,[]);
  }
});

test('receipt offer requires this paired tab, employer form, document, review and outcome evidence',()=>{
  assert.ok(returnAddress(session,tab,jobId));
  for (const patch of [{tabId:11},{employerTabId:19},{expires:Date.now()},{documentId:''},{jobId:'different'}]) {
    assert.equal(outcomeOffer({...session,originalReview:{...originalReview,...patch}},tab,row),undefined);
  }
  assert.equal(outcomeOffer({...session,posting:'https://example.test/job'},tab,row),undefined);
  for (const patch of [{status:'review'},{confirmation:undefined},{confirmation:{kind:'click',at}},
    {company:'Other'},{jobId:'Other'},{template:'modern'},{resumeVersion:undefined},{url:tab.url}]) {
    assert.equal(outcomeOffer(session,tab,{...row,...patch}),undefined);
  }
  const unverified=outcomeOffer(session,tab,{...row,status:'unverified',confirmation:undefined});
  assert.equal(JSON.parse(unverified.receipt).outcomes[0].status,'unverified');
});

test('return approved receipt once, omit private answers and files, switch only after acknowledgement',async()=>{
  const offer=outcomeOffer(session,tab,row);
  const api=fake();
  assert.equal(await shareOutcome(offer,api),true);
  assert.deepEqual(api.messages,[[7,{id:'handoff',jobId,kind:'careerkit-return-receipt',receipt:offer.receipt},{documentId:'source-document'}]]);
  assert.doesNotMatch(offer.receipt,/private/);
  assert.equal(JSON.parse(offer.receipt).outcomes[0].confirmation.kind,'observed');
  assert.deepEqual(api.updates,[[7,{active:true}]]);
  const closed=fake({accepted:false});
  assert.equal(await shareOutcome(offer,closed),false);
  assert.deepEqual(closed.updates,[]);
});

test('changed receipt, source document or inactive employer tab cannot receive or redirect an update',async()=>{
  const offer=outcomeOffer(session,tab,row);
  for (const changes of [{active:{...tab,id:10}},{outcome:{...row,confirmation:{kind:'applicant',at}}},
    {state:{...session,originalReview:{...originalReview,documentId:'different'}}},{state:{}}]) {
    const api=fake(changes);
    assert.equal(await shareOutcome(offer,api),false);
    assert.deepEqual(api.messages,[]);
    assert.deepEqual(api.updates,[]);
  }
});
