import {validatePartners,partnerFor,exactRecord,validReceiptId,contactProfile} from '../../extension/employer-target.mjs';
import {fixture,partners} from '../../extension/partners.mjs';
import {singleGrants} from './single-grants.mjs';
import {approvedIntakeUrl} from './partner-route.mjs';
import {validatePack,bankFields} from './records.mjs';
import {isTracked,recordReview,withTrackerEvent,readTimeline} from './track-job.mjs';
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

export function singleTarget(job,now=Date.now()) {
  if (!grants.length || !job || typeof job.description!=='string' || !job.description.trim()) return;
  const url=approvedIntakeUrl(job,now);
  const grant=partnerFor(grants,url,job.company,now);
  if (!grant || url!==grant.origin+'/jobs/'+job.sourceId || grant.origin===globalThis.location?.origin) return;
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
const unavailable='Employer requirements could not be verified. Nothing sent.';
const recheck='The review expired or changed. Check this job again before sending.';
const invalidTracker='Check your existing application records in Tracker before continuing.';
const duplicate='Already tracked. Check your existing application in Tracker.';
const uncertain='Submission unverified. Check with the employer before applying again.';
const requests=new WeakMap();
const endpoint=job=>job.applyUrl+'/careerkit/single';
const docx='application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Only a flat, bounded contract with a fixed list of factual keys is allowed.
// No text supplied by an employer becomes a prompt, action or recipient.
export function parseCheck(info,job,approval) {
  if (!exactRecord(info,['version','job','company','title','approval','step','fields']) || info.version!==2 ||
    info.job!==job.sourceId || info.company!==job.company || info.title!==job.title ||
    info.approval!==approval || typeof info.step!=='string' || !Array.isArray(info.fields)) throw new Error(unavailable);
  if (Object.hasOwn(stops,info.step)) return {stop:stops[info.step]};
  const keys=info.fields;
  if (info.step!=='ready' || keys[0]!=='name' || keys[1]!=='email' || keys.length!==new Set(keys).size ||
    keys.some(key=>typeof key!=='string' || !Object.hasOwn(labels,key))) throw new Error(unavailable);
  return {fields:Object.freeze([...keys])};
}

async function exchange(job,signal,body) {
  const url=endpoint(job);
  const timeout=AbortSignal.timeout(15000);
  const combined=AbortSignal.any([signal,timeout]);
  const r=await fetch(url,{method:body?'POST':'GET',body,signal:combined,credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store',mode:'cors',redirect:'error',headers:{Accept:'application/json'}});
  if (r.status!==(body?201:200) || r.url!==url || r.redirected || !r.body ||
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
  try {
    const result=parseCheck(await exchange(job,signal),job,grant.approval);
    if (result.stop) return result;
    if (singleTarget(job)!==grant) throw new Error(unavailable);
    const review=Object.freeze({fields:result.fields,until:Math.min(Date.now()+10*60_000,Date.parse(grant.expires))});
    requests.set(review,{grant,job});
    return review;
  } catch {throw new Error(unavailable);}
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

export function validReceipt(result,id,attempt,approval) {
  return exactRecord(result,['version','job','attempt','receipt']) && result.version===2 &&
    result.job===id && result.attempt===attempt && validReceiptId(result.receipt,[id,attempt,approval]);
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
  const matches=rows.filter(row=>isTracked(job,[row]));
  if (!matches.length) return true;
  const [row]=matches;
  return matches.length===1 && row.url===job.applyUrl && row.company===job.company && row.title===job.title &&
    ['Saved','Interested'].includes(row.status) && !row.date && !row.pack && !row.receipt &&
    !row.method && !row.interview && !row.offer && !row.failureReason &&
    (!row.timeline || Array.isArray(row.timeline) && row.timeline.every(event=>
      ['created','edited'].includes(event?.kind) && ['Saved','Interested'].includes(event.status)));
}

// Persist the no-retry marker BEFORE the network boundary. A crash, tab close
// or delayed response must leave a conservative, recoverable record.
function reserve(job,pack,score,settings,attempt) {
  const records=tracker();
  if (!canStart(job,records) || records.some(row=>row.pack?.jobId===pack.jobId)) throw new Error(duplicate);
  checkHandoff(records,job,settings,pack.baseId);
  if (recordReview(job,pack.resumeVersion,score,pack)!=='added') throw new Error(invalidTracker);
  const rows=tracker(), row=rows.find(item=>item.pack?.jobId===pack.jobId);
  checkHandoff(rows,job,settings,pack.baseId,pack);
  const pending=withTrackerEvent({...row,status:'Submission unverified',method:'Employer intake',
    date:localDateKey(new Date()),nextAction:'Check for an employer receipt. Do not submit again. Attempt ID '+attempt},'intake');
  if (!saveLocal('tracker',rows.map(item=>item===row?pending:item))) throw new Error(invalidTracker);
  return pending;
}
export function withReceipt(rows,pending,reference,at) {
  const matching=rows.filter(row=>row.id===pending.id || row.pack?.jobId===pending.pack.jobId || row.url===pending.url);
  if (matching.length!==1 || !validReceiptId(reference) || JSON.stringify(matching[0])!==JSON.stringify(pending) ||
      pending.status!=='Submission unverified' || pending.pack.confirmation || pending.receipt ||
      readTimeline(pending.timeline).at(-1)?.kind!=='intake') throw new Error(uncertain);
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
  if (JSON.stringify(fresh.fields)!==JSON.stringify(review.fields)) throw new Error(recheck);
  return navigator.locks.request('careerkit-single-delivery',{ifAvailable:true},async lock=>{
    if (!lock) throw new Error('Another submission is in progress. Check Tracker first.');
    check();
    const pending=reserve(job,frozen,score,settings(),attempt);
    update('sending');
    let result;
    try {
      result=await exchange(job,signal,body);
      if (!validReceipt(result,job.sourceId,attempt,grant.approval)) throw new Error(uncertain);
    } catch {return {status:'unverified',message:uncertain+' Attempt ID '+attempt};}
    const at=new Date().toISOString();
    let saved=false;
    try {saved=saveLocal('tracker',withReceipt(tracker(),pending,result.receipt,at));} catch { /* preserve the receipt onscreen */ }
    return {status:'sent',reference:result.receipt,saved};
  });
}
