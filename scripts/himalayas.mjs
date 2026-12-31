import { safeHttps } from '../web/lib/jobs.mjs';
import { salaryFields } from './feed-salary.mjs';

// A fixed public catalog, independent of any visitor's search or profile.
// Search uses page numbers. Short pages and totalCount do not imply the end.
const topics = ['sdet','software development engineer in test','software developer in test','software engineer in test','tests automatisés'];
// The newest remote openings in Canada across every occupation, then a few
// common technical searches that reach further back than the first list.
const catalog = [['',16],['software engineer',2],['data analyst',2],['quality assurance',2],['devops',2],['product manager',2]];
export function canadianTopic(term, page, sort) {
  const params = new URLSearchParams({ country:'CA', ...(term ? {q:term} : {}), exclude_worldwide:'true', ...(sort ? {sort} : {}) });
  if (page > 1) params.set('page',String(page));
  return 'https://himalayas.app/jobs/api/search?' + params;
}
export const himalayasSource = {
  id:'himalayas', name:'Himalayas', host:'himalayas.app', endpoint:canadianTopic(topics[0],1),
  rights:'https://himalayas.app/terms#api', minMinutes:230, maxPages:45, spacing:2200,
};
const iso = seconds => Number.isSafeInteger(seconds) && seconds > 0 && seconds < 253402300800
  ? new Date(seconds * 1000).toISOString() : undefined;
const employment = new Map([['Full Time','full-time'],['Part Time','part-time'],['Contractor','contract'],['Intern','internship'],['Temporary','temporary']]);
const levels = new Map([['Entry-level','entry'],['Mid-level','experienced'],['Senior','senior'],['Manager','leadership'],['Director','leadership'],['Executive','leadership']]);
const periods = new Map([['annual','year'],['monthly','month'],['weekly','week'],['fortnightly','fortnight'],['hourly','hour']]);

export function normalizeHimalayas(raw, { source, now, previous, normalize }) {
  const url = safeHttps(raw?.applicationLink);
  const guid = safeHttps(raw?.guid);
  const posted = iso(raw?.pubDate), expiresAt = iso(raw?.expiryDate);
  const places = raw?.locationRestrictions;
  if (!url || url !== raw.applicationLink || !guid || guid !== raw.guid || guid.length > 650
    || !/^https:\/\/himalayas\.app\/companies\/[a-z0-9_-]+\/jobs\/[a-z0-9_.%-]+$/i.test(guid)
    || ![guid, guid+'?utm_source=api'].includes(url)
    || !expiresAt || (raw.pubDate != null && (!posted || posted >= expiresAt))
    || !Array.isArray(places) || places.length > 260 || !places.every(p => typeof p === 'string' && p.length <= 100)
    || !places.includes('Canada') || typeof raw.description !== 'string') return null;
  // Do not infer eligibility from a mention of Canada in the description.
  // Put the selected market first even for very long lists of locations.
  const location = ['Canada', ...new Set(places.filter(p => p && p !== 'Canada'))].join(', ');
  if (location.length > 4000) return null;
  const row = normalize({
    id:guid, url, title:raw.title, company_name:raw.companyName, description:raw.description,
    candidate_required_location:location, publication_date:posted, job_type:employment.get(raw.employmentType),
  }, source, now, previous);
  if (!row) return null;
  row.expiresAt = expiresAt;
  if (Array.isArray(raw.seniority) && raw.seniority.length === 1 && !row.level) row.level = levels.get(raw.seniority[0]) ?? '';
  const { minSalary:min, maxSalary:max, currency } = raw;
  const interval = periods.get(raw.salaryPeriod);
  return { ...row, ...salaryFields(row, { min, max, interval, currency }) };
}

function checkPage(data, page) {
  if (!Array.isArray(data?.jobs) || data.jobs.length > 20 || data.limit !== 20 || data.offset !== (page-1)*20)
    throw new Error('Invalid Himalayas search page');
}

// The wider catalog is a bounded sample, unlike the complete testing topics.
// A failure here keeps what has been read and the last known listings, so
// it can never remove the testing roles or empty the Canadian list.
async function collectCatalog(context, jobs) {
  const started = Date.now();
  let rejected = 0;
  try {
    for (const [term,pages] of catalog) {
      for (let page = 1; page <= pages; page++) {
        // Leave time in the shared collection window for the other sources.
        if (Date.now()-started > 100_000) throw new Error('Himalayas catalog time limit reached');
        const data = await context.read(canadianTopic(term,page,'recent'));
        checkPage(data,page);
        if (!data.jobs.length) break;
        let valid = 0;
        for (const raw of data.jobs) {
          const job = normalizeHimalayas(raw,context);
          if (!job) { rejected++; continue; }
          valid++;
          if (!jobs.has(job.id)) jobs.set(job.id,job);
        }
        if (valid*2 < data.jobs.length) throw new Error('Invalid Himalayas catalog listings');
      }
    }
  } catch (error) {
    console.warn('Himalayas catalog stopped early (' + error.message + '). Keeping earlier listings.');
    for (const job of context.previous?.values() ?? []) {
      if (job.source===context.source.name && !jobs.has(job.id)) jobs.set(job.id,job);
    }
  }
  if (rejected) console.warn('Skipped %d unusable Himalayas catalog listings.', rejected);
}

export async function collectHimalayas(context) {
  const jobs = new Map();
  for (const topic of topics) {
    const seen = new Set();
    for (let page = 1; ; page++) {
      const data = await context.read(canadianTopic(topic,page));
      checkPage(data,page);
      if (!data.jobs.length) break;
      const before = seen.size;
      for (const raw of data.jobs) {
        const job = normalizeHimalayas(raw,context);
        if (!job) throw new Error('Invalid Himalayas listing');
        seen.add(job.id);
        jobs.set(job.id,job);
      }
      if (before === seen.size) throw new Error('Repeated Himalayas page');
    }
  }
  await collectCatalog(context,jobs);
  return [...jobs.values()];
}
