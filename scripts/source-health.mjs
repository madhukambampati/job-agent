// Public source state only. No request URLs, raw exceptions or response text.
import { publicationCutoff } from '../web/lib/publication-window.mjs';
import { isExpired, postedTime } from '../web/lib/jobs.mjs';

function retryTime(value, now) {
  if (!value) return;
  const time = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
  if (time > now && time < 8.64e15) return new Date(time).toISOString();
}

// File ranges and metadata have identical cooldown rules. Never include
// a signed download address or response text in an error.
export function checkResponse(response, source, now) {
  if (response.status < 400) return;
  const failure = new Error(source + ' returned HTTP ' + response.status);
  failure.status = response.status;
  failure.retryAt = retryTime(response.headers.get('Retry-After'), Date.parse(now));
  throw failure;
}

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
export function buildSourceHealth(manifest, jobs, sourceSet, time, failures = {}, rejected = {}) {
  const health = Object.create(null);
  const retained = Object.values(manifest.sourceAttempts ?? {})
    .some(value => postedTime(value) > postedTime(manifest.refreshed) && postedTime(value) <= time);
  for (const {name} of sourceSet) {
    const success = manifest.sourceChecks?.[name];
    const attempt = manifest.sourceAttempts?.[name];
    const failed = Array.isArray(manifest.failedSources) && manifest.failedSources.includes(name);
    const lastSuccess = postedTime(success) <= time ? success : null;
    const lastAttempt = postedTime(attempt) <= time ? attempt : failed ? null : lastSuccess;
    const prior = manifest.sourceHealth?.[name];
    const priorReason = prior?.reason;
    // This count belongs to the last successful catalog, including on a
    // cooldown or a restore. Never propagate raw invalid rows or messages.
    const skipped = rejected[name] ?? (prior?.lastSuccess===lastSuccess ? prior?.rejected : 0);
    const failure = failures[name] ?? prior?.detail ?? priorReason;
    const detail = name==='Remote OK' && ['snapshot-time','snapshot-rollback','invalid-rows','notice','format'].includes(failure) ? failure : null;
    const reason = detail ? 'validation' : failure;
    health[name] = {
      lastSuccess, lastAttempt,
      ...(lastSuccess && Number.isSafeInteger(skipped) && skipped>0 && skipped<=5 ? {rejected:skipped} : {}),
      availability:failed ? 'unavailable' : lastSuccess ? 'available' : 'unknown',
      ...(failed && ['hub-pause','rate-limit','access','http','timeout','request','validation'].includes(reason) ? {reason} : {}),
      ...(failed && detail ? {detail} : {}),
      cached:false, count:0, expiries:{},
    };
  }
  for (const job of jobs) {
    const row = health[job.source];
    if (!row || isExpired(job,time)) continue;
    const cutoff = Math.min(publicationCutoff(job,time), job.expiresAt ? postedTime(job.expiresAt) : Infinity);
    if (!(time < cutoff)) continue;
    row.count++;
    const snapshot = postedTime(job.sourceSnapshot);
    if (snapshot <= time && (!row.oldestVerified || snapshot < postedTime(row.oldestVerified)))
      row.oldestVerified = new Date(snapshot).toISOString();
    row.cached = retained || row.availability !== 'available' || row.lastSuccess !== manifest.refreshed;
    row.expiries[cutoff] = (row.expiries[cutoff] ?? 0) + 1;
  }
  return health;
}
