import test from 'node:test';
import assert from 'node:assert/strict';
import { trackJob, isTracked, recordReview, recordReportedOutcome } from '../web/lib/track-job.mjs';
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
  const opening = {...job,applyUrl};
  const pack = {sourceUrl:applyUrl,title:job.title,company:job.company,jobId:'test-1234',
    template:'classic',resumeVersion:'Sample',baseId:'fixture',at:'2026-10-01T00:00:00.000Z',
    resumeText:'Sample resume',letterText:'Sample letter',profile:{},answers:[]};
  assert.equal(trackJob(opening),'added');
  assert.equal(records()[0].url,applyUrl);
  assert.equal(recordReview(opening,'Sample',79,pack),'added');
  assert.equal(records()[0].pack.sourceUrl,applyUrl);
  assert.equal(records()[0].status,'Ready for review');
  assert.equal(recordReview(opening,'Sample',79,pack),'exists');
  assert.equal(records().length,1);
  assert.equal(recordReportedOutcome(applyUrl.slice(0,400),'confirmed',pack.jobId),false);
  assert.equal(recordReportedOutcome(applyUrl,'confirmed',pack.jobId),true);
  assert.equal(records()[0].status,'Applied');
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
