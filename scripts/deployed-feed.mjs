import { createHash } from 'node:crypto';
import { dedicated } from '../extension/employer-target.mjs';
import { approvedSource } from './employer-source.mjs';
import { readFile, rm } from 'node:fs/promises';
import { countries, postedTime } from '../web/lib/jobs.mjs';
import { boundedText, manifestLimit, pageLimit, publishManifest, refresh, releaseId, writeSegments } from './refresh.mjs';
import { sources, validPosting } from './sources.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { buildSourceHealth } from './source-health.mjs';
import { workerOrigin } from './origin.mjs';

const releasePattern = /^[a-f0-9]{24}$/;
const publication = /^([^<>\p{Cc}\p{Cf}\p{Cs}]{1,120}) via AspirantsForYou \(([a-zA-Z0-9][a-zA-Z0-9_-]{0,62})\)$/u;
const activeSources = now => sources.filter(row=>row.platform!=='careerkit' ||
  (approvedSource(row,now) && approvedSource(row)));

// A withdrawn publication must not prevent every other source refreshing.
// This recognizes *only* a previously normalized first-party posting for
// removal. It never creates a grant, keeps this row or requests its URL.
function retiredPosting(job, source, manifest) {
  const match = publication.exec(job.source);
  if (!match || match[1] !== job.company || job.company !== job.company.trim() ||
      !job.title.trim() || !(postedTime(job.verified)<=postedTime(manifest.refreshed)) ||
      !Array.isArray(manifest.sources) || !manifest.sources.includes(job.source) ||
      manifest.sourceChecks?.[job.source] !== job.verified || job.directEmployer !== true ||
      job.atsUrl !== undefined || job.metadataOnly !== undefined || !job.description.trim() ||
      typeof job.sourceId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(job.sourceId) ||
      typeof job.applyUrl !== 'string' || !URL.canParse(job.applyUrl)) return false;
  const {origin} = new URL(job.applyUrl);
  const id = createHash('sha256').update('careerkit-'+match[2]+':'+job.sourceId).digest('hex').slice(0,24);
  return id === job.id && dedicated(origin,false) && (!source || source.origin === origin) &&
    job.applyUrl === origin+'/jobs/'+job.sourceId;
}

const validJob = job => {
  return job && typeof job.source === 'string' && releasePattern.test(job.id)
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
  const active = activeSources(now);
  const removed = name => publication.test(name) && !active.some(row=>row.name===name);
  const retireLocal = Object.keys(local.sourceChecks ?? {}).some(removed);
  const preferLocal = postedTime(local.refreshed) > postedTime(refreshed);
  if (preferLocal && !retireLocal) return local;
  if (local.release === release && !retireLocal) {
    if (!live.failedSources?.length) return local;
    const restored = { ...local, failedSources:live.failedSources, retryAfter:live.retryAfter, sourceAttempts:live.sourceAttempts,
      sourceHealth:live.sourceHealth };
    await publishManifest(manifestPath,restored);
    return restored;
  }
  const snapshot = preferLocal ? local : live;
  if (!releasePattern.test(snapshot.release) || !(postedTime(snapshot.refreshed)<=now)) throw new Error('Invalid release metadata');
  const pages = snapshot.segments?.worldwide;
  if (!Array.isArray(pages) || !pages.length || pages.length > pageLimit) throw new Error('Invalid worldwide page count');
  const jobs = [];
  const retired = new Set();
  function validated(job) {
    if (!validJob(job)) return false;
    const source=sources.find(item=>item.name===job.source);
    if (removed(job.source) && retiredPosting(job,source,snapshot)) {
      retired.add(job);
      return true;
    }
    return active.includes(source) && validPosting(source,job);
  }
  for (let start = 0; start < pages.length; start += 4) {
    const batch = await Promise.all(pages.slice(start, start + 4).map(async (path, i) => {
      if (path !== snapshot.release + '/worldwide-' + (start + i + 1) + '.json') throw new Error('Invalid worldwide page');
      const rows = preferLocal ? JSON.parse(await readFile(folder + '/' + path,'utf8')) : await read(path, 2_000_000);
      if (!Array.isArray(rows) || !rows.length || rows.length > 40 || !rows.every(validated)) throw new Error('Invalid public listings');
      return rows;
    }));
    jobs.push(...batch.flat());
  }
  if (releaseId(snapshot.refreshed,jobs) !== snapshot.release) throw new Error('Incomplete or inconsistent deployed feed');
  const kept = jobs.filter(job=>!retired.has(job));
  if (!kept.length) throw new Error('No permitted listings to restore');
  const next = kept.length===jobs.length ? snapshot.release : releaseId(snapshot.refreshed,kept);
  const segments = await writeSegments(folder,next,kept);
  const previousRelease = !retireLocal && local.release !== next ? local.release : undefined;
  const restored = { ...snapshot, ...segments, release:next, previousRelease };
  if (kept.length !== jobs.length || Object.keys(snapshot.sourceChecks ?? {}).some(removed)) {
    restored.newestPosted = kept[0].posted;
    for (const key of ['sources','failedSources','staleSources'])
      restored[key] = (snapshot[key] ?? []).filter(name=>!removed(name));
    for (const key of ['sourceChecks','sourceAttempts','retryAfter'])
      restored[key] = Object.fromEntries(Object.entries(snapshot[key] ?? {}).filter(([name])=>!removed(name)));
  }
  restored.sourceHealth = buildSourceHealth(restored,kept,active,now);
  await publishManifest(manifestPath,restored);
  for (const old of [local.release,local.previousRelease]) {
    if (releasePattern.test(old) && old !== next && old !== previousRelease)
      await rm(folder + '/' + old, { recursive:true, force:true });
  }
  return restored;
}

// A new scheduled request or a list older than 100 minutes initiates source
// calls. Other deployments reuse the current release, and each provider's own
// cooldown still applies. No browser request can start the collector.
export async function prepareWorkerFeed({ requestFile = 'feed-request.json', folder = 'public/feed', fetcher = fetch, now, receivedAt = now===undefined ? Date.now : ()=>now } = {}) {
  now ??= Date.now();
  const feed = await restoreDeployed({ folder, fetcher, now });
  const request = await readFile(requestFile, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '{}';
  });
  const requested = postedTime(JSON.parse(request).requestedAt);
  const age = now - postedTime(feed.refreshed);
  if (age >= 100 * 60_000 || (requested > postedTime(feed.refreshed) && requested <= now && now - requested < 60 * 60_000)) {
    await refresh({ scheduled:true, folder, fetcher, receivedAt, sourceSet:activeSources(now), now:new Date(now).toISOString() });
  } else console.log('Using validated public snapshot from ' + feed.refreshed);
}
