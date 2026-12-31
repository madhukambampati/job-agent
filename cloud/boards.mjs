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

// The public list may omit all three facts. Forward only explicit details
// from this response, never raw custom metadata or a guessed pay period.
function advertisedPay(job,greenhouse) {
  const ranges = greenhouse ? job.pay_input_ranges : job.compensation?.compensationTiers;
  if (!Array.isArray(ranges) || ranges.length!==1) return;
  const components = ranges[0]?.components;
  const salaries = greenhouse ? ranges : Array.isArray(components) ? components.filter(item=>item?.compensationType==='Salary') : [];
  if (salaries.length!==1 || !salaries[0]) return;
  const value = salaries[0];
  const currency = greenhouse ? value.currency_type : value.currencyCode;
  const interval = text(value.interval,24).toLowerCase().replace(/^1 /,'');
  const low = greenhouse ? value.min_cents : value.minValue, high = greenhouse ? value.max_cents : value.maxValue;
  if (typeof currency!=='string' || !/^[A-Z]{3}$/.test(currency) || !['year','month','week','hour'].includes(interval)
    || !Number.isFinite(low) || !Number.isFinite(high) || low<=0 || high<low) return;
  const unit = greenhouse ? 100 : 1;
  return {currency,interval,min:low/unit,max:high/unit};
}

function publicDetails(job,greenhouse) {
  const metadata = greenhouse && Array.isArray(job.metadata) ? job.metadata : [];
  const field = pattern => {
    const fields = metadata.filter(item=>pattern.test(text(item?.name,64)));
    return fields.length===1 ? fields[0].value : '';
  };
  const mode = greenhouse ? field(/^(?:workplace type|work mode|work arrangement)$/i) : job.workplaceType;
  const workplace = text(mode,32).toLowerCase().replace(/[ -]/g,'') || (!greenhouse && job.isRemote===true ? 'remote' : '');
  const type = text(greenhouse ? field(/^(?:employment type|job type)$/i) : job.employmentType,48);
  const salary = advertisedPay(job,greenhouse);
  return {...(['remote','hybrid','onsite'].includes(workplace) && {workplace}),...(type && {type}),...(salary && {salary})};
}

export function readBoard(provider, body, board = '') {
  if (!Array.isArray(body?.jobs)) throw new Error('The employer list has an unexpected format.');
  return body.jobs.slice(0,maxJobs).flatMap(job => {
    if (provider === 'ashby' && job.isListed === false) return [];
    const row = provider === 'greenhouse'
      ? {title:text(job.title,240),location:text(job.location?.name,300),url:web(job.absolute_url),posted:when(job.first_published ?? job.updated_at)}
      : {title:text(job.title,240),location:text([job.location,...(Array.isArray(job.secondaryLocations) ? job.secondaryLocations.map(place => place?.location) : [])].filter(Boolean).join('; '),300),url:web(job.jobUrl),posted:when(job.publishedAt)};
    const form = provider === 'greenhouse' ? hosted(board,job) : '';
    // Keep the existing update fallback for Auto-apply only. Browsing
    // must never use the edit timestamp to advertise a fresh posting.
    const updatedOnly = provider==='greenhouse' && !job.first_published && row.posted;
    return row.title && row.url ? [{...row,...(form && {form}),...(updatedOnly && {updatedOnly:true}),...publicDetails(job,provider==='greenhouse')}] : [];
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

// The questions on one public Greenhouse form, in the shape the form reader uses.
const kinds = {input_text:'text',textarea:'textarea',input_file:'file',multi_value_single_select:'combo',multi_value_multi_select:'checkbox'};
export function readQuestions(body) {
  if (!Array.isArray(body?.questions)) throw new Error('The employer form has an unexpected format.');
  return body.questions.slice(0,100).flatMap((item,n) => {
    const field = item?.fields?.find?.(row => row?.type !== 'textarea') ?? item?.fields?.[0], label = text(item?.label,1000);
    if (!label || !kinds[field?.type]) return [];
    const options = (Array.isArray(field.values) ? field.values : []).map(row => text(row?.label,500)).filter(Boolean).slice(0,80);
    return [{n,label,name:text(field.name,200),required:item.required === true,kind:kinds[field.type],...(options.length && {options})}];
  });
}
export const validIds = ids => Array.isArray(ids) && ids.length > 0 && ids.length <= 5 && ids.every(id => typeof id === 'string' && /^\d{1,20}$/.test(id));
export async function fetchQuestions({board}, ids, get = fetch) {
  return (await Promise.all(ids.map(id => load(sources.greenhouse(board) + '/' + id + '?questions=true',readQuestions,get)))).filter(Boolean);
}

export const fetchBoard = ({provider,board}, get = fetch) => load(sources[provider](board),body => readBoard(provider,body,board),get);
export async function load(url, read, get = fetch) {
  let response;
  try { response = await get(url,{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15_000)}); }
  catch { throw new Error('The employer list did not respond. Try again later.'); }
  if (response.status === 404) return null;
  if (response.status !== 200) throw new Error('The employer list is unavailable. Try again later.');
  try { return read(await bounded(response)); }
  catch (error) { throw error instanceof SyntaxError ? new Error('The employer list has an unexpected format.') : error; }
}
