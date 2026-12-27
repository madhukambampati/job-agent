// One employer's published openings, requested by the owner. Both endpoints are
// the documented public job board APIs. Nothing is stored or published.
const sources = {
  greenhouse:board => 'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs',
  ashby:board => 'https://api.ashbyhq.com/posting-api/job-board/' + board,
};
const maxBytes = 12_000_000, maxJobs = 1500;
const text = (value,max) => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\s]+/gu,' ').trim().slice(0,max) : '';
const web = value => typeof value === 'string' && value.length <= 2048 && /^https:\/\//.test(value) && URL.canParse(value) ? value : '';
const when = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';

export const validBoard = input => Object.hasOwn(sources,input?.provider ?? '') && typeof input.board === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(input.board) && !input.board.includes('..');

// Some employers show their jobs on their own site. Greenhouse still hosts the same
// public form that those pages embed.
const hosted = (board,job) => /^https:\/\/job-boards\.greenhouse\.io\//.test(job.absolute_url) || !board || !/^\d{1,20}$/.test(String(job.id)) ? ''
  : 'https://job-boards.greenhouse.io/embed/job_app?for=' + board + '&token=' + job.id;

export function readBoard(provider, body, board = '') {
  if (!Array.isArray(body?.jobs)) throw new Error('The employer list has an unexpected format.');
  return body.jobs.slice(0,maxJobs).flatMap(job => {
    if (provider === 'ashby' && job.isListed === false) return [];
    const row = provider === 'greenhouse'
      ? {title:text(job.title,240),location:text(job.location?.name,300),url:web(job.absolute_url),posted:when(job.first_published ?? job.updated_at)}
      : {title:text(job.title,240),location:text([job.location,...(Array.isArray(job.secondaryLocations) ? job.secondaryLocations.map(place => place?.location) : [])].filter(Boolean).join('; '),300),url:web(job.jobUrl),posted:when(job.publishedAt)};
    const form = provider === 'greenhouse' ? hosted(board,job) : '';
    return row.title && row.url ? [{...row,...(form && {form})}] : [];
  });
}

async function bounded(response) {
  const reader = response.body?.getReader(), chunks = [];
  let size = 0;
  while (reader) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); throw new Error('This employer list is too large.'); }
    chunks.push(value);
  }
  return JSON.parse(await new Blob(chunks).text());
}

export async function fetchBoard({provider,board}, get = fetch) {
  let response;
  try { response = await get(sources[provider](board),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15_000)}); }
  catch { throw new Error('The employer list did not respond. Try again later.'); }
  if (response.status === 404) return null;
  if (response.status !== 200) throw new Error('The employer list is unavailable. Try again later.');
  try { return readBoard(provider,await bounded(response),board); }
  catch (error) { throw error instanceof SyntaxError ? new Error('The employer list has an unexpected format.') : error; }
}
