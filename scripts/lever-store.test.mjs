import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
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
