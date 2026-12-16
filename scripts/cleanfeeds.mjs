import { withinPublicationWindow } from '../web/lib/publication-window.mjs';
import { classifyLocation, postedTime } from '../web/lib/jobs.mjs';
import { decodeFeedText } from './feed-text.mjs';

const dataset = 'cleanfeeds/tech-jobs-daily';
export const cleanfeedsSource = Object.freeze({
  id:'cleanfeeds', name:'CleanFeeds', metadataOnly:true, siteOnly:true,
  endpoint:'https://huggingface.co/api/datasets/'+dataset,
  minMinutes:600, maxPages:2, rights:'https://huggingface.co/datasets/'+dataset,
});

const maxAge = 48 * 60 * 60 * 1000;
const maxRows = 1550;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

// Pin both the tenant and the route. A dataset row cannot add a board,
// pass tracking parameters, supply a company name or point to a redirect.
const boards = new Map([
  ['greenhouse:anthropic','Anthropic'], ['greenhouse:discord','Discord'],
  ['greenhouse:reddit','Reddit'], ['greenhouse:figma','Figma'],
  ['greenhouse:cloudflare','Cloudflare'], ['greenhouse:robinhood','Robinhood'],
  ['ashby:linear','Linear'], ['ashby:notion','Notion'], ['ashby:openai','OpenAI'],
  ['ashby:perplexity','Perplexity'], ['ashby:ramp','Ramp'], ['ashby:supabase','Supabase'],
  ['lever:veeva','Veeva'], ['lever:palantir','Palantir'],
]);

function matchesUrl(platform, slug, id, url) {
  if (platform === 'greenhouse') {
    if (!/^\d{1,20}$/.test(id)) return false;
    const path = '/'+slug+'/jobs/'+id;
    if (['cloudflare','figma','robinhood'].includes(slug)) {
      const query = slug==='robinhood' ? '?t=gh_src=&gh_jid=' : '?gh_jid=';
      return url==='https://boards.greenhouse.io'+path+query+id;
    }
    return url==='https://job-boards.greenhouse.io'+path;
  }
  if (!uuid.test(id)) return false;
  if (platform === 'lever') return url==='https://jobs.lever.co/'+slug+'/'+id;
  const tenant = slug==='perplexity' ? 'Perplexity' : slug;
  return platform==='ashby' && url==='https://jobs.ashbyhq.com/'+tenant+'/'+id;
}

export function validCleanfeeds(job) {
  if (typeof job?.sourceId!=='string' || job.sourceId.length>100) return false;
  const [platform,slug,id,extra] = job.sourceId.split(':');
  const company = boards.get(platform+':'+slug);
  if (!company || company !== job.company || !id || extra!==undefined ||
      !matchesUrl(platform,slug,id,job.applyUrl)) return false;
  // normalizeRemotive checks the identity before adding the remaining fields.
  // Restored snapshots must also retain their original public-data boundary.
  if (job.id !== undefined || job.verified !== undefined) {
    const stamp = postedTime(job.sourceSnapshot);
    const indexEntry = job.description===undefined && typeof job.detailPath==='string' &&
      /^[a-f0-9]{24}\/[a-z-]{1,45}-[1-9]\d{0,2}\.json$/.test(job.detailPath);
    return Number.isFinite(stamp) && job.verified===job.sourceSnapshot &&
      job.directEmployer===true && job.metadataOnly===true && (indexEntry || job.description==='') &&
      postedTime(job.expiresAt)===stamp+maxAge &&
      (job.posted===undefined || (platform!=='lever' && postedTime(job.posted)<=stamp));
  }
  return true;
}

function check(condition) {
  if (!condition) throw new Error('Invalid, stale or incomplete CleanFeeds snapshot');
}

function workplace(location) {
  const styles = [
    ['remote',/\bremote\b(?![- ]friendly)/i],
    ['hybrid',/\bhybrid\b/i],
    ['onsite',/\bon[- ]?site\b/i],
  ].filter(([,pattern]) => pattern.test(location));
  return styles.length===1 && !/\b(?:no|not|non|excluding)\b/i.test(location) ? styles[0][0] : '';
}

function rank(row) {
  const canada = classifyLocation(row.location).includes('canada');
  const qa = /\b(?:SDET|QA|tests?|testing|quality (?:assurance|engineer))\b/i.test(row.title);
  return Number(canada)*2 + Number(qa);
}

export async function collectCleanfeeds({source,now,previous,read,normalize}) {
  check(source?.id===cleanfeedsSource.id && source.name===cleanfeedsSource.name &&
    source.endpoint===cleanfeedsSource.endpoint && source.metadataOnly===true);
  const meta = await read(cleanfeedsSource.endpoint);
  check(meta?.id===dataset && meta.cardData?.license==='cc-by-4.0' &&
    meta.private===false && meta.gated===false && meta.disabled===false &&
    typeof meta.sha==='string' && /^[a-f0-9]{40}$/.test(meta.sha) &&
    Array.isArray(meta.siblings) && meta.siblings.length<=500);
  const stamp = postedTime(meta.lastModified);
  const time = postedTime(now);
  const age = time-stamp;
  check(age>=0 && age<maxAge && new Date(stamp).toISOString()===meta.lastModified);
  const file = 'data/jobs-'+meta.lastModified.slice(0,10)+'.json';
  check(meta.siblings.some(row=>row?.rfilename===file));
  for (const job of previous.values()) {
    if (job.source===source.name) check(!(postedTime(job.sourceSnapshot)>stamp));
  }
  // The license decision and the data must come from the same revision.
  const rows = await read(cleanfeedsSource.rights+'/raw/'+meta.sha+'/'+file);
  // The publisher discards runs with fewer than 5,000 rows.
  check(Array.isArray(rows) && rows.length>=5000 && rows.length<=15000);
  const seen=new Set(), platforms=new Set(), eligible=[];
  for (const row of rows) {
    check(typeof row?.source==='string' && typeof row.company==='string' &&
      typeof row.id==='string' && typeof row.url==='string');
    check(/^[a-z]+$/.test(row.source) && !row.company.includes(':'));
    const key = row.source+':'+row.company;
    const company = boards.get(key);
    if (!company) continue; // Other platforms and employer-specific domains.
    const id = key+':'+row.id;
    check(validCleanfeeds({company,sourceId:id,applyUrl:row.url}) && !seen.has(id) &&
      typeof row.title==='string' && row.title.trim() && row.title.length<=240 &&
      typeof row.location==='string' && row.location.length<=240 &&
      !/[<>@\p{C}\uFFFD]|https?:\/\//iu.test(decodeFeedText(row.title+' '+row.location)));
    const timestamp = row.posted_at == null ? -Infinity : postedTime(row.posted_at);
    check(timestamp<=stamp);
    platforms.add(row.source);
    seen.add(id);
    // Apply age limits before the sample cap. An old link with high regional
    // priority should never displace an eligible opening. Lever's creation
    // timestamp is not a publication date, even for retention decisions.
    const posted = row.source==='lever' ? undefined : row.posted_at;
    if (withinPublicationWindow({verified:meta.lastModified,posted,metadataOnly:true},time))
      eligible.push({row,company,id,posted,priority:rank(row),timestamp});
  }
  check(platforms.size===3 && seen.size>=maxRows);
  eligible.sort((a,b)=>b.priority-a.priority || b.timestamp-a.timestamp || a.id.localeCompare(b.id));
  const expiresAt = new Date(stamp+maxAge).toISOString();
  return eligible.slice(0,maxRows).map(({row,company,id,posted})=>{
    // The producer uses first_published and publishedAt for Greenhouse and
    // Ashby. Lever's createdAt cannot establish a public posting date.
    const job = normalize({
      id, title:row.title, company_name:company, url:row.url,
      candidate_required_location:row.location, workplace:workplace(row.location),
      publication_date:posted,
      description:'', expires_at:expiresAt,
    },source,now,previous);
    check(job);
    return {...job,sourceSnapshot:meta.lastModified,verified:meta.lastModified,expiresAt};
  });
}
