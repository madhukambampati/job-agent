// Public, metadata-only CC BY 4.0 compilation. See JOB_SOURCES.md for credit.
// Pin the file to the same revision as its public access and license checks.
import { classifyLocation, countries, matchesJob, postedTime } from '../web/lib/jobs.mjs';
import { publicPosting } from '../extension/posting.mjs';
import { decodeFeedText } from './feed-text.mjs';

const dataset = 'storesignalhq/fresh-jobs-sample';
const rights = 'https://huggingface.co/datasets/' + dataset;
export const storesignalSource = Object.freeze({
  id:'storesignal', name:'StoreSignal fresh jobs sample', metadataOnly:true, siteOnly:true,
  endpoint:'https://huggingface.co/api/datasets/' + dataset, rights, minMinutes:600, maxPages:3,
});
const day = 86_400_000;
const hosts = {
  greenhouse:['job-boards.greenhouse.io','boards.greenhouse.io','job-boards.eu.greenhouse.io','boards.eu.greenhouse.io'],
  lever:['jobs.lever.co','jobs.eu.lever.co'],
  ashby:['jobs.ashbyhq.com'],
  smartrecruiters:['jobs.smartrecruiters.com'],
};
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const tenantNames = new Map([
  ['greenhouse:encorem','Encore Market Engagement'],
  ['greenhouse:clutch','Clutch Technologies Inc.'],
  ['smartrecruiters:afry','AFRY AB'], ['smartrecruiters:hmgroup','H & M Hennes & Mauritz GBC AB'],
]);
const compact = text => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const legalSuffix = /[\s,]+(?:inc|llc|ltd|limited|corp|corporation|gmbh|se|ag|sa|bv|ab|plc)\.?$/i;
export const sampleLimit = 1200;

// ATS hosts add a short number when a tenant name is taken, for example
// Nagarro1. Boards also report a legal suffix that the tenant omits. Accept
// only those two differences. The remaining name must still match exactly.
function sameEmployer(company,slug) {
  const tenant=compact(slug), name=compact(company), short=compact(company.replace(legalSuffix,''));
  if (!tenant || !name) return false;
  if (tenant===name) return true;
  if (short.length<3) return false;
  const base=tenant.replace(/(?<=\D)[1-9]\d?$/,'');
  return [tenant,base].some(value=>value===name || value===short);
}
const region = new Map([
  ['CA','canada'],['US','united-states'],['GB','united-kingdom'],['UK','united-kingdom'],
  ['IN','india'],['MY','malaysia'],['DE','germany'],['AU','australia'],['ZA','south-africa'],
  ['NZ','new-zealand'],['SG','singapore'],['CH','switzerland'],['AE','united-arab-emirates'],
  ['NL','netherlands'],['IE','ireland'],['SE','sweden'],
]);

function clean(value) {
  if (typeof value!=='string' || value.length>500) return '';
  const text = decodeFeedText(value).trim();
  return text.length>240 || /[<>@\p{C}\uFFFD]|https?:\/\//iu.test(text) ? '' : text;
}

// The first call is on a normalized link before the builder creates a full
// record. On restore also require the original snapshot and expiry bindings.
export function validStoresignal(job) {
  const { sourceId,applyUrl,company } = job ?? {};
  if (typeof sourceId!=='string' || sourceId.length>160 || !company || clean(company)!==company
      || typeof applyUrl!=='string' || applyUrl.length>400 || !URL.canParse(applyUrl)) return false;
  const parts=sourceId.split(':');
  const [ats,slug,id]=parts;
  if (parts.length!==3 || !Object.hasOwn(hosts,ats) || !/^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(slug)
      || /^(?:jobgether|clera)\d{0,2}$/i.test(slug) || uuid.test(company)) return false;
  if (!sameEmployer(company,slug) && tenantNames.get(ats+':'+slug)!==company) return false;
  const url=new URL(applyUrl);
  if (url.href!==applyUrl || url.protocol!=='https:' || url.username || url.password || url.port
      || !hosts[ats].includes(url.hostname) || applyUrl.includes('#')) return false;
  // Preserve the original URL exactly. No wildcard paths, tracking query,
  // custom employer redirects or cross-tenant job ID substitutions.
  const path=url.pathname.split('/');
  if (path[1].toLowerCase()!==slug.toLowerCase()) return false;
  if (ats==='smartrecruiters') {
    // Preserve the publisher's exact path. The title slug can vary, but the
    // numeric requisition and employer must match the structured record.
    const reference=/^([1-9]\d{0,19})(?:-[a-z0-9_-]{1,240})?$/i.exec(path[2]);
    if (path.length!==3 || reference?.[1]!==id || applyUrl.includes('?')
        || publicPosting(applyUrl)?.provider!=='SmartRecruiters') return false;
  } else if (ats==='greenhouse') {
    if (path.length!==4 || path[2]!=='jobs' || path[3]!==id || !/^\d{1,20}$/.test(id)
      || (applyUrl.includes('?') && url.search!=='?gh_jid='+id)) return false;
  } else if (path.length!==3 || path[2]!==id || !uuid.test(id) || applyUrl.includes('?')) return false;
  if (job.id!==undefined || job.verified!==undefined) {
    const stamp=postedTime(job.sourceSnapshot);
    const index=job.description===undefined && typeof job.detailPath==='string'
      && /^[a-f0-9]{24}\/[a-z-]{1,45}-[1-9]\d{0,2}\.json$/.test(job.detailPath);
    if (!Number.isFinite(stamp) || job.verified!==job.sourceSnapshot || postedTime(job.expiresAt)!==stamp+2*day
        || (!index && job.description!=='') || job.directEmployer!==true || job.metadataOnly!==true
        || (job.posted!==undefined && (ats==='smartrecruiters' || !(postedTime(job.posted)<=stamp && postedTime(job.posted)>=stamp-day)))) return false;
  }
  return true;
}

function check(ok) {
  if (!ok) throw new Error('Invalid, incomplete or stale StoreSignal public sample');
}

function candidate(row,stamp) {
  if (!Object.hasOwn(hosts,row.ats) || !row.id.startsWith(row.ats+':')) return;
  const company=clean(row.company), title=clean(row.title);
  if (!title || !validStoresignal({sourceId:row.id, company, applyUrl:row.url})) return;
  // Avoid re-dated older jobs. An observation time never becomes a posting date.
  const seen=postedTime(row.firstSeen), posted=postedTime(row.postedAt);
  if (!(seen<=stamp && seen>=stamp-day) || (row.postedAt && !(posted<=stamp && posted>=stamp-day))) return;
  const location=clean(row.location);
  if (row.location && !location) return;
  // Only the structured ISO field can make CA a country code. A bare CA
  // in a US address is California. Preserve explicit text for multi-country rows.
  const country=region.get(row.country);
  if (country==='canada' && /(?:\b(?:California|San Francisco|Los Angeles|United States|USA|Vancouver,? WA|Ontario,? CA)\b|,\s*CA$)/i.test(location)
      && !/\bCanada\b/i.test(location)) return;
  const label=countries.get(country);
  const place=label && !location.toLowerCase().includes(label.toLowerCase())
    ? [location,label].filter(Boolean).join(', ') : location;
  if (place.length>240) return;
  const regions=row.country ? [country ?? 'other'] : classifyLocation(place);
  const workplace=/\bhybrid\b/i.test(location) ? 'hybrid' : /\bon[- ]?site\b/i.test(location) ? 'onsite'
    : /\b(?:no|not|non)[- ]?remote\b/i.test(location) ? '' : row.remote==='true' || (!row.remote && /^remote\b/i.test(location)) ? 'remote' : '';
  const priority=(regions.includes('canada') ? 2 : 0) + Number(matchesJob({title},{role:'qa'}));
  // For Lever this sample's postedAt duplicates the posting's createdAt.
  // Keep checking freshness, but neither creation nor firstSeen demonstrates
  // when a role became publicly available.
  // The sample doesn't verify what a SmartRecruiters timestamp means.
  const publication_date = ['lever','smartrecruiters'].includes(row.ats) ? undefined : row.postedAt || undefined;
  return {priority, timestamp:posted || 0, regions, raw:{
    id:row.id, title, company_name:company, candidate_required_location:place, url:row.url,
    publication_date, description:'', workplace,
  }};
}

export async function collectStoresignal({source,now,previous,read,normalize}) {
  check(source?.id===storesignalSource.id && source.metadataOnly===true &&
    source.endpoint===storesignalSource.endpoint && source.name===storesignalSource.name);
  const meta=await read(storesignalSource.endpoint);
  const stamp=postedTime(meta?.lastModified), current=postedTime(now);
  check(meta?.id===dataset && meta.author==='storesignalhq' && meta.private===false && meta.disabled===false
    && meta.gated===false && meta.cardData?.license==='cc-by-4.0' && typeof meta.sha==='string' && /^[a-f0-9]{40}$/.test(meta.sha)
    && Array.isArray(meta.siblings) && meta.siblings.some(item=>item?.rfilename==='jobs.jsonl')
    && stamp<=current && current-stamp<2*day && new Date(stamp).toISOString()===meta.lastModified
    && typeof meta.description==='string' && meta.description.includes('Refreshed on: '+meta.lastModified.slice(0,10)));
  for (const job of previous?.values() ?? []) {
    if (job.source===source.name) check(!(postedTime(job.sourceSnapshot)>stamp));
  }
  const text=await read(rights+'/raw/'+meta.sha+'/jobs.jsonl',true);
  check(typeof text==='string' && text.length<=4_000_000);
  const lines=text.trimEnd().split('\n');
  // A full sample has 5,000 rows. Quiet days, such as holidays, have fewer.
  // Accept those only when the README of the same revision states this exact
  // count and date. A truncated file can never replace a known-good snapshot.
  if (lines.length!==5000) {
    check(lines.length>=500 && lines.length<5000);
    const readme=await read(rights+'/raw/'+meta.sha+'/README.md',true);
    check(typeof readme==='string' && readme.length<=50_000);
    const stated=/^- Rows: ([\d,]{1,7})\s*$/m.exec(readme)?.[1].replaceAll(',','');
    const date=/^- Refreshed on: (\d{4}-\d{2}-\d{2})\s*$/m.exec(readme)?.[1];
    check(Number(stated)===lines.length && date===meta.lastModified.slice(0,10));
  }
  const candidates=[], ids=new Set();
  const fields=['ats','id','company','title','url','location','country','remote','firstSeen','postedAt'];
  for (const line of lines) {
    check(line.length<=4096);
    const row=JSON.parse(line);
    check(row && fields.every(key=>typeof row[key]==='string') && row.id && !ids.has(row.id)
      && (!row.country || /^[A-Z]{2}$/.test(row.country)) && ['','true','false'].includes(row.remote));
    ids.add(row.id);
    const item=candidate(row,stamp);
    if (item) candidates.push(item);
  }
  check(candidates.length>0);
  candidates.sort((a,b)=>b.priority-a.priority || b.timestamp-a.timestamp || a.raw.id.localeCompare(b.raw.id));
  const expiresAt=new Date(stamp+2*day).toISOString();
  return candidates.slice(0,sampleLimit).map(({raw,regions})=>{
    const job=normalize(raw,source,now,previous);
    check(job);
    return {...job,countries:regions,verified:meta.lastModified,sourceSnapshot:meta.lastModified,expiresAt};
  });
}
