import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewResult} from '../web/lib/outcome-updates.mjs';
import {trackerEvidence} from '../web/lib/send-status.mjs';

const url='https://jobs.lever.co/sample/11111111-2222-4333-8888-111111111111';
const jobId='22222222-2222-4222-8222-222222222222';
const id={jobId,title:'Test Engineer',company:'Example',template:'classic',resumeVersion:'Synthetic 1'};
const stamp=offset=>new Date(Date.now()+offset).toISOString();
const pack={...id,sourceUrl:url,baseId:'fixture',resumeText:'Example resume',letterText:'Example letter',profile:{},answers:[],at:stamp(-60000)};
const row={id:'example',title:id.title,company:id.company,url,pack,status:'Ready for review',date:''};
const at=stamp(-10000);
const receipt={...id,url,at,status:'confirmed',confirmation:{kind:'observed',at}};
const detail=(...outcomes)=>JSON.stringify({version:1,kind:'careerkit-extension-outcomes',outcomes});
test('previewing a matching report is read-only and keeps the provenance of each outcome',()=>{
  const observed=reviewResult([row],detail(receipt),pack);
  assert.equal(trackerEvidence(observed.next[0]),'Extension receipt recorded');
  const applicant=reviewResult([row],detail({...receipt,confirmation:{kind:'applicant',at}}),pack);
  assert.equal(trackerEvidence(applicant.next[0]),'Reported by you in the extension');
  const uncertain=reviewResult([row],detail({...receipt,confirmation:undefined,status:'unverified'}),pack);
  assert.equal(uncertain.next[0].status,'Submission unverified');
  assert.equal(uncertain.next[0].pack.confirmation,undefined);
  assert.equal(row.status,'Ready for review');
  assert.equal(pack.confirmation,undefined);
  assert.equal(reviewResult(observed.next,detail(receipt),pack),null);
});
test('a receipt cannot cross jobs, documents, timestamps, review IDs or ambiguous Tracker rows',()=>{
  for (const patch of [{url:url+'/apply'},{company:'Other'},{title:'Different'},{jobId:'other'},
    {template:'modern'},{resumeVersion:'Changed'},{resumeVersion:undefined},{resumeText:'unexpected'},
    {status:'clicked'},{confirmation:undefined},{confirmation:{kind:'observed',at,extra:true}},
    ...[stamp(-120000),stamp(120000)].map(time=>({at:time,confirmation:{kind:'observed',at:time}}))]) {
    assert.equal(reviewResult([row],detail({...receipt,...patch}),pack),null);
  }
  for (const records of [[],[row,row],[row,{...row,url:url+'/other'}],[{...row,offer:'Offer'}],
    [{...row,status:'Applied'}],[{...row,pack:{...pack,sourceUrl:url+'/other'}}],
    [{...row,pack:{...pack,letterText:'Changed by a later restore'}}]])
    assert.equal(reviewResult(records,detail(receipt),pack),null);
  for (const text of ['{',detail(receipt,receipt),detail(receipt)+' '.repeat(6400)])
    assert.equal(reviewResult([row],text,pack),null);
});
