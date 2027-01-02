import {companyKey,progressDetails,validatePack,validateProgress,isLocalPreparation} from './records.mjs';
import {leverDirectory} from './lever-route.mjs';
import { directDestination } from '../../extension/direct.mjs';
import { applyTarget } from '../../cloud/request.mjs';
import { localDateKey } from './calendar.mjs';
import { readLocal, saveLocal } from './local.mjs';
import { safeHttps, sponsorshipLabels } from './jobs.mjs';

export const trackerStatuses = Object.freeze([
  'Saved','Interested','Preparing application','Ready for review','Human verification required',
  'Applied','Submission unverified','Failed','Recruiter contacted','Assessment','Interview scheduled',
  'Interview completed','Offer received','Rejected','Withdrawn','Closed',
]);
export const timelineKinds = Object.freeze({
  intake:'Employer intake', created:'Record created', review:'Review saved', match:'Match saved',
  applicant:'Applicant report', extension:'Extension report', edited:'Record edited', progress:'Extension update', cloud:'Apply', followup:'Followed up',
});
const eventLimit = 100;

// The history is a local edit log. It never authorizes a submission, changes
// a status or substitutes for a receipt. Ignore absent history on old records.
export function validateTimeline(value) {
  if (value===undefined) return [];
  if (!Array.isArray(value) || value.length>eventLimit) throw new Error('Invalid history.');
  return value.map(event=>{
    const {at,kind,status}=event ?? {};
    if (typeof at!=='string' || at.length!==24 || !Number.isFinite(Date.parse(at)) ||
        new Date(at).toISOString()!==at || typeof kind!=='string' ||
        !Object.hasOwn(timelineKinds,kind) || !trackerStatuses.includes(status)) {
      throw new Error('Invalid history.');
    }
    if (kind==='progress') {
      if (progressDetails(event)?.status!==status) throw new Error('Invalid extension activity.');
      return {at,kind,status,portal:event.portal,reason:event.reason};
    }
    return {at,kind,status};
  });
}

// A malformed browser entry must not break other applications in this
// browser. Backup imports use strict validation instead of this fallback.
export function readTimeline(value) {
  try { return validateTimeline(value); }
  catch { return []; }
}

// Add an event to the new record before a single storage write. A failed
// write cannot leave a separate timeline claiming an update succeeded.
export function withTrackerEvent(item,kind) {
  const event={at:new Date().toISOString(),kind,status:item.status};
  const history=readTimeline(item.timeline);
  return {...item,timeline:[...history.slice(1-eventLimit),...validateTimeline([event])]};
}

const lastProgress=item=>readTimeline(item.timeline).findLast(event=>event.kind==='progress');

// A manual status edit does not change who can confirm an attempt.
// Receipt lookup is the sole reconciliation path for an employer intake.
function protectedAttempt(item,ownerUpdate=false) {
  return item.method==='Employer intake' ||
    (!ownerUpdate && ['One-tap Apply','Laptop report'].includes(item.method)) ||
    readTimeline(item.timeline).some(e=>e.kind==='intake' || (!ownerUpdate && e.kind==='cloud'));
}

// A progress report may update the tracker only while this exact review is
// outstanding. A user-set failure/hold or a late message must not reopen it.
export function outstandingReview(item) {
  if (protectedAttempt(item) || item.pack?.confirmation || item.date || item.interview || item.offer || item.receipt) return false;
  if (item.status==='Ready for review') return true;
  const progress=lastProgress(item);
  return !!progress && item.status===progress.status && item.pack?.sourceUrl===item.url &&
    directDestination(item.url)?.provider.toLowerCase()===progress.portal;
}

// Remove obsolete guidance on a later step, keeping the user's own notes.
export function clearProgressFields(item) {
  const previous=lastProgress(item);
  if (!previous) return item;
  const details=progressDetails(previous);
  return {...item,
    nextAction:item.nextAction===details.nextAction ? '' : item.nextAction,
    failureReason:item.failureReason===details.failureReason ? '' : item.failureReason};
}

export function progressUpdate(records,data,now=Date.now()) {
  const details=validateProgress(data,now);
  if (!details) return null;
  const matches=records.filter(item=>item.pack?.jobId===data.jobId || item.url===data.url);
  if (matches.length!==1) return null;
  const [item]=matches;
  if (!outstandingReview(item) || item.url!==data.url || item.company!==data.company ||
      item.title!==data.title || item.pack?.jobId!==data.jobId) return null;
  let pack,history;
  try { pack=validatePack(item.pack); history=validateTimeline(item.timeline); }
  catch { return null; }
  if (!pack || pack.sourceUrl!==data.url || pack.title!==data.title || pack.company!==data.company ||
      Date.parse(data.at)<Date.parse(pack.at) ||
      history.some(event=>event.kind==='progress' && Date.parse(event.at)>=Date.parse(data.at))) return null;
  const {at,reason,portal}=data;
  const {status,summary,nextAction,failureReason}=details;
  const event={at,kind:'progress',status,reason,portal};
  const current=clearProgressFields(item);
  const updated={...current,status,nextAction:current.nextAction || nextAction,
    failureReason:current.failureReason || failureReason,timeline:[...history.slice(1-eventLimit),event]};
  return {summary,next:records.map(record=>record===item ? updated : record)};
}

export function canReceiveOutcome(item,at,ownerUpdate=false) {
  if (protectedAttempt(item,ownerUpdate)) return false;
  const progress=lastProgress(item);
  if (progress && !(Date.parse(at)>=Date.parse(progress.at))) return false;
  return ['Saved','Interested','Preparing application','Ready for review','Submission unverified'].includes(item.status)
    || outstandingReview(item);
}

function listingFields(job) {
  const text=value=>typeof value==='string' ? value.trim().slice(0,400) : '';
  return {source:text(job.source),salary:text(job.salaryText)};
}

// Keep the complete posting link for the review, backup and extension receipt.
export const applicationUrlLimit = 2048;
function validJobLink(value) {
  if (!value) return true;
  const link = safeHttps(value);
  return !!link && link.length <= applicationUrlLimit;
}

// Normalize for duplicate detection only. Never use this value as a
// destination or to accept a receipt for a different URL.
export const canonicalJobUrl = url => {
  const value = safeHttps(url);
  if (!value) return '';
  const link = new URL(value);
  link.hash = '';
  for(const key of [...link.searchParams.keys()]) if (/^(?:utm_|ref$|source$|gh_src$)/i.test(key)) link.searchParams.delete(key);
  link.searchParams.sort();
  // Compare known ATS posting paths independently of campaign parameters.
  // This identity is never authority to open a form or accept a receipt.
  const clean=directDestination(link.origin+link.pathname);
  const knownPath=['Lever','Ashby'].includes(clean?.provider) ||
    clean?.provider==='Greenhouse' && link.searchParams.getAll('gh_jid').every(id=>id===link.pathname.split('/').at(-1));
  const target=directDestination(value) ?? directDestination(link.href) ?? (knownPath ? clean : null);
  if (target) {
    const posting=new URL(target.link);
    if(['Lever','Ashby'].includes(target.provider)) posting.pathname=posting.pathname.replace(/\/[a-f0-9-]{36}\/?$/i,id=>id.toLowerCase());
    if (target.provider==='Greenhouse') posting.hostname=posting.hostname.replace(/^job-boards\./,'boards.');
    return posting.href.replace(/\/$/,'');
  }
  return leverDirectory.identity(link.href.replace(/\/$/,''));
};
const normalize = text => (text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const identity = (title, company, country) => [title, company, country].map(normalize).join('|');

// One job often reaches Tracker twice, once from a job board and once from the
// employer's own page. Pair an untouched draft with the record that went
// further. Two drafts, or two places that disagree, may be different jobs.
const untouched = ['Saved','Interested','Preparing application','Ready for review'];
const words = text => normalize(text).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function samePlace(a,b) {
  const [one,two] = [words(a),words(b)];
  return !one || !two || one.includes(two) || two.includes(one) || one.split(' ')[0]===two.split(' ')[0];
}
export function duplicateDrafts(records) {
  const pairs = [];
  for (const draft of records) {
    if (!untouched.includes(draft.status) || draft.date || draft.interview || draft.offer || draft.receipt || draft.pack?.confirmation) continue;
    const kept = records.filter(item => item!==draft && !untouched.includes(item.status) && words(item.title) &&
      words(item.title)===words(draft.title) && companyKey(item.company)===companyKey(draft.company) && samePlace(item.country,draft.country));
    if (kept.length===1) pairs.push({draft,kept:kept[0]});
  }
  return pairs;
}
// Keep the record that went further, with the draft's notes and any detail it lacks.
export function mergeDraft(records,draftId,keptId) {
  const pair = duplicateDrafts(records).find(({draft,kept})=>draft.id===draftId && kept.id===keptId);
  if (!pair) return null;
  const {draft,kept} = pair, next = {...kept};
  for (const field of ['resume','score','source','salary','sponsorship','followup','recruiter','nextAction']) if (!next[field] && draft[field]) next[field]=draft[field];
  const notes = [kept.notes,draft.notes].filter((note,i,all)=>note?.trim() && all.indexOf(note)===i).join('\n');
  if (notes.length<=4000) next.notes=notes;
  return records.filter(item=>item!==draft).map(item=>item===kept ? withTrackerEvent(next,'edited') : item);
}

// Review and tracking are separate decisions. This shortcut must never
// infer an employer submission or replace an existing record's status.
export function isTracked(job, records = readLocal('tracker', [])) {
  const url = canonicalJobUrl(job.applyUrl);
  const key = identity(job.title, job.company, job.location?.slice(0, 400));
  return records.some(item => (url && (canonicalJobUrl(item.url) === url || canonicalJobUrl(item.pack?.sourceUrl) === url))
    || key === identity(item.title, item.company, item.country));
}

// A job that already went out must not look ready to send again, even when the
// earlier record came from another site's link. Uncertain sends count too.
const sentStatuses = ['Applied','Submission unverified','Recruiter contacted','Assessment','Interview scheduled','Interview completed','Offer received','Rejected','Withdrawn'];
export function appliedBefore(job, records = readLocal('tracker', [])) {
  return records.find(item => (sentStatuses.includes(item.status) || item.date || item.receipt || item.pack?.confirmation ||
      item.timeline?.some(event=>['Applied','Submission unverified'].includes(event.status))) &&
    (isTracked(job,[item]) || words(item.title) && words(item.title)===words(job.title) &&
      companyKey(item.company)===companyKey(job.company) && samePlace(item.country,job.location)));
}

// Build the next snapshot in memory. An approved send needs to write both
// the documents and its no-retry marker in one storage operation.
function newRecord(job,status,resumeName,score,pack) {
  if (!['Saved','Preparing application','Ready for review'].includes(status) ||
      !job.title?.trim() || !job.company?.trim() || !validJobLink(job.applyUrl)) return;
  const item = {
    ...(pack && {pack:validatePack(pack)}), id:crypto.randomUUID(), title:job.title.trim(), company:job.company.trim(),
    country:(job.location ?? '').slice(0, 400), url:safeHttps(job.applyUrl), resume:resumeName.slice(0, 400),
    sponsorship:sponsorshipLabels[job.sponsorship?.status] ?? '', status,
    date:'', interview:'', followup:'', notes:'', score, recruiter:'', offer:'',
    ...listingFields(job), method:'', failureReason:'', nextAction:'', receipt:'',
  };
  if (item.title.length<=400 && item.company.length<=400) return withTrackerEvent(item,pack?'review':'created');
}

export function trackJob(job, status = 'Saved', resumeName = '', score = '', pack) {
  try {
    const records=readLocal('tracker',[]);
    const item=newRecord(job,status,resumeName,score,pack);
    if (!item) return 'error';
    if (isTracked(job,records)) return 'exists';
    return saveLocal('tracker',[item,...records]) ? 'added' : 'error';
  } catch { return 'error'; }
}

// Opening a reviewed listing may advance an untouched bookmark. Never
// downgrade a later stage or turn a handoff into a confirmed submission.
export function stageReview(records,job,resumeName,score,pack) {
  if (!validJobLink(job.applyUrl)) return 'error';
  const found = records.find(item => isTracked(job,[item]));
  const match = Number.isInteger(score) && score >= 0 && score <= 100 ? String(score) : '';
  if (!found) {
    const item=newRecord(job,'Ready for review',resumeName,match,pack);
    return item ? [item,...records] : 'error';
  }
  if (protectedAttempt(found) || found.pack || !['Saved','Interested',...(pack ? ['Preparing application','Ready for review'] : [])].includes(found.status) || found.date || found.interview || found.offer) return 'exists';
  if (pack && (found.title !== job.title || found.company !== job.company)) return 'exists';
  if (found.url && safeHttps(found.url) !== safeHttps(job.applyUrl) &&
      !(directDestination(job.applyUrl) && canonicalJobUrl(found.url)===canonicalJobUrl(job.applyUrl))) return 'exists';
  const fields=listingFields(job);
  const next = {...found,...(pack && {pack:validatePack(pack)}), url:safeHttps(job.applyUrl), status:'Ready for review', resume:resumeName, score:match,
    source:found.source || fields.source,salary:found.salary || fields.salary};
  return records.map(item=>item===found ? withTrackerEvent(next,'review') : item);
}

export function recordReview(job, resumeName, score, pack) {
  try {
    const next=stageReview(readLocal('tracker',[]),job,resumeName,score,pack);
    if (typeof next==='string') return next;
    return saveLocal('tracker',next) ? 'added' : 'error';
  } catch { return 'error'; }
}

// Only a separate first-person report can advance a website handoff.
// Refuse to replace an outcome or an edit from another tab.
export function recordReportedOutcome(url, report, jobId='') {
  const link = safeHttps(url);
  if ((!link && (!jobId || url!=='')) || !['reviewing','confirmed','unverified'].includes(report)) return false;
  const records = readLocal('tracker', []);
  const matches = records.filter(record => link ? safeHttps(record.url) === link : !record.url && record.pack?.jobId===jobId);
  if (matches.length !== 1 || (jobId && matches[0].pack?.jobId!==jobId) || !outstandingReview(matches[0]) ||
      (matches[0].status!=='Ready for review' && (!jobId || report==='reviewing'))) return false;
  if (report === 'reviewing') {
    // Record the applicant's update without creating a submission date or receipt.
    return saveLocal('tracker',records.map(item => item === matches[0] ? withTrackerEvent(item,'applicant') : item));
  }
  const status = report === 'confirmed' ? 'Applied' : 'Submission unverified';
  return saveLocal('tracker',records.map(item => item === matches[0]
    ? withTrackerEvent({ ...clearProgressFields(item),...(item.pack && report==='confirmed' && {pack:{...item.pack,confirmation:{kind:'applicant',at:new Date().toISOString()}}}),status,date:item.date || localDateKey() },'applicant') : item));
}

// The owner's private service reports what it saw after pressing Submit. Only a
// confirmation page becomes Applied. Never lower a later stage.
export function recordOneTap(job, state, resumeName = '', updated = Date.now(), evidence = '') {
  const target=applyTarget(job.applyUrl);
  const cloud=['greenhouse','ashby'].includes(target?.provider);
  const verified=!cloud || (evidence===target.provider+'-receipt' && Number.isSafeInteger(updated) &&
    updated>0 && Number.isFinite(new Date(updated).getTime()));
  const status = state==='submitted' && verified ? 'Applied' :
    ['submitted','unconfirmed'].includes(state) ? 'Submission unverified' : '';
  if (!status || !target) return false;
  // A title/company/location match is a duplicate warning, never evidence
  // that this specific posting was submitted. Bind by the ATS posting key.
  let records = readLocal('tracker', []);
  const matching = row => applyTarget(row.url)?.key===target.key;
  if (!records.some(matching)) {
    if (isTracked(job,records) || trackJob(job,'Ready for review',resumeName) !== 'added') return false;
    records = readLocal('tracker', []);
  }
  const matches=records.filter(matching);
  const [item]=matches;
  if (matches.length!==1 || item.title!==job.title.trim() || item.company!==job.company.trim() ||
      (item.pack && (item.pack.sourceUrl!==item.url || item.pack.title!==item.title || item.pack.company!==item.company))) return false;
  const when = Number.isFinite(updated) && Number.isFinite(new Date(updated).getTime()) ? new Date(updated) : new Date();
  if (item.pack?.confirmation || (item.pack && !(Date.parse(item.pack.at)<=when.getTime())) ||
      !canReceiveOutcome(item,when.toISOString(),true)) return true;
  const method=['lever','workday'].includes(target.provider) ? 'Laptop report' : 'One-tap Apply';
  const receipt=status==='Applied' && cloud
    ? (target.provider==='greenhouse'?'Greenhouse':'Ashby')+' confirmation observed · '+when.toISOString() : '';
  return saveLocal('tracker',records.map(row => row === item
    ? withTrackerEvent({...clearProgressFields(item),...(receipt && {receipt}),status,date:item.date || localDateKey(when),resume:resumeName || item.resume,method},'cloud') : row));
}

// The saved score is historical. Replacing it is a separate, explicit
// choice limited to an unchanged, unsubmitted local draft. Never substitute
// a new score for the one attached to an attempted delivery.
/** @returns {{previous:string,update?:()=>boolean}|undefined} */
export function compareSavedMatch(job,resumeName,baseId,score) {
  if (!Number.isInteger(score) || score<0 || score>100) return;
  const rows=readLocal('tracker',[]);
  const matches=rows.filter(row=>isTracked(job,[row]));
  const [row]=matches;
  if(matches.length!==1 || row.url!==safeHttps(job.applyUrl) ||
      identity(row.title,row.company,row.country)!==identity(job.title,job.company,job.location?.slice(0,400)) ||
      !row.score || !Number.isFinite(Number(row.score)) || Number(row.score)===score) return;
  const previous={previous:row.score};
  if(!row.id || !resumeName || row.resume!==resumeName || row.status!=='Ready for review' ||
      row.method || row.date || row.interview || row.offer || row.failureReason || row.receipt ||
      !['created','review','match'].includes(readTimeline(row.timeline).at(-1)?.kind) ||
      protectedAttempt(row) || appliedBefore(job,rows) || (row.pack &&
        (!baseId || row.pack.baseId!==baseId || row.pack.sourceUrl!==row.url || !isLocalPreparation(row)))) return previous;
  return {...previous,update:()=>{
    const current=readLocal('tracker',[]);
    if(JSON.stringify(current)!==JSON.stringify(rows)) return false;
    const selected=current[rows.indexOf(row)];
    return saveLocal('tracker',current.map(item=>item===selected ?
      withTrackerEvent({...item,score:String(score)},'match') : item));
  }};
}

// Backfill a missing score only for a single, unchanged target. Do not replace
// a manually entered score, a different version, or a past submission.
function unscoredReview(records,job,resumeName) {
  const matches = records.filter(item => isTracked(job,[item]));
  if (matches.length !== 1) return null;
  const item = matches[0];
  if (!['Saved','Interested','Preparing application','Ready for review'].includes(item.status) ||
      item.date || item.interview || item.offer || item.score || (item.resume && item.resume !== resumeName) ||
      (item.url || '') !== safeHttps(job.applyUrl) ||
      identity(item.title,item.company,item.country) !== identity(job.title,job.company,job.location?.slice(0,400))) return null;
  return item;
}

export function canSaveMatch(job,resumeName) {
  return !!unscoredReview(readLocal('tracker',[]),job,resumeName);
}

export function saveReviewMatch(job,resumeName,score) {
  if (!Number.isInteger(score) || score < 0 || score > 100) return false;
  const records = readLocal('tracker',[]);
  const target = unscoredReview(records,job,resumeName);
  if (!target) return false;
  return saveLocal('tracker',records.map(record => record === target
    ? withTrackerEvent({...record,score:String(score),resume:resumeName.slice(0,400)},'match') : record));
}
