import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync, mkdtempSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createLeverPilot} from '../integrations/lever-pilot.mjs';
import {openLeverStore} from '../integrations/lever-store.mjs';

function sandbox(t) {
  const dir=mkdtempSync(join(tmpdir(),'synthetic-ledger-'));
  const path=join(dir,'applications.sqlite');
  const identityKey=randomBytes(32);
  const options={path,identityKey};
  const connections=new Set();
  t.after(()=>{
    for (const connection of connections) connection.close();
    rmSync(dir,{recursive:true,force:true});
  });
  function open(create=false){
    const store=openLeverStore({...options,create});
    connections.add(store);
    return {...store,close(){store.close();connections.delete(store);}};
  }
  return {dir,path,options,open};
}

const candidate=()=>({
  attempt:randomUUID(),proof:randomUUID(),postingId:randomUUID(),job:'sample-qa',
  email:'Candidate@example.test',approval:'TEST-V2',
});

test('A pause invalidates outstanding dispatches across connections and restarts, even after reopening',t=>{
  const {open}=sandbox(t);
  const host=open(true),operator=open(),item=candidate();
  assert.equal(operator.setPaused(false),true);
  assert.equal(host.reserve(item),true);
  assert.equal(operator.setPaused(true),true);
  assert.equal(operator.setPaused(false),true);
  host.close();
  const restarted=open();
  assert.equal(restarted.claimDispatch(item),false);
  assert.equal(restarted.reserve({...item,attempt:randomUUID()}),false);
  assert.equal(restarted.getReceipt(item),null);
  assert.equal(restarted.health().pending,1);
  const fresh=candidate();
  assert.equal(restarted.reserve(fresh),true);
  assert.equal(operator.claimDispatch(fresh),true);
});

test('An expired or future-dated pending reservation remains protected but cannot be dispatched',t=>{
  const {open,path}=sandbox(t),host=open(true),item=candidate();
  assert.equal(host.setPaused(false),true);
  assert.equal(host.reserve(item),true);
  const db=new DatabaseSync(path);
  try {
    for (const offset of [-11,60]) {
      db.prepare('UPDATE applications SET created=unixepoch()+?').run(offset);
      assert.equal(host.claimDispatch(item),false);
      assert.equal(host.reserve({...item,attempt:randomUUID()}),false);
      assert.equal(host.health().pending,1);
    }
  } finally { db.close(); }
});

test('A v0.6.39 control row upgrades paused without losing recent claims, evidence or the shared throttle',t=>{
  const {open,path}=sandbox(t),store=open(true);
  const old=candidate(),interrupted=candidate(),fresh=candidate();
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(store.setPaused(false),true);
  assert.equal(store.reserve(old),true);
  assert.equal(store.claimDispatch(old),true);
  assert.equal(store.record({...old,status:'submitted',receipt:'PRIOR-1'}),true);
  assert.equal(store.reserve(interrupted),true);
  store.close();
  const db=new DatabaseSync(path);
  try { db.exec('ALTER TABLE dispatch_control DROP COLUMN epoch'); }
  finally { db.close(); }
  const migrated=open();
  assert.equal(migrated.paused(),true);
  assert.equal(migrated.getReceipt(old),'PRIOR-1');
  assert.equal(migrated.setPaused(false),true);
  assert.equal(migrated.reserve(fresh),true);
  assert.equal(migrated.claimDispatch(fresh),false);
  now+=1000;
  assert.equal(migrated.claimDispatch(interrupted),false);
  assert.equal(migrated.reserve({...interrupted,attempt:randomUUID()}),false);
  assert.equal(migrated.claimDispatch(fresh),true);
});

test('Shared throttling invalidates admissions and pending slots but preserves an in-flight result',t=>{
  const {open}=sandbox(t),a=open(true),b=open();
  const sent=candidate(),blocked=candidate(),pending=candidate(),checking=candidate();
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(a.setPaused(false),true);
  const signal=new AbortController().signal;
  assert.equal(a.paused(signal),false);
  for (const item of [sent,blocked,pending]) assert.equal(a.reserve(item),true);
  assert.equal(a.claimDispatch(sent),true);
  now+=1000;
  assert.equal(b.claimDispatch(blocked),true);
  assert.equal(b.record({...blocked,status:'rate-limited'}),true);
  assert.equal(a.paused(),true);
  assert.equal(a.record({...sent,status:'submitted',receipt:'SENT-1'}),true);
  assert.equal(b.getReceipt(sent),'SENT-1');
  assert.equal(b.setPaused(false),true);
  now+=1000;
  assert.equal(a.reserve({...checking,signal}),false);
  assert.equal(a.claimDispatch(pending),false);
  assert.equal(a.reserve({...checking,signal:new AbortController().signal}),true);
  assert.equal(a.claimDispatch(checking),true);
});

test('Lever ledger pauses by default, shares one dispatch slot per second and pauses on rate limits across processes',t=>{
  const {open,path}=sandbox(t);
  const a=open(true),b=open(),one=candidate(),two=candidate(),three=candidate();
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(b.paused(),true);
  assert.equal(b.claimDispatch(one),false);
  assert.equal(b.setPaused('false'),false);
  assert.equal(a.setPaused(false),true);
  assert.equal(b.paused(),false);
  for (const item of [one,two,three]) assert.equal(a.reserve(item),true);
  for (const altered of [{postingId:randomUUID()},{job:'other'},{attempt:randomUUID()},{signal:AbortSignal.abort()}]) {
    assert.equal(b.claimDispatch({...one,...altered}),false);
  }
  assert.equal(a.claimDispatch(one),true);
  now+=999;
  assert.equal(b.claimDispatch(two),false);
  now++;
  assert.equal(b.claimDispatch(one),false);
  assert.equal(b.claimDispatch(two),true);
  assert.equal(a.record({...one,status:'submitted',receipt:'SAMPLE-111'}),true);
  assert.equal(b.record({...two,status:'rate-limited'}),true);
  assert.equal(a.paused(),true);
  now+=10000;
  assert.equal(a.claimDispatch(three),false);
  a.close();b.close();
  const db=new DatabaseSync(path);
  try {db.exec("UPDATE applications SET created=unixepoch()-120 WHERE status='pending'");}
  finally {db.close();}
  const next=open();
  assert.deepEqual(next.health(),{paused:true,pending:1,stalePending:1,submitted:1,unverified:0,rateLimited:1});
  assert.equal(next.getReceipt(one),'SAMPLE-111');
  assert.equal(next.record({...three,status:'unverified'}),true);
  assert.equal(next.setPaused(false),true);
  for (const item of [one,two,three]) assert.equal(next.claimDispatch(item),false);
  assert.deepEqual(next.health(),{paused:false,pending:0,stalePending:0,submitted:1,unverified:1,rateLimited:1});
});

test('A replaced ledger or a missing control row stops delivery, keeping the original evidence intact',t=>{
  const {open,path}=sandbox(t),a=open(true),item=candidate();
  assert.equal(a.setPaused(false),true);
  assert.equal(a.reserve(item),true);
  renameSync(path,path+'.previous');
  const b=open(true);
  for(const fn of [()=>a.reserve(candidate()),()=>a.claimDispatch(item),()=>a.record({...item,status:'submitted',receipt:'APP-1'}),
    ()=>a.health(),()=>a.getReceipt(item),()=>a.paused(),()=>a.setPaused(false)]) assert.throws(fn);
  a.close();b.close();
  const db=new DatabaseSync(path);
  try {db.exec('DELETE FROM dispatch_control');} finally {db.close();}
  assert.throws(()=>open());
  renameSync(path+'.previous',path);
  assert.equal(open().reserve(item),false);
});

test('A pre-controls ledger retains historical evidence and starts paused when upgraded',t=>{
  const {open,path}=sandbox(t),store=open(true),item=candidate(),interrupted=candidate();
  assert.equal(store.setPaused(false),true);
  assert.equal(store.reserve(item),true);
  assert.equal(store.claimDispatch(item),true);
  assert.equal(store.reserve(interrupted),true);
  assert.equal(store.record({...item,status:'submitted',receipt:'HISTORY-1'}),true);
  store.close();
  const db=new DatabaseSync(path);
  try {db.exec('DROP TABLE dispatch_control; ALTER TABLE applications DROP COLUMN dispatch_claim; ALTER TABLE applications DROP COLUMN claimed');} finally {db.close();}
  const migrated=open();
  assert.equal(migrated.paused(),true);
  assert.equal(migrated.reserve(item),false);
  assert.equal(migrated.getReceipt(item),'HISTORY-1');
  assert.equal(migrated.setPaused(false),true);
  assert.equal(migrated.claimDispatch(interrupted),false);
});

test('Lever ledger refuses implicit creation, insecure permissions, replacement or identity-key changes',t=>{
  const {open,options,dir,path}=sandbox(t);
  assert.throws(()=>open());
  assert.throws(()=>openLeverStore({...options,identityKey:randomBytes(16),create:true}));
  assert.throws(()=>openLeverStore({...options,identityKey:new Uint8Array(32),create:true}));
  assert.throws(()=>openLeverStore({...options,path:'filename.sqlite',create:true}));
  chmodSync(dir,0o750);
  assert.throws(()=>open(true));
  chmodSync(dir,0o700);
  open(true).close();
  assert.throws(()=>open(true));
  assert.throws(()=>openLeverStore({...options,identityKey:randomBytes(32)}));
  chmodSync(path,0o644);
  assert.throws(()=>open());
  chmodSync(path,0o600);
  open().close();
});

test('Expiring the read-only check leaves duplicate protection intact',t=>{
  const {open,path}=sandbox(t),store=open(true),sample=candidate();
  assert.equal(store.setPaused(false),true);
  assert.equal(store.reserve(sample),true);
  assert.equal(store.claimDispatch(sample),true);
  assert.equal(store.record({...sample,status:'submitted',receipt:'CONFIRMED-1'}),true);
  assert.equal(store.getReceipt(sample),'CONFIRMED-1');
  const db=new DatabaseSync(path);
  try {
    db.exec('UPDATE applications SET created=unixepoch()-86400');
  } finally { db.close(); }
  assert.equal(store.getReceipt(sample),null);
  assert.equal(store.reserve({...sample,attempt:randomUUID()}),false);
});

test('Two connections and restart keep one candidate per canonical posting and one attempt across postings',t=>{
  const {open,path}=sandbox(t);
  const a=open(true),b=open(),sample=candidate();
  assert.equal(a.setPaused(false),true);
  assert.equal(a.reserve(sample),true);
  assert.equal(b.reserve({...sample,attempt:randomUUID(),job:'job-alias',email:sample.email.toLowerCase()}),false);
  assert.equal(b.reserve({...sample,postingId:randomUUID(),email:'different@example.test'}),false);
  assert.equal(b.reserve({...sample,postingId:randomUUID(),attempt:randomUUID(),proof:randomUUID()}),true);
  assert.equal(b.getReceipt(sample),null);
  a.close();b.close();
  const afterCrash=open();
  assert.equal(afterCrash.reserve(sample),false);
  assert.equal(afterCrash.reserve({...sample,attempt:randomUUID()}),false);
  assert.equal(afterCrash.getReceipt(sample),null);
  assert.equal(afterCrash.record({...sample,status:'unverified'}),true);
  assert.equal(afterCrash.record({...sample,status:'submitted',receipt:'LATE-1'}),false);
  assert.equal(afterCrash.getReceipt(sample),null);
  afterCrash.close();
  const bytes=readFileSync(path);
  for (const value of [sample.email,sample.email.toLowerCase(),sample.proof,sample.attempt]) {
    assert.equal(bytes.includes(value),false);
  }
});

test('Only matching submitted rows have receipts. Reuse, mismatches and terminal overwrites fail closed',t=>{
  const {open}=sandbox(t),a=open(true),sample=candidate(),other=candidate(),receipt='LEVER-100';
  const wrong=[{attempt:randomUUID()},{postingId:randomUUID()},{job:'other'}];
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(a.setPaused(false),true);
  assert.equal(a.reserve(sample),true);
  assert.equal(a.reserve(other),true);
  assert.equal(a.claimDispatch(sample),true);
  now+=1000;
  assert.equal(a.claimDispatch(other),true);
  for (const change of [...wrong,{receipt:'pending'},{receipt:sample.attempt},{status:'unverified'},{status:'failed'}]) {
    assert.equal(a.record({...sample,status:'submitted',receipt,...change}),false);
  }
  assert.equal(a.record({...sample,status:'submitted',receipt}),true);
  assert.equal(a.record({...sample,status:'unverified'}),false);
  assert.throws(()=>a.record({...other,status:'submitted',receipt:receipt.toLowerCase()}));
  assert.equal(a.getReceipt(other),null);
  assert.equal(a.record({...other,status:'rate-limited'}),true);
  a.close();
  const b=open();
  assert.equal(b.getReceipt(other),null);
  assert.equal(b.reserve({...other,attempt:randomUUID()}),false);
  for(const change of [...wrong,{proof:undefined},{proof:sample.attempt},{proof:randomUUID()},
    {approval:'OTHER'},{signal:AbortSignal.abort()}]) {
    assert.equal(b.getReceipt({...sample,...change}),null);
  }
  assert.equal(b.getReceipt(sample),receipt);
  const legacy={...candidate(),proof:undefined};
  assert.equal(b.setPaused(false),true);
  assert.equal(b.reserve(legacy),true);
  now+=1000;
  assert.equal(b.claimDispatch(legacy),true);
  assert.equal(b.record({...legacy,status:'submitted',receipt:'OLD-ACCEPTANCE'}),true);
  assert.equal(b.getReceipt(legacy),null);
  assert.equal(b.getReceipt({...legacy,proof:randomUUID()}),null);
});

test('The operator pause blocks new reservations even if a custom host omits the signal',t=>{
  const {open}=sandbox(t),host=open(true),operator=open(),item=candidate();
  assert.equal(host.reserve(item),false);
  assert.equal(operator.setPaused(false),true);
  assert.equal(host.reserve(item),true);
  assert.equal(operator.setPaused(true),true);
  assert.equal(host.reserve(candidate()),false);
  assert.equal(host.health().pending,1);
});

test('Only an actual slot claim can support a receipt, even after a stop and restart',t=>{
  const {open}=sandbox(t),host=open(true),operator=open(),unused=candidate(),active=candidate();
  assert.equal(operator.setPaused(false),true);
  assert.equal(host.reserve(unused),true);
  assert.equal(host.reserve(active),true);
  assert.equal(host.claimDispatch(active),true);
  const outcome={...unused,status:'submitted',receipt:'SAMPLE-NO-CLAIM'};
  assert.equal(host.record(outcome),false);
  assert.equal(operator.setPaused(true),true);
  host.close();
  const restarted=open();
  assert.equal(restarted.record(outcome),false);
  assert.equal(restarted.getReceipt(unused),null);
  assert.equal(restarted.record({...active,status:'submitted',receipt:'SAMPLE-DISPATCHED'}),true);
  assert.equal(restarted.getReceipt(active),'SAMPLE-DISPATCHED');
  assert.equal(restarted.record({...unused,status:'unverified'}),true);
  assert.equal(operator.setPaused(false),true);
  assert.equal(restarted.reserve({...unused,attempt:randomUUID()}),false);
  assert.equal(operator.health().submitted,1);
});

test('A v0.6.42 ledger upgrade retains receipts, consumes ambiguous slots and preserves the rate window',t=>{
  const {open,path}=sandbox(t),store=open(true);
  const completed=candidate(),unused=candidate(),interrupted=candidate(),next=candidate();
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(store.setPaused(false),true);
  for(const item of [completed,unused,interrupted]) assert.equal(store.reserve(item),true);
  assert.equal(store.claimDispatch(completed),true);
  assert.equal(store.record({...completed,status:'submitted',receipt:'TEST-HISTORY'}),true);
  now+=1000;
  assert.equal(store.claimDispatch(interrupted),true);
  store.close();
  const db=new DatabaseSync(path);
  try {db.exec('ALTER TABLE applications DROP COLUMN dispatch_claim');}
  finally {db.close();}
  const migrated=open();
  assert.deepEqual(migrated.health(),{paused:true,pending:2,stalePending:0,submitted:1,unverified:0,rateLimited:0});
  assert.equal(migrated.getReceipt(completed),'TEST-HISTORY');
  assert.equal(migrated.reserve(next),false);
  assert.equal(migrated.setPaused(false),true);
  assert.equal(migrated.reserve(next),true);
  assert.equal(migrated.claimDispatch(next),false);
  now+=1000;
  for(const item of [unused,interrupted]) {
    assert.equal(migrated.claimDispatch(item),false);
    assert.equal(migrated.reserve({...item,attempt:randomUUID()}),false);
    assert.equal(migrated.record({...item,status:'submitted',receipt:'TEST-UNPROVEN'}),false);
    assert.equal(migrated.getReceipt(item),null);
    assert.equal(migrated.record({...item,status:'unverified'}),true);
  }
  assert.equal(migrated.claimDispatch(next),true);
  assert.equal(migrated.record({...next,status:'submitted',receipt:'TEST-AFTER'}),true);
  migrated.close();
  const restarted=open();
  assert.equal(restarted.paused(),false);
  assert.equal(restarted.getReceipt(completed),'TEST-HISTORY');
  assert.equal(restarted.getReceipt(next),'TEST-AFTER');
});

test('The 24-hour proof must remain valid through the pilot’s final asynchronous consent check',async t=>{
  const {open,path}=sandbox(t),store=open(true),item=candidate();
  const {job,postingId,proof,attempt,approval}=item;
  assert.ok(store.setPaused(false));
  assert.ok(store.reserve(item));
  assert.ok(store.claimDispatch(item));
  assert.ok(store.record({...item,status:'submitted',receipt:'TEST-RECOVERY'}));
  assert.ok(store.setPaused(true));
  const db=new DatabaseSync(path);
  let expiredAt;
  try {expiredAt=(db.prepare('SELECT created FROM applications').get().created+86400)*1000;}
  finally {db.close();}
  let now=expiredAt-1000,delay=0,unrelated=0;
  t.mock.method(Date,'now',()=>now);
  const unexpected=()=>{unrelated++;return false;};
  const website='http://127.0.0.1:4173',origin='https://hiring.example.test';
  const handler=createLeverPilot({
    grant:{company:'Example',origin,approval,expires:'2099-01-01T00:00:00.000Z'},
    store,website,job,title:'Testing Intern',postingId,site:'sample',region:'eu',fixture:true,
    allow:()=>true,authorizeReceipt:async({phase})=>{
      if(phase==='release') now+=delay;
      return true;
    },
    lookup:unexpected,getKey:unexpected,scan:unexpected,checkCandidate:unexpected,
    authorizeDispatch:unexpected,transport:unexpected,
  });
  const check=()=>handler(new Request(origin+'/jobs/'+job+'/careerkit/single/receipt',{
    method:'POST',headers:{Origin:website,'Content-Type':'application/json'},
    body:JSON.stringify({version:2,job,attempt,proof,approval}),
  }));
  assert.equal((await (await check()).json()).receipt,'TEST-RECOVERY');
  delay=1000;
  const late=await check();
  assert.equal(late.status,403);
  assert.deepEqual(await late.json(),{error:'Unable to verify this application.'});
  assert.equal(unrelated,0);
  assert.equal(store.health().submitted,1);
});
