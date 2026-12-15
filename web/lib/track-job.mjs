import { localDateKey } from './calendar.mjs';
import { readLocal, saveLocal } from './local.mjs';
import { safeHttps, sponsorshipLabels } from './jobs.mjs';

const normalize = text => (text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const identity = (title, company, country) => [title, company, country].map(normalize).join('|');

// Review and tracking are separate decisions. This shortcut must never
// infer an employer submission or replace an existing record's status.
export function isTracked(job, records = readLocal('tracker', [])) {
  const url = safeHttps(job.applyUrl);
  const key = identity(job.title, job.company, job.location?.slice(0, 400));
  return records.some(item => (url && safeHttps(item.url) === url)
    || key === identity(item.title, item.company, item.country));
}

export function trackJob(job, status = 'Saved', resumeName = '', score = '') {
  if (!['Saved', 'Preparing application', 'Ready for review'].includes(status)
    || !job.title?.trim() || !job.company?.trim() || (job.applyUrl && !safeHttps(job.applyUrl))) return 'error';
  try {
    const records = readLocal('tracker', []);
    if (isTracked(job, records)) return 'exists';
    const item = {
      id:crypto.randomUUID(), title:job.title.trim(), company:job.company.trim(),
      country:(job.location ?? '').slice(0, 400), url:safeHttps(job.applyUrl), resume:resumeName.slice(0, 400),
      sponsorship:sponsorshipLabels[job.sponsorship?.status] ?? '', status,
      date:'', interview:'', followup:'', notes:'', score, recruiter:'', offer:'',
    };
    if ([item.title, item.company, item.url].some(field => field.length > 400)) return 'error';
    return saveLocal('tracker', [item, ...records]) ? 'added' : 'error';
  } catch { return 'error'; }
}

// Opening a reviewed listing may advance an untouched bookmark. Never
// downgrade a later stage or turn a handoff into a confirmed submission.
export function recordReview(job, resumeName, score) {
  const records = readLocal('tracker', []);
  const found = records.find(item => isTracked(job,[item]));
  const match = Number.isInteger(score) && score >= 0 && score <= 100 ? String(score) : '';
  if (!found) return trackJob(job,'Ready for review',resumeName,match);
  if (!['Saved','Interested'].includes(found.status) || found.date || found.interview || found.offer) return 'exists';
  if (found.url && safeHttps(found.url) !== safeHttps(job.applyUrl)) return 'exists';
  const next = {...found, url:safeHttps(job.applyUrl), status:'Ready for review', resume:resumeName, score:match};
  return saveLocal('tracker',records.map(item => item === found ? next : item)) ? 'added' : 'error';
}

// Only a separate first-person report can advance a website handoff.
// Refuse to replace an outcome or an edit from another tab.
export function recordReportedOutcome(url, report) {
  const link = safeHttps(url);
  if (!link || !['confirmed','unverified'].includes(report)) return false;
  const records = readLocal('tracker', []);
  const matches = records.filter(record => safeHttps(record.url) === link);
  if (matches.length !== 1 || matches[0].status !== 'Ready for review') return false;
  const status = report === 'confirmed' ? 'Applied' : 'Submission unverified';
  return saveLocal('tracker',records.map(item => item === matches[0]
    ? { ...item,status,date:item.date || localDateKey() } : item));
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
    ? {...record,score:String(score),resume:resumeName.slice(0,400)} : record));
}
