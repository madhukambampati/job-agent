import test from 'node:test';
import assert from 'node:assert/strict';
import { trackJob, isTracked, recordReview, recordReportedOutcome, saveReviewMatch,
  readTimeline, validateTimeline, withTrackerEvent, trackerStatuses, duplicateDrafts, mergeDraft } from '../web/lib/track-job.mjs';
import { validatePack } from '../web/lib/records.mjs';

const job = { title:'QA Analyst', company:'Example', location:'Canada', applyUrl:'https://example.test/job' };

test('tracking cannot imply an application was submitted, and rejects unsafe links', () => {
  assert.equal(trackJob(job,'Applied'),'error');
  assert.equal(trackJob({...job,applyUrl:'javascript:throw new Error()'}),'error');
  assert.equal(trackJob({...job,title:' '}),'error');
});

test('existing tracked roles are recognized by URL or normalized role, employer and location', () => {
  const records = [{title:'QA   ANALYST ',company:' Example',country:'canada',url:job.applyUrl,status:'Applied'}];
  assert.equal(isTracked({...job,applyUrl:''},records),true);
  assert.equal(isTracked({...job,title:'Another title'},records),true);
  assert.equal(isTracked({...job,location:'Ireland',applyUrl:''},records),false);
});

test('timeline is bounded, validates imports and retains no extra personal fields',()=>{
  assert.deepEqual(validateTimeline(undefined),[]);
  const step={at:'2026-12-12T00:01:00.000Z',kind:'edited',status:'Failed'};
  assert.ok(trackerStatuses.includes('Human verification required'));
  assert.deepEqual(validateTimeline([{...step,notes:'discard'}]),[step]);
  for(const value of [null,'[]',[null],[{...step,kind:'confirmed'}],[{...step,at:'Tuesday'}],
    [{...step,status:'Sent'}],Array(101).fill(step)]) {
    assert.throws(()=>validateTimeline(value));
    assert.deepEqual(readTimeline(value),[]);
  }
  const original={status:'Human verification required',timeline:Array(100).fill(step)};
  const next=withTrackerEvent(original,'edited');
  assert.equal(next.timeline.length,100);
  assert.equal(next.timeline.at(-1).status,'Human verification required');
  assert.equal(original.timeline.at(-1).status,'Failed');
  assert.equal(next.date,undefined);
  assert.equal(next.pack,undefined);
});

test('review and receipt keep the full 2048-character posting URL, including its job ID', t => {
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key) ?? null, setItem:(key,value)=>storage.set(key,value),
  }});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  const records = () => JSON.parse(storage.get('careerkit:tracker'));
  const suffix = '?jobId=1234';
  const applyUrl = job.applyUrl.padEnd(2048-suffix.length,'x') + suffix;
  const opening = {...job,applyUrl,source:'Example listings',salaryText:'CAD 60,000 / year'};
  const pack = {sourceUrl:applyUrl,title:job.title,company:job.company,jobId:'test-1234',
    template:'classic',resumeVersion:'Sample',baseId:'fixture',at:'2026-10-01T00:00:00.000Z',
    resumeText:'Sample resume',letterText:'Sample letter',profile:{},answers:[]};
  assert.equal(trackJob(opening),'added');
  assert.equal(records()[0].url,applyUrl);
  assert.equal(records()[0].source,'Example listings');
  assert.equal(records()[0].salary,'CAD 60,000 / year');
  assert.equal(records()[0].method,'');
  assert.ok(saveReviewMatch(opening,'Sample',79));
  assert.equal(recordReview(opening,'Sample',79,pack),'added');
  assert.equal(records()[0].pack.sourceUrl,applyUrl);
  assert.equal(records()[0].status,'Ready for review');
  assert.equal(recordReview(opening,'Sample',79,pack),'exists');
  assert.equal(records().length,1);
  assert.equal(recordReportedOutcome(applyUrl.slice(0,400),'confirmed',pack.jobId),false);
  assert.equal(recordReportedOutcome(applyUrl,'reviewing','other'),false);
  assert.equal(recordReportedOutcome(applyUrl,'',pack.jobId),false);
  const write=localStorage.setItem;
  localStorage.setItem=()=>{throw new Error('No local storage');};
  assert.equal(recordReportedOutcome(applyUrl,'confirmed',pack.jobId),false);
  assert.equal(records()[0].status,'Ready for review');
  assert.deepEqual(records()[0].timeline.map(item=>item.kind),['created','match','review']);
  assert.equal(recordReportedOutcome(applyUrl,'reviewing',pack.jobId),false);
  localStorage.setItem=write;
  assert.equal(recordReportedOutcome(applyUrl,'reviewing',pack.jobId),true);
  assert.equal(records()[0].date,'');
  assert.equal(records()[0].status,'Ready for review');
  assert.equal(records()[0].pack.confirmation,undefined);
  assert.equal(recordReportedOutcome(applyUrl,'confirmed',pack.jobId),true);
  assert.equal(records()[0].status,'Applied');
  assert.deepEqual(records()[0].timeline.map(({kind,status})=>[kind,status]),[
    ['created','Saved'],['match','Saved'],['review','Ready for review'],['applicant','Ready for review'],['applicant','Applied'],
  ]);
  assert.equal(recordReportedOutcome(applyUrl,'confirmed',pack.jobId),false);
  assert.equal(recordReportedOutcome(applyUrl,'reviewing',pack.jobId),false);
  assert.equal(records()[0].timeline.length,5);
  storage.clear();
  assert.equal(recordReview(opening,'Sample',79,pack),'added');
  storage.clear();
  assert.throws(()=>validatePack({...pack,sourceUrl:applyUrl+'5'}));
  for (const invalid of [applyUrl+'5',applyUrl.slice(0,-1)+'é']) {
    assert.equal(trackJob({...job,applyUrl:invalid}),'error');
    assert.equal(recordReview({...job,applyUrl:invalid},'Sample',79,pack),'error');
  }
  assert.equal(trackJob({...opening,title:'x'.repeat(401)}),'error');
  assert.equal(storage.size,0);
});

test('a leftover draft pairs only with one record of the same job that went further', () => {
  const draft = {id:'a',title:'QA Analyst',company:'Example Inc.',country:'Toronto',status:'Ready for review',notes:'Call Monday',salary:'$90k',date:'',interview:'',offer:'',receipt:''};
  const kept = {id:'b',title:'QA  Analyst',company:'Example',country:'Toronto, ON',status:'Applied',notes:'',salary:'',date:'2026-12-30',timeline:[]};
  assert.deepEqual(duplicateDrafts([draft,kept]).map(pair=>[pair.draft.id,pair.kept.id]),[['a','b']]);
  const merged = mergeDraft([draft,kept],'a','b');
  assert.equal(merged.length,1);
  assert.deepEqual([merged[0].id,merged[0].status,merged[0].date,merged[0].notes,merged[0].salary],['b','Applied','2026-12-30','Call Monday','$90k']);
  for (const other of [{...kept,country:'Vancouver'},{...kept,title:'Senior QA Analyst'},{...kept,company:'Other'},{...kept,status:'Saved'}])
    assert.deepEqual(duplicateDrafts([draft,other]),[]);
  assert.deepEqual(duplicateDrafts([draft,kept,{...kept,id:'c'}]),[]);
  assert.equal(mergeDraft([draft,kept],'a','missing'),null);
});

import {compareSavedMatch} from '../web/lib/track-job.mjs';
test('A stale estimate can be replaced by choice only on the same untouched draft',t=>{
  const storage=new Map();
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),
  }});
  t.after(()=>{if(before) Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage;});
  const key='careerkit:tracker';
  assert.equal(trackJob(job,'Ready for review','Synthetic','0'),'added');
  const [saved]=JSON.parse(storage.get(key));
  const compare=()=>compareSavedMatch(job,'Synthetic','',78);
  const initial=compare();
  assert.equal(initial.previous,'0');
  assert.equal(compareSavedMatch(job,'Other','',78).update,undefined);
  for(const next of [{...saved,status:'Applied'},{...saved,status:'Submission unverified'},
    {...saved,receipt:'TEST-1'},withTrackerEvent(saved,'edited')]) {
    storage.set(key,JSON.stringify([next]));
    assert.equal(initial.update(),false);
    assert.equal(compare().update,undefined);
  }
  storage.set(key,JSON.stringify([saved]));
  assert.equal(compare().update(),true);
  const [updated]=JSON.parse(storage.get(key));
  assert.equal(updated.score,'78');
  assert.equal(updated.timeline.at(-1).kind,'match');
  assert.equal(updated.status,saved.status);
  assert.equal(compare(),undefined);
});
