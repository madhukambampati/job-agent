import { postedTime } from './jobs.mjs';

const record = value => value && typeof value==='object' && !Array.isArray(value) ? value : {};
const list = value => Array.isArray(value) ? value : [];
const date = value => Number.isFinite(postedTime(value)) ? value : null;
const labels = new Map([
  ['hub-pause','Check paused because the shared provider reached its request limit'],
  ['snapshot-time','Invalid or outdated snapshot time'], ['snapshot-rollback','Snapshot older than the previous one'],
  ['notice','Source terms need review'], ['format','Unexpected listing format'], ['invalid-rows','Too many invalid listings'],
  ['rate-limit','Request limit reached'], ['access','Access refused'],
  ['http','Source returned an error'], ['timeout','Request timed out'],
  ['request','Connection failed'], ['validation','Response could not be verified'],
]);

// An outage may change the health report without changing the release digest.
export function latestSourceAttempt(manifest) {
  let latest = 0;
  for (const value of Object.values(record(manifest?.sourceAttempts))) {
    const time = postedTime(value);
    if (time > latest) latest = time;
  }
  return latest;
}

function remaining(row, now) {
  if (!Number.isInteger(row.count) || row.count<0 || row.count>6000) return null;
  let total = row.count, scheduled = 0;
  for (const [at,n] of Object.entries(record(row.expiries))) {
    if (!/^\d{1,15}$/.test(at) || !Number.isInteger(n) || n<1) return null;
    scheduled += n;
    if (scheduled > row.count) return null;
    if (Number(at) <= now) total -= n;
  }
  return total;
}

// Older releases report only successful checks, sometimes with a failure
// list. Never infer a job count from page lengths or refetch the world feed.
export function sourceHealthRows(manifest, now = Date.now()) {
  const health = record(manifest?.sourceHealth), checks = record(manifest?.sourceChecks);
  const attempts = record(manifest?.sourceAttempts), failed = list(manifest?.failedSources);
  const names = new Set([...Object.keys(health),...Object.keys(checks),...Object.keys(attempts),
    ...list(manifest?.sources),...failed]);
  const rows = [];
  for (const name of names) {
    if (rows.length>=50) break;
    if (typeof name!=='string' || !name.trim() || name.length>120 || /[<>\p{C}]/u.test(name)) continue;
    const row = record(health[name]);
    const unavailable = failed.includes(name) || row.availability==='unavailable';
    const lastSuccess = date(checks[name]) ?? date(row.lastSuccess);
    const lastAttempt = date(attempts[name]) ?? date(row.lastAttempt) ?? (unavailable ? null : lastSuccess);
    const stale = lastSuccess && now-postedTime(lastSuccess)>=86_400_000;
    const status = unavailable ? 'Unavailable' : !lastSuccess ? 'Unknown' : stale ? 'Stale' : 'Available';
    const count = remaining(row,now);
    const cached = count===null ? null : count>0 && (unavailable || Boolean(stale) || row.cached===true);
    const retryAfter = date(record(manifest?.retryAfter)[name]);
    rows.push({name,lastSuccess,lastAttempt,status,count,cached,
      ...(unavailable && postedTime(retryAfter)>now && {retryAfter}),
      ...(Number.isInteger(row.rejected) && row.rejected>0 && row.rejected<=6000 && {rejected:row.rejected}),
      ...(date(row.oldestVerified) && postedTime(row.oldestVerified)<=now && {oldestVerified:row.oldestVerified}),
      reason:unavailable ? (labels.get(row.detail) ?? labels.get(row.reason)) : undefined,
      legacy:!Object.hasOwn(health,name)});
  }
  return rows;
}
