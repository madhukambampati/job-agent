import { resumeTypes } from './application.mjs';
import { exactRecord, isResolvedEmployer, validReference } from './employer-target.mjs';
export { validatePartners, resolveEmployer } from './employer-target.mjs';

const grants = new WeakMap();
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);

class HttpError extends Error {
  constructor(status) { super(); this.status = status; }
}
function stopOrigin(failure, cause) {
  failure.haltOrigin = true;
  if (cause instanceof HttpError && cause.status === 429) failure.rateLimited = true;
  return failure;
}

const maxResponse = 4096;
async function responseJSON(response, endpoint, status) {
  if (response.status !== status || response.redirected || (response.url && response.url !== endpoint) ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('content-type') ?? '') ||
      Number(response.headers.get('content-length')) > maxResponse || !response.body) {
    await response.body?.cancel();
    throw new HttpError(response.status);
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(maxResponse);
  let length = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      if (length + value.length > maxResponse) throw new Error();
      bytes.set(value,length);
      length += value.length;
    }
  } finally {
    await reader.cancel();
  }
  const raw = new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length));
  const result = JSON.parse(raw);
  // Both contracts are flat objects. Count quoted keys before accepting a
  // result so duplicate JSON members cannot silently override a human gate.
  const tokens = raw.matchAll(/"(?:[^"\\]|\\.)*"\s*(:?)/g);
  let keys = 0;
  for (const token of tokens) if (token[1]) keys++;
  if (keys !== Object.keys(result).length) throw new Error();
  return result;
}

async function exchange({partner,job}, signal, body) {
  const endpoint = partner.origin+'/jobs/'+job+'/careerkit';
  const timeout = AbortSignal.timeout(15_000);
  const request = {
    method:body ? 'POST' : 'GET', body, headers:{Accept:'application/json'},
    redirect:'error', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', mode:'cors',
    signal:signal ? AbortSignal.any([signal,timeout]) : timeout,
  };
  request.signal.throwIfAborted();
  const response = await fetch(endpoint,request);
  const data = await responseJSON(response,endpoint,body ? 201 : 200);
  request.signal.throwIfAborted();
  return data;
}

// Exactly one live grant per in-memory resolved target. No cached eligibility,
// persistent authorization token, follow-up URL, or server-supplied commands.
export async function preflight(target, signal) {
  const failure = new Error('Employer approval or job requirements could not be verified. Continue manually.');
  if (grants.has(target) || !isResolvedEmployer(target)) throw failure;
  grants.set(target,0);
  try {
    const info = await exchange(target,signal);
    const fields = ['name','email','tel','resume','letter'];
    if (!exactRecord(info,['version','job','title','company','approval','active','screening','verification','fields']) ||
        info.version !== 1) throw new Error();
    if (info.job !== target.job || info.company !== target.partner.company ||
        info.title !== target.application.title || info.approval !== target.partner.approval) throw failure;
    if (info.active === false) failure.manual='closed';
    else if (info.verification === true) failure.manual='verification';
    else if (info.screening === true) failure.manual='screening';
    if (info.active !== true || info.screening !== false || info.verification !== false ||
        !Array.isArray(info.fields) || info.fields.length !== fields.length ||
        fields.some((field,index) => info.fields[index] !== field) || !isResolvedEmployer(target)) throw failure;
    grants.set(target,Math.min(Date.parse(target.partner.expires),Date.now()+60_000));
    return true;
  } catch (cause) {
    throw cause === failure ? failure : stopOrigin(failure,cause);
  }
}

function docx(file, name) {
  if (file?.type !== 'docx' || file.name !== name || typeof file.bytes !== 'string' || file.bytes.length > 1_333_336)
    throw new Error();
  const data = atob(file.bytes);
  if (!data.startsWith('PK\x03\x04') || data.length > 1_000_000) throw new Error();
  return new Blob([Uint8Array.from(data,char => char.charCodeAt(0))],{type:resumeTypes.docx});
}

// Call only after the extension has durably claimed the attempt and rechecked
// applicant permission. Any error after that boundary must remain unverified.
export async function deliver(target, attempt, files, signal) {
  const until = grants.get(target);
  const failure = new Error('Submission unverified. Check for a receipt before taking any further action.');
  if (!until) throw failure;
  grants.set(target,0);
  try {
    if (!uuid(attempt) || !exactRecord(files,['resume','letter'])) throw failure;
    const body = new FormData();
    body.append('attempt',attempt);
    body.append('approval',target.partner.approval);
    for (const [key,value] of Object.entries(target.application.profile)) body.append(key,value);
    body.append('resume',docx(files.resume,'Resume.docx'),'Resume.docx');
    body.append('letter',docx(files.letter,'Cover-Letter.docx'),'Cover-Letter.docx');
    if (until <= Date.now()) throw failure;
    const data = await exchange(target,signal,body);
    if (!exactRecord(data,['version','job','attempt','receipt']) || data.version !== 1 || data.job !== target.job ||
        data.attempt !== attempt || !validReference(data.receipt) || data.receipt === attempt) throw failure;
    return data.receipt;
  } catch (cause) {
    throw stopOrigin(failure,cause);
  }
}
