import {validatePack} from './records.mjs';
import { localDateKey } from './calendar.mjs';
import { readLocal, saveLocal } from './local.mjs';
import { safeHttps, sponsorshipLabels } from './jobs.mjs';

export const trackerStatuses = Object.freeze([
  'Saved','Interested','Preparing application','Ready for review','Human verification required',
  'Applied','Submission unverified','Failed','Recruiter contacted','Assessment','Interview scheduled',
  'Interview completed','Offer received','Rejected','Withdrawn','Closed',
]);
export const timelineKinds = Object.freeze({
  created:'Record created', review:'Review saved', match:'Match saved',
  applicant:'Applicant report', extension:'Extension report', edited:'Record edited',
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

const canonical = url => {
  const value = safeHttps(url);
  if (!value) return '';
  const link = new URL(value);
  link.hash = '';
  for(const key of [...link.searchParams.keys()]) if (/^(?:utm_|ref$|source$|gh_src$)/i.test(key)) link.searchParams.delete(key);
  link.searchParams.sort();
  return link.href.replace(/\/$/,'');
};
const normalize = text => (text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const identity = (title, company, country) => [title, company, country].map(normalize).join('|');

// Review and tracking are separate decisions. This shortcut must never
// infer an employer submission or replace an existing record's status.
export function isTracked(job, records = readLocal('tracker', [])) {
  const url = canonical(job.applyUrl);
  const key = identity(job.title, job.company, job.location?.slice(0, 400));
  return records.some(item => (url && (canonical(item.url) === url || canonical(item.pack?.sourceUrl) === url))
    || key === identity(item.title, item.company, item.country));
}

export function trackJob(job, status = 'Saved', resumeName = '', score = '', pack) {
  if (!['Saved', 'Preparing application', 'Ready for review'].includes(status)
    || !job.title?.trim() || !job.company?.trim() || !validJobLink(job.applyUrl)) return 'error';
  try {
    const records = readLocal('tracker', []);
    if (isTracked(job, records)) return 'exists';
    const item = {
      ...(pack && {pack:validatePack(pack)}), id:crypto.randomUUID(), title:job.title.trim(), company:job.company.trim(),
      country:(job.location ?? '').slice(0, 400), url:safeHttps(job.applyUrl), resume:resumeName.slice(0, 400),
      sponsorship:sponsorshipLabels[job.sponsorship?.status] ?? '', status,
      date:'', interview:'', followup:'', notes:'', score, recruiter:'', offer:'',
      ...listingFields(job), method:'', failureReason:'', nextAction:'', receipt:'',
    };
    if (item.title.length > 400 || item.company.length > 400) return 'error';
    return saveLocal('tracker', [withTrackerEvent(item,pack ? 'review' : 'created'), ...records]) ? 'added' : 'error';
  } catch { return 'error'; }
}

// Opening a reviewed listing may advance an untouched bookmark. Never
// downgrade a later stage or turn a handoff into a confirmed submission.
export function recordReview(job, resumeName, score, pack) {
  if (!validJobLink(job.applyUrl)) return 'error';
  const records = readLocal('tracker', []);
  const found = records.find(item => isTracked(job,[item]));
  const match = Number.isInteger(score) && score >= 0 && score <= 100 ? String(score) : '';
  if (!found) return trackJob(job,'Ready for review',resumeName,match,pack);
  if (found.pack || !['Saved','Interested',...(pack ? ['Preparing application','Ready for review'] : [])].includes(found.status) || found.date || found.interview || found.offer) return 'exists';
  if (pack && (found.title !== job.title || found.company !== job.company)) return 'exists';
  if (found.url && safeHttps(found.url) !== safeHttps(job.applyUrl)) return 'exists';
  const fields=listingFields(job);
  const next = {...found,...(pack && {pack:validatePack(pack)}), url:safeHttps(job.applyUrl), status:'Ready for review', resume:resumeName, score:match,
    source:found.source || fields.source,salary:found.salary || fields.salary};
  return saveLocal('tracker',records.map(item => item === found ? withTrackerEvent(next,'review') : item)) ? 'added' : 'error';
}

// Only a separate first-person report can advance a website handoff.
// Refuse to replace an outcome or an edit from another tab.
export function recordReportedOutcome(url, report, jobId='') {
  const link = safeHttps(url);
  if ((!link && (!jobId || url!=='')) || !['reviewing','confirmed','unverified'].includes(report)) return false;
  const records = readLocal('tracker', []);
  const matches = records.filter(record => link ? safeHttps(record.url) === link : !record.url && record.pack?.jobId===jobId);
  if (matches.length !== 1 || (jobId && matches[0].pack?.jobId!==jobId) || matches[0].status !== 'Ready for review') return false;
  if (report === 'reviewing') {
    // Record the applicant's update without creating a submission date or receipt.
    return saveLocal('tracker',records.map(item => item === matches[0] ? withTrackerEvent(item,'applicant') : item));
  }
  const status = report === 'confirmed' ? 'Applied' : 'Submission unverified';
  return saveLocal('tracker',records.map(item => item === matches[0]
    ? withTrackerEvent({ ...item,...(item.pack && report==='confirmed' && {pack:{...item.pack,confirmation:{kind:'applicant',at:new Date().toISOString()}}}),status,date:item.date || localDateKey() },'applicant') : item));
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
