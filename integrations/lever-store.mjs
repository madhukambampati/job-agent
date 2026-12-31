// Optional employer-side storage for createLeverIntake. One private, durable
// local volume and identity key per employer, shared by all of its intake jobs.
// Never import this module into the website, extension, cloud Worker or feed.
import { createHmac, createSecretKey } from 'node:crypto';
import { closeSync, lstatSync, openSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { contactProfile, validReceiptId, validReference } from '../extension/employer-target.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const v4=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validId=(job,postingId,attempt)=>typeof job==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(job)
  && typeof postingId==='string' && uuid.test(postingId) && typeof attempt==='string' && v4.test(attempt);
const validProof=(attempt,proof)=>typeof proof==='string' && v4.test(proof) && proof!==attempt;
const invalid=()=>{throw new Error('Check the private Lever ledger and its identity key.');};

export function openLeverStore({path,identityKey,create=false}) {
  if (typeof path!=='string' || !isAbsolute(path) || !(identityKey instanceof Uint8Array) ||
      identityKey.byteLength!==32 || !identityKey.some(byte=>byte!==identityKey[0]) || typeof create!=='boolean') invalid();
  const key=createSecretKey(identityKey);
  const digest=(...parts)=>createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
  let db;
  try {
    const parent=lstatSync(dirname(path));
    if (!parent.isDirectory() || (parent.mode&0o077)!==0 || parent.uid!==process.getuid()) invalid();
    // Never replace a missing ledger on restart. Creation is exclusive and
    // explicit, including for the first process of a multi-process deployment.
    if (create) closeSync(openSync(path,'wx',0o600));
    const file=lstatSync(path);
    // A replaced or newly exposed database must stop even an existing process.
    // Do not attempt to recreate the file or reopen a different ledger.
    function privateVolume() {
      const directory=lstatSync(dirname(path)),current=lstatSync(path);
      if (!current.isFile() || current.nlink!==1 || !directory.isDirectory() ||
          directory.dev!==parent.dev || directory.ino!==parent.ino ||
          current.dev!==file.dev || current.ino!==file.ino ||
          [directory,current].some(f=>f.uid!==process.getuid() || (f.mode&0o077)!==0)) invalid();
    }
    privateVolume();
    db=new DatabaseSync(path,{allowExtension:false});
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=800; PRAGMA synchronous=FULL;');
    if (db.prepare('PRAGMA journal_mode=DELETE').get().journal_mode!=='delete') invalid();
    if (create) {
      db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE ledger (identity TEXT PRIMARY KEY) STRICT;
        CREATE TABLE applications (
          attempt TEXT PRIMARY KEY, posting TEXT NOT NULL, job TEXT NOT NULL,
          candidate TEXT NOT NULL UNIQUE, proof TEXT,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','submitted','unverified','rate-limited')),
          receipt TEXT COLLATE NOCASE UNIQUE,
          created INTEGER NOT NULL DEFAULT (unixepoch()),
          CHECK((status='submitted')=(receipt IS NOT NULL))
        ) STRICT;`);
      db.prepare('INSERT INTO ledger VALUES (?)').run(digest('ledger-v1'));
      db.exec('COMMIT');
    }
    // Changing a key could otherwise turn every returning candidate into a new one.
    if (db.prepare('SELECT identity FROM ledger').get()?.identity!==digest('ledger-v1') ||
        db.prepare('PRAGMA integrity_check(1)').get().integrity_check!=='ok') invalid();
    // Existing ledgers start paused. Never allow a historical reservation to
    // become a new dispatch slot. Require a consistent control row
    // on every restart so losing it cannot reset a prior dispatch decision.
    db.exec('BEGIN IMMEDIATE');
    if (!db.prepare('PRAGMA table_info(applications)').all().some(column=>column.name==='claimed')) {
      db.exec(`ALTER TABLE applications ADD COLUMN claimed INTEGER CHECK(claimed=1);
        UPDATE applications SET claimed=1;
        CREATE TABLE dispatch_control (
          id INTEGER PRIMARY KEY CHECK(id=1), paused INTEGER NOT NULL CHECK(paused IN (0,1)),
          last_ms INTEGER NOT NULL CHECK(last_ms>=0), epoch INTEGER NOT NULL CHECK(epoch>=0)
        ) STRICT;
        INSERT INTO dispatch_control VALUES (1,1,0,0);`);
    } else if (!db.prepare('PRAGMA table_info(dispatch_control)').all().some(column=>column.name==='epoch')) {
      // Upgrade an earlier control row without dropping its throttle, pending
      // reservations, proofs or outcomes. Require a deliberate reopening.
      db.exec(`ALTER TABLE dispatch_control ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0 CHECK(epoch>=0);
        UPDATE dispatch_control SET paused=1;
        UPDATE applications SET claimed=1 WHERE status='pending' AND claimed IS NULL;`);
    }
    // Earlier versions used "claimed" both for dispatches and for slots
    // invalidated by a stop. Do not infer which occurred. Keep all existing
    // outcomes, disable historic slots and require operator review on upgrade.
    if (!db.prepare('PRAGMA table_info(applications)').all().some(column=>column.name==='dispatch_claim')) {
      db.exec(`ALTER TABLE applications ADD COLUMN dispatch_claim INTEGER CHECK(dispatch_claim=1);
        UPDATE applications SET claimed=1 WHERE status='pending' AND claimed IS NULL;
        UPDATE dispatch_control SET paused=1, epoch=epoch+1;`);
    }
    const control=db.prepare('SELECT paused,last_ms,epoch FROM dispatch_control WHERE id=1');
    if (!control.get()) invalid();
    db.exec('COMMIT');
    const setPause=db.prepare('UPDATE dispatch_control SET paused=?, epoch=epoch+? WHERE id=1');
    const invalidate=db.prepare("UPDATE applications SET claimed=1 WHERE status='pending' AND claimed IS NULL");
    function setStop(value) {
      if (setPause.run(value,value).changes!==1) return false;
      // A stop consumes unused slots, never releases them. A POST that already
      // started may still record its evidence after the stop.
      if (value) invalidate.run();
      return true;
    }
    // The adapter uses one distinct signal per intake. Remember which operator
    // window admitted it, including across async scans and candidate checks.
    const windows=new WeakMap();
    function stopped(state,signal) {
      if (state?.paused!==0 || signal?.aborted) return true;
      if (!signal) return false;
      if (!windows.has(signal)) windows.set(signal,state.epoch);
      return windows.get(signal)!==state.epoch;
    }
    const claim=db.prepare(`UPDATE applications SET claimed=1, dispatch_claim=1
      WHERE attempt=? AND posting=? AND job=? AND status='pending' AND claimed IS NULL
        AND created<=unixepoch() AND created>unixepoch()-10`);
    const advance=db.prepare('UPDATE dispatch_control SET last_ms=? WHERE id=1');
    const counts=db.prepare(`SELECT
        count(*) FILTER (WHERE status='pending') AS pending,
        count(*) FILTER (WHERE status='pending' AND created < unixepoch()-60) AS stalePending,
        count(*) FILTER (WHERE status='submitted') AS submitted,
        count(*) FILTER (WHERE status='unverified') AS unverified,
        count(*) FILTER (WHERE status='rate-limited') AS rateLimited
      FROM applications`);
    function exclusive(write) {
      privateVolume();
      db.exec('BEGIN IMMEDIATE');
      try {
        const changed=write();
        db.exec(changed?'COMMIT':'ROLLBACK');
        return changed;
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
    }
    const insert=db.prepare(`INSERT INTO applications(attempt,posting,job,candidate,proof)
      VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`);
    // Uncertainty may also result from a stop before the provider call.
    // A receipt, however, requires a slot that really was claimed.
    const update=db.prepare(`UPDATE applications SET status=:status, receipt=:receipt
      WHERE attempt=:attempt AND posting=:postingId AND job=:job AND status='pending'
        AND (:status!='submitted' OR (claimed=1 AND dispatch_claim=1))`);
    const lookup=db.prepare(`SELECT receipt, created*1000 AS start, (created+86400)*1000 AS end FROM applications
      WHERE attempt=? AND posting=? AND job=? AND proof=? AND status='submitted'
        AND created<=unixepoch() AND created>unixepoch()-86400`);
    return {
      // Operator-only controls and aggregate counts. Never expose these on a
      // public HTTP route. Pausing cannot recall an already approved dispatch.
      health() {
        privateVolume();
        return {paused:control.get()?.paused!==0,...counts.get()};
      },
      paused(signal) {
        privateVolume();
        return stopped(control.get(),signal);
      },
      setPaused(value) {
        return typeof value==='boolean' && exclusive(()=>setStop(Number(value)));
      },
      // Use after the employer's beforeDispatch gate and final authorization. Serialize
      // all postings on this volume with no queue, sleeps or automatic retry.
      claimDispatch({job,postingId,attempt,signal}) {
        if (signal?.aborted || !validId(job,postingId,attempt)) return false;
        return exclusive(()=>{
          const state=control.get(),now=Date.now();
          if (stopped(state,signal) || now-state.last_ms<1000) return false;
          return claim.run(digest('attempt',attempt),postingId,job).changes===1 &&
            advance.run(now).changes===1;
        });
      },
      reserve({job,postingId,email,attempt,approval,proof,signal}) {
        privateVolume();
        if (signal?.aborted || !validId(job,postingId,attempt) || !validReference(approval) ||
            (proof!==undefined && !validProof(attempt,proof))) return false;
        const normalized=contactProfile({name:'Applicant',email}).email.normalize('NFC').toLowerCase();
        return exclusive(()=>!stopped(control.get(),signal) &&
          insert.run(digest('attempt',attempt),postingId,job,digest('candidate',postingId,normalized),
            proof===undefined?null:digest('proof',job,postingId,approval,attempt,proof)).changes===1);
      },
      record({job,postingId,attempt,status,receipt}) {
        if (!validId(job,postingId,attempt) || !['submitted','unverified','rate-limited'].includes(status) ||
            (status==='submitted'?!validReceiptId(receipt,[attempt,postingId,job]):receipt!==undefined)) return false;
        // An interrupted or failed commit must leave a reservation. A receipt
        // cannot be attached to two attempts, nor can a terminal result change.
        const outcome={status,receipt:receipt??null,attempt:digest('attempt',attempt),postingId,job};
        return exclusive(()=>update.run(outcome).changes===1 && (status!=='rate-limited' || setStop(1)));
      },
      getReceipt({job,postingId,approval,attempt,proof,signal,withWindow=false}) {
        privateVolume();
        if (signal?.aborted || !validId(job,postingId,attempt) || !validReference(approval) ||
            !validProof(attempt,proof)) return null;
        const row=lookup.get(digest('attempt',attempt),postingId,job,
          digest('proof',job,postingId,approval,attempt,proof));
        if (!row) return null;
        // The pilot checks this same window after its asynchronous authorization.
        // Plain direct reads retain their receipt-or-null contract.
        return withWindow===true ? {...row} : row.receipt;
      },
      close(){db.close();},
    };
  } catch {
    db?.close();
    invalid();
  }
}
