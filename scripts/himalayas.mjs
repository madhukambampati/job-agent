import { safeHttps } from '../web/lib/jobs.mjs';

// A fixed public catalog, independent of any visitor's search or profile.
// Search uses page numbers. Short pages and totalCount do not imply the end.
const topics = ['sdet','software development engineer in test','software developer in test','software engineer in test','tests automatisés'];
export function canadianTopic(term, page) {
  const params = new URLSearchParams({ country:'CA', q:term, exclude_worldwide:'true' });
  if (page > 1) params.set('page',String(page));
  return 'https://himalayas.app/jobs/api/search?' + params;
}
export const himalayasSource = {
  id:'himalayas', name:'Himalayas', host:'himalayas.app', endpoint:canadianTopic(topics[0],1),
  rights:'https://himalayas.app/terms#api', minMinutes:230, maxPages:25, spacing:2200,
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
  if (interval && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)
    && Number.isFinite(min) && min > 0 && Number.isFinite(max) && max >= min) {
    row.salary = { min, max, interval, currency };
    row.salaryText = currency + ' ' + min.toLocaleString('en-US') + '–' + max.toLocaleString('en-US') + ' / ' + interval;
  }
  return row;
}

export async function collectHimalayas(context) {
  const jobs = new Map();
  for (const topic of topics) {
    const seen = new Set();
    for (let page = 1; ; page++) {
      const data = await context.read(canadianTopic(topic,page));
      if (!Array.isArray(data?.jobs) || data.jobs.length > 20 || data.limit !== 20 || data.offset !== (page-1)*20)
        throw new Error('Invalid Himalayas search page');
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
  return [...jobs.values()];
}
