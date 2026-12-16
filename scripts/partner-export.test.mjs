import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEmployer, validatePartners } from '../extension/employer-target.mjs';
import { recoverReview, submissionPartner, submissionPack } from '../web/lib/partner-export.mjs';
import { packetFor, validatePack } from '../web/lib/records.mjs';

const now = Date.parse('2026-01-03T12:00:00.000Z');
const partner = {origin:'https://hiring.example.test',company:'Test Workshop',approval:'TEST-1',expires:'2026-01-04T00:00:00.000Z'};
const registry = validatePartners([partner],true);
const job = {title:'Testing Intern',company:partner.company,applyUrl:partner.origin+'/jobs/qa-123'};
const pack = validatePack({
  jobId:crypto.randomUUID(), at:new Date(now).toISOString(), title:job.title, company:job.company, sourceUrl:job.applyUrl,
  baseId:'private-fingerprint', template:'classic', resumeVersion:'Test version', resumeText:'Synthetic resume', letterText:'Synthetic letter',
  profile:{givenName:'Casey',familyName:'Example',email:'casey@example.test',tel:'+1 555 010 0100',city:'Private city',salary:'Private salary'},
  answers:[{question:'How many years of experience do you have with Python?',value:'3'}]
});

test('only an active, exact approved posting offers submission export', () => {
  assert.deepEqual(submissionPartner(registry,job,undefined,now),partner);
  assert.equal(submissionPartner(validatePartners([]),job,undefined,now),undefined);
  for (const pending of [{dryRun:true},{paused:true}]) {
    assert.equal(submissionPartner(registry,job,pending,now),undefined);
    assert.throws(()=>submissionPack(registry,job,pending,pack,now));
  }
  for (const override of [
    {directEmployer:true}, {source:'Himalayas'}, {sourceId:'qa-123'}, {id:'from-a-feed'},
    {atsUrl:job.applyUrl}, {metadataOnly:true}, {availability:'closed'},{expiresAt:new Date(now).toISOString()},{company:'Another company'},
    {applyUrl:''},{applyUrl:'https://himalayas.app/jobs/qa-123'},{applyUrl:job.applyUrl+'?other=job'},
    {applyUrl:partner.origin+'/jobs/../jobs/qa-123'},{applyUrl:'https://other.example.test/jobs/qa-123'},
  ]) assert.equal(submissionPartner(registry,{...job,...override},undefined,now),undefined);
  assert.throws(()=>submissionPack(registry,job,undefined,pack,Date.parse(partner.expires)));
});

test('Tracker and extension share the same reviewed job ID, documents and minimized contact details', () => {
  const copy = submissionPack(registry,job,undefined,pack,now);
  const packet = packetFor(copy);
  const {application} = resolveEmployer(registry,packet,now);
  for (const key of ['title','company','jobId','resumeText','letterText','template','resumeVersion']) {
    assert.equal(copy[key],pack[key]);
    assert.equal(application[key],pack[key]);
  }
  assert.equal(packet.sourceUrl,job.applyUrl);
  assert.deepEqual(copy.profile,{name:'Casey Example',email:pack.profile.email,tel:pack.profile.tel});
  assert.deepEqual(copy.profile,application.profile);
  assert.deepEqual(copy.answers,[]);
  assert.deepEqual(packet.answers,[]);
  assert.doesNotMatch(JSON.stringify(packet),/private-fingerprint|Private salary|Private city|Python/);
  assert.equal(pack.answers.length,1);
  const withoutPhone = submissionPack(registry,job,undefined,{...pack,profile:{name:'Casey Example',email:pack.profile.email}},now);
  assert.deepEqual(withoutPhone.profile,{name:'Casey Example',email:pack.profile.email});
});

test('a changed or confirmed review and missing or invalid private contact data fail before export', () => {
  for (const change of [
    {sourceUrl:partner.origin+'/jobs/qa-124'}, {company:'Another company'}, {title:'Another role'},
    {confirmation:{kind:'observed',at:pack.at}}, {profile:{}}, {profile:{email:pack.profile.email}},
    {profile:{name:'Casey'}}, {profile:{...pack.profile,email:'bad email'}}, {profile:{...pack.profile,tel:'not a phone'}},
  ]) assert.throws(()=>submissionPack(registry,job,undefined,{...pack,...change},now));
});

test('interrupted handoff recovers only the exact contact-only review with a current employer grant',()=>{
  const ready=submissionPack(registry,job,undefined,pack,now);
  const item={status:'Ready for review',title:job.title,company:job.company,url:job.applyUrl,
    timeline:[{kind:'review'}],pack:ready};
  const raw=recoverReview(registry,item,now);
  assert.deepEqual(JSON.parse(raw),packetFor(ready));
  assert.ok(!raw.includes(partner.approval));
  for (const changes of [{status:'Submission unverified'},{status:'Applied'},{title:'Different'},{date:'2026-01-03'},
      {receipt:'R1'},{timeline:[{kind:'edited'}]},{pack},{pack:{...ready,deliveryApproval:'revoked'}},
      {pack:{...ready,profile:pack.profile}},{pack:{...ready,answers:pack.answers}}])
    assert.equal(recoverReview(registry,{...item,...changes},now),undefined);
  assert.equal(recoverReview(registry,item,Date.parse(partner.expires)),undefined);
});
