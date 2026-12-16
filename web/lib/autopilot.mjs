import { resolveAtsUrl } from '../../scripts/ats-url.mjs';
import { withinPublicationWindow } from './publication-window.mjs';
import { countries, isExpired, matchesJob, postedTime, safeHttps } from './jobs.mjs';
import { criterionLabel, indexMatcher, listingMatcher, scoreResume } from './scoring.mjs';
import { companyKey } from './records.mjs';
import { canonicalJobUrl } from './track-job.mjs';

const normalize = text => typeof text === 'string' ? text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ') : '';
const newest = job => postedTime(job.posted) || 0;

// Bind the posting and form to one identity. An uncertain attempt on one
// route must block the other even when its title has changed.
const markets = [...countries].filter(([slug])=>!['worldwide','other'].includes(slug))
  .map(([slug,name])=>[slug,normalize(name)]);

function identity(title, company, location, url, slugs = []) {
  const link = canonicalJobUrl(safeHttps(url).split(/[?#]/)[0].replace(/\/+$/, ''));
  const role = JSON.stringify([normalize(company), normalize(title)]);
  const region = normalize(typeof location === 'string' ? location.slice(0, 400) : '').replace(/ only$/, '');
  const names = ' ' + region.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const areas = markets.filter(([slug,name]) => names.includes(' '+name+' ') ||
    (Array.isArray(slugs) && slugs.includes(slug))).map(([,name])=>name);
  return { areas, link, role, region };
}

function identities() {
  const links = new Set();
  const regions = new Map();
  return {
    add({ link, role, region, areas }) {
      if (link) links.add(link);
      if (!regions.has(role)) regions.set(role, new Set());
      regions.get(role).add(region);
      areas.forEach(name=>regions.get(role).add(name));
    },
    has({ link, role, region, areas }) {
      const previous = regions.get(role);
      // A tracker entry without a location cannot rule out a repeat application.
      return links.has(link) || Boolean(previous && (!region || previous.has('') || previous.has(region) || areas.some(name=>previous.has(name))));
    },
  };
}

const key = job => identity(job.title, job.company, job.location, job.applyUrl, job.countries);

function trackerIdentities(records) {
  const tracked = identities();
  for (const record of records) {
    if (!record || (['Saved', 'Interested'].includes(record.status) && !record.date && !record.interview && !record.offer && !record.pack)) continue;
    tracked.add(identity(record.title, record.company, record.country, record.url));
    if (record.pack?.sourceUrl) tracked.add(identity(record.title,record.company,record.country,record.pack.sourceUrl));
  }
  return tracked;
}

// Recheck the latest tracker contents when the user opens a queued job.
export function isBlocked(job, records) {
  return trackerIdentities(records).has(key(job));
}

function supported(job, indexOnly) {
  if (!job || !['id','title','company','applyUrl'].every(key => typeof job[key] === 'string' && job[key].trim())
    || job.title.length > 240 || job.company.length > 240 || job.applyUrl.length > 2048
    || job.availability != null && job.availability !== 'active'
    || job.location != null && typeof job.location !== 'string'
    || job.industry != null && typeof job.industry !== 'string'
    || job.search != null && typeof job.search !== 'string'
    || job.skills != null && (!Array.isArray(job.skills) || !job.skills.every(skill => typeof skill === 'string'))) return false;
  // No attribution URL, arbitrary feed field, metadata-only description
  // or user-provided text may grant an automatic destination.
  if (job.metadataOnly || !resolveAtsUrl(job)) return false;
  return indexOnly ? job.hasDescription !== false && typeof job.detailPath === 'string' && /^[a-f0-9]{24}\/[a-z0-9-]+-\d+\.json$/.test(job.detailPath)
    : typeof job.description === 'string' && job.description.length <= 100_000 && Boolean(job.description.trim());
}

// The caller selects the country feed. No query or private filtering state is
// used to construct a network request here. Each rejection has one reason.
function select(jobs, options, indexOnly) {
  const { resume, query, role, type, level, sponsorship, excluded = '', records = [], skipped = [], now = Date.now() } = options;
  const {location} = options;
  const days = options.days ? String(options.days) : '';
  const filter = {...options,days};
  const list = value => normalize(value).split(',').map(normalize).filter(Boolean);
  const included = new Set(list(options.included)), required = list(options.mustInclude), blocked = list(options.mustExclude);
  const excludedNames = new Set((typeof excluded === 'string' ? excluded.split(/[,\n]/) : [...excluded]).map(normalize).filter(Boolean));
  const skipIds = new Set(skipped);
  const skippedJobs = identities(), tracked = trackerIdentities(records), seen = identities(), seenIds = new Set();
  const reasons = { expired:0, unsupported:0, external:0, needsText:0, filters:0, excluded:0, skipped:0, tracked:0, duplicate:0, score:0, capped:0 };
  const perCompany = options.perCompany instanceof Map ? options.perCompany : new Map();
  const matches = [];
  const validResume = typeof resume === 'string' && resume.trim() && resume.length <= 100_000 && resume.split(/\r\n?|\n/).length <= 2_000;
  if (!validResume) return { matches, total:0, reasons:{ ...reasons, unsupported:jobs.length } };
  if (skipIds.size) {
    for (const job of jobs) if (skipIds.has(job?.id) && supported(job, indexOnly)) skippedJobs.add(key(job));
  }
  const estimate = indexOnly ? listingMatcher(resume) : null;
  let legacySkills;
  const minimum = Number(options.minMatch ?? 0);
  let bestBelow = null;
  for (const job of jobs) {
    if (job && isExpired(job, now)) { reasons.expired++; continue; }
    if (!supported(job, indexOnly) || !withinPublicationWindow(job,now)) {
      reasons.unsupported++;
      if (job && withinPublicationWindow(job,now)) {
        if (!resolveAtsUrl(job)) reasons.external++;
        else if (job.metadataOnly || job.hasDescription===false || !indexOnly && (typeof job.description!=='string' || !job.description.trim())) reasons.needsText++;
      }
      continue;
    }
    const content = normalize([job.title,job.search,job.description,...(job.skills??[])].join(' '));
    if (excludedNames.has(normalize(job.company)) || (included.size && !included.has(normalize(job.company)))
      || blocked.some(term=>content.includes(term)) || (!indexOnly && required.some(term=>!content.includes(term)))) { reasons.excluded++; continue; }
    if ((sponsorship && !job.sponsorship) || (location && !job.location) || !matchesJob(job, filter, now)) { reasons.filters++; continue; }
    const id = key(job);
    if (skipIds.has(job.id) || skippedJobs.has(id)) { reasons.skipped++; continue; }
    if (tracked.has(id)) { reasons.tracked++; continue; }
    if ((perCompany.get(companyKey(job.company))??0)>=Number(options.companyCap)) {reasons.capped++; continue;}
    if (seenIds.has(job.id) || seen.has(id)) { reasons.duplicate++; continue; }
    seenIds.add(job.id);
    seen.add(id);
    if (estimate) {
      // A legacy skill count is a loading hint only. The current feed
      // carries the same criteria and caps as the application sheet.
      const score = job.matchCriteria === undefined
        ? (legacySkills ??= indexMatcher(resume))(job.skills ?? [])
        : estimate(job);
      matches.push({job,score});
      continue;
    }
    const { score, breakdown } = scoreResume(resume, job.description, job.title);
    if (!(minimum >= 0 && minimum <= 100) || (minimum > 0 && (score === null || score < minimum))) {
      reasons.score++;
      // Only full-description scores from otherwise eligible listings can
      // explain an empty queue. No draft, URL or resume quote is returned.
      if (minimum <= 100 && score !== null && score < minimum && (!bestBelow || score > bestBelow.score)) {
        const gaps = breakdown.filter(item => item.mandatory && item.kind==='skill' && !item.evidence)
          .slice(0,2).map(item=>item.skill);
        bestBelow = {score, title:job.title, company:job.company, gaps};
      }
      continue;
    }
    // Free-text requirements remain in the full review and count toward
    // the score. They are not skill labels for a compact queue card.
    const matched = [], gaps = [];
    let manual = 0;
    for (const item of breakdown) {
      if (item.evidence) matched.push(criterionLabel(item));
      else if (item.kind==='requirement') manual++;
      else gaps.push(criterionLabel(item));
    }
    if (manual) gaps.unshift(manual + (manual===1 ? ' requirement to review' : ' requirements to review'));
    matches.push({ job, score, matched, gaps });
  }
  matches.sort((a,b) => (b.score ?? -1) - (a.score ?? -1) || newest(b.job) - newest(a.job) || a.job.id.localeCompare(b.job.id));
  return { matches, total:matches.length, reasons, bestBelow:matches.length ? null : bestBelow };
}

// Index estimates prioritize page loading only. A missing or low index score
// cannot eliminate a candidate before reading the source description.
export function filterCandidates(jobs, options) {
  const result = select(jobs, options, true);
  return { ...result, matches:result.matches.map(item => item.job) };
}

export function rankJobs(jobs, options) {
  const result = select(jobs, options, false);
  // A resumed queue keeps the order of still-eligible jobs. Recheck every
  // listing against today's filters and score before giving it priority.
  if (Array.isArray(options.waiting) && options.waiting.length) {
    const order=new Map(options.waiting.map((id,i)=>[id,i]));
    result.matches.sort((a,b)=>(order.get(a.job.id)??order.size)-(order.get(b.job.id)??order.size));
  }
  const limit = Number(options.limit ?? 5);
  const size = Number.isFinite(limit) ? Math.max(0, Math.min(10, Math.floor(limit))) : 0;
  // Prioritize the best evidence for each employer within today's remaining
  // openings. A final check against Tracker is still required on handoff.
  const counts = new Map(options.perCompany);
  const bounded = result.matches.filter(({job})=>{
    const key=companyKey(job.company), count=counts.get(key)??0;
    if (count>=Number(options.companyCap)) { result.reasons.capped++; return false; }
    counts.set(key,count+1);
    return true;
  });
  return { ...result, total:bounded.length, matches:bounded.slice(0,size) };
}
