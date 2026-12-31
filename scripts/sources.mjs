import { jobtechSource, validJobtech } from './jobtech.mjs';
import { storesignalSource, validStoresignal } from './storesignal.mjs';
import { openApplySource, validOpenApply } from './open-apply.mjs';
import { edmontonSource, validEdmonton } from './edmonton.mjs';
import { cleanfeedsSource, validCleanfeeds } from './cleanfeeds.mjs';
import { himalayasSource } from './himalayas.mjs';
import { rfjSource } from './rfj.mjs';
import { employerSources, validEmployerPosting } from './employer-source.mjs';

if (employerSources.length > 3) throw new Error('Review employer collection limits before adding more boards');

export const sources = [
  { id: 'remotive', minMinutes: 370, name: 'Remotive', endpoint: 'https://remotive.com/api/remote-jobs', host: 'remotive.com', rights: 'https://remotive.com/remote-jobs/api' },
  { id: 'remote-ok', minMinutes: 110, name: 'Remote OK', endpoint: 'https://remoteok.com/api', host: 'remoteok.com', rights: 'https://remoteok.com/faq' },
  { id: 'jobicy', name: 'Jobicy', endpoint: 'https://jobicy.com/api/jobs', host: 'jobicy.com', rights: 'https://jobicy.com/jobs-rss-feed', maxPages: 15, minMinutes: 70 },
  { id: 'wwr', name: 'We Work Remotely', endpoint: 'https://weworkremotely.com/remote-jobs.rss', host: 'weworkremotely.com', rights: 'https://weworkremotely.com/remote-job-rss-feed', minMinutes: 70 },
  // First-party display only. Never include their rows in a Git snapshot.
  { ...himalayasSource, siteOnly:true },
  { ...rfjSource, siteOnly:true },
  cleanfeedsSource,
  edmontonSource,
  storesignalSource,
  openApplySource,
  jobtechSource,
  ...employerSources,
];

// Use the same source/tenant/path checks for newly fetched and restored rows.
// Nothing here follows a link, resolves redirects or contacts an employer.
export function validPosting(source, job) {
  if (!source || !job || source.name !== job.source || typeof job.applyUrl !== 'string' || job.applyUrl.length>800) return false;
  const {applyUrl,sourceId} = job;
  if (source.id==='cleanfeeds') return validCleanfeeds(job);
  if (source.id==='edmonton') return validEdmonton(job);
  if (source.id==='storesignal') return validStoresignal(job);
  if (source.id==='open-apply') return validOpenApply(job);
  if (source.id==='jobtech') return validJobtech(job);
  if (source.platform) return job.company === source.company && validEmployerPosting(source,sourceId,applyUrl);
  if (!URL.canParse(applyUrl)) return false;
  const url = new URL(applyUrl);
  if (url.href !== applyUrl || url.origin !== 'https://'+source.host || url.username || url.password || url.hash
      || /%(?:00|0a|0d|2f|5c)/i.test(url.pathname)) return false;
  if (source.id==='himalayas') return /^https:\/\/himalayas\.app\/companies\/[a-z0-9_-]+\/jobs\/[a-z0-9_.%-]+$/i.test(sourceId)
    && (applyUrl === sourceId || applyUrl === sourceId+'?utm_source=api');
  if (source.id==='rfj') return /^\/(?:companies\/[a-z0-9-]+\/)?jobs\/[a-z0-9-]+-\d+$/.test(url.pathname)
    && url.pathname.split('/').at(-1) === sourceId && !url.search;
  if (!/^\d+$/.test(sourceId)) return false;
  if (source.id==='wwr') return /^\/remote-jobs\/[a-z0-9-]{1,240}$/.test(url.pathname)
    && (!url.search || /^\?utm_source=rss&utm_medium=feed&utm_campaign=[a-z0-9-]{1,120}$/.test(url.search));
  if (url.search) return false;
  if (source.id==='jobicy') return url.pathname.startsWith('/jobs/'+sourceId+'-') && !url.pathname.slice(6).includes('/');
  return ['remote-ok','remotive'].includes(source.id) && /^\/(?:remote-)?jobs\/[^?#]+$/.test(url.pathname);
}
