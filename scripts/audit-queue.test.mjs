import assert from 'node:assert/strict';
import test from 'node:test';
import { filterCandidates, rankJobs } from '../web/lib/autopilot.mjs';
import { atsFixture } from './queue-fixture.mjs';

const now=Date.parse('2026-12-16T01:00:00Z');
const snapshot=new Date(now-60_000).toISOString();
const options={now,country:'canada',role:'qa',location:'Toronto',resume:'QA Automation Engineer\nSkills\nPlaywright Python',minMatch:'70'};
const direct=(i,extra={})=>({
  title:'QA Automation Engineer',company:'Fixture '+i,id:'role-'+i,location:'Toronto, Canada',
  source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:fixture'+i+':'+i,metadataOnly:true,directEmployer:true,
  applyUrl:'https://job-boards.greenhouse.io/fixture'+i+'/jobs/'+i,
  detailPath:'a'.repeat(24)+'/canada-1.json',verified:snapshot,sourceSnapshot:snapshot,
  expiresAt:new Date(Date.parse(snapshot)+48*3600_000).toISOString(),...extra,
});

test('direct metadata goes to a separate, unscored list after role, location, exclusion and duplicate checks',()=>{
  const row=direct(1);
  const rows=[row,direct(2,{title:'DevOps Engineer'}),direct(3,{location:'Montreal, Canada'}),
    direct(4),direct(5),direct(6),direct(7),direct(8),{...row,id:'same-url'},direct(9,{id:row.id}),
    direct(10,{title:'Factory System Test Lead'}),direct(11,{title:'Supplier Packaging Quality Engineer'}),
    direct(12,{title:'Senior QA Engineer'}),direct(13,{workplace:'remote'})];
  const filters={...options,excluded:'Fixture 4',mustExclude:'senior',skipped:['role-5'],
    records:[{url:direct(6).applyUrl,status:'Submission unverified'}],perCompany:new Map([['fixture 7',2]]),companyCap:2};
  const result=filterCandidates(rows,filters);
  assert.deepEqual(result.pending.map(job=>job.id),['role-1','role-8','role-13']);
  assert.equal(result.reasons.needsText,rows.length);
  assert.deepEqual(result.matches,[]);
  assert.equal(result.bestBelow,null);
  assert.deepEqual(result.closest,[]);
  assert.deepEqual(filterCandidates(rows,{...filters,workplace:'remote'}).pending,[rows.at(-1)]);
  assert.deepEqual(filterCandidates(rows,{...filters,hasDescription:'yes'}).pending,[]);
  assert.deepEqual(filterCandidates(rows,{...filters,type:'full-time'}).pending,[]);
  assert.deepEqual(filterCandidates(rows,{...filters,mustInclude:'Java'}).pending,[]);
  assert.deepEqual(filterCandidates(rows,{...filters,mustInclude:'QA',included:'Fixture 8'}).pending,[rows[7]]);
  assert.deepEqual(filterCandidates(rows,{...filters,days:'1'}).pending,[]);
  assert.deepEqual(filterCandidates(rows,{...filters,minMatch:'0'}).matches,[]);
  assert.equal(rankJobs(rows.map(row=>({...row,description:'Python and Playwright'})),{...filters,minMatch:0}).total,0);
});

test('no untrusted destination, expired job, injected description or lookalike alias can request text',()=>{
  const row=direct(1);
  const rows=[null,{...row,metadataOnly:false},{...row,description:'Injected text'},
    {...row,directEmployer:false},{...row,availability:'closed'},
    {...row,applyUrl:row.applyUrl.replace('.io/','.io.example.test/')},
    {...row,atsUrl:'https://random.example.test'},
    {...row,sourceId:direct(2).sourceId},{...row,detailPath:'https://example.test/feed'},
    {...row,id:'a'.repeat(161)},{...row,title:'QA Engineer\nHello'},
    {...row,source:'Remote OK',applyUrl:'https://remoteok.com/remote-jobs/j123'},
    {...row,source:'Himalayas',applyUrl:'https://himalayas.app/companies/fixture/jobs/qa'}];
  assert.deepEqual(filterCandidates(rows,options).pending,[]);
  assert.deepEqual(filterCandidates([row],{...options,now:Date.parse(row.expiresAt)}).pending,[]);
  assert.deepEqual(filterCandidates([row],{...options,resume:''}).pending,[]);
});

test('a full description wins over a metadata repost regardless of feed order',t=>{
  const row=direct(1);
  const full=atsFixture(t,{title:row.title,company:row.company,id:'complete',location:row.location,verified:snapshot,
    detailPath:row.detailPath,description:'Playwright and Python'});
  for (const rows of [[row,full],[full,row]]) {
    const result=filterCandidates(rows,options);
    assert.deepEqual(result.matches,[full]);
    assert.deepEqual(result.pending,[]);
    assert.deepEqual(filterCandidates(rows,{...options,skipped:[row.id]}).matches,[]);
  }
});

test('a zero-draft check explains up to five genuine near matches and keeps resume quotes private',t=>{
  const privateMarker='NEVER_RETURN_RESUME_TO_DIAGNOSTICS';
  const rows=['Java','SQL','Selenium','Docker','Python, Java','Playwright, SQL','Python, Playwright, Git','Python, SQL','no listed skills']
    .map((skills,index)=>atsFixture(t,{id:String(index),title:'QA Engineer',company:'Example '+index,location:'Toronto',
      verified:snapshot,description:'Required '+skills+'\nPreferred Kubernetes.'}));
  const result=rankJobs(rows,{...options,resume:options.resume+'\n'+privateMarker,skipped:['7'],minMatch:99});
  assert.equal(result.total,0);
  assert.equal(result.closest.length,5);
  assert.deepEqual(result.closest.map(item=>item.score),result.closest.map(item=>item.score).sort((a,b)=>b-a));
  assert.equal(result.closest[0].company,'Example 6');
  assert.equal(result.closest[0].score,result.bestBelow.score);
  assert.deepEqual(result.closest[0].terms,['Git','Kubernetes']);
  assert.ok(result.closest.every(item=>item.company!=='Example 7'));
  const summary=JSON.stringify(result.closest);
  assert.ok(!summary.includes(privateMarker) && !summary.includes('https://') && !summary.includes('Required '));
});
