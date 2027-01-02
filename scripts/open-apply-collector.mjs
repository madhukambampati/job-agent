// Reads only the columns needed from the compressed daily files, through
// byte ranges. Descriptions are never downloaded or republished.
import { checkResponse } from './source-health.mjs';
import { zstdDecompressSync } from 'node:zlib';
import { parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { classifyLocation, countries, matchesJob, postedTime, roleOptions } from '../web/lib/jobs.mjs';
import { decodeFeedText } from './feed-text.mjs';
import { salaryFields } from './feed-salary.mjs';
import { employers } from './open-apply-employers.mjs';
import { openApplyDataset, openApplySource, validOpenApply } from './open-apply.mjs';

const day = 86_400_000;
const platforms = ['greenhouse','ashby','lever','workday','smartrecruiters'];
const columns = ['id','source_slug','title','apply_url','employment_type','locations','remote','posted_at',
  'salary_min','salary_max','salary_currency','salary_period'];
export const openApplyLimits = { technical:900, other:1800, perEmployer:20, testingDays:180, bytes:80_000_000, requests:150 };
const types = new Map([['fulltime','Full-time'],['parttime','Part-time'],['contract','Contract'],['contractor','Contract'],
  ['intern','Internship'],['internship','Internship'],['temporary','Temporary'],['temp','Temporary'],['permanent','Permanent']]);
// Ashby rows carry no pay period and often a default currency. Only pay with a
// stated period is shown.
const periods = new Map([['PER-YEAR-SALARY','year'],['PER-HOUR-WAGE','hour']]);
const technicalRoles = roleOptions.map(([id])=>id).filter(id=>['devops','cloud','network','cybersecurity','rpa','inference',
  'forward-deployed','business-analyst','software','data','ai','project','product','design'].includes(id));

function check(condition) {
  if (!condition) throw new Error('Invalid, stale or incomplete Open-Apply snapshot');
}
function clean(value) {
  if (typeof value !== 'string' || value.length > 500) return '';
  const text = decodeFeedText(value).replace(/\s+/g,' ').trim();
  return text.length > 200 || /[<>@\p{C}\uFFFD]|https?:\/\//iu.test(text) ? '' : text;
}

// Some boards end with a province code that is also used elsewhere, such as
// "Helmond, NB, Netherlands". A named country always decides.
const abroad = /\b(?:USA?|U\.S\.A?|United States|Netherlands|Belgium|France|Germany|Spain|Italy|Poland|Ireland|India|Mexico|Brazil|Australia|New Zealand|Israel|China|Japan|Singapore|Philippines|South Africa|Slovakia|Namibia|UK|United Kingdom)\b/i;
const smallerPlaces = /^(?:Markham|Kitchener|Waterloo|Burnaby|Laval|Oakville|Etobicoke|Brampton|Vaughan|Longueuil|Kelowna|Halifax)$/i;
function canadian(place) {
  if (classifyLocation(place).includes('canada')) return /\bCanada\b/i.test(place) || !abroad.test(place);
  return smallerPlaces.test(place);
}

const employerName = (platform, slug, tenant, site) => {
  const names = employers[platform];
  return platform === 'workday' ? names[tenant+'/'+site] ?? names[tenant] : names[slug];
};

// Some employers show Greenhouse jobs on their own site, with the Greenhouse
// number in the link. Publish the same job's Greenhouse address, which opens
// that employer page. The number must equal the one in the record.
function greenhouseLink(platform, row) {
  const link = row.apply_url, id = String(row.id).split(':').at(-1);
  if (platform !== 'greenhouse' || typeof link !== 'string' || link.length > 2048 || !URL.canParse(link)) return link;
  const url = new URL(link), numbers = url.searchParams.getAll('gh_jid');
  if (/(?:^|\.)greenhouse\.io$/.test(url.hostname) || url.username || url.password || !/^https?:$/.test(url.protocol)
    || !numbers.length || numbers.some(number=>number !== id)) return link;
  return 'https://boards.greenhouse.io/'+row.source_slug+'/jobs/'+id;
}

export function openApplyCandidate(platform, row, stamp) {
  if (typeof row?.id !== 'string' || typeof row.source_slug !== 'string' || !row.id.startsWith(platform+':') || !Array.isArray(row.locations)) return;
  const [tenant,,site] = platform === 'workday' ? row.source_slug.split('/') : [row.source_slug];
  const company = employerName(platform,row.source_slug,tenant,site);
  const title = clean(row.title), link = greenhouseLink(platform,row);
  if (!company || !title || !validOpenApply({company,sourceId:row.id,applyUrl:link})) return;
  const places = [...new Set(row.locations.flatMap(value=>clean(value).split(/\s*[;|]\s*/)).filter(Boolean))].slice(0,12);
  const local = places.filter(canadian);
  if (!local.length) return;
  // Keep the location text as published. Name the country when a Canadian
  // city or province stands alone, and list Canadian places first.
  const named = local.map(place=>/^Canada[\s,]+Canada$/i.test(place) ? 'Canada'
    : /\b(?:Canada|CAN)\b/i.test(place) ? place : place+', Canada');
  const location = [...named,...places.filter(place=>!local.includes(place))].join('; ').replace(/, ,/g,',').slice(0,230);

  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(row.posted_at ?? '');
  const time = row.posted_at ? postedTime(dateOnly ? row.posted_at+'T00:00:00Z' : new Date(row.posted_at).toJSON()) : NaN;
  const qa = matchesJob({title},{role:'qa'});
  // The daily file lists openings that are still on the employer's board. A
  // testing role stays listed for longer, with its own date shown.
  if (row.posted_at && !(time <= stamp && time > stamp-(qa ? openApplyLimits.testingDays : 28)*day)) return;
  // Workday stops counting after 30 days. Those openings are still listed,
  // yet only testing roles are worth showing without a date.
  if (!row.posted_at && !qa) return;
  const technical = qa || technicalRoles.some(role=>matchesJob({title},{role}));
  const text = location.toLowerCase();
  const workplace = /\bhybrid\b/.test(text) ? 'hybrid' : /\bon[- ]?site\b/.test(text) ? 'onsite'
    : row.remote === true && /\bremote\b/i.test(text+' '+title) ? 'remote' : '';
  return { company, qa, technical, time:time || 0, key:platform+':'+tenant,
    // Lever's date is when the record was created, not when it was posted.
    posted:platform === 'lever' || !row.posted_at || dateOnly ? undefined : new Date(row.posted_at).toJSON(),
    postedDay:dateOnly ? row.posted_at : undefined,
    salary:{ min:Number(row.salary_min), max:Number(row.salary_max), currency:row.salary_currency, interval:periods.get(row.salary_period) },
    raw:{ id:row.id, title, company_name:company, candidate_required_location:location, url:link, workplace,
      job_type:types.get((row.employment_type ?? '').toLowerCase().replace(/[^a-z]/g,'')) ?? '', description:'' } };
}

// Testing roles first, then a mix of recent technical and other openings.
// The same employer can fill only a small part of each group.
export function selectOpenApply(rows, limits = openApplyLimits) {
  const sorted = rows.toSorted((a,b)=>b.time-a.time || a.raw.id.localeCompare(b.raw.id));
  const picked = sorted.filter(row=>row.qa);
  for (const [technical,limit] of [[true,limits.technical],[false,limits.other]]) {
    const counts = new Map(), titles = new Set();
    let size = technical ? picked.length : 0;
    for (const row of sorted) {
      if (size >= limit) break;
      const count = counts.get(row.key) ?? 0, title = row.company+'\n'+row.raw.title.toLowerCase();
      if (row.qa || row.technical !== technical || count >= limits.perEmployer || titles.has(title)) continue;
      counts.set(row.key,count+1); titles.add(title); picked.push(row); size++;
    }
  }
  return picked;
}

const believable = ({min,max,currency,interval}) => ['CAD','USD'].includes(currency) && min <= max && max <= min*4
  && (interval === 'year' ? min >= 20_000 && max <= 900_000 : interval === 'hour' && min >= 14 && max <= 400);

export async function collectOpenApply({source, now, previous, read, normalize, fetcher, deadline, readTable = readParquet}) {
  check(source?.id === openApplySource.id && source.endpoint === openApplySource.endpoint && source.metadataOnly === true);
  const meta = await read(source.endpoint);
  check(meta?.id === openApplyDataset && meta.cardData?.license === 'mit' && meta.private === false && meta.gated === false
    && meta.disabled === false && /^[a-f0-9]{40}$/.test(meta.sha) && Array.isArray(meta.siblings) && meta.siblings.length < 20_000);
  const files = new Map();
  for (const {rfilename:name} of meta.siblings) {
    const match = /^data\/date=(\d{4}-\d{2}-\d{2})\/source=([a-z]+)\/[\w-]+\.parquet$/.exec(name ?? '');
    if (match && platforms.includes(match[2])) files.set(match[1]+'/'+match[2],files.has(match[1]+'/'+match[2]) ? '' : name);
  }
  // Use the newest day that has enough boards. Never mix days, because a
  // job missing from the newer file may have closed.
  const dates = [...new Set([...files.keys()].map(key=>key.slice(0,10)))].sort().reverse();
  const date = dates.find(value=>platforms.filter(name=>files.get(value+'/'+name)).length >= 4);
  check(date);
  const current = postedTime(now);
  const stamp = Math.min(postedTime(meta.lastModified),Date.parse(date+'T23:59:00Z'));
  check(stamp <= current && current-stamp < 2*day);
  for (const job of previous?.values() ?? []) if (job.source === source.name) check(!(postedTime(job.sourceSnapshot) > stamp));

  const budget = { bytes:0, requests:0, deadline, async fetcher(url,init) {
    const response = await fetcher(url,init);
    checkResponse(response,source.name,now);
    return response;
  } };
  const rows = [], ids = new Set();
  for (const platform of platforms) {
    const file = files.get(date+'/'+platform);
    if (!file) continue;
    const table = await readTable(openApplySource.rights+'/resolve/'+meta.sha+'/'+file,budget);
    check(Array.isArray(table) && table.length > 0);
    for (const row of table) {
      const item = openApplyCandidate(platform,row,stamp);
      if (item && !ids.has(row.id)) { ids.add(row.id); rows.push(item); }
    }
  }
  check(rows.length >= 200);
  const verified = new Date(stamp).toISOString(), expiresAt = new Date(stamp+2*day).toISOString();
  return selectOpenApply(rows).map(({raw,posted,postedDay,salary})=>{
    const job = normalize({...raw,publication_date:posted},source,now,previous);
    check(job && job.countries.includes('canada') && job.countries.every(key=>countries.has(key)));
    const row = {...job,...(postedDay ? {postedDay} : {}),verified,sourceSnapshot:verified,expiresAt};
    return believable(salary) ? {...row,...salaryFields(row,salary)} : row;
  });
}

// The repository answers with a signed link to its own file server. Accept
// that single redirect only, and stop at a fixed number of bytes.
async function readParquet(url, budget) {
  const signal = () => {
    const left = (budget.deadline ?? Infinity)-Date.now();
    if (left <= 0) throw new Error('Public collection time limit reached');
    return AbortSignal.timeout(Math.min(left,30_000));
  };
  const redirect = await budget.fetcher(url,{method:'HEAD',redirect:'manual',signal:signal()});
  const target = redirect.headers.get('location'), size = Number(redirect.headers.get('x-linked-size'));
  check([302,307].includes(redirect.status) && URL.canParse(target) && /^https:\/\/[a-z0-9.-]+\.hf\.co\//.test(target)
    && Number.isSafeInteger(size) && size > 1000 && size < 1_000_000_000);
  const file = { byteLength:size, async slice(start, end = size) {
    budget.requests++; budget.bytes += end-start;
    if (budget.requests > openApplyLimits.requests || budget.bytes > openApplyLimits.bytes) throw new Error('Open-Apply download limit reached');
    const response = await budget.fetcher(target,{redirect:'error',signal:signal(),headers:{Range:`bytes=${start}-${end-1}`}});
    check(response.status === 206);
    const bytes = await response.arrayBuffer();
    check(bytes.byteLength === end-start);
    return bytes;
  } };
  const metadata = await parquetMetadataAsync(file);
  check(metadata.num_rows > 0 && metadata.num_rows < 1_000_000);
  const present = new Set(metadata.schema.map(item=>item.name));
  check(['id','source_slug','title','apply_url','locations','posted_at'].every(name=>present.has(name)));
  return parquetReadObjects({file,metadata,columns:columns.filter(name=>present.has(name)),
    compressors:{ZSTD:input=>zstdDecompressSync(input)}});
}
