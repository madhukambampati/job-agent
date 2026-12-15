import { postedTime } from '../web/lib/jobs.mjs';

// Public Job Opportunities, City of Edmonton open data. The job description
// and application form are outside this dataset and are never requested.
export const edmontonSource = Object.freeze({
  id:'edmonton', name:'City of Edmonton', host:'recruitment.edmonton.ca',
  metadataOnly:true, siteOnly:true, maxPages:1, minMinutes:360,
  endpoint:'https://data.edmonton.ca/resource/7kmt-35ac.json',
  rights:'https://data.edmonton.ca/stories/s/Open-Government-Licence-Edmonton/msh8-if28/',
});

const jobPath = /^https:\/\/recruitment\.edmonton\.ca\/job\/CITYA000C([1-9]\d{0,9})EXTERNALENUS\/[a-zA-Z0-9-]{1,240}$/;
const tracking = '?utm_source=indeed&utm_medium=phenom-feeds';
const day = 86_400_000;
const localDay = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Edmonton',dateStyle:'short'});

export function validEdmonton(job) {
  if (job?.source !== edmontonSource.name || job.company !== edmontonSource.name
    || typeof job.sourceId !== 'string' || typeof job.applyUrl !== 'string'
    || jobPath.exec(job.applyUrl)?.[1] !== job.sourceId) return false;
  // normalizeRemotive first checks the identity only. Once saved, require the
  // same source scope and enforce the expiry ceiling on every cache restore.
  if (job.id === undefined && job.verified === undefined) return true;
  const verified = postedTime(job.sourceSnapshot);
  const expires = postedTime(job.expiresAt);
  return Number.isFinite(verified) && job.verified === job.sourceSnapshot
    && expires > verified && expires <= verified + day
    && (job.description === '' || (job.description === undefined && typeof job.detailPath === 'string' && !!job.detailPath))
    && job.metadataOnly === true && job.directEmployer === true && job.posted === undefined
    && label(job.title) && label(job.industry)
    && validDay(job.postedDay) && job.postedDay <= localDay.format(verified)
    && job.location === 'Edmonton, Alberta, Canada';
}

function requireField(ok) {
  if (!ok) throw new Error('Invalid or incomplete Edmonton job catalog');
}
function label(value) {
  return typeof value === 'string' && value.trim() && value.length <= 240 && !/[<>@\p{C}\uFFFD]|https?:\/\//iu.test(value);
}
function validDay(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(postedTime(value+'T00:00:00Z'));
}

// A cache cutoff is not an advertised deadline. If the City supplies a
// calendar closing date without a time, stop showing it before that day.
// UTC midnight precedes Edmonton midnight in both summer and winter.
function cutoff(closing, verified) {
  const limit = verified + day;
  if (closing == null || closing === '') return limit;
  const deadline = validDay(closing) ? postedTime(closing+'T00:00:00Z') : postedTime(closing);
  requireField(Number.isFinite(deadline));
  return Math.min(limit,deadline);
}

export async function collectEdmonton({source, now, previous, read, normalize}) {
  requireField(source?.id === edmontonSource.id && source.name === edmontonSource.name
    && source.endpoint === edmontonSource.endpoint && source.metadataOnly === true);
  const verified = postedTime(now);
  requireField(Number.isFinite(verified));
  const today = localDay.format(verified);
  const data = await read(edmontonSource.endpoint);
  // Reject unusually large snapshots well below Socrata's default 1,000
  // row truncation boundary. A valid empty catalog retires past postings.
  requireField(Array.isArray(data) && data.length <= 250);
  const jobs = [], seen = new Set();
  for (const row of data) {
    requireField(row && typeof row.reqid === 'string' && !seen.has(row.reqid)
      && row.reference_number === 'CITYA000C'+row.reqid+'EXTERNALENUS'
      && row.company === 'City Of Edmonton' && row.city === 'Edmonton'
      && row.province === 'Alberta' && row.country === 'Canada'
      && label(row.title) && label(row.category) && label(row.job_type)
      && typeof row.url === 'string' && row.url.length <= 400
      && validDay(row.posted_date));
    // Remove only the known marketing tags. Unknown parameters, encoded
    // path segments and mismatches between the URL and posting ID fail closed.
    const url = row.url.endsWith(tracking) ? row.url.slice(0,-tracking.length) : row.url;
    requireField(jobPath.exec(url)?.[1] === row.reqid);
    seen.add(row.reqid);
    const expires = cutoff(row.closingdate,verified);
    if (expires <= verified || row.posted_date > today) continue;
    const job = normalize({
      id:row.reqid, url, company_name:edmontonSource.name, title:row.title,
      candidate_required_location:[row.city,row.province,row.country].join(', '),
      category:row.category, description:'',
      job_type:row.job_type === 'Permanent and Temporary Positions' ? 'mixed' : row.job_type,
      expires_at:new Date(expires).toISOString(),
    },source,now,previous);
    requireField(job);
    // The City publishes calendar days, not exact posting times. Preserve
    // the date separately so the 24-hour filter never invents an instant.
    const listing = {...job,postedDay:row.posted_date,sourceSnapshot:now};
    requireField(validEdmonton(listing));
    jobs.push(listing);
  }
  return jobs;
}
