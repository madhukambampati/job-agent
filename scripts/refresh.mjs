import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { classifyLocation, classifySponsorship, detectSkills, safeHttps } from '../web/lib/jobs.mjs';
import { sources } from './sources.mjs';

export function plainText(html) {
  return String(html ?? '').slice(0, 60_000)
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"').trim();
}

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 24);
const field = (value, max = 240) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function normalizeRemotive(raw, source, now, previous = new Map()) {
  const applyUrl = safeHttps(raw?.url);
  const title = field(raw?.title);
  const company = field(raw?.company_name);
  const sourceId = String(raw?.id ?? '');
  if (!applyUrl || new URL(applyUrl).hostname !== source.host || !title || !company || !/^\d+$/.test(sourceId)) return null;
  const id = hash(source.id + ':' + sourceId);
  const location = field(raw.candidate_required_location);
  const description = plainText(raw.description);
  const posted = typeof raw.publication_date === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw.publication_date)
    && Number.isFinite(Date.parse(raw.publication_date)) ? raw.publication_date : undefined;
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
    salaryText: field(raw.salary), posted, firstDiscovered: previous.get(id)?.firstDiscovered ?? now, verified: now,
    description: description.slice(0, 1400), applyUrl, sponsorship: classifySponsorship(description),
    relocation: /\brelocation assistance (?:is )?(?:available|offered|provided)\b/i.test(description) ? 'available' : 'unknown',
  };
  return { ...job, search: [title, company, location, job.industry, ...skillTerms].join(' ').toLowerCase() };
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

async function boundedJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Source response had no body');
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 12_000_000) throw new Error('Source response exceeded 12 MB');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function refresh({ fetcher = fetch, folder = 'public/feed', now = new Date().toISOString() } = {}) {
  const started = Date.now();
  const manifestPath = folder + '/index.json';
  const old = JSON.parse(await readFile(manifestPath, 'utf8'));
  const previous = new Map();
  for (const path of old.segments.worldwide ?? []) {
    for (const job of JSON.parse(await readFile(folder + '/' + path, 'utf8'))) previous.set(job.id, job);
  }
  const collected = [];
  for (const source of sources) {
    const response = await fetcher(source.endpoint, { redirect: 'error', signal: AbortSignal.timeout(20_000), headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(source.name + ' returned HTTP ' + response.status);
    const data = await boundedJson(response);
    if (!Array.isArray(data.jobs) || data.jobs.length > 3000 || (Number.isInteger(data['job-count']) && data['job-count'] !== data.jobs.length)) {
      throw new Error(source.name + ' returned an invalid or incomplete listing collection');
    }
    const normalized = data.jobs.map(raw => normalizeRemotive(raw, source, now, previous));
    if (normalized.some(job => !job)) throw new Error(source.name + ' returned an invalid listing');
    collected.push(...normalized);
  }
  const jobs = deduplicate(collected).sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? '') || a.id.localeCompare(b.id));
  const release = hash(now + JSON.stringify(jobs));
  const segmentJobs = { worldwide: jobs, remote: jobs.filter(job => job.workplace === 'remote'), sponsorship: jobs.filter(job => ['available', 'conditional'].includes(job.sponsorship.status)) };
  for (const job of jobs) {
    for (const country of job.countries) (segmentJobs[country] ??= []).push(job);
  }
  const segments = {};
  await mkdir(folder + '/' + release, { recursive: true });
  for (const [key, batch] of Object.entries(segmentJobs)) {
    segments[key] = [];
    for (let offset = 0; offset < batch.length; offset += 40) {
      const path = release + '/' + key + '-' + (offset / 40 + 1) + '.json';
      await writeFile(folder + '/' + path, JSON.stringify(batch.slice(offset, offset + 40)));
      segments[key].push(path);
    }
  }
  await writeFile(manifestPath + '.next', JSON.stringify({ refreshed: now, release, segments }, null, 2) + '\n');
  await rename(manifestPath + '.next', manifestPath);
  console.log('Verified %d listings in %d ms', jobs.length, Date.now() - started);
  return { jobs, release, previousRelease: old.release, olderRelease: old.previousRelease };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await refresh().catch(error => {
    console.error('Feed refresh failed. The previous manifest remains available.', error.message);
    process.exitCode = 1;
  });
}
