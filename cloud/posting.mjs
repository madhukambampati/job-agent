// The description of one posting the owner opened for review. It comes from the
// employer's documented public job board API. Nothing is stored.
import {load} from './boards.mjs';
import {cloudTarget} from './request.mjs';
import {descriptionText} from '../web/lib/posting-text.mjs';

const title = value => typeof value === 'string' ? value.replace(/\s+/g,' ').trim().slice(0,240) : '';
const read = (row,html) => ({title:title(row.title),description:descriptionText(html)});

export async function fetchPosting(value, get = fetch) {
  const target = cloudTarget(value);
  if (!target) return null;
  const url = new URL(target.url), id = target.key.split(':').at(-1);
  // Ashby names are case-sensitive. The duplicate key is not, so take the name from the link.
  const board = encodeURIComponent(url.searchParams.get('for') ?? decodeURIComponent(url.pathname.split('/')[1]));
  if (target.provider === 'greenhouse') return load('https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs/' + id,
    body => String(body?.id) === id ? read(body,body.content) : null,get);
  return load('https://api.ashbyhq.com/posting-api/job-board/' + board,body => {
    const row = Array.isArray(body?.jobs) ? body.jobs.find(job => job?.id === id && job.isListed !== false) : null;
    return row ? read(row,row.descriptionHtml) : null;
  },get);
}
