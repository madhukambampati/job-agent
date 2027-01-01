// Discovery retention only. A publisher may still advertise an older opening.
// Keep this separate from employer deadlines, saved jobs and Tracker records.
import { postedTime } from './discovery.mjs';

const day = 86_400_000;
// This daily file is rebuilt from the employers' own boards, so an older link
// that is still in it is still listed there. The collector decides which older
// roles to keep, and the two-day check below still retires a missing one.
const boardSnapshot = 'Open-Apply Jobs';

// A compact entry carries a detail path and omits its description. Only an
// explicit absence flag (or an empty full record) makes it link-only.
export function publicationCutoff(job, now = Date.now()) {
  const verified = postedTime(job?.verified);
  if (!(verified <= now)) return NaN;
  const linkOnly = job.metadataOnly || job.hasDescription === false ||
    (typeof job.description === 'string' ? !job.description.trim() : !job.detailPath);
  const undated = job.posted == null && job.postedDay == null;
  if (undated) return verified + 2 * day;

  // Calendar-only dates determine a day bucket, never a posting timestamp.
  if (job.posted == null && typeof job.postedDay !== 'string') return NaN;
  const posted = postedTime(job.posted ?? job.postedDay + 'T00:00:00Z');
  if (!(posted <= verified)) return NaN;
  return linkOnly
    ? Math.min(verified + 2 * day, posted + (job.source === boardSnapshot ? 180 : 30) * day)
    : Math.min(verified + 7 * day, posted + 90 * day);
}

export function withinPublicationWindow(job, now = Date.now()) {
  return now < publicationCutoff(job, now);
}
