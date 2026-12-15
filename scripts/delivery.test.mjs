import assert from 'node:assert/strict';
import test from 'node:test';
import { grantTime, duplicate, reasonToHold } from '../extension/delivery.mjs';
import { resolveEmployer, validatePartners } from '../extension/employer-target.mjs';
import { exportOutcome, trackerReceipt } from '../extension/reviews.mjs';
import { packetFor, validatePack } from '../web/lib/records.mjs';
import { fingerprint } from '../extension/verification.mjs';

const now=Date.now();
const partner={origin:'https://jobs.company.test',company:'Example',approval:'SYNTHETIC-1',expires:'2099-01-01T00:00:00.000Z'};
const sourceUrl=partner.origin+'/jobs/123';
const pack={jobId:crypto.randomUUID(),template:'modern',company:'Example',sourceUrl,title:'QA',resumeVersion:'QA-1',
  profile:{name:'Sample Applicant',email:'applicant@example.test'},resumeText:'Testing',letterText:'Dear team',answers:[],
  baseId:'123',at:new Date(now).toISOString()};
const target=resolveEmployer(validatePartners([partner],true),packetFor(pack));
const grant={epoch:crypto.randomUUID(),path:await fingerprint(sourceUrl),since:now-100,companyLimit:2};
const hold=(state,change={})=>reasonToHold({deliveryEpoch:grant.epoch,...state},target,{...grant,...change},now);

test('a time-limited batch is blocked by revocation, clock rollback, stale preview or expired employer permission',()=>{
  assert.equal(hold({}),'');
  for (const value of ['',undefined,crypto.randomUUID()]) assert.match(hold({deliveryEpoch:value}),/expired/);
  for (const since of [now-grantTime,now+1,NaN,undefined]) assert.match(hold({},{since}),/expired/);
  const expired={...target,partner:{...partner,expires:new Date(now).toISOString()}};
  assert.match(reasonToHold({deliveryEpoch:grant.epoch},expired,grant,now),/expired/);
});

test('attempts share review limits and respect pauses, pending verification and origin cooldowns',()=>{
  assert.match(hold({interview:true}),/Interview/);
  assert.match(hold({paused:true}),/Resume/);
  assert.match(hold({session:{limit:3,opened:3}}),/session/);
  assert.match(hold({session:{opened:0,limit:null}}),/limits/);
  assert.match(hold({daily:{limit:100,attempts:[]}}),/limits/);
  assert.match(hold({daily:{limit:1,attempts:[now-1000]}}),/Daily/);
  assert.match(hold({queue:[{status:'review'}]}),/review/);
  assert.match(hold({queue:Array(300).fill({status:'skipped'})}),/full/);
  for (const check of [{path:grant.path},{jobId:pack.jobId},{company:'Example ',title:'qa'}]) {
    assert.match(hold({checks:[check]}),/Verification/);
  }
  const cooldown={origin:partner.origin,until:now+1};
  assert.match(hold({deliveryCooldowns:[cooldown]}),/rate limit/);
  assert.equal(hold({deliveryCooldowns:[{...cooldown,until:now}]}),'');
});

test('automatic delivery blocks a queued, manually assisted, uncertain or confirmed application even after re-export',()=>{
  for (const row of [
    {status:'queued',url:sourceUrl+'?ref=board'},
    {status:'skipped',url:sourceUrl+'/'},
    {status:'confirmed',url:sourceUrl},
    {assisted:true,employerPath:sourceUrl},
    {status:'unverified',company:'EXAMPLE',title:'qa',url:'https://board.test/456'},
    {status:'confirmed',jobId:pack.jobId},
  ]) {
    assert.equal(duplicate([row],target),true);
    assert.match(hold({queue:[row]}),/Already tracked/);
  }
});

test('company quota uses the attempt time and resume label across confirmed and unverified attempts',()=>{
  for (const companyLimit of [0,11,1.5,'5']) assert.match(hold({},{companyLimit}),/company limit/);
  const row={company:'EXAMPLE',title:'Another title',status:'unverified',attemptAt:pack.at,resumeVersion:'QA-1'};
  assert.equal(hold({queue:[row]}),'');
  assert.match(hold({queue:[row,{...row,status:'confirmed'}]}),/Company limit/);
  assert.match(hold({queue:[{...row,resumeVersion:'Different'}]}),/resume version/);
  assert.equal(hold({queue:[{...row,resumeVersion:'Old',attemptAt:new Date(now-86400000).toISOString()}]}),'');
});

test('only observed employer references can accompany a confirmed review and receipts omit private documents',()=>{
  const at=pack.at, reference='REF-123';
  const confirmation={kind:'observed',at,reference};
  const row={...pack,assisted:true,delivery:true,url:sourceUrl,status:'confirmed',receipt:reference,confirmation};
  const saved=validatePack({...pack,confirmation});
  assert.deepEqual(saved.confirmation,confirmation);
  assert.equal(packetFor(saved).confirmation,undefined);
  assert.equal(exportOutcome(row).confirmation.reference,reference);
  const viaToolbar=JSON.parse(trackerReceipt(row)).outcomes[0];
  assert.deepEqual(viaToolbar.confirmation,confirmation);
  for (const name of ['answers','profile','letterText','resumeText']) assert.ok(!(name in viaToolbar));
  for (const change of [{kind:'applicant'},{reference:'<bad>'},{reference:'x'.repeat(97)},{reference:['x']}])
    assert.throws(()=>validatePack({...pack,confirmation:{...confirmation,...change}}));
});
