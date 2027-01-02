import {hasPublishedRoute} from '../../scripts/employer-source.mjs';
import {portalName,boardName} from './listing-display.mjs';
// Public metadata only. No search criteria leave the caller's browser.
export const discoveryDefaults = Object.freeze({
  destination:'', hasDescription:'', company:'', skills:'', mustExclude:'', hideApplied:'', includeUnknown:'', maxSalary:'', payPeriod:'', payRange:'', experience:'', commitment:'', companySize:'', companyStage:'',
  language:'', lmia:'', permit:'', bilingual:'', excludeAgencies:'', excludeGhosts:'',
});
const support = [['available','Offered'],['conditional','Conditional'],['unavailable','Not offered'],['unknown','Unspecified']];
const options = list => list.map(value => [value.toLowerCase(), value]);
export const discoveryOptions = {
  destination:[['direct','Direct to employer'],['Lever','Lever'],['Greenhouse','Greenhouse'],['Ashby','Ashby'],['Workday','Workday'],['SmartRecruiters','SmartRecruiters'],['iCIMS','iCIMS'],['Pinpoint','Pinpoint'],['board','Job board']],
  payPeriod:[['year','Annual'],['month','Monthly'],['fortnight','Fortnightly'],['week','Weekly'],['hour','Hourly']],
  commitment:[['permanent','Permanent'],['fixed-term','Fixed term'],['temporary','Temporary'],
    ['contract','Contract'],['internship','Internship'],['freelance','Freelance']],
  companySize:options(['1-10','11-50','51-200','201-500','501-1000','1001-5000','5001+']),
  companyStage:[['startup','Startup'],['seed','Seed'],['series-a','Series A'],['series-b','Series B'],
    ['series-c-plus','Series C or later'],['public','Publicly traded'],['private','Privately held'],
    ['nonprofit','Nonprofit'],['government','Government']],
  language:options(['English','French','Spanish','German','Portuguese','Italian','Dutch','Japanese','Mandarin','Arabic','Hindi','Korean']),
  lmia:support, permit:support, bilingual:[['required','Required'],['preferred','Preferred'],['exclude','Exclude required']],
};

const selected = value => value !== undefined && value !== null && value !== '';
const clean = value => typeof value === 'string' ? value.toLowerCase().trim() : '';
const periodFactor = (salary, period) => salary.interval === period ? 1
  : salary.currency === 'CAD' && salary.interval === 'month' && period === 'year' ? 12 : 0;

// Overlap is the default. A strict search requires both bounds to fit. Hours and weeks are never
// assumed. Only an explicit monthly CAD amount can be annualized (x12).
function matchesPay(salary, { minSalary, maxSalary, currency, payPeriod, payRange }) {
  const floor = selected(minSalary), ceiling = selected(maxSalary);
  const code = clean(currency).toUpperCase();
  if (!floor && !ceiling && !code && !payPeriod) return true;
  if (!salary || (code && salary.currency !== code) || (!code && (floor || ceiling))) return false;
  if (!/^[A-Z]{3}$/.test(salary.currency) || !discoveryOptions.payPeriod.some(([key])=>key === salary.interval)) return false;
  if (!Number.isFinite(salary.min) || !Number.isFinite(salary.max) || salary.min <= 0 || salary.min > salary.max) return false;
  const period = payPeriod || (floor || ceiling ? 'year' : salary.interval);
  const multiplier = periodFactor(salary, period);
  const low = floor ? Number(minSalary) : 0, high = ceiling ? Number(maxSalary) : Infinity;
  if (!multiplier || !(low >= 0 && low <= high) || (payRange && payRange!=='within')) return false;
  const min=salary.min * multiplier, max=salary.max * multiplier;
  return payRange==='within' ? min>=low && max<=high : max>=low && min<=high;
}

// Treat offset-free source timestamps consistently as UTC across devices.
// A date alone does not establish whether a listing is within the last 24 hours.
export function postedTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(value)) return NaN;
  const date = value.slice(0, 10);
  const midnight = new Date(date);
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return NaN;
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : value + 'Z');
}

export const staleVerification = (job, now = Date.now()) => {
  const stamp = postedTime(job.verified);
  return !(stamp <= now && now - stamp < 86_400_000);
};

const maxPostingAge = 90 * 86_400_000;
const freshPostingAge = 30 * 86_400_000;
export const hasDescription = job => !job.metadataOnly && (typeof job.description === 'string'
  ? !!job.description.trim() : !!job.detailPath && job.hasDescription !== false);

function publication(job, now) {
  // Calendar-only sources provide enough precision for the 90-day quality
  // rule and date ordering, never for a claim about the last 24 hours.
  const date = postedTime(job.posted ?? (job.postedDay && job.postedDay + 'T00:00:00Z'));
  // Never present a verification, discovery or unsupported future date as
  // evidence of publication. Old or undated does not mean closed.
  return date <= now ? date : undefined;
}

function ageOf(date, now) {
  if (date == null) return 'unknown';
  if (now-date > maxPostingAge) return 'older';
  return now-date > freshPostingAge ? 'old' : 'fresh';
}

export function postingAge(job, now = Date.now()) {
  return ageOf(publication(job,now),now);
}

const ageOrder = {fresh:0, unknown:1, old:2, older:3};

// Search and related results use the same ranking after all constraints.
// Calculate each date and optional score only once, keeping the caller's
// original array and the publisher's order for equal matches.
export function rankListings(rows, now = Date.now(), scoreForJob, order='recommended', pay={}, hintForTitle, relevance, applicationPriority) {
  const byName=order==='company' ? new Intl.Collator('en',{sensitivity:'base',numeric:true}) : null;
  const browsing = order==='recommended' && !!relevance;
  return rows.map(job => {
    const date = publication(job, now);
    const age = job.discovery?.evergreen ? 4 : ageOrder[ageOf(date,now)];
    return {
      job,
      age,
      priority: browsing ? applicationPriority?.(job) ?? 0 : 0,
      relevance: browsing ? relevance(job) : 0,
      // Salary comparisons must have a common currency and period. An
      // unconvertible range sorts last, never as a zero or exchange estimate.
      startingPay: order==='salary' && pay.currency && job.salary?.currency===pay.currency &&
        Number.isFinite(job.salary.min) && job.salary.min>0
        ? job.salary.min * periodFactor(job.salary,pay.payPeriod || 'year') : 0,
      stale: Number(staleVerification(job, now)),
      hasText: Number(hasDescription(job)),
      score: hasDescription(job) ? scoreForJob?.(job) ?? -1 : -1,
      hint: hasDescription(job) ? 0 : hintForTitle?.(job.title) ?? 0,
      date: date ?? -Infinity,
    };
  }).sort((a,b) => {
    const byDate=b.date-a.date || 0;
    if (order==='latest') return byDate;
    if (byName) return byName.compare(a.job.company,b.job.company) || byDate;
    if (order==='salary') return b.startingPay-a.startingPay || byDate;
    // Keep explicit sorts exact. On Recommended, surface an actionable
    // match before a board redirect, without promoting old jobs.
    if (browsing && applicationPriority) {
      const ageGroup = Number(a.age>=2)-Number(b.age>=2);
      if (ageGroup || a.priority!==b.priority) return ageGroup || b.priority-a.priority;
    }
    // In discovery, a stale exact title must not outrank a current synonym.
    // With no search words all relevance values tie and the newest job leads.
    if (browsing) return a.age - b.age || b.relevance - a.relevance || byDate ||
      a.stale - b.stale || b.hasText - a.hasText;
    return b.score - a.score || (a.score<0 ? b.hint - a.hint : 0) || a.age - b.age || a.stale - b.stale ||
      b.hasText - a.hasText || byDate ||
      Number(!!b.job.directEmployer) - Number(!!a.job.directEmployer);
  }).map(item => item.job);
}

// Near mirrors retain separate evidence and application destinations. Resolve
// only against the current results so comparison never relaxes a filter.
export function similarOpenings(job, filteredRows) {
  const ids = job?.discovery?.similarIds;
  if (!Array.isArray(ids) || !ids.length) return [];
  return filteredRows.filter(row => row.id !== job.id && ids.includes(row.id)).slice(0,3);
}

// Earlier releases and local bookmarks may predate compact metadata.
// A WeakMap avoids rescanning their descriptions on each keystroke.
const legacy = new WeakMap();
export function matchesDiscovery(job, filter = {}, now = Date.now()) {
  // Search rows point at the full text in a separate static page.
  if (filter.hasDescription && !hasDescription(job)) return false;
  if (filter.destination) {
    const portal = job.directEmployer && (portalName(job.applyUrl) || (filter.destination==='direct' && hasPublishedRoute(job,now)));
    if (filter.destination==='board' ? !boardName(job.applyUrl)
        : !portal || (filter.destination!=='direct' && filter.destination!==portal)) return false;
  }
  if (filter.workplace && !(filter.includeUnknown && !job.workplace)) {
    if (filter.workplace === 'flexible' ? !['remote','hybrid'].includes(job.workplace) : job.workplace !== filter.workplace) return false;
  }
  if (!matchesPay(job.salary, filter)) return false;
  if (!filter.industry && !filter.excludeAgencies && !filter.excludeGhosts && !selected(filter.experience)
      && !filter.commitment && !filter.companySize && !filter.companyStage && !filter.lmia && !filter.permit
      && !filter.language && !filter.bilingual) return true;
  if (!job.discovery && (job.title || job.description) && !legacy.has(job)) legacy.set(job,discoveryMetadata(job).discovery);
  const data = job.discovery ?? legacy.get(job) ?? {};
  if (filter.industry && !clean([job.industry, data.industry].join(' ')).includes(clean(filter.industry))) return false;
  if (filter.excludeAgencies && data.agency) return false;
  if (filter.excludeGhosts && (data.evergreen || staleVerification(job, now) ||
    !(publication(job, now) >= now - maxPostingAge))) return false;
  if (selected(filter.experience) && !(Number.isFinite(data.experience) && data.experience <= Number(filter.experience))) return false;
  for (const key of ['commitment','companySize','companyStage','lmia','permit']) {
    if (filter[key] && filter[key] !== (data[key] ?? 'unknown')) return false;
  }
  if (filter.language && !(Array.isArray(data.languages) && data.languages.includes(filter.language))) return false;
  if (filter.bilingual && (filter.bilingual === 'exclude' ? data.bilingual === 'required' : data.bilingual !== filter.bilingual)) return false;
  return true;
}

const languageNames = new RegExp('\\b(?:' + discoveryOptions.language.map(([name])=>name).join('|') + '|anglais|français)\\b','gi');
const supportTopics = {
  lmia:/\b(?:lmias?|eimt|labou?r market impact assessments?)\b|étude d['’]impact sur le marché du travail\b/i,
  permit:/\b(?:work permits?|permis de travail)\b/i,
  visa:/\b(?:(?:employment-based |work )?(?:visa|immigration|h-?1b|skilled worker|employment pass|s pass|(?:eu )?blue card) (?:support|sponsorship|assistance)|sponsorship (?:for|of) (?:an? |your )?(?:work |employment )?visas?|(?:accredited employer work |work |employment )?visas?|h-?1b|skilled worker visa|employment pass|s pass|(?:eu )?blue card)\b/i,
};

// Count only the records provided by the active collection. Missing permit
// fields are unknown, even when the role takes a position on visa sponsorship.
export function supportCoverage(jobs) {
  const counts = () => ({available:0,conditional:0,unavailable:0,unknown:0});
  const summary = {total:jobs.length,sponsorship:counts(),permit:counts(),lmia:counts()};
  for (const job of jobs) {
    for (const key of ['sponsorship','permit','lmia']) {
      const value = key==='sponsorship' ? job.sponsorship?.status : job.discovery?.[key];
      const bucket = typeof value==='string' && Object.hasOwn(summary[key],value) ? value : 'unknown';
      summary[key][bucket]++;
    }
  }
  return summary;
}

// A matched noun is not an offer. Require a nearby support action or an
// explicit policy, and retain the relevant source text even on long lines.
export function supportClaim(sentence, key) {
  const topic = supportTopics[key];
  if (!topic.test(sentence) || /\?|questions? about/i.test(sentence)) return;
  for (const match of sentence.matchAll(new RegExp(topic.source,'ig'))) {
    const result = claimAt(sentence,key,match);
    if (result) return result;
  }
}
function claimAt(sentence,key,match) {
  const before = sentence.slice(Math.max(0,match.index-100),match.index);
  const end = match.index + match[0].length;
  const after = sentence.slice(end,end+125).replace(/^\)/,'');
  const claim = status => ({status, evidence:sentence.slice(Math.max(0,match.index-108),match.index+132).trim()});
  if (/^[\s,:-]*(?:exempt|(?:is )?(?:not )?(?:required|needed|necessary)|holders?|eligibility|obligatoire|requise?|n['’]est pas nécessaire)\b/i.test(after)
    || /^\s+(?:services?|guidance|information|training|advice|webinars?|for (?:our )?(?:customers|clients)|and mastercard|card|credit card)\b/i.test(after)
    || /\b(?:must|should|already|need to)\s+(?:hold|have|possess|obtain)(?: an?)?(?: valid)?\s*$/i.test(before)) return;
  // A bare visa, work permit or LMIA can describe an applicant's own
  // paperwork. A status attached to sponsorship/support is unambiguous.
  const explicit = /support|sponsorship|assistance/i.test(match[0]) ||
    /^[\s,:-]*(?:support|assistance|sponsorship)\b/i.test(after);
  const response = after.replace(/^[\s,:-]*(?:support|assistance|sponsorship)?\s*(?:and transfer support)?\s*(?:[:–-]\s*)?/i,'');
  // A service offered to customers is not assistance for this hire.
  if (/^(?:(?:is|are|will be|may be|might be|can be) )?(?:(?:provided|offered|available) )?(?:for|to) (?:our |the |its )?(?:customers?|clients?|consumers?)\b/i.test(response)) return;
  if (/\b(?:this|the) (?:job|position|role|opening) (?:does not qualify|is not eligible) for\s*$/i.test(before))
    return claim('unavailable');
  // A role can rule out applicants who need sponsorship even without
  // saying “we cannot sponsor”. Limit the rule to an explicit exclusion.
  if (explicit && (/\b(?:not (?:currently )?considering|(?:cannot|can['’]t|will not|not able to|unable to) consider) (?:candidates|applicants)(?: for this (?:role|position|job))? (?:who|that) (?:currently or in the future )?(?:will )?require (?:any type of )?$/i.test(before)
      || /\bmust have work authori[sz]ation that does not (?:now or in the future )?require $/i.test(before)))
    return claim('unavailable');
  const denial = /\b(?:cannot|can't|can’t|unable to|won['’]t|will not|do not|does not|don['’]t|doesn['’]t|not able to)\s+(?:currently )?(?:provide|offer|support|sponsor|apply for|assist with|sponsor or take over|qualify for)(?: an?| any| new| relocation or| u\.s\.)?\s*$/i;
  if (/\b(?:but |and )?not (?:available )?for this (?:job|position|role|opening)\b/i.test(after)
      || denial.test(before) || /\b(?:aucune? |ne (?:proposons|fournissons) pas d['’])$/i.test(before)
      || (explicit || key === 'lmia') && (/\b(?:no|without)(?: (?:any|requiring|needing|employer|company|current|future)){0,4}\s*$/i.test(before)
        || /^(?:(?:is|are|will be|can be) )?(?:not (?:available|offered|provided|supported)|unavailable|no\b)/i.test(response))) {
    return claim('unavailable');
  }
  // Other vacancies and historical policies do not authorize a positive
  // status for this job, regardless of the clause's position.
  if (/\b(?:other|unrelated|different|previous|past) (?:jobs?|positions?|roles?|openings?)\b/i.test(before+' '+after) ||
      /\b(?:historically|previously|in the past)\b/i.test(before+' '+after)) return;
  if (/\b(?:not|never|no|cannot|unable|couldn['’]t|won['’]t|can['’]t|don['’]t|doesn['’]t)\b/i.test(before)) return;
  if (/^visa$/i.test(match[0]) && !explicit && !/\bsponsor\b/i.test(before)) return;
  const active = /\b(?:we|(?:the )?(?:company|employer)|our team)(?: (?:may|might|can|will|could|are able to|is able to|help|assist|be able to)){0,2} (?:offer|provide|sponsor|support|assist with|apply for|help with|provide support for)s?(?: an?| the| your| canadian| new){0,2}\s*$/i.test(before);
  const passive = /^(?:(?:is|are|will be|may be|might be|can be) )?(?:available|provided|offered|supported|considered|yes)\b/i.test(response);
  // Eligibility for this particular opening indicates possible support.
  // Eligibility of an applicant, company or other positions does not.
  if (explicit && /\bthis (?:role|position|job|opening) (?:is|(?:may|might|can) be) eligible for (?:relocation (?:and|&) )?$/i.test(before))
    return claim('conditional');
  if (explicit && /^(?:[A-Z]{2,3} )?$/.test(before) && /^\s*\(if applicable\)[.!]?$/i.test(after))
    return claim('conditional');
  const stated = passive && (explicit || key === 'lmia');
  const french = key !== 'visa' && /^(?:est )?(?:disponible|offerte?|fournie?)\b/i.test(response);
  if (!active && !stated && !french) return;
  return claim(/\b(?:if|depending|may|might|possible|considered|case.by.case|eligible|subject to|(?:for|in) (?:some|qualified|selected|certain|select)|only (?:if|for|in))\b/i.test(before + ' ' + after)
    ? 'conditional' : 'available');
}

const sizes = [10,50,200,500,1000,5000,Infinity];
const sizeIndex = x => sizes.findIndex(limit => x <= limit);
const workplaces = new Map([['remote','remote'],['hybrid','hybrid'],['onsite','onsite'],['on-site','onsite'],['on site','onsite'],['in-office','onsite']]);
const arrangement = /\b(?:this (?:is (?:an? )?|(?:role|position|job) is (?:an? )?)|(?:work(?:place)? (?:style|model|type|arrangement)|location)\s*[:–-]\s*)(?:(?:full|part)[- ]time[ ,]+)?(?:fully |100% )?(hybrid|remote|on[ -]?site|in-office)(?=\s+(?:work|job|position|role|in\b|based|arrangement|opportunity)|[.,;\n]|$)/i;
const stages = [
  ['series-a',/\bseries A\b/i],['series-b',/\bseries B\b/i],['series-c-plus',/\bseries [C-H]\b/i],
  ['seed',/\bseed[- ](?:stage|funded)\b/i],['public',/\bpublicly[- ](?:listed|traded)\b/i],
  ['private',/\bprivately[- ](?:owned|held)\b/i],['nonprofit',/\b(?:not-for-profit|non-profit|nonprofit)\b/i],
  ['government',/\bgovernment (?:agency|department)\b/i],['startup',/\bstart-?up\b/i],
];
const styleTitle = /(?:^|[(|,–—-]\s*)(hybrid|remote|on[ -]?site|in-office)(?=[),:|–—-]|$)/i;
const employment = /(?:\b(?:employment|job|position|contract)(?: type)?\s*[:–-]\s*(?:full[- ]time[ ,]+)?|\b(?:this is a |this (?:role|position) is (?:a )?))(permanent|fixed[- ]term|temporary|internship|freelance)\b/i;
const duration = /\b\d+\s*[- ]\s*(?:month|week|year)s? (?:fixed[- ]term )?contract\b/i;
const preference = /\b(?:preferred|optional|a plus|an asset|a bonus|nice to have|desirable)\b/i;
const sector = /\b(?:we are|we['’]re|is) (?:an? |the )(?:leading |global |fast-growing |Canadian |B2B |B2C |enterprise ){0,4}(fintech|financial services|insurance|banking|healthcare|health tech|software|technology|SaaS|cybersecurity|retail|education|logistics|manufacturing|construction|telecommunications|e-commerce|real estate|energy|consulting|recruitment|staffing|pharmaceutical|biotechnology) (?:company|platform|provider|business|firm|startup|organization|agency)\b/i;

// Keep each literal quote with the detail only. Summary indexes carry the
// compact categories, so filtering never requires a request per candidate.
export function discoveryMetadata(job, sourceText = job.description) {
  const discovery = {}, discoveryEvidence = {};
  const put = (key,value,quote) => {
    discovery[key] = value;
    if (quote) discoveryEvidence[key] = quote.trim().slice(0,240);
  };
  const title = job.title || '', company = job.company || '';
  const text = title + '\n' + (job.description || '').slice(0,12_000);
  let workplace = job.workplace || '';
  const style = title.match(styleTitle) || text.match(arrangement);
  if (style) {
    const stated = workplaces.get(style[1].toLowerCase());
    workplace = job.directEmployer && workplace && workplace !== stated ? '' : stated;
    discoveryEvidence.workplace = style[0].trim();
  }
  if (['permanent','contract','temporary','internship','freelance'].includes(job.type)) put('commitment',job.type);
  if (job.type !== 'mixed') {
    const term = text.match(employment) || title.match(/\b(permanent|fixed[- ]term)\b/i);
    const fixed = text.match(duration);
    if (fixed) put('commitment','fixed-term',fixed[0]);
    else if (term && (!discovery.commitment || /fixed/i.test(term[1]))) put('commitment',term[1].toLowerCase().replace(' ','-'),term[0]);
  }
  // Inspect the same bounded source text used by the visa classifier, even
  // when the public detail page can retain only a shorter excerpt.
  const supportText = title + '\n' + (sourceText || '').slice(0,60_000);
  if (supportTopics.lmia.test(supportText) || supportTopics.permit.test(supportText)) {
    for (const sentence of supportText.split(/(?<=[.!?;])(?<!\b[A-Z]\.[A-Z]\.)\s+|\n+/)) {
      const line = sentence.trim();
      for (const key of ['lmia','permit']) {
        const claim = supportClaim(line,key);
        if (!claim) continue;
        if (discovery[key] && discovery[key] !== claim.status)
          put(key,'conditional', [discoveryEvidence[key],claim.evidence].map(quote=>quote.slice(0,118)).join(' / '));
        else put(key,claim.status,claim.evidence);
      }
    }
  }
  const companyAgency = company.match(/\b(?:staffing|recruitment|recruiting) (?:solutions|services|agency|group|partners|inc\.?|ltd\.?)\b/i);
  if (companyAgency) put('agency',true,companyAgency[0]);
  const languages = new Set();
  for (const sentence of text.split(/\n+|(?<=[.!?;])\s+/)) {
    if (!sentence.trim()) continue;
    const line = sentence.trim();
    if (/\b(?:our client is (?:hiring|seeking|looking for)|(?:hiring|recruiting|searching) (?:on behalf of|for) (?:our|a) client|we are (?:an? )?(?:specialist |leading )?(?:staffing|recruitment|recruiting) (?:agency|firm))\b/i.test(line))
      put('agency',true,line);
    if (/\b(?:no (?:current|immediate) (?:openings?|vacanc(?:y|ies))|(?:apply for|accepting applications for|recruiting for|this (?:posting|position) is for|join) (?:our )?(?:future (?:opportunities|openings)|talent (?:pool|pipeline|community))|this is an? (?:evergreen|pipeline) (?:posting|position))\b/i.test(line)
        || line === title && /\b(?:talent (?:pool|pipeline|community)|expressions? of interest|future (?:opportunities|openings|roles)|evergreen (?:posting|position|role|requisition)|general application|open application|spontaneous application)\b/i.test(title)) put('evergreen',true,line);
    if (!preference.test(line) && !/\b(?:not required|company history|combined experience|our team has|years? of service|for (?:over )?\d+ years|we have \d+ years)\b/i.test(line)) {
      const years = /\b(\d{1,2})(?:\s*(?:-|–|to)\s*\d{1,2})?\+?\s*(?:years?|yrs?)(?:['’]|\s+of)?\s+(?:[\w/+-]+ ){0,5}?(?:experience|expérience|working|developing|building|testing|in\b|with\b)/gi;
      for (const found of line.matchAll(years)) {
        if (Number(found[1]) > (discovery.experience ?? -1)) put('experience',Number(found[1]),found[0]);
      }
      if (/\bno (?:prior |previous |professional )?experience (?:is )?(?:needed|required)\b/i.test(line)
        && discovery.experience == null) put('experience',0,line);
    }
    if (!/\b(?:our client|our customers|partners?|their company|your experience|worked (?:at|for)|experience (?:in|with|at))\b/i.test(line)) {
      const count = line.match(/\b(\d[\d,]{0,15})(?:(\+)|\s*[-–]\s*(\d[\d,]{0,15}))?\s+(?:full-time )?employees\b/i);
      if (count && !/\b(?:under|fewer than|more than|at least|over|up to|serving|clients with)\s*$/i.test(line.slice(0,count.index))) {
        const low = Number(count[1].replaceAll(',',''));
        const high = count[2] ? Infinity : count[3] ? Number(count[3].replaceAll(',','')) : low;
        if (low > 0 && low <= high && sizeIndex(low) === sizeIndex(high))
          put('companySize',discoveryOptions.companySize[sizeIndex(low)][0],count[0]);
      }
      const about = line.match(/\b(?:we are|we['’]re|is (?:an?|the)|we recently (?:raised|closed)|funding stage:)\s+[^.;]{0,85}/i)?.[0];
      if (about && !/\b(?:work with|service|portfolio of|customers?|clients?|experience)\b/i.test(about)) {
        const found = stages.find(([,pattern]) => pattern.test(about));
        if (found) put('companyStage',found[0],about);
      }
      const industry = line.match(sector);
      if (industry) put('industry',industry[1],industry[0]);
    }
    const names = line.match(languageNames) ?? [];
    if ((!names.length && !/\bbilingu/i.test(line)) || /\b(?:not required|no need|not necessary|no (?:language|french|english|bilingual))\b/i.test(line)) continue;
    if (line !== title && !/\b(?:fluen\w*|proficien\w*|speak\w*|written|language\w*|communicat\w*|required|bilingu\w*|must|native|strong|excellent|courant\w*|maîtrise)\b/i.test(line) && !preference.test(line)) continue;
    for (const name of names) {
      const lower = name.toLowerCase();
      languages.add(lower === 'français' ? 'french' : lower === 'anglais' ? 'english' : lower);
    }
    if (names.length) put('languages',[...languages],line);
    if (/\bbilingu\w*\b|\b(?:english|french|anglais|français)\s*(?:and|et|&|\/)\s*(?:english|french|anglais|français)\b/i.test(line)) {
      if (preference.test(line)) put('bilingual','preferred',line);
      else if (line === title || /\b(?:must|require\w*|mandatory|essential|fluen\w*|proficien\w*|obligatoire)\b/i.test(line)) put('bilingual','required',line);
    }
  }
  return { workplace, discovery, discoveryEvidence };
}

// This is a browsing default only. Saved searches, the review queue and
// eligibility checks must not inherit an implied acceptance of unknown terms.
export function employerBrowseFilter(filter, confirmedOnly=false) {
  return filter.destination==='direct' && !confirmedOnly && (filter.workplace || filter.type)
    ? {...filter,includeUnknown:'yes'} : filter;
}
