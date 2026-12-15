import { postedTime } from '../web/lib/jobs.mjs';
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
  if (!approvedSource(source) || source.reviewed > now.slice(0,10)) throw new Error('Unapproved employer board');
  const payload = await read(source.endpoint);
  const rows = source.platform==='lever' ? payload : payload?.jobs;
  check(Array.isArray(rows) && rows.length<=250);
  if (source.platform==='lever') check(rows.length<100);
  if (source.platform==='greenhouse') check(payload.meta?.total===rows.length);
  if (source.platform==='ashby') check(!payload.moreDataAvailable && !payload.nextCursor);
  const jobs = new Map();
  for (const row of rows) {
    check(row && typeof row==='object');
    if (row.isListed===false || row.active===false || row.isArchived===true || row.closedAt) continue;
    const input = extract(source,row);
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
