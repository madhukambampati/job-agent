// These are records in Sweden's CC0 JobSearch API. The employer URLs
// are destinations only. This collector never requests a page from an ATS.
import { postedTime } from '../web/lib/jobs.mjs';

const day = 86_400_000;
const workdayEmployers = [
  ['5560297029', 'Hitachi Energy Sweden AB', 'hitachi.wd1', 'hitachi'],
  ['5595502856', 'Lyten AB', 'lyten.wd503', 'Lyten_EU_Career_Site'],
  ['5562346865', 'Aktiebolaget Sandvik Coromant', 'sandvik.wd3', 'coromant-jobs'],
  ['5560005331', 'Husqvarna AB', 'husqvarnagroup.wd3', 'External_Career_Site'],
];
// These employer names, organization numbers and SmartRecruiters tenants
// were checked independently. Never infer any of the three from a hostname.
const smartEmployers = [
  ['5560701715', 'H & M Hennes & Mauritz GBC AB', 'HMGroup'],
  ['5561206474', 'AFRY AB', 'AFRY'],
];
const employers = [...workdayEmployers, ...smartEmployers];
const endpoint = 'https://jobsearch.api.jobtechdev.se/search?occupation-field=apaJ_2ja_LuF'
  + employers.map(([id]) => '&employer='+id).join('') + '&sort=pubdate-desc&limit=100';

export const jobtechSource = Object.freeze({
  id:'jobtech', name:'JobTech', direct:true, siteOnly:true, endpoint, minMinutes:300, maxPages:1,
  rights:'https://data.arbetsformedlingen.se/dataservice/jobsearch/',
  fields:'total,hits{id,headline,employer{name,organization_number},workplace_address{country,municipality},working_hours_type{label},application_details{url},publication_date,last_publication_date,application_deadline,removed,description{text}}',
});

// The government feed can add a tracking suffix to AFRY's application link.
// Strip only the observed exact format at collection. The stored link must
// always match the same employer and requisition without any parameters.
function postingUrl(company,link) {
  if (company!=='AFRY AB' || typeof link!=='string' || link.length>500) return link;
  return link.replace(/\?oga=true&trid=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/, '');
}

function matchesDestination(company,link) {
  const smart = smartEmployers.find(([,name]) => name===company);
  if (smart) {
    const prefix='https://jobs.smartrecruiters.com/'+smart[2]+'/';
    return link.startsWith(prefix) && /^[1-9]\d{14}-[a-zA-Z0-9_-]{1,240}$/.test(link.slice(prefix.length));
  }
  const entry = workdayEmployers.find(([,name]) => name===company);
  if (!entry) return false;
  const base = 'https://'+entry[2]+'.myworkdayjobs.com/'+entry[3]+'/job/';
  return link.startsWith(base) &&
    /^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9-]{1,180}_J?R-?\d{4,12}(?:-\d{1,3})?$/.test(link.slice(base.length));
}

// Only the reviewed employer's public job path and requisition number.
// No query strings, fragments, credentials, links to login, or arbitrary tenants.
export function validJobtech(job) {
  const {sourceId,company,applyUrl} = job ?? {};
  if (typeof sourceId !== 'string' || !/^[1-9]\d{7}$/.test(sourceId) ||
      typeof applyUrl !== 'string' || applyUrl.length > 400) return false;
  if (!matchesDestination(company,applyUrl)) return false;
  // normalizeRemotive checks the link before creating the full record.
  if (job.id === undefined && job.verified === undefined) return true;
  const verified = postedTime(job.verified), expiry = postedTime(job.expiresAt);
  return job.source === jobtechSource.name && job.directEmployer === true && job.descriptionTruncated === true
    && job.sourceSnapshot === job.verified && postedTime(job.posted)<=verified
    && expiry>verified && expiry<=verified+day
    && validTitle(job.title) && typeof job.location==='string' && /^(?:[\p{L} -]{1,60}, )?Sweden$/u.test(job.location)
    && (typeof job.description==='string' ? !!job.description && excerpt(job.description,company)===job.description
      : job.description===undefined && typeof job.detailPath==='string' && !!job.detailPath);
}

// The source uses offset-free Swedish wall time. Match the possible CET or
// CEST instants against the actual date. Reject gaps and ambiguous times.
function stockholm(value, clock) {
  if (typeof value !== 'string' || !/^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(value)) return NaN;
  const instant = Date.parse(value+'Z');
  if (!Number.isFinite(instant)) return NaN;
  const matches = [1,2].map(hours => instant-hours*3600_000)
    .filter(time => clock.format(time) === value.replace('T',' '));
  return matches.length === 1 ? matches[0] : NaN;
}

// Keep the English role and requirements sections only. Omit application,
// benefits and recruiter sections. Decline unknown layouts and contact details.
const section = /^(?:how you['’´]ll make an impact|overall areas of responsibilities and activities|about the job|about the role|what you['’]ll do|your responsibilities|role description|job responsibilities):?$/i;
const end = /^(?:more about us|what we offer|our culture|why work at|how to apply|the team$|your application|please submit|last day|application details|interested\?)/i;
const privateText = /[@<>]|&(?:#\w+|\w{2,12});|https?:|www\.|(?:\d[ ()+.–-]*){7}|\b(?:contacts?|recruit(?:er|ment)|hiring manager|union (?:representative|contact)|talent acquisition|kontakt\w*|call us|phone|e-?mail)\b/iu;
function validTitle(title) {
  return typeof title === 'string' && !!title.trim() && title.length<=240 && !/\p{C}/u.test(title) && !privateText.test(title);
}
function excerpt(text,company) {
  if (typeof text !== 'string' || text.length>60_000) return '';
  const lines = text.replace(/\p{Cf}/gu,'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const start = lines.findIndex(line=>section.test(line));
  if (start < 0) return '';
  const smart = smartEmployers.some(([,name])=>name===company);
  const body = [];
  for (const line of lines.slice(start)) {
    if (end.test(line) || (smart && /^(?:why join us|additional information|how to join|apply now)/i.test(line))) break;
    if (privateText.test(line)) return '';
    body.push(line);
  }
  const result = body.join('\n');
  return result.length >= 120 && result.length <= 12_000 ? result : '';
}

export async function collectJobtech({source,now,previous,read,normalize}) {
  if (source?.id!==jobtechSource.id || source.name!==jobtechSource.name || source.direct!==true ||
      source.endpoint!==endpoint || source.fields!==jobtechSource.fields) throw new Error('Unapproved JobTech endpoint');
  const verified = postedTime(now);
  if (!Number.isFinite(verified)) throw new Error('Invalid JobTech verification date');
  const data = await read(endpoint);
  const {hits,total} = data ?? {};
  if (!Array.isArray(hits) || !Number.isSafeInteger(total?.value) || total.value<0 ||
      hits.length !== Math.min(100,total.value)) throw new Error('Incomplete JobTech search');
  const clock = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',dateStyle:'short',timeStyle:'medium'});
  const jobs = [], seen = new Set();
  for (const ad of hits) {
    if (!ad || typeof ad.id !== 'string' || seen.has(ad.id) || typeof ad.removed !== 'boolean')
      throw new Error('Invalid JobTech search result');
    seen.add(ad.id);
    const {id,headline,employer,workplace_address:place} = ad;
    const company = employer?.name, url = postingUrl(company,ad.application_details?.url);
    if (ad.removed || place?.country!=='Sverige' || !validJobtech({sourceId:id,company,applyUrl:url}) ||
        !employers.some(([number,name])=>number===employer.organization_number && name===company)) continue;
    const posted = stockholm(ad.publication_date,clock);
    const deadlines = [ad.application_deadline,ad.last_publication_date].filter(value=>value!=null);
    const until = Math.min(verified+day, ...deadlines.map(value=>stockholm(value,clock)));
    if (!(posted<=verified) || !deadlines.length || !(until>verified)) continue;
    const description = excerpt(ad.description?.text,company);
    if (!description || !validTitle(headline)) continue;
    const city = typeof place.municipality==='string' && /^[\p{L} -]{1,60}$/u.test(place.municipality)
      ? place.municipality.trim() : '';
    const hours = ad.working_hours_type?.label;
    const job = normalize({
      id, url, title:headline, company_name:company, category:'Data/IT',
      candidate_required_location:city ? city+', Sweden' : 'Sweden',
      publication_date:new Date(posted).toISOString(), expires_at:new Date(until).toISOString(),
      job_type:hours==='Heltid'?'full-time':hours==='Deltid'?'part-time':'',
      description, descriptionTruncated:true,
    },source,now,previous);
    if (!job) throw new Error('Invalid JobTech posting');
    jobs.push({...job,sourceSnapshot:now});
  }
  return jobs;
}
