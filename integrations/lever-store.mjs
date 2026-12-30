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
    if (!parent.isDirectory() || (parent.mode&0o077)!==0) invalid();
    // Never replace a missing ledger on restart. Creation is exclusive and
    // explicit, including for the first process of a multi-process deployment.
    if (create) closeSync(openSync(path,'wx',0o600));
    const file=lstatSync(path);
    if (!file.isFile() || file.nlink!==1 || (file.mode&0o077)!==0) invalid();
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
    if (db.prepare('SELECT identity FROM ledger').get()?.identity!==digest('ledger-v1')) invalid();
    const insert=db.prepare(`INSERT INTO applications(attempt,posting,job,candidate,proof)
      VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`);
    const update=db.prepare(`UPDATE applications SET status=?, receipt=?
      WHERE attempt=? AND posting=? AND job=? AND status='pending'`);
    const lookup=db.prepare(`SELECT receipt FROM applications
      WHERE attempt=? AND posting=? AND job=? AND proof=? AND status='submitted'
        AND created<=unixepoch() AND created>unixepoch()-86400`);
    return {
      reserve({job,postingId,email,attempt,approval,proof,signal}) {
        if (signal?.aborted || !validId(job,postingId,attempt) || !validReference(approval) ||
            (proof!==undefined && !validProof(attempt,proof))) return false;
        const normalized=contactProfile({name:'Applicant',email}).email.normalize('NFC').toLowerCase();
        return insert.run(digest('attempt',attempt),postingId,job,digest('candidate',postingId,normalized),
          proof===undefined?null:digest('proof',job,postingId,approval,attempt,proof)).changes===1;
      },
      record({job,postingId,attempt,status,receipt}) {
        if (!validId(job,postingId,attempt) || !['submitted','unverified','rate-limited'].includes(status) ||
            (status==='submitted'?!validReceiptId(receipt,[attempt,postingId,job]):receipt!==undefined)) return false;
        // An interrupted or failed commit must leave a reservation. A receipt
        // cannot be attached to two attempts, nor can a terminal result change.
        return update.run(status,receipt??null,digest('attempt',attempt),postingId,job).changes===1;
      },
      getReceipt({job,postingId,approval,attempt,proof,signal}) {
        if (signal?.aborted || !validId(job,postingId,attempt) || !validReference(approval) ||
            !validProof(attempt,proof)) return null;
        return lookup.get(digest('attempt',attempt),postingId,job,
          digest('proof',job,postingId,approval,attempt,proof))?.receipt??null;
      },
      close(){db.close();},
    };
  } catch {
    db?.close();
    invalid();
  }
}
