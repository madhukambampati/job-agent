// A single applicant-requested public posting, never part of discovery, bulk
// preparation or submission. Both sides of the worker validate the identity.
import { cleanfeedsSource, validCleanfeeds } from '../../scripts/cleanfeeds.mjs';
import { storesignalSource, validStoresignal } from '../../scripts/storesignal.mjs';
import { openApplySource, validOpenApply } from '../../scripts/open-apply.mjs';
import { decodeFeedText } from '../../scripts/feed-text.mjs';
import { manualQuestion } from '../../extension/validation.mjs';
import { postedTime } from './discovery.mjs';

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

class PostingError extends Error {}
const closed = 'This Greenhouse job may have closed or expired. Check the original posting before continuing.';
const mismatch = 'The Greenhouse posting differs from this listing. Verify the employer and requirements on the original page.';
const invalid = 'Greenhouse did not return a readable job description. Check the posting and paste the description here.';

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

// Quoted attribute values can contain '>' and must never leak into a match.
function tagEnd(html,start) {
  let quote='';
  for (let i=start;i<html.length && i<=start+16_384;i++) {
    const char=html[i];
    if (quote) { if (char===quote) quote=''; }
    else if (char==='"' || char==="'") quote=char;
    else if (char==='>') return i;
  }
  throw new PostingError(invalid);
}

function hidden(attrs) {
  for (const [,key,double,single,plain] of attrs.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'">]+)))?/g)) {
    const value=double??single??plain??'';
    if (/^(?:hidden|inert)$/i.test(key) ||
        (/^aria-hidden$/i.test(key) && /^true$/i.test(value)) ||
        (/^style$/i.test(key) && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(value))) return true;
  }
  return false;
}

// Treat escaped HTML as text, never a document. Discard markup attributes
// and non-posting containers. Never load an image, frame, stylesheet or URL.
function descriptionText(value) {
  if (typeof value!=='string') throw new PostingError(invalid);
  const html=decodeFeedText(value.replace(/&(?:amp;)?#(?:0*(?:9|10|13)|x0*[9ad]);/ig,'\n'));
  const suppress=/^(?:script|style|template|svg|iframe|object|noscript|form|label|fieldset|button|textarea|select|dialog|canvas)$/;
  const lines=/^(?:h[1-6]|p|ul|ol|li|div|br|hr|section|tr|td|th|article|blockquote)$/;
  const empty=/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
  let start=0, blocked='', depth=0, text='';
  const markup=/<!--|<\/?[a-z][a-z0-9:-]*\b/ig;
  for (let match; (match=markup.exec(html));) {
    if (!blocked) text+=html.slice(start,match.index);
    const comment = match[0]==='<!--';
    const end=comment ? html.indexOf('-->',markup.lastIndex) : tagEnd(html,markup.lastIndex);
    if (end<0 || end-markup.lastIndex>16_384) throw new PostingError(invalid);
    const attrs=html.slice(markup.lastIndex,end);
    start=markup.lastIndex=end+(comment ? 3 : 1);
    if (comment) continue;
    const closing=match[0][1]==='/';
    const tag=match[0].slice(closing?2:1).toLowerCase();
    if (blocked) {
      if (tag===blocked) {
        depth+=closing?-1:1;
        if (!depth) blocked='';
      }
      continue;
    }
    if (lines.test(tag)) text+='\n';
    if (!closing && !empty.test(tag) && (suppress.test(tag) || hidden(attrs))) {
      blocked=tag; depth=1;
    }
  }
  if (blocked) throw new PostingError(invalid);
  const result=(text+html.slice(start)).replace(/[\t\r ]+/g,' ').replace(/ *\n[ \n]*/g,'\n').trim();
  if (result.length<30 || result.length>100_000 || /[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufffd]/.test(result))
    throw new PostingError(invalid);
  if (/\b(?:this (?:job|position|posting|opening) (?:is (?:closed|no longer available)|has (?:closed|expired|been filled))|no longer accepting applications)\b/i.test(result))
    throw new PostingError(closed);
  return result;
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
