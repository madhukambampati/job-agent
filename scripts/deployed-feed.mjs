import { readFile, rm } from 'node:fs/promises';
import { countries, postedTime } from '../web/lib/jobs.mjs';
import { boundedText, manifestLimit, publishManifest, refresh, releaseId, writeSegments } from './refresh.mjs';
import { sources, validPosting } from './sources.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { buildSourceHealth } from './source-health.mjs';
import { workerOrigin } from './origin.mjs';

const releasePattern = /^[a-f0-9]{24}$/;
const validJob = job => {
  const source = sources.find(item => item.name === job?.source);
  return validPosting(source,job) && releasePattern.test(job.id)
    && (job.atsUrl===undefined || (job.atsUrl && job.atsUrl===resolveAtsUrl(job)))
    && Array.isArray(job.countries) && job.countries.every(key => countries.has(key) && key !== 'worldwide')
    && ['title','company','description','location'].every(key => typeof job[key] === 'string')
    && Number.isFinite(postedTime(job.verified)) && job.availability === 'active';
};

// Every Workers build has a clean checkout. Restore only verified public data
// from this deployment. Never follow links or file names supplied by a feed.
export async function restoreDeployed({ folder = 'public/feed', fetcher = fetch, now = Date.now() } = {}) {
  const manifestPath = folder + '/index.json';
  const local = JSON.parse(await readFile(manifestPath, 'utf8'));
  async function read(path, limit) {
    const response = await fetcher(workerOrigin + '/feed/' + path, {
      redirect:'error', signal:AbortSignal.timeout(15_000), cache:'no-store',
    });
    if (!response.ok) throw new Error('Previous deployment unavailable, HTTP ' + response.status);
    return JSON.parse(await boundedText(response, limit));
  }
  const live = await read('index.json', manifestLimit);
  const { release, refreshed } = live;
  if (!releasePattern.test(release) || !(postedTime(refreshed) <= now)) throw new Error('Invalid release metadata');
  if (postedTime(local.refreshed) > postedTime(refreshed)) return local;
  if (local.release === release) {
    if (!live.failedSources?.length) return local;
    const restored = { ...local, failedSources:live.failedSources, retryAfter:live.retryAfter, sourceAttempts:live.sourceAttempts,
      sourceHealth:live.sourceHealth };
    await publishManifest(manifestPath,restored);
    return restored;
  }
  const pages = live.segments?.worldwide;
  if (!Array.isArray(pages) || !pages.length || pages.length > 150) throw new Error('Invalid worldwide page count');
  const jobs = [];
  for (let start = 0; start < pages.length; start += 4) {
    const batch = await Promise.all(pages.slice(start, start + 4).map(async (path, i) => {
      if (path !== release + '/worldwide-' + (start + i + 1) + '.json') throw new Error('Invalid worldwide page');
      const rows = await read(path, 2_000_000);
      if (!Array.isArray(rows) || !rows.length || rows.length > 40 || !rows.every(validJob)) throw new Error('Invalid public listings');
      return rows;
    }));
    jobs.push(...batch.flat());
  }
  if (releaseId(refreshed, jobs) !== release) throw new Error('Incomplete or inconsistent deployed feed');
  const segments = await writeSegments(folder, release, jobs);
  const restored = { ...live, ...segments, previousRelease:local.release };
  restored.sourceHealth = buildSourceHealth(restored,jobs,sources,now);
  await publishManifest(manifestPath,restored);
  if (releasePattern.test(local.previousRelease) && local.previousRelease !== release && local.previousRelease !== local.release) {
    await rm(folder + '/' + local.previousRelease, { recursive:true, force:true });
  }
  return restored;
}

// Only a new scheduled request initiates source calls. Ordinary deployments
// reuse the current release. No browser request can start the collector.
export async function prepareWorkerFeed({ requestFile = 'feed-request.json', folder = 'public/feed', fetcher = fetch, now = Date.now() } = {}) {
  const feed = await restoreDeployed({ folder, fetcher, now });
  const request = await readFile(requestFile, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '{}';
  });
  const requested = postedTime(JSON.parse(request).requestedAt);
  if (requested > postedTime(feed.refreshed) && requested <= now && now - requested < 60 * 60_000) {
    await refresh({ scheduled:true, folder, fetcher, now:new Date(now).toISOString() });
  } else console.log('Using validated public snapshot from ' + feed.refreshed);
}
