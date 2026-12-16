import assert from 'node:assert/strict';
import test from 'node:test';
import {runnerImport} from 'vite';

// Use the application's TS resolver without a browser, HTTP server or network.
const {module:{reviewedDescription,emptySession,currentAts}}=await runnerImport('./web/lib/auto-session.ts',{configFile:false});
const now=Date.parse('2026-12-16T05:00:00Z');
const verified=new Date(now-60_000).toISOString();
const job={
  id:'sample-01',title:'Quality Analyst',company:'Sample',availability:'active',
  source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:sample:123',
  applyUrl:'https://job-boards.greenhouse.io/sample/jobs/123',directEmployer:true,
  metadataOnly:true,description:'',verified,sourceSnapshot:verified,
  expiresAt:new Date(Date.parse(verified)+48*3600_000).toISOString(),
};
const pick={id:job.id,title:job.title,company:job.company,country:'canada',capture:crypto.randomUUID()};
const description='Required experience with SQL testing and test automation.';
const until=now+60_000;

function fixture(t) {
  const saved={...pick,description,until,source:job.source,sourceId:job.sourceId,target:currentAts(job,now)};
  const data=new Map([
    ['careerkit:autopilot',JSON.stringify({...emptySession(),picks:[pick]})],
    ['careerkit:picked-description:'+pick.capture,JSON.stringify(saved)],
  ]);
  for (const key of ['localStorage','sessionStorage']) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value:{
      getItem:name=>data.get(name)??null,
      setItem:()=>assert.fail('A lookup cannot create or refresh a capture'),
      removeItem:()=>assert.fail('A lookup cannot change the queue'),
    }});
    t.after(()=>{if (old) Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  return {data,saved,key:'careerkit:picked-description:'+pick.capture};
}

test('reviewed text is available while the queue is off, only in the originating tab and before its deadline',t=>{
  const {data,key}=fixture(t);
  assert.deepEqual(reviewedDescription(job,now),{text:description,until});
  assert.equal(reviewedDescription(job,until),null);
  data.delete(key);
  assert.equal(reviewedDescription(job,now),null);
});

test('reviewed text requires the exact current employer posting and a retained queue pick',t=>{
  const {data}=fixture(t);
  for (const edit of [
    {id:'other'}, {title:'Other'}, {company:'Other'}, {source:'Himalayas'}, {sourceId:'greenhouse:sample:789'},
    {applyUrl:job.applyUrl.replace('123','789'),sourceId:'greenhouse:sample:789'},
    {metadataOnly:false}, {directEmployer:false}, {availability:'closed'}, {availability:'expired'},
    {expiresAt:new Date(now).toISOString()}, {description:'Another description'},
  ]) assert.equal(reviewedDescription({...job,...edit},now),null);
  data.delete('careerkit:autopilot');
  assert.equal(reviewedDescription(job,now),null);
});

test('invalid, stale, mismatched or oversized tab captures are ignored',t=>{
  const {data,saved,key}=fixture(t);
  for (const edit of [
    {source:'Other'}, {id:'other'}, {title:'Other'}, {company:'Other'}, {target:job.applyUrl+'-other'},
    {sourceId:'other'}, {description:' '}, {description:'a'.repeat(100001)}, {description:'bad\u0000text'},
    {until:String(until)}, {until:now-1}, {until:now+86_400_001},
  ]) {
    data.set(key,JSON.stringify({...saved,...edit}));
    assert.equal(reviewedDescription(job,now),null);
  }
  data.set(key,'{');
  assert.equal(reviewedDescription(job,now),null);
});
