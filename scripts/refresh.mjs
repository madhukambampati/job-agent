import { withinPublicationWindow } from '../web/lib/publication-window.mjs';
import { compileMatchCriteria } from '../web/lib/scoring.mjs';
import { buildSourceHealth, failureReason, checkResponse } from './source-health.mjs';
import { collectJobtech } from './jobtech.mjs';
import { collectStoresignal } from './storesignal.mjs';
import { collectEdmonton } from './edmonton.mjs';
import { collectCleanfeeds } from './cleanfeeds.mjs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { classifyLocation, classifySponsorship, countries, detectSkills, isExpired, postedTime, safeHttps, testingMention } from '../web/lib/jobs.mjs';
import { mixEmployerPortals } from '../web/lib/listing-display.mjs';
import { reviewDestination } from '../web/lib/partner-route.mjs';
import { decodeFeedText } from './feed-text.mjs';
import { salaryFields } from './feed-salary.mjs';
import { parseWwr } from './wwr.mjs';
import { collectHimalayas } from './himalayas.mjs';
import { collectRfj } from './rfj.mjs';
import { sources, validPosting } from './sources.mjs';
import { attachAtsUrl, directAtsUrl, resolveAtsUrl } from './ats-url.mjs';
import { collectEmployer } from './employer-collector.mjs';
import { discoveryMetadata, staleVerification } from '../web/lib/discovery.mjs';
import { employmentType } from '../web/lib/employment.mjs';

const inputLimit = 60_000;
const descriptionLimit = 12_000;

export function plainText(html) {
  return decodeFeedText(String(html ?? '').slice(0, inputLimit))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n')
    .replace(/<[^<>]*>/g, '').trim();
}

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 24);
const field = (value, max = 240) => typeof value === 'string' ? decodeFeedText(value.slice(0, max * 12)).trim().slice(0, max) : '';
const searchText = job => [job.title, job.company, job.location, job.industry, ...(job.skills ?? [])].join(' ').toLowerCase();

function publicationState(raw) {
  const end = raw?.expiryDate ?? raw?.expires_at ?? raw?.expiration_date;
  const closed = raw?.active === false || raw?.is_active === false || raw?.closed === true
    || raw?.expired === true || ['expired','closed','filled','inactive','unpublished'].includes(field(raw?.status).toLowerCase());
  return { ...(end != null ? {expiresAt:end} : {}), availability:closed ? 'closed' : 'active' };
}

function enrich(job, sourceText = job.description) {
  const metadata = discoveryMetadata(job, sourceText);
  const sponsorship = classifySponsorship(job.title + '\n' + sourceText);
  return { ...job, ...metadata, sponsorship, search:searchText(job),
    remoteEligibility:metadata.workplace === 'remote' ? job.remoteEligibility : 'unknown' };
}

export function normalizeRemotive(raw, source, now, previous = new Map()) {
  const applyUrl = safeHttps(raw?.url);
  const title = field(raw?.title);
  const company = field(raw?.company_name);
  const sourceId = String(raw?.id ?? '');
  if (!applyUrl || applyUrl !== raw.url || !title || !company
      || !validPosting(source,{source:source.name, sourceId, applyUrl, company})) return null;
  const state = publicationState(raw);
  if (state.expiresAt != null && !Number.isFinite(postedTime(state.expiresAt))) return null;
  const id = hash(source.id + ':' + sourceId);
  const location = field(raw.candidate_required_location, source.platform || ['himalayas','rfj'].includes(source.id) ? 4000 : source.id === 'wwr' ? 2000 : 240);
  // A Remote OK API footer contains a per-request tag for the collector,
  // not the applicant. Leave all such instructions on the original listing.
  const rawText = plainText(raw.description);
  const footer = source.id === 'remote-ok' ? rawText.search(/please mention the word\s+\*\*[^\n]{1,160}?\*\* and tag /i) : -1;
  const description = (footer === -1 ? rawText : rawText.slice(0, footer).trimEnd())
    .replace(/[\w.+-]{1,100}@[\w.-]{1,128}\.[a-z]{2,24}\b/gi, '[email on source page]');
  const posted = Number.isFinite(postedTime(raw.publication_date)) ? raw.publication_date : undefined;
  const worldwide = /^(?:worldwide|anywhere|global)(?: remote)?$/i.test(location);
  const skillTerms = detectSkills([title, description, ...(Array.isArray(raw.tags) ? raw.tags.filter(tag => typeof tag === 'string').slice(0, 40) : [])].join(' '));
  const type = employmentType({ title, description, type:Array.isArray(raw.job_type)
    ? raw.job_type.slice(0,12).map(value=>field(value)) : field(raw.job_type) });
  const level = /\b(?:director|head of|vice president|chief|principal|lead)\b/i.test(title) ? 'leadership'
    : /\b(?:senior|sr\.?|staff)\b/i.test(title) ? 'senior'
    : /\b(?:junior|entry.level|graduate|intern)\b/i.test(title) ? 'entry' : '';
  const direct = Boolean(source.platform || source.metadataOnly || source.direct);
  const job = {
    id, source: source.name, sourceId, title, company, location, countries: worldwide ? [] : classifyLocation(location),
    workplace: direct ? raw.workplace ?? '' : 'remote',
    remoteEligibility: worldwide ? 'worldwide' : location ? 'restricted' : 'unknown',
    ...(direct ? {directEmployer:true} : {}),
    ...(source.metadataOnly ? {metadataOnly:true} : {}),
    industry: field(raw.category), type, level, skills: skillTerms,
    salaryText: field(raw.salary), posted, firstDiscovered: previous.get(id)?.firstDiscovered ?? now, verified: now, ...state,
    description: description.length > descriptionLimit ? description.slice(0, descriptionLimit).replace(/\s+\S*$/, '').trimEnd() : description,
    descriptionTruncated: raw.descriptionTruncated === true || footer !== -1 || description.length > descriptionLimit || raw.description?.length > inputLimit,
    applyUrl,
    relocation: /\brelocation assistance (?:is )?(?:available|offered|provided)\b/i.test(description) ? 'available' : 'unknown',
  };
  return enrich(job,description);
}

// A public API reference can corroborate a duplicate, never supply a
// destination. Keep it transient and out of public records and backups.
const remoteReferences = new WeakMap();

export function normalizeRemoteOk(raw, source, now, previous) {
  // Their public API spells the host remoteOK.com. Fold only that literal
  // origin and keep both the exact path and all ordinary URL validation.
  const url = typeof raw?.url === 'string'
    ? raw.url.replace(/^https:\/\/remoteok\.com\//i, 'https://remoteok.com/') : '';
  const job = normalizeRemotive({
    id: raw?.id,
    title: raw?.position,
    company_name: raw?.company,
    url,
    candidate_required_location: raw?.location,
    description: raw?.description,
    publication_date: raw?.date,
    tags: raw?.tags,
    status:raw?.status, closed:raw?.closed, active:raw?.active, expired:raw?.expired, expires_at:raw?.expires_at,
  }, source, now, previous);
  const reference = directAtsUrl(raw?.apply_url);
  if (job && reference) remoteReferences.set(job,reference);
  return job;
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
    status:raw.status, active:raw.active, closed:raw.closed, expired:raw.expired, expiryDate:raw.expiryDate,
    job_type: Array.isArray(raw.jobTypeSlugs) ? raw.jobTypeSlugs : '',
    category: Array.isArray(raw.jobIndustry) ? raw.jobIndustry.filter(item => typeof item === 'string').join(', ') : '',
  }, source, now, previous);
  if (!job) return null;
  const levels = new Map([['director','leadership'], ['senior','senior'], ['midweight','experienced'], ['junior','entry'], ['entry-level','entry']]);
  if (Array.isArray(raw.jobLevelSlugs)) job.level = levels.get(raw.jobLevelSlugs[0]) ?? job.level;
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency, salaryPeriod } = raw;
  const interval = new Map([['yearly','year'], ['monthly','month'], ['hourly','hour']]).get(salaryPeriod);
  return { ...job, ...salaryFields(job, { min, max, currency, interval }) };
}

function normalizeListings(data, source, now, previous, report) {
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
    // Keep the publisher's actual verification time. During a CDN outage
    // even a successful HTTP response can replay a stale or older snapshot.
    const published = data[0].last_updated;
    const stamp = published===undefined ? Date.parse(now) : published*1000;
    if ((published!==undefined && !Number.isSafeInteger(published)) ||
        !(stamp<=Date.parse(now)) || stamp<=Date.parse(now)-86_400_000)
      throw new Error('Invalid or stale Remote OK timestamp');
    const verified = new Date(stamp).toISOString();
    const prior = [...previous.values()].find(job=>job.source===source.name && job.sourceSnapshot);
    if (prior && postedTime(prior.sourceSnapshot)>stamp)
      throw new Error('Remote OK snapshot moved backwards');
    const rows = [];
    for (const raw of data.slice(1)) {
      const row = normalizeRemoteOk(raw,source,now,previous);
      if (!row) continue;
      if (published!==undefined) {
        row.verified=verified;
        row.sourceSnapshot=verified;
      }
      rows.push(row);
    }
    // One broken listing should not erase the other 99. Never use a
    // rejected row or promote its secondary application URL. A larger
    // change likely indicates a schema issue and retains the last feed.
    const rejected = data.length-1-rows.length;
    if (rejected>5 || rejected*20>data.length-1)
      throw new Error('Remote OK returned too many invalid listings');
    if (rejected) report.rejected=rejected;
    return rows;
  }
  if (!Array.isArray(data.jobs) || data.jobs.length > 3000 || (Number.isInteger(data['job-count']) && data['job-count'] !== data.jobs.length)) {
    throw new Error(source.name + ' returned an invalid or incomplete listing collection');
  }
  return data.jobs.map(raw => normalizeRemotive(raw, source, now, previous));
}

const fold = text => text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ').replaceAll('’',"'");
const aliases = new Map([['usa','united states'],['us','united states'],['united states of america','united states'],
  ['uk','united kingdom'],['uae','united arab emirates']]);
function locationKey(job) {
  const label = fold(job.location).replace(/\s+only$/, '');
  const place = job.workplace==='remote' ? label.replace(/^remote\s*[-:–]\s*/, '').replace(/\s+\(remote\)$/, '') : label;
  return aliases.get(place) ?? place;
}
function descriptionKey(job) {
  // One board drops email links while another leaves our redaction marker.
  // Ignore these and the provider footer solely when comparing copies.
  // Retain every word, number and punctuation mark in the posting itself.
  let text = fold((job.description ?? '').replaceAll('[email on source page]', ' '));
  if (job.source === 'Himalayas') text = text.replace(/(?:^| )originally posted on himalayas\.?$/, '');
  // Inline links can leave a closing quote touching the next word.
  return text.replace(/[“”]/g,'"').replace(/[‐‑–—]/g,'-')
    .replace(/(['"]) (?=\p{L})/gu, '$1').replace(/\s+([,;:!?])/g,'$1');
}
function compatibleTerms(a, b) {
  if (['type','workplace','level'].some(key => a[key] && b[key] && a[key] !== b[key])) return false;
  const agreement = job => ['contract','freelance','temporary','internship'].includes(job.type)
    ? job.type : job.discovery?.commitment;
  if (agreement(a) && agreement(b) && agreement(a) !== agreement(b)) return false;
  return !a.salary || !b.salary || ['min','max','currency','interval'].every(key => a.salary[key] === b.salary[key]);
}

function sameOpening(a, b) {
  // Keep different requisitions on the same board and conflicting terms.
  if ((a.source === b.source || a.directEmployer && b.directEmployer) && a.applyUrl !== b.applyUrl) return false;
  return compatibleTerms(a, b);
}

const canonicalTitle = title => fold(title).replace(/[‐‑–—]/g,'-').replace(/[()]/g,' $& ').replace(/\s+/g,' ').trim();

// Two simultaneous postings can share most of their text and still differ
// in required tools, seniority or destinations. Flag for comparison without
// merging their IDs, qualifications, eligibility or application records.
const vocabulary = entry => entry.words ??= new Set(descriptionKey(entry.row).match(/[\p{L}\d+#]+/gu));
function markSimilar(rows) {
  const groups = new Map(), similar = new Map();
  for (const row of rows) {
    const posted = postedTime(row.posted);
    if (!Number.isFinite(posted) || !row.description || row.description.length < 400) continue;
    const title = canonicalTitle(row.title);
    const key = JSON.stringify([fold(row.company),locationKey(row),title.split(' ')[0]]);
    const group = groups.get(key) ?? [];
    const current = { row, posted, title };
    for (const earlier of group) {
      if (Math.abs(posted - earlier.posted) > 48 * 3_600_000 || !compatibleTerms(row,earlier.row)) continue;
      if (!(title+' ').startsWith(earlier.title+' ') && !(earlier.title+' ').startsWith(title+' ')) continue;
      const a = vocabulary(current), b = vocabulary(earlier);
      if (Math.min(a.size,b.size) < 60) continue;
      let common = 0;
      for (const word of a) if (b.has(word)) common++;
      if (common < 0.9 * (a.size + b.size - common)) continue;
      for (const [first,second] of [[row,earlier.row],[earlier.row,row]]) {
        const ids = similar.get(first.id) ?? [];
        if (ids.length < 3) ids.push(second.id);
        similar.set(first.id,ids);
      }
    }
    // Bound work when a board republishes many roles for one employer.
    group.push(current);
    if (group.length>20) group.shift();
    groups.set(key,group);
  }
  return rows.map(row => similar.has(row.id)
    ? {...row,discovery:{...row.discovery,similarIds:similar.get(row.id)}} : row);
}

// Keep the intact direct listing with an authorized description when a
// separate metadata publisher names the exact same verified job. A board
// URL never confers trust. Never transfer text, attribution or a destination.
function preferOriginal(jobs,now) {
  const mirrors = jobs.some(job=>remoteReferences.has(job));
  if (!mirrors && !jobs.some(job=>job.directEmployer && !job.metadataOnly && job.description)) return jobs;
  const byUrl = new Map(), withText = new Map();
  for (const row of jobs) {
    if (!row.directEmployer || isExpired(row,now) || !withinPublicationWindow(row,now)) continue;
    const url = resolveAtsUrl(row);
    if (!url) continue;
    // Multiple independent matches can be ambiguous. In that case leave
    // each record alone and let the normal metadata rules apply below.
    if (mirrors) byUrl.set(url,byUrl.has(url) ? null : row);
    if (!row.metadataOnly && row.description?.trim()) withText.set(url,withText.has(url) ? null : row);
  }
  return jobs.filter(job=>{
    const row = job.metadataOnly && withText.size ? withText.get(resolveAtsUrl(job)) : byUrl.get(remoteReferences.get(job));
    return !row || !job.location || locationKey(job)!==locationKey(row)
      || fold(job.company)!==fold(row.company) || canonicalTitle(job.title)!==canonicalTitle(row.title)
      || !compatibleTerms(job,row);
  });
}

export function deduplicate(jobs, now = Date.now()) {
  const direct = new Map();
  const seen = new Set(), byOpening = new Map(), kept = [];
  for (const job of preferOriginal(jobs,now)) {
    if (isExpired(job,now) || seen.has(job.id)) continue;
    seen.add(job.id);
    // Two independent metadata publishers can use different company spellings
    // for the exact same ATS requisition. Keep the freshest intact record.
    if (job.directEmployer && job.metadataOnly) {
      const url = new URL(job.applyUrl);
      const host = url.hostname.replace(/^boards(\.eu)?\.greenhouse\.io$/, 'job-boards$1.greenhouse.io');
      const path = url.pathname.replace(/\/$/, '');
      const key = host + (/^jobs(?:\.eu)?\.lever\.co$/.test(host) ? path.toLowerCase() : path);
      if (direct.has(key)) {
        const index = direct.get(key);
        if (postedTime(job.verified)>postedTime(kept[index].verified)) kept[index]=job;
        continue;
      }
      direct.set(key,kept.length);
      kept.push(job);
      continue;
    }
    // Require matching descriptions across boards. Never reduce a city,
    // province or multi-country restriction to a shared country code.
    const location = locationKey(job);
    const description = descriptionKey(job);
    const key = JSON.stringify([canonicalTitle(job.title), fold(job.company), location,
      description ? hash(description) : job.applyUrl || job.id]);
    const group = byOpening.get(key) ?? [];
    // A better-described mirror must not cause two separate requisitions
    // from the first board to collapse into one.
    const match = group.find(entry => entry.rows.every(row => sameOpening(row, job)));
    if (!match) {
      group.push({index:kept.length,rows:[job]});
      byOpening.set(key,group);
      kept.push(job);
    } else {
      match.rows.push(job);
      // Keep the row intact, including its own attribution and timestamps.
      if (priority(job,now) > priority(kept[match.index],now)) kept[match.index] = job;
    }
  }
  return markSimilar(kept);
}

function priority(job,now) {
  return (staleVerification(job,now) ? 0 : 16) + (job.directEmployer ? 8 : 0) +
    (job.salary ? 4 : 0) + (job.type ? 2 : 0) + (job.industry ? 1 : 0);
}

const timestamp = job => job.posted ? postedTime(job.posted) : -Infinity;
const newestFirst = (a,b) => timestamp(b) - timestamp(a) || a.id.localeCompare(b.id);

function upgradeCached(job) {
  const text = job.title + '\n' + job.description;
  // Preserve source tags but discard an old chip inferred solely from a
  // platform or department name. A separate affirmative mention reinstates it.
  const previousSkills = (job.skills ?? []).filter(name=>name !== 'Customer service' || !/\bcustomer service\b/i.test(text));
  const updated = { ...job, title:field(job.title), company:field(job.company),
    location:field(job.location, 4000), industry:field(job.industry),
    skills:[...new Set([...previousSkills, ...detectSkills(text)])] };
  // Legacy StoreSignal Lever rows carried a creation date. It cannot
  // establish when the employer first published the opening.
  if (job.source === 'StoreSignal fresh jobs sample' && job.sourceId?.startsWith('lever:')) delete updated.posted;
  if (job.salary) Object.assign(updated, salaryFields(updated, job.salary));
  // Retain literal quotes from beyond the published excerpt. Re-evaluate
  // the words, never the stored classification or any unquoted assertion.
  const evidence = [job.description];
  if (job.descriptionTruncated) {
    for (const [value,limit] of [[job.sponsorship?.evidence,720],
      [job.discoveryEvidence?.lmia,240],[job.discoveryEvidence?.permit,240]]) {
      const quote = typeof value === 'string' ? value.slice(0,limit).trim() : '';
      if (quote && !evidence.some(text=>text?.includes(quote))) evidence.push(quote);
    }
  }
  return enrich({ ...updated, type:employmentType(updated) }, evidence.join('\n'));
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

// Keep the published manifest within the clean-build restore limit.
export const pageLimit = 200;
export const manifestLimit = 160_000;
export async function publishManifest(path, manifest) {
  let json = JSON.stringify(manifest,null,2) + '\n';
  if (Buffer.byteLength(json) > manifestLimit) json = JSON.stringify(manifest) + '\n';
  if (Buffer.byteLength(json) > manifestLimit) throw new Error('Feed manifest exceeds restore budget');
  const pending = path + '.' + randomUUID() + '.next';
  await writeFile(pending,json);
  await rename(pending,path);
}

// Keep the canonical public snapshot intact. A visitor can load a page of
// employer destinations without first requesting the entire search index.
async function writeEmployerPages(folder, release, jobs) {
  const regions = new Map();
  for (const job of jobs) {
    // Validate publisher, tenant and posting before using the destination
    // to group jobs. An ATS-shaped URL or a source flag alone is insufficient.
    if (!reviewDestination(job)) continue;
    for (const key of new Set(['worldwide', ...job.countries])) {
      if (!countries.has(key)) continue;
      if (!regions.has(key)) regions.set(key, []);
      regions.get(key).push(job);
    }
  }
  const employerPages = {};
  for (const [key, entries] of regions) {
    const rows = mixEmployerPortals(entries);
    employerPages[key] = [];
    for (let offset = 0; offset < rows.length; offset += 40) {
      const path = release + '/' + key + '-employers-' + (offset / 40 + 1) + '.json';
      await writeFile(folder + '/' + path, JSON.stringify(rows.slice(offset, offset + 40)));
      employerPages[key].push(path);
    }
  }
  return employerPages;
}

// Stay below the page budget and the hosting limit for a single file. Drop
// the oldest listings outside Canada first instead of failing the release.
export const indexBudget = { rows:7800, bytes:22_500_000 };
export function trimToBudget(jobs, limits = indexBudget) {
  const size = job => {
    const { description, ...rest } = job;
    const criteria = description?.trim() && !job.metadataOnly ? JSON.stringify(compileMatchCriteria(description)).length : 0;
    return Buffer.byteLength(JSON.stringify(rest)) + criteria + 160;
  };
  const sizes = new Map(jobs.map(job => [job, size(job)]));
  let rows = jobs.length, bytes = [...sizes.values()].reduce((sum, value) => sum + value, 0);
  if (rows <= limits.rows && bytes <= limits.bytes) return jobs;
  const dropped = new Set();
  // The input is ordered with the newest listing first.
  for (const canada of [false, true]) {
    for (let i = jobs.length - 1; i >= 0 && (rows > limits.rows || bytes > limits.bytes); i--) {
      const job = jobs[i];
      if (job.countries.includes('canada') !== canada) continue;
      dropped.add(job); rows--; bytes -= sizes.get(job);
    }
  }
  console.warn('Left out %d older listings to stay within the site size limit.', dropped.size);
  return jobs.filter(job => !dropped.has(job));
}

export async function writeSegments(folder, release, jobs) {
  // Every published snapshot must fit the same page restore budget.
  if (jobs.length>pageLimit*40) throw new Error('Worldwide job page budget exceeded');
  const segmentJobs = { worldwide: jobs, remote: jobs.filter(job => job.workplace === 'remote'), sponsorship: jobs.filter(job => ['available', 'conditional'].includes(job.sponsorship.status)) };
  for (const job of jobs) {
    for (const country of job.countries) (segmentJobs[country] ??= []).push(job);
  }
  const segments = {};
  const indexes = {};
  const workplaces = {};
  const compiled = new Map();
  // Reuse compact public criteria across the regional indexes. No changes
  // to the immutable detail records or their verification timestamps.
  for (const row of jobs) {
    if (!row.metadataOnly && row.description?.trim()) compiled.set(row.id,compileMatchCriteria(row.description));
  }
  await mkdir(folder + '/' + release, { recursive: true });
  for (const [key, batch] of Object.entries(segmentJobs)) {
    segments[key] = [];
    workplaces[key] = [...new Set(batch.map(job=>job.workplace).filter(Boolean))];
    const summary = [];
    for (let offset = 0; offset < batch.length; offset += 40) {
      const path = release + '/' + key + '-' + (offset / 40 + 1) + '.json';
      const page = batch.slice(offset, offset + 40);
      await writeFile(folder + '/' + path, JSON.stringify(page));
      segments[key].push(path);
      summary.push(...page.map(({ description, sponsorship, discoveryEvidence, ...job }) => ({
        ...job, matchCriteria:compiled.get(job.id), ...(!description?.trim() && !job.metadataOnly ? {hasDescription:false} : {}),
        discovery:job.discovery ?? discoveryMetadata({...job,description}).discovery,
        sponsorship: { status:sponsorship.status }, detailPath:path, testingMention:testingMention({ description }),
      })));
    }
    if (summary.length) {
      indexes[key] = release + '/' + key + '-search.json';
      await writeFile(folder + '/' + indexes[key], JSON.stringify(summary));
    }
  }
  const employerPages = await writeEmployerPages(folder, release, jobs);
  return { segments, indexes, workplaces, employerPages };
}

// A static build can inherit a verified release from before discovery
// metadata existed. Upgrade only the build copy, without contacting a
// source, overwriting immutable pages or advancing a verification date.
const discoveryVersion = 6;
export async function reindexLegacy(folder, now = Date.now()) {
  const path = folder + '/index.json';
  const old = JSON.parse(await readFile(path, 'utf8'));
  const current = old.discoveryVersion === discoveryVersion && old.workplaces;
  if (current && old.employerPages) return old;
  const pages = old.segments?.worldwide;
  if (!/^[a-f0-9]{24}$/.test(old.release) || !Number.isFinite(postedTime(old.refreshed))
    || !Array.isArray(pages) || !pages.length || pages.length > pageLimit) throw new Error('Invalid legacy feed manifest');
  const rows = [];
  for (const [i, file] of pages.entries()) {
    if (file !== old.release + '/worldwide-' + (i+1) + '.json') throw new Error('Invalid legacy page path');
    const data = JSON.parse(await readFile(folder + '/' + file, 'utf8'));
    if (!Array.isArray(data) || !data.length || data.length>40 ||
      data.some(job => !validPosting(sources.find(source => source.name === job?.source),job))) throw new Error('Invalid legacy posting');
    rows.push(...data);
  }
  if (releaseId(old.refreshed,rows) !== old.release) throw new Error('Inconsistent legacy feed');
  if (current) {
    // Existing version 6 releases only need the optional employer pages.
    // Do not change their digest, canonical pages or source timestamps.
    const manifest = {...old, employerPages:await writeEmployerPages(folder, old.release, rows)};
    await publishManifest(path,manifest);
    return manifest;
  }
  // Reconstruct the original snapshot, using the latest known successful
  // refresh as the publication clock. Clients apply the same policy again
  // at display time, even during an outage or on an old offline checkout.
  const published = postedTime(old.refreshed);
  const jobs = deduplicate(rows.filter(job => !isExpired(job,now)).map(upgradeCached)
    .filter(job => withinPublicationWindow(job,published)),now).sort(newestFirst).map(attachAtsUrl);
  if (!jobs.length) throw new Error('No unexpired listings to reindex');
  const release = releaseId(old.refreshed,jobs);
  const files = await writeSegments(folder,release,jobs);
  const staleSources = Object.keys(old.sourceChecks ?? {}).filter(name=>staleVerification({verified:old.sourceChecks[name]},now));
  const manifest = {...old,...files, release, previousRelease:release === old.release ? old.previousRelease : old.release,
    discoveryVersion, staleSources, newestPosted:jobs[0].posted};
  manifest.sourceHealth = buildSourceHealth(manifest,jobs,sources,now);
  await publishManifest(path,manifest);
  return manifest;
}

const remoteFailure = new Map([
  ['Remote OK API notice changed and needs review','notice'],
  ['Invalid or stale Remote OK timestamp','snapshot-time'],
  ['Remote OK snapshot moved backwards','snapshot-rollback'],
  ['Remote OK returned too many invalid listings','invalid-rows'],
  ['Remote OK returned an invalid listing collection','format'],
]);
async function collect(source, fetcher, now, previous, pause, deadline, report, receivedAt) {
  const rss = source.id === 'wwr';
  const maxPages = source.maxPages ?? 1;
  let requests = 0;
  async function read(endpoint, textOnly = false) {
    if (++requests > maxPages || new URL(endpoint).origin !== new URL(source.endpoint).origin)
      throw new Error(source.name + ' request outside collection budget');
    if (requests > 1) await pause(source.spacing ?? 500);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('Public collection time limit reached');
    const response = await fetcher(endpoint, { redirect:'error', signal:AbortSignal.timeout(Math.min(remaining, 20_000)),
      headers:{ Accept:rss ? 'application/rss+xml, application/xml' : textOnly ? 'text/plain' : 'application/json',
        ...(source.fields ? {'X-Fields':source.fields} : {}) } });
    checkResponse(response, source.name, now);
    if (!response.ok) throw new Error('Unexpected response status');
    return rss || textOnly ? boundedText(response, 4_000_000) : JSON.parse(await boundedText(response));
  }
  const active = job => !isExpired(job, Date.parse(now)) && !(postedTime(job.posted) > Date.parse(now));
  if (source.platform) return (await collectEmployer({source, now, previous, read, normalize:normalizeRemotive})).filter(active);
  if (source.id==='cleanfeeds') return (await collectCleanfeeds({source,now,previous,read,normalize:normalizeRemotive})).filter(active);
  if (source.id==='edmonton') return (await collectEdmonton({source,now,previous,read,normalize:normalizeRemotive})).filter(active);
  if (source.id==='storesignal') return (await collectStoresignal({source,now,previous,read,normalize:normalizeRemotive})).filter(active);
  if (source.id==='open-apply') {
    // Loaded here so ordinary builds and the website never need the reader.
    const { collectOpenApply } = await import('./open-apply-collector.mjs');
    return (await collectOpenApply({source,now,previous,read,normalize:normalizeRemotive,fetcher,deadline})).filter(active);
  }
  if (source.id==='jobtech') return (await collectJobtech({source,now,previous,read,normalize:normalizeRemotive})).filter(active);
  const adapter = { himalayas:collectHimalayas, rfj:collectRfj }[source.id];
  if (adapter) {
    const rows = (await adapter({source, now, previous, read, normalize:normalizeRemotive})).filter(active);
    if (!rows.length) throw new Error(source.name + ' returned an empty catalog');
    return rows;
  }
  const rows = [];
  let endpoint = source.endpoint;
  const seen = new Set();
  let confirmedClosure = false;
  for (let page = 0; page < maxPages; page++) {
    const data = await read(endpoint);
    // A response can legitimately be newer than the start of collection,
    // especially after other feeds have run. Never trust the provider clock
    // to extend the cut-off. An actual future snapshot still fails closed.
    if (source.id==='remote-ok') {
      now=new Date(receivedAt()).toISOString();
      report.checked=now;
    }
    const normalized = normalizeListings(data, source, now, previous, report);
    if (!normalized.length || normalized.some(job => !job)) throw new Error(source.name + ' returned an invalid listing or empty response');
    confirmedClosure ||= normalized.some(job => isExpired(job,Date.parse(now)));
    rows.push(...normalized.filter(active));
    if (source.id !== 'jobicy' || !data.nextCursor) break;
    if (seen.has(data.nextCursor)) throw new Error('Jobicy returned a repeated cursor');
    seen.add(data.nextCursor);
    const next = new URL(source.endpoint);
    next.searchParams.set('cursor', data.nextCursor);
    endpoint = next.href;
  }
  if (!rows.length && !confirmedClosure) throw new Error(source.name + ' returned no current listings');
  return rows;
}

export async function refresh({ fetcher = fetch, folder = 'public/feed', now, receivedAt = now===undefined ? Date.now : ()=>Date.parse(now), sourceSet = sources, scheduled = false, pause = wait } = {}) {
  now ??= new Date().toISOString();
  const started = Date.now();
  const manifestPath = folder + '/index.json';
  const old = JSON.parse(await readFile(manifestPath, 'utf8'));
  const previous = new Map();
  for (const path of old.segments.worldwide ?? []) {
    for (const job of JSON.parse(await readFile(folder + '/' + path, 'utf8'))) previous.set(job.id, job);
  }
  const collected = [];
  const sourceChecks = {}, sourceAttempts = {}, retryAfter = {}, failedSources = [], failures = {};
  let time = Date.parse(now);
  let latestCheck=time;
  const rejected = {};
  // The three datasets use one public Hub quota. Don't make two more
  // requests after throttling, or invent attempts for skipped datasets.
  const hub = source => ['cleanfeeds','storesignal','open-apply'].includes(source.id);
  let resumeHub = Math.max(0,...sourceSet.filter(hub).map(({name}) =>
    old.sourceHealth?.[name]?.reason === 'rate-limit' ? Date.parse(old.retryAfter?.[name]) || 0 : 0));
  let successes = 0, attempts = 0;
  for (const source of sourceSet) {
    const name = source.name;
    // Correct legacy rows before deriving an index, without advancing
    // provider verification dates or bypassing scheduled cooldowns.
    const cached = [...previous.values()].filter(job => job.source === name && !isExpired(job, time) && validPosting(source,job))
      .map(upgradeCached);
    const last = old.sourceChecks?.[name] ?? cached[0]?.verified;
    const attempt = old.sourceAttempts?.[name] ?? last;
    if (last) sourceChecks[name] = last;
    if (scheduled && hub(source) && time < resumeHub) {
      if (attempt) sourceAttempts[name] = attempt;
      retryAfter[name] = new Date(Math.max(resumeHub,Date.parse(old.retryAfter?.[name]) || 0)).toISOString();
      failedSources.push(name);
      failures[name] = old.sourceHealth?.[name]?.reason === 'rate-limit' ? 'rate-limit' : 'hub-pause';
      collected.push(...cached);
      continue;
    }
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
      const report = {};
      collected.push(...await collect(source, fetcher, now, previous, pause, started + 260_000, report, receivedAt));
      if (report.rejected) rejected[name]=report.rejected;
      sourceChecks[name] = report.checked ?? now;
      if(report.checked) latestCheck=Math.max(latestCheck,Date.parse(report.checked));
      successes++;
    } catch (error) {
      if (!scheduled) throw error;
      failures[name] = failureReason(error);
      if (source.id==='remote-ok' && failures[name]==='validation') {
        const code=remoteFailure.get(error.message);
        if (code) failures[name]=code;
      }
      console.warn('Unable to refresh ' + name + ' (' + failures[name] + '). Preserving eligible cached jobs.');
      // An earliest retry time is useful even when the server sends no
      // Retry-After. Never make a second request during the current pass.
      const earliest = time + source.minMinutes*60_000;
      if (Number.isFinite(earliest)) {
        retryAfter[name] = new Date(Math.max(earliest,Date.parse(error.retryAt) || 0)).toISOString();
      } else if (error.retryAt) retryAfter[name] = error.retryAt;
      if (hub(source) && error.status === 429) resumeHub = Date.parse(retryAfter[name]);
      failedSources.push(name);
      collected.push(...cached);
    }
  }
  if (scheduled && !successes) {
    if (attempts) {
      if (!previous.size) throw new Error('No active listings to preserve');
      // Record provider cooldowns even during a complete outage. Leave the
      // release, all pages and the last successful check time untouched.
      const staleSources = Object.keys(sourceChecks).filter(name=>staleVerification({verified:sourceChecks[name]},time));
      const retained = { ...old, sourceChecks, sourceAttempts, failedSources, retryAfter, staleSources };
      retained.sourceHealth = buildSourceHealth(retained,previous.values(),sourceSet,time,failures);
      await publishManifest(manifestPath,retained);
    }
    return { release:old.release, jobs:[...previous.values()], unchanged:true };
  }
  // Publish no earlier than the last successful observation. This does not
  // advance the individual verification time of cached or stale listings.
  time=latestCheck;
  now=new Date(time).toISOString();
  // Check the window before deduplication so an aged mirror cannot displace
  // a current listing. This also prunes rows held during a partial outage.
  const jobs = trimToBudget(deduplicate(collected.filter(job=>withinPublicationWindow(job,time)),time).sort(newestFirst)).map(attachAtsUrl);
  if (!jobs.length) throw new Error('No active listings to publish from ' + sourceSet.map(source=>source.name).join(', '));
  const release = releaseId(now, jobs);
  const files = await writeSegments(folder, release, jobs);
  const staleSources = Object.keys(sourceChecks).filter(name=>staleVerification({verified:sourceChecks[name]},time));
  const manifest = {
    refreshed:now, newestPosted:jobs[0].posted, release, previousRelease:old.release,
    sources:Object.keys(sourceChecks), sourceChecks, sourceAttempts, failedSources, staleSources, retryAfter, ...files, discoveryVersion,
  };
  manifest.sourceHealth = buildSourceHealth({...manifest,sourceHealth:old.sourceHealth},jobs,sourceSet,time,failures,rejected);
  await publishManifest(manifestPath,manifest);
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
