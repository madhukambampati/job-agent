import { postedTime } from '../web/lib/jobs.mjs';

// The free API is delayed 24 hours. Display only on our own board, credit
// Remote First Jobs and use its listing URL for every outbound application.
export const rfjSource = Object.freeze({
  id:'rfj', name:'Remote First Jobs', host:'remotefirstjobs.com',
  endpoint:'https://remotefirstjobs.com/api/search-jobs?category=qa',
  rights:'https://remotefirstjobs.com/jobs-api', minMinutes:230, maxPages:5,
});

const levels = new Map([
  ['intern','entry'], ['entry_level','entry'], ['middle','experienced'],
  ['senior','senior'], ['staff','senior'], ['principal','leadership'],
  ['manager','leadership'], ['director','leadership'],
]);

function checkPage(data, page) {
  const notice = data?._README_;
  if (typeof notice !== 'string' || !notice.includes('Do not submit jobs from Remote First Jobs to third-party websites')
      || !notice.includes('Include a link to the Remote First Jobs URL and credit Remote First Jobs')
      || !notice.includes('Jobs are available 24 hours after publication.')
      || !notice.includes('You may show these jobs on your site or job board.')) {
    throw new Error('Remote First Jobs API notice changed and needs review');
  }
  if (data.page !== page || !Array.isArray(data.jobs) || data.jobs.length > 100 || data.jobs_count !== data.jobs.length)
    throw new Error('Remote First Jobs returned an invalid or incomplete page');
}

function validLabel(value) {
  return typeof value === 'string' && value.trim() && value.length <= 240 && !/[<>\p{Cc}]/u.test(value);
}

function checkListing(row) {
  // Do not reconstruct the link or substitute a company URL. Only the two
  // documented RFJ paths ending in the exact identifier can reach the board.
  const link = typeof row?.url === 'string' && row.url.length <= 400 &&
    /^https:\/\/remotefirstjobs\.com\/(?:companies\/[a-z0-9-]+\/)?jobs\/([a-z0-9][a-z0-9-]*-\d+)$/.exec(row.url);
  if (!link || link[1] !== row.id || row.category !== 'qa' || !validLabel(row.title) || !validLabel(row.company_name)
      || !Array.isArray(row.locations) || row.locations.length > 128 || !row.locations.every(value => value === '' || validLabel(value))
      || row.locations.join(', ').length > 4000 || typeof row.description !== 'string' || !row.description.trim()
      || !Number.isFinite(postedTime(row.published_at))
      || (row.expires_at != null && !Number.isFinite(postedTime(row.expires_at)))) {
    throw new Error('Remote First Jobs returned an invalid listing');
  }
}

export async function collectRfj({source,now,previous,read,normalize}) {
  if (source.endpoint !== rfjSource.endpoint || source.name !== rfjSource.name || source.host !== rfjSource.host || source.id !== rfjSource.id)
    throw new Error('Unexpected Remote First Jobs source');
  const jobs = [], seen = new Set();
  const pages = Math.min(source.maxPages ?? rfjSource.maxPages,rfjSource.maxPages);
  for (let page = 0; page < pages; page++) {
    const data = await read(page ? source.endpoint + '&page=' + page : source.endpoint);
    checkPage(data,page);
    for (const row of data.jobs) {
      checkListing(row);
      if (seen.has(row.id)) throw new Error('Remote First Jobs repeated a listing across the collection');
      seen.add(row.id);
      // The catalog currently carries no per-listing closure or expiry field.
      // A later successful collection replaces the entire prior RFJ segment.
      if (row.active === false || row.is_active === false || row.closed_at ||
          (row.status != null && !['active','open'].includes(row.status))) continue;
      // Salary bounds lack a currency and period. Empty locations do not
      // establish worldwide eligibility. Never request company logos.
      const job = normalize({
        id:row.id, url:row.url, title:row.title, company_name:row.company_name,
        description:row.description, category:row.category, publication_date:row.published_at,
        candidate_required_location:row.locations.filter(Boolean).join(', '),
      },source,now,previous);
      if (!job || job.applyUrl !== row.url || job.source !== source.name || job.sourceId !== row.id)
        throw new Error('Remote First Jobs listing could not be normalized with attribution');
      job.level = levels.get(row.seniority) ?? job.level;
      if (row.expires_at) job.expiresAt = row.expires_at;
      jobs.push(job);
    }
    if (data.jobs.length < 100) break;
  }
  if (!jobs.length) throw new Error('Remote First Jobs returned no active listings');
  return jobs;
}
