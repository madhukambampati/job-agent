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

export function trackJob(job, status = 'Saved', resumeName = '') {
  if (!['Saved', 'Preparing application', 'Ready for review'].includes(status)
    || !job.title?.trim() || !job.company?.trim() || (job.applyUrl && !safeHttps(job.applyUrl))) return 'error';
  try {
    const records = readLocal('tracker', []);
    if (isTracked(job, records)) return 'exists';
    const item = {
      id:crypto.randomUUID(), title:job.title.trim(), company:job.company.trim(),
      country:(job.location ?? '').slice(0, 400), url:safeHttps(job.applyUrl), resume:resumeName.slice(0, 400),
      sponsorship:sponsorshipLabels[job.sponsorship?.status] ?? '', status,
      date:'', interview:'', followup:'', notes:'', score:'', recruiter:'', offer:'',
    };
    if ([item.title, item.company, item.url].some(field => field.length > 400)) return 'error';
    return saveLocal('tracker', [item, ...records]) ? 'added' : 'error';
  } catch { return 'error'; }
}
