import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { classifyLocation, classifySponsorship, detectSkills, isExpired, postedTime, safeHttps, testingMention } from '../web/lib/jobs.mjs';
import { repairFeedText } from './feed-text.mjs';
import { parseWwr } from './wwr.mjs';
import { collectHimalayas } from './himalayas.mjs';
import { collectRfj } from './rfj.mjs';
import { sources } from './sources.mjs';

const inputLimit = 60_000;
const descriptionLimit = 12_000;

export function plainText(html) {
  return repairFeedText(repairFeedText(String(html ?? '').slice(0, inputLimit))
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|&#x0*a0;/gi, '\u00a0').replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"')).replaceAll('\u00a0', ' ').trim();
}

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 24);
const field = (value, max = 240) => typeof value === 'string' ? repairFeedText(value).trim().slice(0, max) : '';

export function normalizeRemotive(raw, source, now, previous = new Map()) {
  const applyUrl = safeHttps(raw?.url);
  const title = field(raw?.title);
  const company = field(raw?.company_name);
  const sourceId = String(raw?.id ?? '');
  const validId = source.id === 'himalayas' ? sourceId === applyUrl.split('?')[0] && sourceId.length <= 650
    : source.id === 'rfj' ? /^[a-z0-9][a-z0-9-]{0,390}-\d+$/.test(sourceId) : /^\d+$/.test(sourceId);
  if (!applyUrl || new URL(applyUrl).hostname !== source.host || !title || !company || !validId) return null;
  const id = hash(source.id + ':' + sourceId);
  const location = field(raw.candidate_required_location, ['himalayas','rfj'].includes(source.id) ? 4000 : source.id === 'wwr' ? 2000 : 240);
  // A Remote OK API footer contains a per-request tag for the collector,
  // not the applicant. Leave all such instructions on the original listing.
  const rawText = plainText(raw.description);
  const footer = source.id === 'remote-ok' ? rawText.search(/please mention the word\s+\*\*[^\n]{1,160}?\*\* and tag /i) : -1;
  const description = (footer === -1 ? rawText : rawText.slice(0, footer).trimEnd())
    .replace(/[\w.+-]{1,100}@[\w.-]{1,128}\.[a-z]{2,24}\b/gi, '[email on source page]');
  const posted = Number.isFinite(postedTime(raw.publication_date)) ? raw.publication_date : undefined;
  const worldwide = /^(?:worldwide|anywhere|global)(?: remote)?$/i.test(location);
  const skillTerms = detectSkills([title, description, ...(Array.isArray(raw.tags) ? raw.tags.filter(tag => typeof tag === 'string').slice(0, 40) : [])].join(' '));
  const type = field(raw.job_type).toLowerCase().replaceAll('_', '-');
  const level = /\b(?:director|head of|vice president|chief|principal|lead)\b/i.test(title) ? 'leadership'
    : /\b(?:senior|sr\.?|staff)\b/i.test(title) ? 'senior'
    : /\b(?:junior|entry.level|graduate|intern)\b/i.test(title) ? 'entry' : '';
  const job = {
    id, source: source.name, sourceId, title, company, location, countries: worldwide ? [] : classifyLocation(location),
    workplace: 'remote', remoteEligibility: worldwide ? 'worldwide' : location ? 'restricted' : 'unknown',
    industry: field(raw.category), type, level, skills: skillTerms,
    salaryText: field(raw.salary), posted, firstDiscovered: previous.get(id)?.firstDiscovered ?? now, verified: now, availability: 'active',
    description: description.length > descriptionLimit ? description.slice(0, descriptionLimit).replace(/\s+\S*$/, '').trimEnd() : description,
    descriptionTruncated: raw.descriptionTruncated === true || footer !== -1 || description.length > descriptionLimit || raw.description?.length > inputLimit,
    applyUrl, sponsorship: classifySponsorship(description),
    relocation: /\brelocation assistance (?:is )?(?:available|offered|provided)\b/i.test(description) ? 'available' : 'unknown',
  };
  return { ...job, search: [title, company, location, job.industry, ...skillTerms].join(' ').toLowerCase() };
}

export function normalizeRemoteOk(raw, source, now, previous) {
  return normalizeRemotive({
    id: raw?.id,
    title: raw?.position,
    company_name: raw?.company,
    url: raw?.url,
    candidate_required_location: raw?.location,
    description: raw?.description,
    publication_date: raw?.date,
    tags: raw?.tags,
  }, source, now, previous);
}

export function normalizeJobicy(raw, source, now, previous) {
  // Only the free endpoint's original Jobicy listing may be linked.
  const url = safeHttps(raw?.url);
  if (!url || url !== raw.url || !new URL(url).pathname.startsWith('/jobs/' + raw.id + '-')) return null;
  if (raw.expiryDate != null && !Number.isFinite(postedTime(raw.expiryDate))) return null;
  const job = normalizeRemotive({
    id: raw.id, url, title: raw.jobTitle, company_name: raw.companyName,
    candidate_required_location: field(raw.jobGeo).replace(/\s{2,}/g, ' '),
    description: raw.jobDescription, publication_date: raw.pubDate,
    job_type: Array.isArray(raw.jobTypeSlugs) ? raw.jobTypeSlugs[0] : '',
    category: Array.isArray(raw.jobIndustry) ? raw.jobIndustry.filter(item => typeof item === 'string').join(', ') : '',
  }, source, now, previous);
  if (!job) return null;
  if (raw.expiryDate) job.expiresAt = raw.expiryDate;
  const levels = new Map([['director','leadership'], ['senior','senior'], ['midweight','experienced'], ['junior','entry'], ['entry-level','entry']]);
  if (Array.isArray(raw.jobLevelSlugs)) job.level = levels.get(raw.jobLevelSlugs[0]) ?? job.level;
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency, salaryPeriod } = raw;
  const interval = new Map([['yearly','year'], ['monthly','month'], ['hourly','hour']]).get(salaryPeriod);
  if (interval && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)
    && Number.isFinite(min) && min > 0 && Number.isFinite(max) && max >= min) {
    job.salary = { min, max, currency, interval };
    job.salaryText = currency + ' ' + min.toLocaleString('en-US') + '–' + max.toLocaleString('en-US') + ' / ' + interval;
  }
  return job;
}

function normalizeListings(data, source, now, previous) {
  if (source.id === 'wwr') {
    return parseWwr(data).map(raw => {
      const job = normalizeRemotive(raw, source, now, previous);
      if (job && raw.expiresAt) job.expiresAt = raw.expiresAt;
      return job;
    });
  }
  if (source.id === 'jobicy') {
    if (data?.success !== true || !Array.isArray(data.jobs) || data.jobCount !== data.jobs.length || data.jobs.length > 100
        || data.hasMore !== (data.nextCursor !== null)
        || (data.hasMore && (typeof data.nextCursor !== 'string' || !data.nextCursor || data.nextCursor.length > 1024))) {
      throw new Error('Jobicy returned an invalid or incomplete listing collection');
    }
    if (typeof data.friendlyNotice !== 'string' || !/Jobicy is clearly credited/i.test(data.friendlyNotice)
      || !/original job URL/i.test(data.friendlyNotice) || Object.hasOwn(data, 'total_request_cost')) {
      throw new Error('Jobicy public API notice changed and needs review');
    }
    return data.jobs.map(raw => normalizeJobicy(raw, source, now, previous));
  }
  if (source.id === 'remote-ok') {
    if (!Array.isArray(data) || typeof data[0]?.legal !== 'string' || data.length > 1001) {
      throw new Error(source.name + ' returned an invalid listing collection');
    }
    if (!/link back/i.test(data[0].legal) || !/mention Remote OK as a source/i.test(data[0].legal)) {
      throw new Error(source.name + ' API notice changed and needs review');
    }
    return data.slice(1).map(raw => normalizeRemoteOk(raw, source, now, previous));
  }
  if (!Array.isArray(data.jobs) || data.jobs.length > 3000 || (Number.isInteger(data['job-count']) && data['job-count'] !== data.jobs.length)) {
    throw new Error(source.name + ' returned an invalid or incomplete listing collection');
  }
  return data.jobs.map(raw => normalizeRemotive(raw, source, now, previous));
}

export function deduplicate(jobs) {
  const seen = new Set();
  return jobs.filter(job => {
    const key = [job.title, job.company, job.location].map(part => part.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')).join('|');
    if (seen.has(job.id) || seen.has(key)) return false;
    seen.add(job.id);
    seen.add(key);
    return true;
  });
}

export async function boundedText(response, limit = 12_000_000) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Source response had no body');
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) throw new Error('Source response exceeded size limit');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function releaseId(now, jobs) {
  return hash(now + JSON.stringify(jobs));
}

export async function writeSegments(folder, release, jobs) {
  const segmentJobs = { worldwide: jobs, remote: jobs.filter(job => job.workplace === 'remote'), sponsorship: jobs.filter(job => ['available', 'conditional'].includes(job.sponsorship.status)) };
  for (const job of jobs) {
    for (const country of job.countries) (segmentJobs[country] ??= []).push(job);
  }
  const segments = {};
  const indexes = {};
  await mkdir(folder + '/' + release, { recursive: true });
  for (const [key, batch] of Object.entries(segmentJobs)) {
    segments[key] = [];
    const summary = [];
    for (let offset = 0; offset < batch.length; offset += 40) {
      const path = release + '/' + key + '-' + (offset / 40 + 1) + '.json';
      const page = batch.slice(offset, offset + 40);
      await writeFile(folder + '/' + path, JSON.stringify(page));
      segments[key].push(path);
      summary.push(...page.map(({ description, sponsorship, ...job }) => ({
        ...job, sponsorship: { status:sponsorship.status }, detailPath:path, testingMention:testingMention({ description }),
      })));
    }
    if (summary.length) {
      indexes[key] = release + '/' + key + '-search.json';
      await writeFile(folder + '/' + indexes[key], JSON.stringify(summary));
    }
  }
  return { segments, indexes };
}

function retryTime(value, now) {
  if (!value) return;
  const time = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
  if (time > now && time < 8.64e15) return new Date(time).toISOString();
}

async function collect(source, fetcher, now, previous, pause, deadline) {
  const rss = source.id === 'wwr';
  const maxPages = source.maxPages ?? 1;
  let requests = 0;
  async function read(endpoint) {
    if (++requests > maxPages || new URL(endpoint).origin !== new URL(source.endpoint).origin)
      throw new Error(source.name + ' request outside collection budget');
    if (requests > 1) await pause(source.spacing ?? 500);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('Public collection time limit reached');
    const response = await fetcher(endpoint, { redirect:'error', signal:AbortSignal.timeout(Math.min(remaining, 20_000)),
      headers:{ Accept:rss ? 'application/rss+xml, application/xml' : 'application/json' } });
    if (!response.ok) {
      const failure = new Error(source.name + ' returned HTTP ' + response.status);
      failure.retryAt = retryTime(response.headers.get('Retry-After'), Date.parse(now));
      throw failure;
    }
    return rss ? boundedText(response, 4_000_000) : JSON.parse(await boundedText(response));
  }
  const active = job => !isExpired(job, Date.parse(now)) && !(postedTime(job.posted) > Date.parse(now));
  const adapter = { himalayas:collectHimalayas, rfj:collectRfj }[source.id];
  if (adapter) {
    const rows = (await adapter({source, now, previous, read, normalize:normalizeRemotive})).filter(active);
    if (!rows.length) throw new Error(source.name + ' returned an empty catalog');
    return rows;
  }
  const rows = [];
  let endpoint = source.endpoint;
  const seen = new Set();
  for (let page = 0; page < maxPages; page++) {
    const data = await read(endpoint);
    const normalized = normalizeListings(data, source, now, previous);
    if (!normalized.length || normalized.some(job => !job)) throw new Error(source.name + ' returned an invalid listing or empty response');
    rows.push(...normalized.filter(active));
    if (source.id !== 'jobicy' || !data.nextCursor) break;
    if (seen.has(data.nextCursor)) throw new Error('Jobicy returned a repeated cursor');
    seen.add(data.nextCursor);
    const next = new URL(source.endpoint);
    next.searchParams.set('cursor', data.nextCursor);
    endpoint = next.href;
  }
  if (!rows.length) throw new Error(source.name + ' returned no active listings');
  return rows;
}

export async function refresh({ fetcher = fetch, folder = 'public/feed', now = new Date().toISOString(), sourceSet = sources, scheduled = false, pause = wait } = {}) {
  const started = Date.now();
  const manifestPath = folder + '/index.json';
  const old = JSON.parse(await readFile(manifestPath, 'utf8'));
  const previous = new Map();
  for (const path of old.segments.worldwide ?? []) {
    for (const job of JSON.parse(await readFile(folder + '/' + path, 'utf8'))) previous.set(job.id, job);
  }
  const collected = [];
  const sourceChecks = {}, sourceAttempts = {}, retryAfter = {}, failedSources = [];
  const time = Date.parse(now);
  let successes = 0, attempts = 0;
  for (const source of sourceSet) {
    const name = source.name;
    const cached = [...previous.values()].filter(job => job.source === name && !isExpired(job, time));
    const last = old.sourceChecks?.[name] ?? cached[0]?.verified;
    const attempt = old.sourceAttempts?.[name] ?? last;
    if (last) sourceChecks[name] = last;
    if (scheduled && (time - Date.parse(attempt) < source.minMinutes * 60_000 || time < Date.parse(old.retryAfter?.[name]))) {
      sourceAttempts[name] = attempt;
      if (old.retryAfter?.[name]) retryAfter[name] = old.retryAfter[name];
      if (old.failedSources?.includes(name)) failedSources.push(name);
      collected.push(...cached);
      continue;
    }
    attempts++;
    sourceAttempts[name] = now;
    try {
      // Commit a provider only after all its pages validate.
      collected.push(...await collect(source, fetcher, now, previous, pause, started + 180_000));
      sourceChecks[name] = now;
      successes++;
    } catch (error) {
      if (!scheduled) throw error;
      console.warn('Keeping the previous listings for ' + name);
      if (error.retryAt) retryAfter[name] = error.retryAt;
      failedSources.push(name);
      collected.push(...cached);
    }
  }
  if (scheduled && !successes) {
    if (attempts) {
      if (!previous.size) throw new Error('No active listings to preserve');
      // Record provider cooldowns even during a complete outage. Leave the
      // release, all pages and the last successful check time untouched.
      const pending = manifestPath + '.' + randomUUID() + '.next';
      await writeFile(pending, JSON.stringify({ ...old, sourceAttempts, failedSources, retryAfter }, null, 2) + '\n');
      await rename(pending, manifestPath);
    }
    return { release:old.release, jobs:[...previous.values()], unchanged:true };
  }
  if (!collected.length) throw new Error('No active listings to publish');
  const timestamp = job => job.posted ? postedTime(job.posted) : -Infinity;
  const jobs = deduplicate(collected).sort((a, b) => timestamp(b) - timestamp(a) || a.id.localeCompare(b.id));
  const release = releaseId(now, jobs);
  const { segments, indexes } = await writeSegments(folder, release, jobs);
  const manifest = {
    refreshed:now, newestPosted:jobs[0].posted, release, previousRelease:old.release,
    sources:Object.keys(sourceChecks), sourceChecks, sourceAttempts, failedSources, retryAfter, segments, indexes,
  };
  const pending = manifestPath + '.' + randomUUID() + '.next';
  await writeFile(pending, JSON.stringify(manifest, null, 2) + '\n');
  await rename(pending, manifestPath);
  if (old.previousRelease && old.previousRelease !== old.release && old.previousRelease !== release && /^[a-f0-9]{24}$/.test(old.previousRelease)) {
    await rm(folder + '/' + old.previousRelease, { recursive:true, force:true }).catch(error => {
      console.warn('Could not prune the superseded feed directory:', error.code);
    });
  }
  console.log('Published %d listings in %d ms', jobs.length, Date.now() - started);
  return { jobs, release, previousRelease: old.release, olderRelease: old.previousRelease };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await refresh({ sourceSet:sources.filter(source => !source.siteOnly) }).catch(error => {
    console.error('Feed refresh failed. The previous manifest remains available.', error.message);
    process.exitCode = 1;
  });
}
