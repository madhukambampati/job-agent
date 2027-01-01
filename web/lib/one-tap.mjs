import {documentBinding,rememberReview,pruneReviews,clearReviews,newestAnswers} from './reviewed-send.mjs';
import {confirmedCloud,hasApplicationHistory,mailedReceipt} from './send-status.mjs';
import {isFollowedOpening} from './followed-openings.mjs';
import {readLocal,saveLocal,validateLocal} from './local.mjs';
import {activeProfile,readProfiles} from './profiles.mjs';
import {resolveAtsUrl} from '../../scripts/ats-url.mjs';
import {manualQuestion} from '../../extension/validation.mjs';
import {isTracked,recordOneTap} from './track-job.mjs';
import {entryId,historyKey,matcher,readHistoryFile} from '../../cloud/history.mjs';
import {active,answersAt,applyTarget,cloudTarget,final,laptopTarget,linkTitle,maxResumeBytes,states,validateRequest} from '../../cloud/request.mjs';

// Private one-tap Apply. This browser keeps the resume and answers. A copy goes
// to the owner's service only when they tap Apply, and is deleted after the attempt.
export {active,applyTarget,cloudTarget,final,laptopTarget,maxResumeBytes,states};
export const oneTapKey = () => { const key = readLocal('oneTapKey',''); return typeof key === 'string' && /^[\w-]{43}$/.test(key) ? key : ''; };
// Pairing and revocation also update the tab that wrote to local storage.
export function watchDevice(update) {
  const sync = event => { if (!event.key || event.key === 'careerkit:oneTapKey') { if(event.type==='storage') clearReviews(); update(); } };
  window.addEventListener('storage',sync);
  window.addEventListener('careerkit:device',sync);
  return () => {
    window.removeEventListener('storage',sync);
    window.removeEventListener('careerkit:device',sync);
  };
}
export function setDevice(key) {
  const previous=oneTapKey();
  if (!saveLocal('oneTapKey',key)) return false;
  if(previous!==key) clearReviews();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('careerkit:device'));
  return true;
}
// A feed row must identify a validated employer, tenant and posting. Private
// company lists get their own separately checked routes from /cloud/board.
export const oneTapEligible = job => Boolean(cloudTarget(job?.applyUrl) && (isFollowedOpening(job) || resolveAtsUrl(job)));
export const oneTapJob = job => Boolean(oneTapKey() && oneTapEligible(job));
// Opening a public form does not require pairing or authorize a submission.
export const manualForm = job => laptopTarget(job?.applyUrl) ? resolveAtsUrl(job) : '';

const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
// Pay, notice and Canadian eligibility are reused only via the facts
// confirmed in setup. A job-specific exception must never replace those
// values, including old exact answers saved by a previous site version.
const individual = /\b(?:non ?(?:compete|competition|solicit\w*|concurrence)|restrictive covenants?|relatives?|related|family|spouses?|relationship|parents?|siblings?|brothers?|sisters?|mother|father|child(?:ren)?|licen[cs]\w*|criminal|crimes?|charge[sd]?|convict\w*|offen[sc]es?|felon(?:y|ies)|background|bilingual|fluency|fluent|languages?|french|english|speak|judiciaires?|casier|criminel\w*|infractions?|condamn\w*|permis|famille|proches?|conjoint\w*|freres?|s(?:oe|œ)urs?|enfants?|bilingues?|langues?|anglais|francais|eligib\w*|entitled|permitted|work rights?|sponsor\w*|salary|compensation|pay|wages?|notice|start(?:ing)?|availability|salaire|remuneration|preavis|disponibilite|autorise\w*|admissible\w*)\b/i;
export function reusable(entry) {
  if(typeof entry?.question!=='string') return false;
  const words=[entry.question,...[].concat(entry.answer)].join(' ').normalize('NFKC');
  const normalized=words.normalize('NFD').replace(/\p{M}/gu,'').replace(/[\p{Pd}\s]+/gu,' ');
  return !manualQuestion.test(words) && !manualQuestion.test(normalized) && !individual.test(normalized);
}
// A question about this office, team or posting has another answer elsewhere,
// even when the next employer uses the same words.
const posting = /\b(?:office|on ?site|in ?person|hybrid|remote(?:ly)?|commut\w*|relocat\w*|days? (?:a|per) week|this (?:role|position|job|location|company|opportunity|schedule|employer)|the (?:role|position|company|team)|here|us|our|we)\b/i;
export const rememberable = entry => reusable(entry) && !posting.test(entry.question.normalize('NFKC').replace(/[\p{Pd}\s]+/gu,' '));
const savedSetup = () => object(readLocal('oneTap',{}));
const answersFor = saved => Array.isArray(saved.answers) ? saved.answers.filter(reusable) : [];
// Kept apart from reusable answers, so a declaration made to one employer never reaches another.
const employersOf = saved => Object.keys(object(saved.employers)).length ? {employers:saved.employers} : {};
const fields = (source,keys) => Object.fromEntries(keys.flatMap(key => source[key] ? [[key,source[key]]] : []));
const contacts = bank => fields(bank,['givenName','familyName','email','tel','linkedin','github','portfolio','street','postalCode','city','province','country']);

// Detect edits to a saved version without retaining a second copy of the
// resume text or work permit notes. This checksum only detects changes
// locally. The private service authenticates the owner separately.
function version(text) {
  let value=2166136261;
  for (let i=0;i<text.length;i++) value=Math.imul(value ^ text.charCodeAt(i),16777619);
  return [text.length,value];
}
const resumeVersion = resume => JSON.stringify([resume.name,resume.updatedAt,version(resume.text)]);
// Compare the actual profile ID, resume ID and approved contact fields.
// Ignore unrelated changes such as search filters. This stays local.
function profileBinding({id,bank,resumes,defaultResumeId}) {
  const resume=resumes.find(item=>item.id===defaultResumeId) ?? (resumes.length===1 ? resumes[0] : null);
  if (!resume) throw new Error('Save a default resume in Profile first.');
  return {profileId:id,resumeId:resume.id,version:resumeVersion(resume),contact:contacts(bank),
    name:bank.name,salary:bank.salary,notice:bank.notice,notes:version(JSON.stringify([bank.authorization,bank.sponsorship]))};
}
const sameBinding = (a,b) => JSON.stringify(a)===JSON.stringify(b);
function matchesProfile(saved) {
  if (!saved.binding) return false;
  try { return sameBinding(saved.binding,profileBinding(activeProfile(readProfiles()))); }
  catch { return false; }
}
export const setupBelongsToProfile = () => matchesProfile(savedSetup());
// Existing standalone setups have their own deliberately approved file.
const mismatched = saved => Object.hasOwn(saved,'binding') && !matchesProfile(saved);

// Call only after a successful directory write. Switching profiles or default
// versions disarms the approval, but deleting its owner or version removes it.
export function pruneProfileSetup(directory) {
  const {binding}=savedSetup();
  if (!binding) return;
  const owner=directory?.items.find(item=>item.id===binding.profileId);
  const resume=owner?.resumes.find(item=>item.id===binding.resumeId);
  if (resume && resumeVersion(resume)===binding.version) return;
  localStorage.removeItem('careerkit:oneTap');
  localStorage.removeItem('careerkit:oneTapResume');
}

export function profileSetup(profile, facts = {}, approved = false) {
  const {bank}=profile;
  const person=contacts(bank);
  if (facts.province) person.province=facts.province;
  const confirmed=fields(facts,['source','workCanada','sponsorship','livesCanada','adult','workedBefore','anyEmployer','referred','employer','consent','dataConsent']);
  if (bank.salary) confirmed.salary=bank.salary;
  if (bank.notice) confirmed.start=bank.notice;
  const binding=profileBinding(profile), saved=savedSetup();
  return {binding,person,facts:confirmed,answers:sameBinding(binding,saved.binding) ? answersFor(saved) : [],approved:approved===true,
    ...(sameBinding(binding,saved.binding) && employersOf(saved))};
}

export function readSetup() {
  const saved=savedSetup();
  if (mismatched(saved) || !saved.person) {
    let person={};
    try { person=contacts(activeProfile(readProfiles()).bank); } catch { /* no usable profile */ }
    return {person,facts:{},answers:[],approved:false};
  }
  return {person:object(saved.person),facts:object(saved.facts),answers:answersFor(saved),approved:saved.approved===true,...employersOf(saved),
    ...(saved.binding && {binding:saved.binding})};
}
export const readResume = () => {
  if (mismatched(savedSetup())) return null;
  const file=readLocal('oneTapResume',null);
  return file?.name && file?.bytes ? file : null;
};

// The text of the resume version that was approved with the file, if it came from Profile.
export function approvedText() {
  const {binding}=savedSetup();
  if (!binding || !setupBelongsToProfile()) return '';
  return activeProfile(readProfiles()).resumes.find(item=>item.id===binding.resumeId)?.text ?? '';
}

// A file replacement must never inherit a previous approval if the second
// storage write fails. Disarm first and restore the prior setup on failure.
export function saveSetup(resume,setup) {
  if (mismatched(setup)) return false;
  const previous=readLocal('oneTap',null), file=readLocal('oneTapResume',null);
  if(!saveLocal('oneTap',{...setup,approved:false})) return false;
  if(!saveLocal('oneTapResume',resume)) {
    saveLocal('oneTap',previous);
    return false;
  }
  if(!setup.approved || saveLocal('oneTap',setup)) return true;
  if(saveLocal('oneTapResume',file)) saveLocal('oneTap',previous);
  return false;
}

export async function resumeFile(file) {
  const type = /\.pdf$/i.test(file.name) ? 'application/pdf' : /\.docx$/i.test(file.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : '';
  if (!type || !file.size || file.size > maxResumeBytes) throw new Error('Choose a PDF or DOCX file under 1 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = type === 'application/pdf' ? [0x25,0x50,0x44,0x46] : [0x50,0x4b,3,4];
  if (signature.some((value,i) => bytes[i] !== value)) throw new Error('This file is not a valid PDF or DOCX.');
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i,i + 32768));
  const name = file.name.replace(/[^\p{L}\p{N}._ -]/gu,'').slice(-100);
  return {name,type,bytes:btoa(text)};
}

export function requestFor(job, setup = readSetup(), resume = readResume()) {
  if (!setup.approved || !resume || mismatched(setup)) throw new Error('Finish profile setup before applying.');
  const clean = Object.fromEntries(Object.entries(setup.person).flatMap(([key,value]) => typeof value === 'string' && value.trim() ? [[key,value.trim()]] : []));
  const place = [clean.city,clean.province,clean.country].filter(Boolean).join(', ');
  const person = {...clean,name:[clean.givenName,clean.familyName].filter(Boolean).join(' '),...(clean.city && {location:place})};
  const facts = Object.fromEntries(Object.entries(setup.facts).filter(([,value]) => value === true || (typeof value === 'string' && value.trim())));
  const countries = job.countries ?? [];
  const request = {url:job.applyUrl ?? job.url,title:job.title.slice(0,240),company:job.company.slice(0,240),
    canada:job.canada ?? (countries.length === 1 && countries[0] === 'canada'),person,facts,answers:answersAt(setup.employers,cloudTarget(job.applyUrl ?? job.url)?.key,setup.answers),resume};
  validateRequest(request);
  return request;
}
export function setupReady() {
  try { requestFor({applyUrl:'https://job-boards.greenhouse.io/example/jobs/1',title:'x',company:'x'}); return true; }
  catch { return false; }
}

/** @param {string} method @param {string} path @param {any} [body] @param {AbortSignal} [signal] */
export async function call(method,path,body,signal) {
  const key = oneTapKey();
  let response;
  try {
    response = await fetch('/cloud/' + path,{method,signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{...(key && {authorization:'Bearer ' + key}),...(body && {'content-type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && key && key === oneTapKey()) setDevice('');
  if (!response.ok) throw Object.assign(new Error(typeof data.error === 'string' ? data.error : 'Apply is unavailable. Try again later.'),{past:data.past,status:response.status});
  return data;
}

export async function pair(code) {
  if (oneTapKey() || typeof code!=='string' || !/^[\w-]{16,64}$/.test(code)) throw new Error('Open a new private setup link on an unconnected browser.');
  if (!saveLocal('oneTapKey','')) throw new Error('Allow site storage and open the private link in a regular browser window.');
  const {key} = await call('POST','pair',{code});
  if (typeof key!=='string' || !/^[\w-]{43}$/.test(key) || !setDevice(key)) throw new Error('Could not save the connection. Open a new private link in a regular browser window.');
}
export const deviceLink = async () => location.origin + '/one-tap/#' + (await call('POST','link',{})).code;
export const dropOthers = async () => (await call('DELETE','devices')).removed;
export const approveForm = record => call('POST','jobs/' + record.id + '/approve',{form:record.form});
export const answerForm = (record,answers) => call('POST','jobs/' + record.id + '/answer',{answers});
export const cancel = id => call('DELETE','jobs/' + id);

// The private history can lag a local edit, and undated Tracker entries
// aren't shared. Compare posting IDs locally even on "Apply anyway".
// Re-read storage after document generation, without dropping corrupt rows.
/** @param {string} url @param {any[]} [records] */
export function localApplyHold(url,records) {
  const target=cloudTarget(url);
  if (!target) return '';
  if (records===undefined) {
    const unreadable='Unable to check previous applications. Check Tracker before continuing.';
    try { records=JSON.parse(localStorage.getItem('careerkit:tracker')??'[]'); }
    catch { return unreadable; }
    if (!Array.isArray(records) || validateLocal('tracker',records,[]).length!==records.length) return unreadable;
  }
  const posting=entryId(target);
  const matches=value=>{
    const key=historyKey(value);
    return key && entryId({key})===posting;
  };
  const row=records.find(item=>(matches(item.url) || matches(item.pack?.sourceUrl)) && hasApplicationHistory(item));
  if (!row) return '';
  return row.status==='Submission unverified' ? 'Submission unverified. Check Tracker before trying again.'
    : 'Previous application activity. Check Tracker before applying again.';
}

// "again" is the owner's second look at a job with a title they applied to before.
// The browser checks the reviewed file, identity and destination a second
// time after async document generation. The Worker independently authorizes
// the device and enforces the application and document replay rules.
const stillSaved = (known=[],saved) => known.every(item => saved.some(now => now.question===item.question && JSON.stringify(now.answer)===JSON.stringify(item.answer)));
export async function apply(job, again = false, confirmed = [], documents = undefined) {
  const setup=readSetup();
  // A reviewed job keeps the saved answers the owner saw. Later additions are
  // not part of that review, and a changed or removed one needs a new review.
  const base=requestFor(job,documents?.known ? {...setup,answers:documents.known} : setup);
  const key=cloudTarget(base.url)?.key;
  if(documents) {
    const device=oneTapKey();
    if(!key || !device || documents.binding!==await documentBinding(device,setup,base.resume,key) || !stillSaved(documents.known,setup.answers) ||
      oneTapKey()!==device || JSON.stringify(readSetup())!==JSON.stringify(setup) || readResume()?.bytes!==base.resume.bytes) {
      throw new Error('Your profile, resume or connection changed. Review this job again before sending.');
    }
  }
  const exact=newestAnswers(confirmed.filter(item=>documents || !reusable(item)),documents?.jobAnswers??[]);
  const extras=documents?.answers?.filter(reusable)??[];
  const answers=newestAnswers(exact,extras,base.answers).slice(0,200);
  const request={...base,answers,...(again && {again:true}),...(!documents && job.ask && {showForm:true}),...(documents && {
    reviewedDocuments:true,resume:documents.resume,...(documents.showForm && {showForm:true}),
    ...(documents.cover && {cover:documents.cover,coverText:documents.coverText})
  })};
  validateRequest(request);
  const hold=localApplyHold(request.url);
  if (hold) throw new Error(hold);
  const restore=documents && rememberReview(key,{...documents,jobAnswers:exact});
  let record;
  try { ({job:record}=await call('POST','jobs',request)); }
  catch(reason) {
    // Network errors are ambiguous. Keep the copy in case the job was accepted.
    if(restore && reason.status>=400 && reason.status<500 && reason.status!==401) restore();
    throw reason;
  }
  if(documents && (!record || record.state!=='queued' || !record.reviewedDocuments ||
      typeof record.id!=='string' || !record.id || record.key!==key || record.url!==request.url ||
      record.title!==request.title.trim() || record.company!==request.company.trim())) {
    throw new Error('Could not verify the queue response. Check Applications before trying again.');
  }
  const listing = {title:job.title,company:job.company,location:job.location ?? '',applyUrl:request.url,source:job.source ?? '',salaryText:job.salaryText ?? '',countries:job.countries ?? [],canada:request.canada,resumeName:request.resume.name};
  saveLocal('oneTapJobs',{...object(readLocal('oneTapJobs',{})),[record.id]:listing});
  return record;
}
export const listingFor = record => {
  const saved = object(readLocal('oneTapJobs',{}))[record.id];
  // A stale local cache may supplement a cloud result, never redirect it
  // to a different posting or supply the wrong resume name.
  const details=saved?.applyUrl===record.url ? saved : {location:'',countries:[]};
  return {...details,applyUrl:record.url,title:record.title,company:record.company,...(record.ask && {ask:true})};
};
export function linkJob(value, canada) {
  const target = cloudTarget(value.trim());
  if (!target && laptopTarget(value.trim())) throw new Error('Lever and Workday require the employer’s form. Open this job in Chrome and use the AspirantsForYou extension to fill the form.');
  if (!target) throw new Error('Paste a Greenhouse or Ashby job link. Other sites are not supported.');
  const slug = new URL(target.url).pathname.split('/')[1];
  return {title:linkTitle,company:decodeURIComponent(slug),location:canada ? 'Canada' : '',applyUrl:target.url,countries:canada ? ['canada'] : []};
}

// When the owner's laptop last asked for work. 0 means it is not connected.
export let laptopSeen = 0;
/** @type {{day:number,month:number,dailyLimit:number,monthlyLimit:number}|null} */
export let applyUsage = null;
export let allStopped = false;
export const stopAll = async stopped => { allStopped = (await call('POST','stop',{stopped})).stopped === true; return allStopped; };
export const finished = record => call('POST','laptop/' + record.id,{state:'submitted'});

// Applications made here or with another tool. The private service holds the list.
// This device keeps a copy so that every job card can show it.
export const pastListeners = new Set();
let past = null, find = () => null;
const keep = saved => { past = saved; find = matcher(saved.rows); };
const readPast = () => {
  if (past) return past;
  const saved = object(readLocal('oneTapPast',{}));
  keep({turn:Number(saved.turn) || 0,rows:Array.isArray(saved.rows) ? saved.rows : []});
  return past;
};
export const pastJobs = () => readPast().rows;
// Render historical submission labels without migrating stored records or
// changing the identifiers used for duplicate checks and removal.
export const applyLabel = value => value==='1-tap Apply' || value==='One-tap Apply' ? 'Apply' : value;
export const pastId = entryId;
export const appliedBefore = job => { readPast(); return find({key:applyTarget(job?.applyUrl)?.key ?? '',company:job?.company ?? '',title:job?.title === linkTitle ? '' : job?.title ?? ''}); };
async function loadPast(turn) {
  if (readPast().turn === turn) return;
  const {past:rows,turn:now} = await call('GET','history');
  keep({turn:now,rows}); saveLocal('oneTapPast',past);
  for (const run of pastListeners) run();
}
async function addPast(rows) {
  const result = await call('POST','history',{rows});
  await loadPast(-1);
  return result;
}
export async function importPast(text) {
  const {rows,skipped} = readHistoryFile(text);
  return {...await addPast(rows),found:rows.length,skipped};
}
export async function forgetPast(entry) { await (entry ? call('POST','history/remove',{id:entryId(entry)}) : call('DELETE','history')); await loadPast(-1); }
// Applications recorded only in this browser's Tracker also count.
let shared = '';
async function sharePast() {
  const records = readLocal('tracker',[]);
  const eligible = records.filter(item => item?.date && item.status !== 'Withdrawn')
    .map(({company,title,url,date,status}) => ({company,title,url,date,source:status==='Submission unverified' ? status : 'Tracker'}));
  // A draft can gain an outcome without changing the number of rows.
  const snapshot=JSON.stringify(eligible);
  if (shared===snapshot) return;
  const rows=eligible.filter(item=>!appliedBefore({applyUrl:item.url,company:item.company,title:item.title}));
  if (rows.length) await addPast(rows);
  shared = snapshot;
}

// What the owner has to do next, for the lists and the counts.
export const groupOf = job => active(job.state) ? 'progress' : mailedReceipt(job) ? 'applied' : job.state === 'submitted' ? (job.laptop || confirmedCloud(job) ? 'applied':'needs')
  : ['attachment','closed','unavailable','refused','expired'].includes(job.state) || (!job.laptop && ['changed','invalid'].includes(job.state)) ? 'failed' : 'needs';

// Copy each final result into Tracker once, even when the site was closed.
export async function refresh({shareTracker=true}={}) {
  const device=oneTapKey(), previous=Object.keys(object(readLocal('oneTapJobs',{})));
  const {jobs,laptop = 0,past:turn = 0,stopped = false,usage = null} = await call('GET','jobs',undefined,AbortSignal.timeout(15000));
  if (oneTapKey()!==device) return [];
  pruneReviews(jobs);
  laptopSeen = laptop; allStopped = stopped === true;
  applyUsage = ['day','month','dailyLimit','monthlyLimit'].every(key => Number.isSafeInteger(usage?.[key])) ? usage : null;
  if (shareTracker) await loadPast(turn).catch(() => {});
  if (oneTapKey()!==device) return [];
  const seen = readLocal('oneTapSeen',[]), done = new Set(Array.isArray(seen) ? seen : []);
  let changed = false;
  for (const record of jobs) {
    if ((!record.attempted && !['submitted','unconfirmed'].includes(record.state)) || done.has(record.id)) continue;
    const job=listingFor(record);
    if (record.key && applyTarget(record.url)?.key!==record.key) continue;
    const uncertain=record.attempted || (record.state==='submitted' && !record.laptop && !confirmedCloud(record));
    if (recordOneTap(job,uncertain?'unconfirmed':record.state,job.resumeName ?? '',record.updated,record.evidence)) { done.add(record.id); changed = true; }
  }
  if (shareTracker) await sharePast().catch(() => {});
  if (oneTapKey()!==device) return [];
  const ids = new Set(jobs.map(record => record.id));
  if (changed) saveLocal('oneTapSeen',[...done].filter(id => ids.has(id)));
  const listings = object(readLocal('oneTapJobs',{}));
  // A new tap can finish in another tab during the GET. Prune only old rows.
  const removed=previous.filter(id=>!ids.has(id));
  if (removed.length) {
    for(const id of removed) delete listings[id];
    saveLocal('oneTapJobs',listings);
  }
  return jobs;
}
export const recordFor = (job,jobs) => { const key = applyTarget(job?.applyUrl)?.key; return key ? jobs.find(record => record.key === key) : undefined; };
export {isTracked};

export function saveAnswers(entries) {
  if (mismatched(savedSetup())) return false;
  const setup = readSetup(), key = value => value.normalize('NFKC').toLowerCase().trim();
  const fresh = new Set(entries.map(item => key(item.question)));
  return saveLocal('oneTap',{...setup,answers:[...entries.filter(reusable),...setup.answers.filter(item => !fresh.has(key(item.question)))].slice(0,200)});
}
export function forgetAnswer(question) {
  const setup=readSetup();
  return !mismatched(savedSetup()) && saveLocal('oneTap',{...setup,answers:setup.answers.filter(item=>item.question!==question)});
}
