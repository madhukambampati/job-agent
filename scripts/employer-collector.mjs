import { postedTime } from '../web/lib/jobs.mjs';
import { employmentOptions } from '../web/lib/employment.mjs';
import { exactRecord } from '../extension/employer-target.mjs';
import { approvedSource, validEmployerPosting } from './employer-source.mjs';
import { salaryFields } from './feed-salary.mjs';

const style = new Map([['remote','remote'], ['hybrid','hybrid'], ['onsite','onsite'], ['on-site','onsite']]);
const interval = new Map([['per-year','year'], ['per-month','month'], ['per-week','week'], ['per-hour','hour']]);

// A malformed row, partial response or unexpected application link rejects
// the entire employer refresh. Empty complete boards retire prior listings.
function check(condition) {
  if (!condition) throw new Error('Invalid or incomplete employer catalog');
}
function locations(values) {
  const list = values.filter(v=>v!=null);
  check(list.length<=50 && list.every(v=>typeof v==='string' && v.length<=120));
  const result = [...new Set(list)].join(', ');
  check(result.length<=4000);
  return result;
}

const required = ['id','title','description','location','active'];
const optional = ['posted','expiresAt','workplace','employmentType'];
function extractPublication(source,row,seen,time) {
  check(exactRecord(row,[...required,...optional.filter(key=>Object.hasOwn(row,key))]));
  const {id,title,description,location,active,posted,expiresAt,workplace,employmentType} = row;
  check(typeof id === 'string' && !seen.has(id) && typeof active === 'boolean'
    && typeof title === 'string' && title.trim() && title.length <= 240
    && typeof description === 'string' && description.trim() && description.length <= 60_000
    && typeof location === 'string' && location.trim() && location.length <= 4000
    && (!Object.hasOwn(row,'workplace') || ['remote','hybrid','onsite'].includes(workplace))
    && (!Object.hasOwn(row,'employmentType') || employmentOptions.includes(employmentType)));
  for (const key of ['posted','expiresAt']) {
    if (Object.hasOwn(row,key)) check(typeof row[key] === 'string' && row[key].length <= 32 &&
      /(?:Z|[+-]\d{2}:\d{2})$/.test(row[key]) && Number.isFinite(postedTime(row[key])));
  }
  check(!posted || !expiresAt || postedTime(posted) < postedTime(expiresAt));
  const url = source.origin+'/jobs/'+id;
  check(validEmployerPosting(source,id,url));
  seen.add(id);
  if (!active || postedTime(expiresAt) <= time || postedTime(posted) > time) return null;
  return {id,url,title,description,candidate_required_location:location,workplace,job_type:employmentType,
    publication_date:posted,expiryDate:expiresAt};
}

function extract(source, row) {
  if (source.platform==='greenhouse') {
    return {
      id:String(row.id), url:row.absolute_url, title:row.title, description:row.content,
      candidate_required_location:locations([row.location?.name]),
      // updated_at reflects edits, not original publication.
      publication_date:row.first_published,
    };
  }
  if (source.platform==='lever') {
    const extra = row.lists ?? [];
    check(Array.isArray(extra) && extra.length<=50 && extra.every(item=>typeof item?.content==='string' && item.content.length<=60_000));
    const text = row.descriptionPlain ?? row.description;
    check(typeof text==='string' && text.length<=60_000);
    return {
      id:row.id, url:row.applyUrl || row.hostedUrl, title:row.text, job_type:row.categories?.commitment,
      candidate_required_location:locations([row.categories?.location, ...(Array.isArray(row.categories?.allLocations) ? row.categories.allLocations : [])]),
      description:[text,...extra.map(item=>item.content),row.additionalPlain].filter(Boolean).join('\n'),
      workplace:style.get(row.workplaceType),
      // createdAt does not establish a public posting date.
    };
  }
  check(Array.isArray(row.secondaryLocations ?? []));
  return {
    id:row.id, url:row.applyUrl || row.jobUrl, title:row.title, description:row.descriptionPlain ?? row.descriptionHtml,
    candidate_required_location:locations([row.location,...(row.secondaryLocations ?? []).map(place=>place?.location)]),
    publication_date:row.publishedAt, job_type:row.employmentType==='Intern'?'internship':row.employmentType,
    workplace:style.get(row.workplaceType?.toLowerCase()) ?? (row.isRemote===true ? 'remote' : ''),
  };
}

export async function collectEmployer({ source, now, previous, read, normalize }) {
  const time = postedTime(now);
  if (!approvedSource(source) || !approvedSource(source,time) || source.reviewed > now.slice(0,10))
    throw new Error('Unapproved employer board');
  const payload = await read(source.endpoint);
  if (!approvedSource(source)) throw new Error('Unapproved employer board');
  const publication = source.platform === 'careerkit';
  if (publication) check(exactRecord(payload,['version','company','complete','jobs'])
    && payload.version === 1 && payload.company === source.company && payload.complete === true);
  // Pagination requires explicit release-time permission and a fixed budget.
  // A partial or unstable listing cannot replace a known complete snapshot.
  let rows=payload?.jobs;
  if(source.platform==='lever') {
    rows=[];
    const ids=new Set();
    let page=payload;
    for(let i=1;;i++){
      check(Array.isArray(page) && page.length<=100 && rows.length+page.length<=250);
      for(const row of page){
        check(typeof row?.id==='string' && !ids.has(row.id));
        ids.add(row.id);
        rows.push(row);
      }
      if(page.length<100) break;
      check(i<source.maxPages && approvedSource(source));
      page=await read(source.endpoint+'&skip='+rows.length);
      check(approvedSource(source));
    }
  }
  check(Array.isArray(rows) && rows.length<=250);
  if (source.platform==='greenhouse') check(payload.meta?.total===rows.length);
  if (source.platform==='ashby') check(!payload.moreDataAvailable && !payload.nextCursor);
  const jobs = new Map();
  const seen = new Set();
  for (const row of rows) {
    check(row && typeof row==='object');
    if (!publication && (row.isListed===false || row.active===false || row.isArchived===true || row.closedAt)) continue;
    const input = publication ? extractPublication(source,row,seen,time) : extract(source,row);
    if (!input) continue;
    check(typeof input.description==='string' && input.description.trim()
      && (input.publication_date == null || Number.isFinite(postedTime(input.publication_date)))
      && validEmployerPosting(source,input.id,input.url));
    const job = normalize({...input,company_name:source.company},source,now,previous);
    check(job && job.description && !jobs.has(job.id));
    const range = row.salaryRange;
    if (source.platform==='lever' && range) {
      const { min, max, currency } = range;
      Object.assign(job,salaryFields(job,{min,max,currency,interval:interval.get(range.interval)}));
    }
    jobs.set(job.id,job);
  }
  return [...jobs.values()];
}
