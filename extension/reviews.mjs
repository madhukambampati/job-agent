import { applicationUrl } from './lib.mjs';

const normalize = value => value?.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

// Never persist the active tab's query, fragment or browser history. Keep the
// reviewed employer path and, only if opted in, the public Tracker link.
export function jobPath(url) {
  const checked = applicationUrl(url);
  if (!checked) return '';
  const { origin, pathname } = new URL(checked);
  return origin + (pathname.replace(/\/+$/, '') || '/');
}

export function priorReview(queue, url, application, posting) {
  const paths = [jobPath(url), jobPath(posting)].filter(Boolean);
  return queue.find(row => row.assisted || ['confirmed','unverified'].includes(row.status)
    ? paths.includes(jobPath(row.url)) || paths.includes(row.employerPath) ||
      (application && row.company && normalize(row.company) === normalize(application.company) &&
        normalize(row.title) === normalize(application.title))
    : false);
}

// Serialize with the options page. Claim a review *before* writing a field.
// Closing the popup during execution leaves a review, never an assumed success.
export async function claimReview({ url, application, posting, auto }) {
  return navigator.locks.request('careerkit-review-queue', async () => {
    const { queue = [], paused, session = { opened:0, limit:5 } } = await chrome.storage.local.get(['queue','paused','session']);
    if (priorReview(queue, url, application, posting)) return 'Already tracked. Check your outcome before applying again.';
    if (!auto) return '';
    if (paused || session.opened >= session.limit) return 'Resume the queue or start a new review session in settings.';
    if (queue.some(entry => entry.status === 'review')) return 'Finish the current application review first.';
    const employerPath = jobPath(url);
    const link = posting || employerPath;
    if (queue.length >= 300 || queue.some(entry => [jobPath(link), employerPath].includes(jobPath(entry.url)))) {
      return 'Check the review queue. This job is queued or the queue is full.';
    }
    const record = { id:crypto.randomUUID(), title:application.title, company:application.company,
      url:link, employerPath, assisted:true, status:'review' };
    await chrome.storage.local.set({ queue:[...queue, record], session:{ ...session, opened:session.opened + 1 } });
    return '';
  });
}

export async function recordOutcome(record, outcome) {
  return navigator.locks.request('careerkit-review-queue', async () => {
    const { queue = [] } = await chrome.storage.local.get('queue');
    const match = queue.find(entry => entry.assisted && entry.id === record.id);
    if (!match || match.status !== record.status) return false;
    if (match.status === 'review' && ['unverified','confirmed','cancel'].includes(outcome) ||
        match.status === 'unverified' && outcome === 'confirmed') {
      const next = outcome === 'cancel' ? queue.filter(entry => entry !== match)
        : queue.map(entry => entry === match ? { ...entry, status:outcome } : entry);
      await chrome.storage.local.set({ queue:next });
      return true;
    }
    return false;
  });
}
