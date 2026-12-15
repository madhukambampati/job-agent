import {portalName,boardName} from './listing-display.mjs';
// Public metadata only. No search criteria leave the caller's browser.
export const discoveryDefaults = Object.freeze({
  destination:'', hasDescription:'', company:'', skills:'', mustExclude:'', hideApplied:'', includeUnknown:'', maxSalary:'', payPeriod:'', experience:'', commitment:'', companySize:'', companyStage:'',
  language:'', lmia:'', permit:'', bilingual:'', excludeAgencies:'', excludeGhosts:'',
});
const support = [['available','Offered'],['conditional','Conditional'],['unavailable','Not offered'],['unknown','Unspecified']];
const options = list => list.map(value => [value.toLowerCase(), value]);
export const discoveryOptions = {
  destination:[['direct','Direct to employer'],['Lever','Lever'],['Greenhouse','Greenhouse'],['Ashby','Ashby'],['Workday','Workday'],['board','Job board']],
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

// A filter asks whether the two ranges overlap. Hours and weeks are never
// assumed. Only an explicit monthly CAD amount can be annualized (x12).
function matchesPay(salary, { minSalary, maxSalary, currency, payPeriod }) {
  const floor = selected(minSalary), ceiling = selected(maxSalary);
  const code = clean(currency).toUpperCase();
  if (!floor && !ceiling && !code && !payPeriod) return true;
  if (!salary || (code && salary.currency !== code) || (!code && (floor || ceiling))) return false;
  if (!/^[A-Z]{3}$/.test(salary.currency) || !discoveryOptions.payPeriod.some(([key])=>key === salary.interval)) return false;
  if (!Number.isFinite(salary.min) || !Number.isFinite(salary.max) || salary.min <= 0 || salary.min > salary.max) return false;
  const period = payPeriod || (floor || ceiling ? 'year' : salary.interval);
  const multiplier = periodFactor(salary, period);
  const low = floor ? Number(minSalary) : 0, high = ceiling ? Number(maxSalary) : Infinity;
  return multiplier > 0 && low >= 0 && low <= high && salary.max * multiplier >= low && salary.min * multiplier <= high;
}

export const staleVerification = (job, now = Date.now()) => {
  const stamp = Date.parse(job.verified);
  return !(stamp <= now && now - stamp < 86_400_000);
};

// Earlier releases and local bookmarks may predate compact metadata.
// A WeakMap avoids rescanning their descriptions on each keystroke.
const legacy = new WeakMap();
export function matchesDiscovery(job, filter = {}, now = Date.now()) {
  // Search rows point at the full text in a separate static page.
  if (filter.hasDescription && (job.metadataOnly ||
      !(typeof job.description==='string' ? job.description.trim() : job.detailPath))) return false;
  if (filter.destination) {
    const portal = job.directEmployer && portalName(job.applyUrl);
    if (filter.destination==='board' ? !boardName(job.applyUrl)
        : !portal || (filter.destination!=='direct' && filter.destination!==portal)) return false;
  }
  if (filter.workplace && job.workplace !== filter.workplace && !(filter.includeUnknown && !job.workplace)) return false;
  if (!matchesPay(job.salary, filter)) return false;
  if (!filter.industry && !filter.excludeAgencies && !filter.excludeGhosts && !selected(filter.experience)
      && !filter.commitment && !filter.companySize && !filter.companyStage && !filter.lmia && !filter.permit
      && !filter.language && !filter.bilingual) return true;
  if (!job.discovery && job.description && !legacy.has(job)) legacy.set(job,discoveryMetadata(job).discovery);
  const data = job.discovery ?? legacy.get(job) ?? {};
  if (filter.industry && !clean([job.industry, data.industry].join(' ')).includes(clean(filter.industry))) return false;
  if (filter.excludeAgencies && data.agency) return false;
  if (filter.excludeGhosts && (data.evergreen || staleVerification(job, now))) return false;
  if (selected(filter.experience) && !(Number.isFinite(data.experience) && data.experience <= Number(filter.experience))) return false;
  for (const key of ['commitment','companySize','companyStage','lmia','permit']) {
    if (filter[key] && filter[key] !== (data[key] ?? 'unknown')) return false;
  }
  if (filter.language && !(Array.isArray(data.languages) && data.languages.includes(filter.language))) return false;
  if (filter.bilingual && (filter.bilingual === 'exclude' ? data.bilingual === 'required' : data.bilingual !== filter.bilingual)) return false;
  return true;
}

const languageNames = new RegExp('\\b(?:' + discoveryOptions.language.map(([name])=>name).join('|') + '|anglais|français)\\b','gi');
const status = (sentence, topic) => {
  const i = sentence.search(topic);
  if (i < 0 || sentence.includes('?')) return;
  const before = sentence.slice(Math.max(0,i-65),i), after = sentence.slice(i).replace(topic,'').slice(0,90);
  // A permit requirement, LMIA exemption or employer accreditation grants
  // no support for this opening. Require a verb or an explicit status.
  if (/^[ -]*(?:exempt|(?:is )?(?:not )?required|holder|eligib)/i.test(after)) return;
  if (/\b(?:no|without|cannot|can['’]t|unable to|will not|do not|does not)(?: provide| offer| support| sponsor| apply for| assist with)?(?: an?| any)?\s*$/i.test(before)
    || /^[\s:,-]*(?:support |assistance |sponsorship )?(?:is |will be )?(?:not (?:available|offered|provided|supported)|unavailable|no\b)/i.test(after))
    return 'unavailable';
  if (/\b(?:must|should|already|need to)\s+(?:hold|have|possess)(?: an?)?(?: valid)?\s*$/i.test(before)) return;
  const offer = /\b(?:offer|provide|sponsor|support|assist with|apply for|help with)(?: an?| the| your| canadian)?\s*$/i.test(before)
    || /^[\s:,-]*(?:support |assistance |sponsorship )?(?:is |will be |may be |can be )?(?:available|provided|offered|supported|considered|yes\b)/i.test(after);
  if (!offer || /\b(?:not|never|no|cannot|unable)\b/i.test(before)) return;
  return /\b(?:if|depending|may|might|possible|considered|case.by.case|eligible|subject to)\b/i.test(before + after) ? 'conditional' : 'available';
};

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
export function discoveryMetadata(job) {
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
  const companyAgency = company.match(/\b(?:staffing|recruitment|recruiting) (?:solutions|services|agency|group|partners|inc\.?|ltd\.?)\b/i);
  if (companyAgency) put('agency',true,companyAgency[0]);
  const languages = new Set();
  for (const sentence of text.split(/\n+|(?<=[.!?;])\s+/)) {
    if (!sentence.trim()) continue;
    const line = sentence.trim();
    if (/\b(?:our client is (?:hiring|seeking|looking for)|(?:hiring|recruiting|searching) (?:on behalf of|for) (?:our|a) client|we are (?:an? )?(?:specialist |leading )?(?:staffing|recruitment|recruiting) (?:agency|firm))\b/i.test(line))
      put('agency',true,line);
    if (/\b(?:no (?:current|immediate) (?:openings?|vacanc(?:y|ies))|(?:apply for|accepting applications for|recruiting for|this (?:posting|position) is for|join) (?:our )?(?:future (?:opportunities|openings)|talent (?:pool|pipeline|community))|this is an? (?:evergreen|pipeline) (?:posting|position))\b/i.test(line)
        || line === title && /\b(?:talent pool|expressions? of interest|future opportunities|evergreen posting)\b/i.test(title)) put('evergreen',true,line);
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
    if (/\b(?:lmia|labour market impact assessment|work permit|permis de travail)\b/i.test(line)) {
      for (const [key,pattern] of [['lmia',/\b(?:lmia|labour market impact assessment)\b/i],['permit',/\b(?:work permit|permis de travail)\b/i]]) {
        const value = status(line,pattern);
        if (!value) continue;
        if (discovery[key] && discovery[key] !== value) put(key,'conditional',discoveryEvidence[key] + ' / ' + line);
        else put(key,value,line);
      }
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
