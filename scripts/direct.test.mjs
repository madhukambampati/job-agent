import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesJob } from '../web/lib/jobs.mjs';
import { filterCandidates, rankJobs } from '../web/lib/autopilot.mjs';
import { deduplicate, writeSegments } from './refresh.mjs';

const now=Date.parse('2026-12-12T15:00:00Z');
const direct = {
  source:'CleanFeeds', id:'direct', title:'Software Engineer in Test', company:'Veeva', location:'Toronto, Canada',
  directEmployer:true, metadataOnly:true, sourceId:'lever:veeva:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  applyUrl:'https://jobs.lever.co/veeva/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', description:'',
  verified:new Date(now-1000).toISOString(), availability:'active', detailPath:'a'.repeat(24)+'/canada-1.json',
};
test('destination respects role, schedule, posting date, employer identity and source separation',()=>{
  const query={query:'SDET',destination:'direct'};
  assert.ok(matchesJob(direct,query,now));
  assert.ok(matchesJob(direct,{...query,destination:'Lever'},now));
  for(const extra of [{destination:'Workday'},{destination:'board'},{type:'full-time'},{days:'7'},{workplace:'remote'}]){
    assert.equal(matchesJob(direct,{...query,...extra},now),false);
  }
  const viaBoard={...direct,applyUrl:'https://himalayas.app/companies/sample/jobs/engineer'};
  assert.equal(matchesJob(viaBoard,query,now),false);
  assert.ok(matchesJob(viaBoard,{destination:'board'},now));
  assert.equal(matchesJob({...direct,applyUrl:'https://jobs.lever.co.invalid/veeva/123'},query,now),false);
});
test('unavailable job text cannot create an estimated match in the queue',()=>{
  const opts={now,resume:'QA automation. Python and SQL.'};
  assert.equal(filterCandidates([direct],opts).reasons.unsupported,1);
  assert.equal(rankJobs([{...direct,description:'Injected job text'}],opts).reasons.unsupported,1);
});
test('canonical Greenhouse aliases collapse to the freshest direct row without merging requisitions or regions',()=>{
  const link='https://boards.greenhouse.io/example/jobs/123';
  const first={...direct,applyUrl:link+'?gh_jid=123'};
  const copy={...first,company:'Example Inc.',id:'copy',source:'StoreSignal fresh jobs sample',
    verified:new Date(now).toISOString(),applyUrl:link.replace('boards','job-boards')};
  const second={...copy,id:'other',applyUrl:link.replace('123','124')};
  const eu={...copy,id:'eu',applyUrl:link.replace('boards','boards.eu')};
  assert.deepEqual(deduplicate([first,copy,second,eu],now),[copy,second,eu]);
});
test('oversized refresh stops before writing an unrestorable release',async()=>{
  await assert.rejects(writeSegments(null,null,Array(6001)),/page budget/);
});
