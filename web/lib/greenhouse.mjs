// A single applicant-requested public posting, never part of discovery, bulk
// preparation or submission. Both sides of the worker validate the identity.
import { cleanfeedsSource, validCleanfeeds } from '../../scripts/cleanfeeds.mjs';
import { storesignalSource, validStoresignal } from '../../scripts/storesignal.mjs';
import { openApplySource, validOpenApply } from '../../scripts/open-apply.mjs';
import { decodeFeedText } from '../../scripts/feed-text.mjs';
import { manualQuestion } from '../../extension/validation.mjs';
import { postedTime } from './discovery.mjs';
import { PostingError, closed, descriptionText, invalid } from './posting-text.mjs';

const origin = 'https://boards-api.greenhouse.io';
const sizeLimit = 512_000;
const label = text => typeof text === 'string' && text.trim().length > 0 && text.length <= 240 &&
  !/[<>\p{Cc}\p{Cf}\ufffd]/u.test(text);
const host = /^(?:job-)?boards\.greenhouse\.io$/;
const sourceKey = /^greenhouse:[a-z0-9][a-z0-9_-]{0,95}:[1-9]\d{0,19}$/i;

// Create a fresh allowlisted payload, even when given a saved job with other
// fields. Never let a job supply an API origin, credentials or a query.
export function greenhouseRequest(job) {
  const now=Date.now();
  if (!job || job.metadataOnly!==true || job.directEmployer!==true ||
      (job.description!=='' && job.description!==undefined) ||
      (job.availability!==undefined && job.availability!=='active') ||
      !label(job.title) || !label(job.company) || !label(job.sourceId) || !sourceKey.test(job.sourceId) ||
      !(postedTime(job.sourceSnapshot)<=now) || job.verified!==job.sourceSnapshot ||
      !(postedTime(job.expiresAt)>now)) return null;
  const {source, sourceId, title, company, verified, sourceSnapshot, expiresAt, applyUrl}=job;
  const request={source, sourceId, title, company, verified, sourceSnapshot, expiresAt, applyUrl,
    directEmployer:true, metadataOnly:true, description:''};
  const valid = source===cleanfeedsSource.name ? validCleanfeeds : source===storesignalSource.name ? validStoresignal
    : source===openApplySource.name ? validOpenApply : null;
  if (!valid?.({...request,posted:job.posted}) || !host.test(new URL(applyUrl).hostname)) return null;
  return request;
}

export function greenhouseEndpoint(job) {
  const request=greenhouseRequest(job);
  if (!request) return '';
  const [,board,,id]=new URL(request.applyUrl).pathname.split('/');
  return origin+'/v1/boards/'+board+'/jobs/'+id;
}

const mismatch = 'The Greenhouse posting differs from this listing. Verify the employer and requirements on the original page.';

async function publicResponse(response) {
  if (response.status===429) throw new PostingError('Greenhouse is limiting requests. Try later or paste the description.');
  if ([404,410].includes(response.status)) throw new PostingError(closed);
  if (response.status!==200 || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'') ||
      Number(response.headers.get('content-length'))>sizeLimit || !response.body) throw new PostingError(invalid);
  const reader=response.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, text='';
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    size+=value.byteLength;
    if (size>sizeLimit) {
      void reader.cancel().catch(()=>{});
      throw new PostingError(invalid);
    }
    text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
}

const normalize = text=>decodeFeedText(text).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/[‐‑–—]/g,'-').trim();
const companyKey = text=>normalize(text).replace(/[, ]+(?:inc|incorporated|ltd|limited|llc|corp|corporation)\.?$/,'');
function verify(data,job) {
  const now=Date.now();
  if (data?.active===false || data?.isListed===false || data?.isArchived || data?.closed_at ||
      /^(?:expired|inactive|closed|unpublished|filled)$/i.test(data?.status) || !(postedTime(job.expiresAt)>now))
    throw new PostingError(closed);
  const validUntil=data?.application_deadline==null ? null : postedTime(data.application_deadline);
  if (validUntil!==null && !(validUntil>now)) throw new PostingError(closed);
  const path=new URL(job.applyUrl).pathname, id=path.split('/').at(-1);
  if (!data || !(typeof data.id==='string' || Number.isSafeInteger(data.id)) || String(data.id)!==id ||
      !label(data.title) || normalize(data.title)!==normalize(job.title) ||
      (data.company_name!=null && (!label(data.company_name) || companyKey(data.company_name)!==companyKey(job.company))) ||
      (data.first_published!=null && !(postedTime(data.first_published)<=now)) ||
      typeof data.absolute_url!=='string' || data.absolute_url.length>512 || !URL.canParse(data.absolute_url))
    throw new PostingError(mismatch);
  // Greenhouse can return a custom careers link. Do not trust or follow it.
  const url=new URL(data.absolute_url);
  if (url.href!==data.absolute_url || url.protocol!=='https:' || url.username || url.password || url.port ||
      !host.test(url.hostname) || url.pathname!==path || url.href.includes('#') ||
      (url.href.includes('?') && !['?gh_jid='+id,'?t=gh_src=&gh_jid='+id].includes(url.search)))
    throw new PostingError(mismatch);
  return {description:descriptionText(data.content),validUntil};
}

const invalidQuestions = 'Could not verify the Greenhouse questions. Check them on the employer’s form or load the description alone.';
const contactLabels = new Map([
  ['first_name',/^first name$/i], ['last_name',/^last name$/i],
  ['email',/^e-?mail(?: address)?$/i], ['phone',/^phone(?: number)?$/i],
]);

// A question can describe alternative controls. Only coalesce the known
// file + pasted text pair. Other compound or sensitive prompts stay manual.
function questionControl(text,fields) {
  if (manualQuestion.test(text)) return;
  if (/^(?:resume|résumé)(?:\s*\/\s*CV)?$|^cover letter$/i.test(text)) {
    const name=/^cover letter$/i.test(text) ? 'cover_letter' : 'resume';
    const file=fields.find(f=>f.name===name && f.type==='input_file');
    const pasted=fields.find(f=>f.name===name+'_text' && f.type==='textarea');
    if (fields.length===Number(!!file)+Number(!!pasted)) return file ?? pasted;
  }
  if (fields.length!==1) return;
  const [field]=fields;
  if (contactLabels.get(field.name)?.test(text) && (field.type==='input_text' ||
      (field.name==='email' && field.type==='input_email') || (field.name==='phone' && field.type==='input_tel'))) return field;
  if (/^question_[1-9]\d{0,19}$/.test(field.name) &&
      /^(?:input_text|textarea|multi_value_single_select|multi_value_multi_select)$/.test(field.type)) return field;
}

// Only the regular application questions are in scope. Never copy option
// values, answers, instructions, demographic, location or compliance groups.
function publicQuestions(questions) {
  if (questions===undefined) return [];
  if (!Array.isArray(questions) || questions.length>50) throw new PostingError(invalidQuestions);
  const seen=new Set();
  return questions.map(question=>{
    const {label:raw,required,fields}=question ?? {};
    if (typeof raw!=='string' || raw.length>2048 || typeof required!=='boolean' ||
        !Array.isArray(fields) || !fields.length || fields.length>8 ||
        !fields.every(f=>label(f?.name) && label(f.type))) throw new PostingError(invalidQuestions);
    const decoded=decodeFeedText(raw).normalize('NFKC');
    if (!label(decoded) || /[\p{Cs}\ufffe\uffff]/u.test(decoded)) throw new PostingError(invalidQuestions);
    const text=decoded.trim().replace(/\s+/g,' ');
    const control=questionControl(text,fields);
    if (control) {
      if (seen.has(control.name)) throw new PostingError(invalidQuestions);
      seen.add(control.name);
    }
    return {label:text,required,field:control?.name ?? '',type:control?.type ?? ''};
  });
}

/** @param {unknown} selected @param {AbortSignal} [signal] @param {boolean} [withQuestions] */
export async function getGreenhouseDescription(selected,signal,withQuestions=false) {
  const job=greenhouseRequest(selected);
  const posting=greenhouseEndpoint(job);
  if (!job || !posting) throw new PostingError(mismatch);
  const endpoint=withQuestions===true ? posting+'?questions=true' : posting;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,12_000);
  try {
    if (controller.signal.aborted) throw new PostingError('Job import cancelled.');
    const response=await fetch(endpoint,{method:'GET',mode:'cors',cache:'no-store',credentials:'omit',
      referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'},signal:controller.signal});
    if (response.redirected || (response.url && response.url!==endpoint)) throw new PostingError(mismatch);
    const data=await publicResponse(response);
    if (controller.signal.aborted) throw new PostingError('Job import cancelled.');
    const details=verify(data,job);
    return withQuestions===true ? {...details,questions:publicQuestions(data.questions)} : details;
  } catch (error) {
    if (signal?.aborted) throw new PostingError('Job import cancelled.');
    if (controller.signal.aborted) throw new PostingError('Greenhouse took too long to respond. Try later or paste the description.');
    if (error instanceof PostingError) throw error;
    throw new PostingError('Unable to load this Greenhouse job. Open the original posting and paste the description.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
    controller.abort();
  }
}
