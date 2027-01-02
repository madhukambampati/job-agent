import {validatePartners,partnerFor,exactRecord,validReceiptId,contactProfile} from '../../extension/employer-target.mjs';
import {fixture,partners} from '../../extension/partners.mjs';
import {leverDirectory} from './lever-route.mjs';
import {singleGrants} from './single-grants.mjs';
import {approvedIntakeUrl} from './partner-route.mjs';
import {validatePack,bankFields} from './records.mjs';
import {appliedBefore,isTracked,stageReview,withTrackerEvent,readTimeline} from './track-job.mjs';
import {localDateKey} from './calendar.mjs';
import {saveLocal,validateLocal} from './local.mjs';
import {checkHandoff} from './handoff.mjs';

// Separate, release-pinned consent for browser-to-employer submission. Never
// consult a job, imported profile or server response for an endpoint.
const grants=validatePartners(singleGrants,fixture);
const intakes=validatePartners(partners,fixture);
for (const grant of grants) {
  if (!intakes.some(row=>row.origin===grant.origin && row.company===grant.company &&
    row.approval!==grant.approval && row.expires>=grant.expires)) throw new Error('Missing employer permission for website submission.');
}
export function singleHeaders(headers,now=Date.now()) {
  if (fixture) throw new Error('Cannot publish a test intake.');
  const allowed=grants.filter(row=>Date.parse(row.expires)>now).map(row=>row.origin+'/jobs/');
  if (!allowed.length) return headers;
  if (!headers.includes("connect-src 'self';")) throw new Error('Check employer connection policy.');
  return headers.replace("connect-src 'self';","connect-src 'self' "+allowed.join(' ')+';');
}

function cutoff(grant,url) {
  const binding=leverDirectory.forIntake(url);
  return Math.min(Date.parse(grant.expires),binding ? Date.parse(binding.expires) : Infinity);
}
export function singleTarget(job,now=Date.now()) {
  if (!grants.length || !job || typeof job.description!=='string' || !job.description.trim()) return;
  const url=approvedIntakeUrl(job,now);
  const grant=partnerFor(grants,url,job.company,now);
  if (!grant || url!==grant.origin+'/jobs/'+job.sourceId || grant.origin===globalThis.location?.origin) return;
  const binding=leverDirectory.forIntake(url);
  if(binding && (binding.approval!==grant.approval || !(now<Date.parse(binding.expires)))) return;
  return grant;
}

const question='What is your earliest start date?';
export const labels=Object.freeze({
  name:bankFields.name,email:bankFields.email,tel:bankFields.tel,city:bankFields.city,
  portfolio:bankFields.portfolio,notice:bankFields.notice,salary:bankFields.salary,start:question,
});
export function suggestions(fields,profile,answers) {
  return Object.fromEntries(fields.map(key=>[key,key==='start'
    ? answers.find(row=>row.question===question)?.value??'' : profile[key]??'']));
}
export const stops=Object.freeze({
  login:'Sign in on the employer site. Complete the application there.',
  register:'Create your account on the employer site and complete the application there.',
  verification:'The employer requires a human check. Complete it on their site.',
  declaration:'A personal declaration needs your own review on the employer site.',
  questions:'The employer requires additional answers. Complete the form on their site.',
  closed:'The employer has closed this job.',
});
const unavailable='Employer requirements could not be verified.';
const recheck='The review expired or changed. Check this job again before sending.';
const invalidTracker='Check your existing application records in Tracker before continuing.';
const duplicate='Already tracked. Check your existing application in Tracker.';
const uncertain='The employer may already have your application. Do not send it again.';
const storageBlocked='This browser could not save a receipt check. Check your tab storage before continuing.';
const overloaded='The employer is temporarily limiting requests. Wait before checking the job again.';
const offline='You’re offline. Reconnect before checking this job.';
export const browserStop='This browser cannot safely send an application. Open the site in a full browser tab or use the employer posting.';
const manualStops=new Set([unavailable,browserStop,...Object.values(stops).filter(note=>note!==stops.closed)]);
export function manualFallback(message) {
  return manualStops.has(message);
}

const requests=new WeakMap();
const endpoint=job=>job.applyUrl+'/careerkit/single';
const docx='application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Only a flat, bounded contract with a fixed list of factual keys is allowed.
// No text supplied by an employer becomes a prompt, action or recipient.
export function parseCheck(info,job,approval) {
  const required=['version','job','company','title','approval','step','fields'];
  const binding=leverDirectory.forIntake(job.applyUrl);
  const receiptCheck=info?.receiptCheck===true;
  if (info?.step==='ready') {
    if(binding) {
      if(info.posting!==binding.posting || info.processing!=='lever-comments-v1' ||
          binding.approval!==approval || !(Date.now()<Date.parse(binding.expires))) throw new Error(unavailable);
      required.push('posting');
    }
    required.push('processing');
    if (receiptCheck) required.push('receiptCheck');
  }
  if (!exactRecord(info,required) || info.version!==2 ||
    info.job!==job.sourceId || info.company!==job.company || info.title!==job.title ||
    info.approval!==approval || typeof info.step!=='string' || !Array.isArray(info.fields)) throw new Error(unavailable);
  if (Object.hasOwn(stops,info.step)) return {stop:stops[info.step]};
  const keys=info.fields;
  if (info.step!=='ready' || keys[0]!=='name' || keys[1]!=='email' || keys.length!==new Set(keys).size ||
    keys.some(key=>typeof key!=='string' || !Object.hasOwn(labels,key))) throw new Error(unavailable);
  // The employer may only select a known description of the data flow.
  // Stop on legacy metadata rather than silently hiding letter conversion.
  const processing=info.processing;
  if (processing!=='employer-docx-v1' && processing!=='lever-comments-v1') throw new Error(unavailable);
  if (processing==='lever-comments-v1' && !(keys.length===2 || (keys.length===3 && keys[2]==='tel')))
    throw new Error(unavailable);
  return {fields:Object.freeze([...keys]),receiptCheck,processing};
}

async function exchange(job,signal,body,checkingReceipt=false) {
  const url=endpoint(job)+(checkingReceipt?'/receipt':'');
  const headers={Accept:'application/json',...(checkingReceipt?{'Content-Type':'application/json'}:{})};
  const timeout=AbortSignal.timeout(15000);
  const combined=AbortSignal.any([signal,timeout]);
  const r=await fetch(url,{method:body?'POST':'GET',body,signal:combined,credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store',mode:'cors',redirect:'error',headers});
  if (!body && (r.status===429 || r.status===503)) {
    await r.body?.cancel();
    throw new Error(overloaded);
  }
  if (r.status!==(body&&!checkingReceipt?201:200) || r.url!==url || r.redirected || !r.body ||
      Number(r.headers.get('content-length'))>4096 ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(r.headers.get('content-type')??'')) {
    await r.body?.cancel();
    throw new Error(unavailable);
  }
  const reader=r.body.getReader(), bytes=new Uint8Array(4096);
  let n=0;
  try {
    for (;;) {
      const chunk=await reader.read();
      if (chunk.done) break;
      if (n+chunk.value.length>bytes.length) throw new Error(unavailable);
      bytes.set(chunk.value,n);n+=chunk.value.length;
    }
  } finally {await reader.cancel();}
  combined.throwIfAborted();
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n));
  const parsed=JSON.parse(raw);
  const keyCount=[...raw.matchAll(/"(?:[^"\\]|\\.)*"\s*(:?)/g)].filter(match=>match[1]).length;
  if (Object.keys(parsed).length!==keyCount) throw new Error(unavailable);
  return parsed;
}

export async function checkSingle(job,signal) {
  const grant=singleTarget(job);
  if (!grant) throw new Error(unavailable);
  if (globalThis.navigator?.onLine===false) throw new Error(offline);
  try {
    const result=parseCheck(await exchange(job,signal),job,grant.approval);
    if (result.stop) return result;
    if (singleTarget(job)!==grant) throw new Error(unavailable);
    const review=Object.freeze({fields:result.fields,processing:result.processing,receiptCheck:result.receiptCheck,until:Math.min(Date.now()+10*60_000,cutoff(grant,job.applyUrl))});
    requests.set(review,{grant,job});
    return review;
  } catch (cause) {
    if (cause?.message===overloaded) throw new Error(overloaded);
    if (globalThis.navigator?.onLine===false) throw new Error(offline);
    throw new Error(unavailable);
  }
}

function tracker() {
  // Do not let an unreadable store turn into a clean application history.
  let parsed;
  try {parsed=JSON.parse(localStorage.getItem('careerkit:tracker')??'[]');} catch {throw new Error(invalidTracker);}
  if (!Array.isArray(parsed) || validateLocal('tracker',parsed,[]).length!==parsed.length) throw new Error(invalidTracker);
  return parsed;
}

export function singlePack(pack,keys,values) {
  if (!exactRecord(values,keys)) throw new Error('Review the requested fields.');
  const profile={}, answers=[];
  for (const key of keys) {
    const value=values[key]?.trim();
    if (!Object.hasOwn(labels,key) || !value || value.length>240 || /[\p{Cc}\p{Cf}]/u.test(value)) throw new Error('Check the required fields.');
    if (key==='start') answers.push({question,value});
    else profile[key]=value;
  }
  contactProfile(profile);
  return validatePack({...pack,profile,answers});
}

export function validReceipt(result,id,attempt,approval,proof=undefined) {
  return exactRecord(result,['version','job','attempt','receipt']) && result.version===2 &&
    result.job===id && result.attempt===attempt && validReceiptId(result.receipt,[id,attempt,approval,proof]) &&
    ![attempt,proof].some(value=>typeof value==='string' && value.length>=32 &&
      result.receipt.toLowerCase().includes(value.toLowerCase()));
}

// Compare against storage again inside the lock. The profile ID alone can
// survive an edit or a full reset. Keep the snapshot in this review only.
const watched=['profile','profiles','resumes','defaultResumeId'].map(key=>'careerkit:'+key);
export const affectsReview=key=>!key || watched.includes(key);
export function applicantSnapshot() {
  const before=watched.map(key=>localStorage.getItem(key));
  return ()=>watched.every((key,i)=>localStorage.getItem(key)===before[i]);
}

// An exact, untouched bookmark is not a submission. Do not reopen a prior
// attempt merely because someone changed its status back to Saved.
export function canStart(job,rows=tracker()) {
  if (appliedBefore(job,rows)) return false;
  const matches=rows.filter(row=>isTracked(job,[row]));
  if (!matches.length) return true;
  const [row]=matches;
  return matches.length===1 && row.url===job.applyUrl && row.company===job.company && row.title===job.title &&
    ['Saved','Interested'].includes(row.status) && !row.date && !row.pack && !row.receipt &&
    !row.method && !row.interview && !row.offer && !row.failureReason &&
    (!row.timeline || Array.isArray(row.timeline) && row.timeline.every(event=>
      ['created','edited'].includes(event?.kind) && ['Saved','Interested'].includes(event.status)));
}

// This is an explicit local reservation for a manual handoff, never a
// submission. Keep only the reviewed files. No answer bank or send approval.
/** @param {{save?: boolean, reserved?: ReturnType<typeof validatePack>}} [options] */
export function manualHandoff(job,pack,score,settings,options={}) {
  const {save=false,reserved}=options;
  if (!singleTarget(job) || pack.title!==job.title || pack.company!==job.company ||
      pack.sourceUrl!==job.applyUrl || pack.confirmation || pack.deliveryApproval) throw new Error(recheck);
  const records=tracker();
  if (reserved && !save) {
    checkHandoff(records,job,settings,pack.baseId,reserved);
    return;
  }
  if (!canStart(job,records) || records.some(row=>row.pack?.jobId===pack.jobId)) throw new Error(duplicate);
  checkHandoff(records,job,settings,pack.baseId);
  if (!save) return;
  const minimal=validatePack({...pack,profile:{},answers:[]});
  const rows=stageReview(records,job,pack.resumeVersion,score,minimal);
  if (!Array.isArray(rows)) throw new Error(invalidTracker);
  checkHandoff(rows,job,settings,pack.baseId,minimal);
  if (!saveLocal('tracker',rows)) throw new Error(invalidTracker);
  return minimal;
}

// Persist the no-retry marker BEFORE the network boundary. A crash, tab close
// or delayed response must leave a conservative, recoverable record.
function reserve(job,pack,score,settings,attempt,grant,proof,fingerprint) {
  const records=tracker();
  if (!canStart(job,records) || records.some(row=>row.pack?.jobId===pack.jobId)) throw new Error(duplicate);
  checkHandoff(records,job,settings,pack.baseId);
  const rows=stageReview(records,job,pack.resumeVersion,score,pack);
  if (!Array.isArray(rows)) throw new Error(invalidTracker);
  const row=rows.find(item=>item.pack?.jobId===pack.jobId);
  checkHandoff(rows,job,settings,pack.baseId,pack);
  const pending=withTrackerEvent({...row,status:'Submission unverified',method:'Employer intake',
    date:localDateKey(new Date()),nextAction:'Check for an employer receipt. Do not submit again. Attempt ID '+attempt},'intake');
  const next=rows.map(item=>item===row?pending:item);
  // Prove we can retain the advertised lookup before changing Tracker. A
  // failed reservation cannot leave a misleading Ready for review entry.
  if (proof && !rememberLookup(pending,grant,attempt,proof,fingerprint)) throw new Error(storageBlocked);
  try {
    if (JSON.stringify(tracker())!==JSON.stringify(records) || !saveLocal('tracker',next)) throw new Error(invalidTracker);
  } catch (error) {
    if (proof) forgetLookup(pending.id);
    throw error;
  }
  return pending;
}

// A note, recruiter contact or follow-up edit can coexist with an unresolved
// submission. A status transition, new review or different attempt cannot.
function intakeEvent(row) {
  const events=readTimeline(row.timeline);
  const index=events.findLastIndex(event=>event.kind==='intake');
  if (index<0 || events[index].status!=='Submission unverified' ||
      !events.slice(index+1).every(event=>event.kind==='edited' && event.status==='Submission unverified')) return;
  return events[index];
}

function repeatedReceipt(rows,pending,reference) {
  const origin=new URL(pending.url).origin;
  return rows.some(row=>row.id!==pending.id &&
    [row.receipt,row.pack?.confirmation?.reference].some(value=>typeof value==='string' && value.toLowerCase()===reference.toLowerCase()) &&
    [row.url,row.pack?.sourceUrl].some(url=>typeof url==='string' && URL.canParse(url) && new URL(url).origin===origin));
}

export function withReceipt(rows,pending,reference,at) {
  const matching=rows.filter(row=>row.id===pending.id || row.pack?.jobId===pending.pack.jobId || row.url===pending.url);
  if (matching.length!==1 || !validReceiptId(reference) || JSON.stringify(matching[0])!==JSON.stringify(pending) ||
      pending.status!=='Submission unverified' || pending.pack.confirmation || pending.receipt ||
      !intakeEvent(pending) || repeatedReceipt(rows,pending,reference)) throw new Error(uncertain);
  const pack=validatePack({...pending.pack,confirmation:{kind:'observed',at,reference}});
  return rows.map(row=>row===matching[0]?withTrackerEvent({...row,pack,receipt:reference,nextAction:'',status:'Applied'},'intake'):row);
}

export async function sendSingle({review,values,pack,files,score,signal,settings,current,update}) {
  const entry=requests.get(review);
  if (!entry) throw new Error(recheck);
  requests.delete(review);
  const {job,grant}=entry;
  function check() {
    if (signal.aborted || !current() || document.visibilityState!=='visible' || window.top!==window.self ||
        Date.now()>=review.until || singleTarget(job)!==grant || pack.sourceUrl!==job.applyUrl ||
        pack.title!==job.title || pack.company!==job.company || pack.confirmation || pack.deliveryApproval) throw new Error(recheck);
  }
  check();
  if (!navigator.locks) throw new Error('This browser cannot safely reserve a submission. Complete the application on the employer site.');
  const frozen=singlePack(pack,review.fields,values);
  const body=new FormData(),attempt=crypto.randomUUID();
  body.append('attempt',attempt);
  body.append('approval',grant.approval);
  body.append('processing',review.processing);
  const binding=leverDirectory.forIntake(job.applyUrl);
  if(binding) body.append('posting',binding.posting);
  for (const key of review.fields) body.append(key,values[key].trim());
  for (const [key,name] of [['resume','Resume.docx'],['letter','Cover-Letter.docx']]) {
    const file=files[key];
    if (!(file instanceof Blob) || file.size<4 || file.size>1_000_000 || file.type!==docx)
      throw new Error('Check both DOCX files. Each file must be under 1 MB.');
    body.append(key,file,name);
  }
  update('checking');
  // Repeat the non-personal check after approval. A changed requirement,
  // including a new sign-in or consent step, voids this authorization.
  const fresh=await checkSingle(job,signal);
  requests.delete(fresh);
  if (fresh.stop) throw new Error(fresh.stop);
  if (fresh.processing!==review.processing || fresh.receiptCheck!==review.receiptCheck || JSON.stringify(fresh.fields)!==JSON.stringify(review.fields)) throw new Error(recheck);
  // Bind lookup to the reviewed pack, not an editable application title or a
  // user-supplied URL. No document content goes into the tab's lookup state.
  const proof=review.receiptCheck ? crypto.randomUUID() : undefined;
  const fingerprint=proof ? await packFingerprint(frozen) : '';
  if (proof) body.append('proof',proof);
  return navigator.locks.request('careerkit-single-delivery',{ifAvailable:true},async lock=>{
    if (!lock) throw new Error('Another submission is in progress. Check Tracker first.');
    check();
    if (navigator.onLine===false) throw new Error(offline);
    const pending=reserve(job,frozen,score,settings(),attempt,grant,proof,fingerprint);
    let result;
    try {
      update('sending');
      result=await exchange(job,signal,body);
      if (!validReceipt(result,job.sourceId,attempt,grant.approval,proof) || repeatedReceipt(tracker(),pending,result.receipt)) throw new Error(uncertain);
    } catch {
      return {status:'unverified',pending:proof?pending:undefined,message:uncertain+' Attempt ID '+attempt+(proof?
        '. Use Check receipt here or in Tracker in this tab within 24 hours.':'')};
    }
    const at=new Date().toISOString();
    let saved=false;
    try {saved=saveLocal('tracker',withReceipt(tracker(),pending,result.receipt,at));} catch { /* preserve the receipt onscreen */ }
    if (saved && proof) forgetLookup(pending.id);
    return {status:'sent',reference:result.receipt,saved};
  });
}

export function deliverySupported(win=globalThis) {
  return !!(win.isSecureContext && win.self===win.top && win.navigator?.locks?.request &&
    win.navigator.userActivation && win.crypto?.randomUUID && win.crypto.subtle?.digest &&
    win.AbortSignal?.timeout && win.AbortSignal.any && win.AbortSignal.prototype?.throwIfAborted);
}

// An opaque, per-attempt proof is needed even if the attempt ID appears in a
// report. Never export it or derive a recipient from a restored Tracker file.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const lookupKey=id=>'careerkit:receipt-check:'+id;
const lookupLifetime=24*60*60_000;
async function packFingerprint(pack) {
  const data=new TextEncoder().encode(JSON.stringify(pack));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
}

export function forgetLookup(id) {
  try { sessionStorage.removeItem(lookupKey(id)); } catch { /* tab storage unavailable */ }
}

function rememberLookup(row,grant,attempt,proof,fingerprint) {
  try {
    const entry={url:row.url,approval:grant.approval,attempt,proof,fingerprint,
      intakeAt:intakeEvent(row).at,date:row.date,
      posting:leverDirectory.forIntake(row.url)?.posting,
      until:Math.min(Date.now()+lookupLifetime,cutoff(grant,row.url))};
    const encoded=JSON.stringify(entry);
    sessionStorage.setItem(lookupKey(row.id),encoded);
    if (sessionStorage.getItem(lookupKey(row.id))===encoded) return true;
  } catch { /* fail closed if session storage is disabled */ }
  forgetLookup(row.id);
  return false;
}

function lookupFor(row) {
  if (row?.status!=='Submission unverified' || row.method!=='Employer intake' || !row.pack ||
      row.pack.sourceUrl!==row.url || row.pack.company!==row.company || row.pack.title!==row.title ||
      row.pack.confirmation || row.receipt || !intakeEvent(row)) return;
  const grant=partnerFor(grants,row.url,row.company);
  if (!grant || grant.origin===globalThis.location?.origin) return;
  try {
    const data=JSON.parse(sessionStorage.getItem(lookupKey(row.id))||'null');
    if (!data || !Number.isSafeInteger(data.until) || data.until<=Date.now()) {
      if (data) forgetLookup(row.id);
      return;
    }
    const binding=leverDirectory.forIntake(row.url);
    if(data.posting!==binding?.posting || (binding && (binding.approval!==grant.approval ||
        data.until>cutoff(grant,row.url)))) return;
    // Earlier tabs recorded only the frozen application fingerprint. Keep
    // their stricter no-edits rule until the original proof expires.
    if (data.intakeAt===undefined ? readTimeline(row.timeline).at(-1)?.kind!=='intake'
      : data.intakeAt!==intakeEvent(row).at || data.date!==row.date) return;
    if (data.until>Date.now()+lookupLifetime || data.url!==row.url || data.approval!==grant.approval ||
        typeof data.attempt!=='string' || typeof data.proof!=='string' || !uuid.test(data.attempt) || !uuid.test(data.proof) || data.proof===data.attempt ||
        !row.nextAction?.endsWith('Attempt ID '+data.attempt)) return;
    const job=row.url.slice(grant.origin.length+'/jobs/'.length);
    return {...data,grant,job};
  } catch {return;}
}
export function canCheckReceipt(row) {
  return deliverySupported() && !!lookupFor(row);
}

// This request can read one stored receipt. It cannot start an application,
// reopen a form, upload files, update contact details or change employers.
export async function checkReceipt(row,signal) {
  const error='No matching receipt could be verified. Check with the employer before applying again.';
  if (!canCheckReceipt(row)) throw new Error(error);
  return navigator.locks.request('careerkit-single-delivery',{ifAvailable:true},async lock=>{
    if (!lock) throw new Error('Another application check is in progress.');
    const pending=tracker().filter(item=>item.id===row.id);
    const selected=lookupFor(row);
    const saved=pending.length===1 && lookupFor(pending[0]);
    if (!selected || !saved || selected.attempt!==saved.attempt || selected.grant!==saved.grant ||
        selected.url!==saved.url || await packFingerprint(pending[0].pack)!==saved.fingerprint ||
        document.visibilityState!=='visible' || signal.aborted) throw new Error(error);
    const {job,approval,attempt,proof}=saved;
    // The digest yielded control. A concurrent reset, expiry or changed
    // Tracker row must stop the request before any proof leaves the tab.
    const latest=tracker().filter(item=>item.id===row.id);
    const stillActive=lookupFor(pending[0]);
    if (!stillActive || stillActive.proof!==proof || stillActive.attempt!==attempt ||
        JSON.stringify(latest)!==JSON.stringify(pending) || navigator.onLine===false) throw new Error(error);
    const request=JSON.stringify({version:2,job,approval,attempt,proof});
    try {
      const result=await exchange({applyUrl:saved.url},signal,request,true);
      const current=lookupFor(pending[0]);
      if (signal.aborted || !current || current.proof!==proof || current.attempt!==attempt ||
          !validReceipt(result,job,attempt,approval,proof)) throw new Error(error);
      const rows=withReceipt(tracker(),pending[0],result.receipt,new Date().toISOString());
      // A failed local write does not invalidate the employer's evidence.
      // Keep the pending reservation and proof for another read-only check.
      const stored=saveLocal('tracker',rows);
      if (stored) forgetLookup(row.id);
      return {reference:result.receipt,stored};
    } catch {throw new Error(error);}
  });
}
