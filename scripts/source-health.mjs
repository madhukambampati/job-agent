// Public source state only. No request URLs, raw exceptions or response text.
import { publicationCutoff } from '../web/lib/publication-window.mjs';
import { isExpired, postedTime } from '../web/lib/jobs.mjs';

export function failureReason(error) {
  if (error?.status === 429) return 'rate-limit';
  if (error?.status === 401 || error?.status === 403) return 'access';
  if (error?.status >= 400) return 'http';
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError'
      || error?.message === 'Public collection time limit reached') return 'timeout';
  if (error instanceof TypeError) return 'request';
  return 'validation';
}

// Build counts from the final worldwide release, after deduplication. Small
// expiry buckets let the browser subtract both closures and aged listings
// without fetching an index. The local cutoff is never an employer deadline.
export function buildSourceHealth(manifest, jobs, sourceSet, time, failures = {}) {
  const health = Object.create(null);
  const retained = Object.values(manifest.sourceAttempts ?? {})
    .some(value => postedTime(value) > postedTime(manifest.refreshed) && postedTime(value) <= time);
  for (const {name} of sourceSet) {
    const success = manifest.sourceChecks?.[name];
    const attempt = manifest.sourceAttempts?.[name];
    const failed = Array.isArray(manifest.failedSources) && manifest.failedSources.includes(name);
    const lastSuccess = postedTime(success) <= time ? success : null;
    const lastAttempt = postedTime(attempt) <= time ? attempt : failed ? null : lastSuccess;
    const priorReason = manifest.sourceHealth?.[name]?.reason;
    const reason = failures[name] ?? priorReason;
    health[name] = {
      lastSuccess, lastAttempt,
      availability:failed ? 'unavailable' : lastSuccess ? 'available' : 'unknown',
      ...(failed && ['rate-limit','access','http','timeout','request','validation'].includes(reason) ? {reason} : {}),
      cached:false, count:0, expiries:{},
    };
  }
  for (const job of jobs) {
    const row = health[job.source];
    if (!row || isExpired(job,time)) continue;
    const cutoff = Math.min(publicationCutoff(job,time), job.expiresAt ? postedTime(job.expiresAt) : Infinity);
    if (!(time < cutoff)) continue;
    row.count++;
    row.cached = retained || row.availability !== 'available' || row.lastSuccess !== manifest.refreshed;
    row.expiries[cutoff] = (row.expiries[cutoff] ?? 0) + 1;
  }
  return health;
}
