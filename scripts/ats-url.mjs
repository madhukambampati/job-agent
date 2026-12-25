// Public ATS identity resolver. No network requests, URL shorteners, HTML
// parsing or company-name guesses. The extension checks form access separately.
import { directDestination } from '../extension/direct.mjs';
import { sources, validPosting } from './sources.mjs';

// Use only for a URL deliberately supplied by the applicant. A manual URL
// cannot vouch for a feed row and never grants permission to fill or submit.
export function directAtsUrl(url) {
  return directDestination(url)?.destination ?? '';
}

// An application page reached through a job board often carries tracking
// parameters. Keep the public posting identity alone, or nothing.
export function pastedAtsLink(text) {
  if (typeof text!=='string' || text.length>2048 || !URL.canParse(text.trim())) return '';
  const url=new URL(text.trim());
  if (url.protocol!=='https:' || url.username || url.password || url.port) return '';
  return directDestination(url.origin+url.pathname.replace(/\/+$/,''))?.link ?? '';
}

// Preserve applyUrl for source attribution. The validated identity here
// consists of publisher + tenant + requisition, not a matching job title.
// Callers also check the publication window and any employer deadline.
export function resolveAtsUrl(job) {
  if (job?.directEmployer!==true || (job.availability!==undefined && job.availability!=='active')) return '';
  const source=sources.find(row=>row.name===job.source);
  // Snapshot validators also accept partial inputs during normalization.
  // Never grant a route based on one of those incomplete records.
  if (!(source?.direct || source?.metadataOnly || source?.platform)
      || (!source.platform && !job.verified) || !validPosting(source,job)) return '';
  const destination=directAtsUrl(job.applyUrl);
  return job.atsUrl===undefined || job.atsUrl===destination ? destination : '';
}

// Always recompute from the source-validated posting, including cached rows.
// An unverified alias imported into a legacy feed must never grant a redirect.
export function attachAtsUrl(job) {
  const {atsUrl:discarded,...record}=job;
  const atsUrl=resolveAtsUrl(record);
  return atsUrl ? {...record,atsUrl} : record;
}
