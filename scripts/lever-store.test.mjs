import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync, mkdtempSync, readFileSync, renameSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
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
  for (const item of [one,two,three]) assert.equal(a.reserve(item),true);
  assert.equal(b.paused(),true);
  assert.equal(b.claimDispatch(one),false);
  assert.equal(b.setPaused('false'),false);
  assert.equal(a.setPaused(false),true);
  assert.equal(b.paused(),false);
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
  assert.equal(store.reserve(item),true);
  assert.equal(store.reserve(interrupted),true);
  assert.equal(store.record({...item,status:'submitted',receipt:'HISTORY-1'}),true);
  store.close();
  const db=new DatabaseSync(path);
  try {db.exec('DROP TABLE dispatch_control; ALTER TABLE applications DROP COLUMN claimed');} finally {db.close();}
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
  assert.equal(store.reserve(sample),true);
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
  assert.equal(a.reserve(sample),true);
  assert.equal(a.reserve(other),true);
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
  assert.equal(b.reserve(legacy),true);
  assert.equal(b.record({...legacy,status:'submitted',receipt:'OLD-ACCEPTANCE'}),true);
  assert.equal(b.getReceipt(legacy),null);
  assert.equal(b.getReceipt({...legacy,proof:randomUUID()}),null);
});
