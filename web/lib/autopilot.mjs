import { reviewDestination } from './partner-route.mjs';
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

function supported(job, indexOnly, now, metadata = false, board = false) {
  if (!job || !['id','title','company','applyUrl'].every(key => typeof job[key] === 'string' && job[key].trim())
    || job.title.length > 240 || job.company.length > 240 || job.applyUrl.length > 2048
    || job.availability != null && job.availability !== 'active'
    || job.location != null && typeof job.location !== 'string'
    || job.industry != null && typeof job.industry !== 'string'
    || job.search != null && typeof job.search !== 'string'
    || job.skills != null && (!Array.isArray(job.skills) || !job.skills.every(skill => typeof skill === 'string'))) return false;
  // No attribution URL, arbitrary feed field, metadata-only description
  // or user-provided text may grant an automatic destination.
  // A job board link is for reading and drafting only, never a destination.
  if (board ? job.metadataOnly || !safeHttps(job.applyUrl) || !!reviewDestination(job,now) : !reviewDestination(job,now)) return false;
  const page = indexOnly && typeof job.detailPath === 'string' && /^[a-f0-9]{24}\/[a-z0-9-]+-\d+\.json$/.test(job.detailPath);
  if (metadata) return page && job.metadataOnly === true && (job.description === undefined || job.description === '') &&
    job.id.length <= 160 && ![job.id,job.title,job.company].some(value=>/[\p{Cc}\p{Cf}]/u.test(value));
  if (job.metadataOnly) return false;
  return indexOnly ? job.hasDescription !== false && page
    : typeof job.description === 'string' && job.description.length <= 100_000 && Boolean(job.description.trim());
}

// The caller selects the country feed. No query or private filtering state is
// used to construct a network request here. Each rejection has one reason.
function select(jobs, options, indexOnly, board = false) {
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
  const matches = [], pending = [], closest = [];
  const validResume = typeof resume === 'string' && resume.trim() && resume.length <= 100_000 && resume.split(/\r\n?|\n/).length <= 2_000;
  if (!validResume) return { matches, pending, closest, bestBelow:null, total:0, reasons:{ ...reasons, unsupported:jobs.length } };
  if (skipIds.size) {
    for (const job of jobs) if (skipIds.has(job?.id) && (supported(job, indexOnly, now) || supported(job, indexOnly, now, true))) skippedJobs.add(key(job));
  }
  let estimate, legacySkills;
  const minimum = Number(options.minMatch ?? 0);
  // Test both sets against the same preferences and identities. Only a
  // description can establish eligibility. A link needs a deliberate read.
  function rejected(job, linkOnly = false) {
    const content = normalize([job.title,job.search,job.description,...(job.skills??[])].join(' '));
    if (excludedNames.has(normalize(job.company)) || (included.size && !included.has(normalize(job.company)))
      || blocked.some(term=>content.includes(term)) || ((!indexOnly || linkOnly) && required.some(term=>!content.includes(term)))) return 'excluded';
    if ((sponsorship && !job.sponsorship) || (location && !job.location) || !matchesJob(job, filter, now)) return 'filters';
    const id = key(job);
    if (skipIds.has(job.id) || skippedJobs.has(id)) return 'skipped';
    if (tracked.has(id)) return 'tracked';
    if ((perCompany.get(companyKey(job.company))??0)>=Number(options.companyCap)) return 'capped';
    if (seenIds.has(job.id) || seen.has(id)) return 'duplicate';
    seenIds.add(job.id);
    seen.add(id);
    return null;
  }
  const links = [];
  for (const job of jobs) {
    if (job && isExpired(job, now)) { reasons.expired++; continue; }
    if (!supported(job, indexOnly, now, false, board) || !withinPublicationWindow(job,now)) {
      reasons.unsupported++;
      if (!board && job && withinPublicationWindow(job,now)) {
        if (!reviewDestination(job,now)) reasons.external++;
        else if (job.metadataOnly || job.hasDescription===false || !indexOnly && (typeof job.description!=='string' || !job.description.trim())) {
          reasons.needsText++;
          if (supported(job,indexOnly,now,true)) links.push(job);
        }
      }
      continue;
    }
    const reason = rejected(job);
    if (reason) { reasons[reason]++; continue; }
    if (indexOnly) {
      // A legacy skill count is a loading hint only. The current feed
      // carries the same criteria and caps as the application sheet.
      const score = job.matchCriteria === undefined
        ? (legacySkills ??= indexMatcher(resume))(job.skills ?? [])
        : (estimate ??= listingMatcher(resume))(job);
      matches.push({job,score});
      continue;
    }
    const { score, breakdown } = scoreResume(resume, job.description, job.title);
    if (!(minimum >= 0 && minimum <= 100) || (minimum > 0 && (score === null || score < minimum))) {
      reasons.score++;
      // Only full-description scores from otherwise eligible listings can
      // explain an empty queue. No draft, URL or resume quote is returned.
      if (minimum <= 100 && score !== null && score < minimum) {
        const missing=breakdown.filter(item=>item.kind==='skill' && !item.evidence);
        const gaps=missing.filter(item=>item.mandatory).slice(0,2).map(item=>item.skill);
        closest.push({score,title:job.title,company:job.company,gaps,
          terms:missing.sort((a,b)=>Number(b.mandatory)-Number(a.mandatory)).slice(0,5).map(item=>item.skill)});
        closest.sort((a,b)=>b.score-a.score);
        if (closest.length>5) closest.pop();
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
  // A complete listing always takes precedence over a duplicate metadata
  // row. Report missing text separately from qualified candidates.
  for (const job of links) if (!rejected(job,true)) pending.push(job);
  // With no description, a title is the only local hint. It orders the list
  // and never creates a score or removes a listing.
  const words = text => normalize(text).match(/[\p{L}\d+#]{2,}/gu) ?? [];
  const known = new Set(pending.length ? words(resume) : []);
  const hint = new Map(pending.map(job => {
    const title = [...new Set(words(job.title))];
    return [job,title.length ? title.filter(word=>known.has(word)).length/title.length : 0];
  }));
  pending.sort((a,b)=>hint.get(b)-hint.get(a) || newest(b)-newest(a));
  const [first]=closest;
  const bestBelow = !matches.length && first
    ? {score:first.score,title:first.title,company:first.company,gaps:first.gaps} : null;
  return { matches, total:matches.length, reasons, bestBelow, closest, pending };
}

// Index estimates prioritize page loading only. A missing or low index score
// cannot eliminate a candidate before reading the source description.
export function filterCandidates(jobs, options) {
  const result = select(jobs, options, true);
  return { ...result, matches:result.matches.map(item => item.job) };
}

// Job board listings with public text. They are ranked for drafting and never
// join the review queue, its limits or an employer handoff.
export function boardCandidates(jobs, options) {
  return select(jobs, options, true, true).matches.map(item=>item.job);
}
export function rankBoards(jobs, options) {
  const ranked = select(jobs, {...options,minMatch:0}, false, true).matches;
  const minimum = Number(options.minMatch ?? 0);
  const matches = ranked.filter(row=>!minimum || row.score!==null && row.score>=minimum);
  const below = ranked.filter(row=>row.score!==null && row.score<minimum);
  return { matches:matches.slice(0,10), total:matches.length, best:below[0]?.score ?? null,
    near:below.filter(row=>row.score>=minimum-10).length };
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
