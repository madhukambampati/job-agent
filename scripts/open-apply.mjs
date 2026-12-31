// Metadata from a public daily compilation of employer application boards.
// See JOB_SOURCES.md for its license and limits. This file is also bundled
// with the site, so the collector and employer names live elsewhere.
import { postedTime } from '../web/lib/jobs.mjs';
import { publicPosting } from '../extension/posting.mjs';

export const openApplyDataset = 'edwarddgao/open-apply-jobs';
export const openApplySource = Object.freeze({
  id:'open-apply', name:'Open-Apply Jobs', metadataOnly:true, siteOnly:true,
  endpoint:'https://huggingface.co/api/datasets/'+openApplyDataset,
  rights:'https://huggingface.co/datasets/'+openApplyDataset, minMinutes:600, maxPages:1,
});
const day = 86_400_000;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const slugPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;

// Preserve the publisher's exact URL. The platform, tenant and requisition
// in the record must all match it. Tracking queries, redirects and employer
// domains are rejected, never rewritten.
function matches(platform, tenant, id, link) {
  const url = new URL(link);
  if (url.href !== link || url.protocol !== 'https:' || url.username || url.password || url.port || link.includes('#')) return false;
  const path = url.pathname.split('/');
  if (platform === 'workday') {
    return !link.includes('?') && new RegExp('^'+tenant.toLowerCase()+'\\.wd\\d{1,3}\\.myworkdayjobs\\.com$').test(url.hostname)
      && slugPattern.test(path[1]) && url.pathname === '/'+path[1]+id && /^\/job\/[^/]+(?:\/[^/]+)?$/.test(id)
      && publicPosting(link)?.provider === 'Workday';
  }
  if (path[1] !== tenant) return false;
  if (platform === 'greenhouse') return /^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/.test(url.hostname) && /^\d{1,20}$/.test(id)
    && url.pathname === '/'+tenant+'/jobs/'+id && (!link.includes('?') || url.search === '?gh_jid='+id);
  if (link.includes('?') || url.pathname !== '/'+tenant+'/'+id) return false;
  if (platform === 'smartrecruiters') return url.hostname === 'jobs.smartrecruiters.com' && /^[1-9]\d{0,19}$/.test(id)
    && publicPosting(link)?.provider === 'SmartRecruiters';
  if (!uuid.test(id)) return false;
  return platform === 'ashby' ? url.hostname === 'jobs.ashbyhq.com'
    : platform === 'lever' && /^jobs(?:\.eu)?\.lever\.co$/.test(url.hostname);
}

export function validOpenApply(job) {
  const { sourceId, applyUrl, company } = job ?? {};
  if (typeof sourceId !== 'string' || sourceId.length > 400 || typeof applyUrl !== 'string' || applyUrl.length > 500
      || !URL.canParse(applyUrl) || typeof company !== 'string' || !company.trim() || company.length > 120
      || /[<>@\p{C}]/u.test(company)) return false;
  const first = sourceId.indexOf(':'), second = sourceId.indexOf(':', first+1);
  if (first < 1 || second < 0) return false;
  const platform = sourceId.slice(0,first), tenant = sourceId.slice(first+1,second), id = sourceId.slice(second+1);
  if (!slugPattern.test(tenant) || (platform === 'workday' && !/^[A-Za-z0-9_-]+$/.test(tenant))
      || !matches(platform,tenant,id,applyUrl)) return false;
  if (job.id !== undefined || job.verified !== undefined) {
    // Restored rows keep their snapshot, expiry and metadata-only limits.
    const stamp = postedTime(job.sourceSnapshot);
    const index = job.description === undefined && typeof job.detailPath === 'string'
      && /^[a-f0-9]{24}\/[a-z-]{1,45}-[1-9]\d{0,2}\.json$/.test(job.detailPath);
    const posted = job.posted ?? (job.postedDay ? job.postedDay+'T00:00:00Z' : undefined);
    if (!Number.isFinite(stamp) || job.verified !== job.sourceSnapshot || postedTime(job.expiresAt) !== stamp+2*day
        || (!index && job.description !== '') || job.directEmployer !== true || job.metadataOnly !== true
        || (posted !== undefined && (platform === 'lever' || !(postedTime(posted) <= stamp)))) return false;
  }
  return true;
}
