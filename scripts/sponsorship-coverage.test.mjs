import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifySponsorship, matchesJob } from '../web/lib/jobs.mjs';
import { discoveryMetadata, supportCoverage } from '../web/lib/discovery.mjs';
import { mkdtemp,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeRemotive, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';

const job = description=>({description,sponsorship:classifySponsorship(description),...discoveryMetadata({description})});
test('Canadian support coverage separates explicit offers, limitations, denials and missing data',()=>{
  const listings=[
    job('We will apply for an LMIA for this role.'),
    job('Work permit assistance may be available.'),
    job('We cannot provide LMIA support.'),
    job('Applicants must hold a Canadian work permit.'),
    {metadataOnly:true,sponsorship:{status:'unknown'},discovery:{}},
    job('We do not offer visa sponsorship or assistance.'),
  ];
  const compact=listings.map(({sponsorship,discovery})=>({sponsorship:{status:sponsorship.status},discovery}));
  const expected={
    total:6,
    sponsorship:{available:1,conditional:1,unavailable:2,unknown:2},
    lmia:{available:1,conditional:0,unavailable:1,unknown:4},
    permit:{available:0,conditional:1,unavailable:0,unknown:5}
  };
  assert.deepEqual(supportCoverage(listings),expected);
  assert.deepEqual(supportCoverage(compact),expected);
  for(const key of ['sponsorship','lmia','permit']) {
    for(const [value,count] of Object.entries(expected[key])) {
      assert.equal(compact.filter(item=>matchesJob(item,{[key]:value})).length,count);
    }
  }
  assert.equal(supportCoverage([]).total,0);
});

test('support for clients, historical policy and personal work permits do not establish employer sponsorship',()=>{
  for(const text of [
    'We offer LMIA support to our clients.', 'Work permit assistance is offered to clients.',
    'Visa sponsorship is available for customers.', 'Our employer previously offered work permit assistance.',
    'Canadian work permit holders are welcome.', 'Do you require an LMIA?', 'LMIA application pending.',
    'Legally authorized to work in Canada.', 'We offer work permit support to clients at our firm.',
    'We offer visa sponsorship for unrelated roles.', 'Applicants must be LMIA-exempt.',
    'We support Visa card transactions.', 'We offer LMIA training.', 'Work permit required.',
  ]) {
    assert.deepEqual(classifySponsorship(text),{status:'unknown'},text);
    const {discovery}=discoveryMetadata({description:text});
    assert.equal(discovery.lmia,undefined,text);
    assert.equal(discovery.permit,undefined,text);
  }
});

test('only explicit role-specific words establish permit or LMIA assistance and retain the quote',()=>{
  for (const [text,key,status] of [
    ['We will apply for a Labour Market Impact Assessment.','lmia','available'],
    ['This position is not eligible for LMIA support.','lmia','unavailable'],
    ['Employer will assist with a Canadian work permit.','permit','available'],
    ['Work permit support is available to eligible candidates.','permit','conditional'],
    ['We may apply for an LMIA for selected applicants.','lmia','conditional'],
    ['No work permit sponsorship is available for this job.','permit','unavailable'],
    ['This role does not qualify for work permit sponsorship.','permit','unavailable'],
    ['EIMT disponible.','lmia','available'],
  ]) {
    const item=job(text);
    assert.equal(item.sponsorship.status,status,text);
    assert.equal(item.sponsorship.evidence,text,text);
    assert.equal(item.discovery[key],status,text);
    assert.equal(item.discoveryEvidence[key],text,text);
  }
});

test('the support filters and sponsorship retain evidence beyond the detail excerpt on reindex',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-support-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const refreshed=new Date().toISOString();
  const permit='We will provide work permit support.', lmia='We will provide LMIA support.';
  const opening=normalizeRemotive({id:34,title:'QA Engineer',company_name:'Example',publication_date:refreshed,
    candidate_required_location:'Canada',description:permit+' '+'Test the software. '.repeat(720)+lmia,
    url:'https://remotive.com/remote-jobs/test-opening-34'},sources[0],refreshed);
  assert.equal(opening.descriptionTruncated,true);
  assert.ok(!opening.description.includes(lmia));
  assert.equal(opening.sponsorship.status,'available');
  assert.equal(opening.discoveryEvidence.lmia,lmia);
  assert.equal(opening.discoveryEvidence.permit,permit);
  const release=releaseId(refreshed,[opening]);
  const files=await writeSegments(folder,release,[opening]);
  await writeFile(join(folder,'index.json'),JSON.stringify({release,refreshed,...files,discoveryVersion:5}));
  const manifest=await reindexLegacy(folder);
  const load=async file=>JSON.parse(await readFile(join(folder,file),'utf8'))[0];
  const detail=await load(manifest.segments.canada[0]);
  assert.equal(detail.discoveryEvidence.lmia,lmia);
  assert.equal(detail.discoveryEvidence.permit,permit);
  const compact=await load(manifest.indexes.canada);
  assert.equal(compact.discoveryEvidence,undefined);
  for(const row of [opening,detail,compact])
    assert.ok(matchesJob(row,{lmia:'available',permit:'available',sponsorship:'available'}));
});

test('job-specific eligibility is conditional and explicit applicant exclusions retain their evidence',()=>{
  for (const [claim,status] of [
    ['This position is eligible for visa sponsorship.','conditional'],
    ['This role is eligible for relocation & immigration support.','conditional'],
    ['UAE visa sponsorship (if applicable)','conditional'],
    ['Applicants are eligible for a work visa.','unknown'],
    ['Certain roles may be eligible for visa sponsorship.','unknown'],
    ['This role is eligible for relocation.','unknown'],
    ['Mention any need for visa sponsorship (if applicable).','unknown'],
    ['We are not considering applicants for this position that require any type of immigration sponsorship.','unavailable'],
    ['We are not able to consider candidates who currently or in the future will require visa sponsorship.','unavailable'],
    ['Applicants must have work authorization that does not now or in the future require sponsorship of a visa.','unavailable'],
    ['We consider applicants who require visa sponsorship.','unknown'],
  ]) {
    const result=classifySponsorship(claim);
    assert.equal(result.status,status,claim);
    assert.equal(result.evidence,status==='unknown'?undefined:claim);
  }
});
