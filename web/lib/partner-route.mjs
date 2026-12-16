// Discovery and delivery are separate permissions. An ATS link remains a
// review destination only. A dedicated job needs both current registry entries.
import { partnerFor, validatePartners } from '../../extension/employer-target.mjs';
import { partners, fixture } from '../../extension/partners.mjs';
import { resolveAtsUrl } from '../../scripts/ats-url.mjs';
import { hasPublishedRoute } from '../../scripts/employer-source.mjs';
import { postedTime } from './discovery.mjs';
import { withinPublicationWindow } from './publication-window.mjs';

const registry = validatePartners(partners,fixture);

export function approvedIntakeUrl(job, now=Date.now()) {
  if (!registry.length || job?.directEmployer!==true || job.metadataOnly || job.descriptionTruncated || job.hasDescription===false ||
      job.atsUrl!==undefined || (job.availability!==undefined && job.availability!=='active') ||
      (job.expiresAt!==undefined && !(postedTime(job.expiresAt)>now))) return '';
  if (!hasPublishedRoute(job,now) || !withinPublicationWindow(job,now)) return '';
  if (job.description===undefined ? !job.detailPath : typeof job.description!=='string' || !job.description.trim()) return '';
  return partnerFor(registry,job.applyUrl,job.company,now) ? job.applyUrl : '';
}

// Eligibility for a local review never authorizes a form fill or submission.
export function reviewDestination(job, now=Date.now()) {
  return resolveAtsUrl(job) || approvedIntakeUrl(job,now);
}
