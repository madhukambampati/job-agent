import test from 'node:test';
import assert from 'node:assert/strict';
import { trackJob, isTracked } from '../web/lib/track-job.mjs';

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
