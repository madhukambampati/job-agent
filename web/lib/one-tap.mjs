import {readLocal,saveLocal} from './local.mjs';
import {activeProfile,readProfiles} from './profiles.mjs';
import {isTracked,recordOneTap} from './track-job.mjs';
import {active,applyTarget,cloudTarget,final,laptopTarget,linkTitle,maxResumeBytes,states,validateRequest} from '../../cloud/request.mjs';

// Private one-tap Apply. This browser keeps the resume and answers. A copy goes
// to the owner's service only when they tap Apply, and is deleted after the attempt.
export {active,applyTarget,cloudTarget,final,laptopTarget,states};
export const oneTapKey = () => { const key = readLocal('oneTapKey',''); return typeof key === 'string' && /^[\w-]{43}$/.test(key) ? key : ''; };
export const oneTapJob = job => Boolean(oneTapKey() && applyTarget(job?.applyUrl));

const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
export function readSetup() {
  const saved = object(readLocal('oneTap',{}));
  let person = object(saved.person);
  if (!saved.person) {
    try {
      const {bank,details} = activeProfile(readProfiles());
      const known = {...details,...bank};
      person = Object.fromEntries(['givenName','familyName','email','tel','linkedin','github','portfolio','city','province','country'].flatMap(key => known[key] ? [[key,known[key]]] : []));
    } catch { person = {}; }
  }
  return {person,facts:object(saved.facts),answers:Array.isArray(saved.answers) ? saved.answers : [],approved:saved.approved === true};
}
export const readResume = () => { const file = readLocal('oneTapResume',null); return file?.name && file?.bytes ? file : null; };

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
  if (!setup.approved || !resume) throw new Error('Finish one-tap setup first.');
  const clean = Object.fromEntries(Object.entries(setup.person).flatMap(([key,value]) => typeof value === 'string' && value.trim() ? [[key,value.trim()]] : []));
  const place = [clean.city,clean.province,clean.country].filter(Boolean).join(', ');
  const person = {...clean,name:[clean.givenName,clean.familyName].filter(Boolean).join(' '),...(clean.city && {location:place})};
  const facts = Object.fromEntries(Object.entries(setup.facts).filter(([,value]) => value === true || (typeof value === 'string' && value.trim())));
  const countries = job.countries ?? [];
  const request = {url:job.applyUrl ?? job.url,title:job.title.slice(0,240),company:job.company.slice(0,240),
    canada:job.canada ?? (countries.length === 1 && countries[0] === 'canada'),person,facts,answers:setup.answers,resume};
  validateRequest(request);
  return request;
}
export function setupReady() {
  try { requestFor({applyUrl:'https://job-boards.greenhouse.io/example/jobs/1',title:'x',company:'x'}); return true; }
  catch { return false; }
}

export async function call(method,path,body) {
  const key = oneTapKey();
  let response;
  try {
    response = await fetch('/cloud/' + path,{method,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{...(key && {authorization:'Bearer ' + key}),...(body && {'content-type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) saveLocal('oneTapKey','');
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'One-tap Apply is unavailable. Try again later.');
  return data;
}

export async function pair(code) {
  const {key} = await call('POST','pair',{code});
  if (!saveLocal('oneTapKey',key)) throw new Error('This browser blocked saving. Turn off private browsing and ask for a new link.');
}
export const deviceLink = async () => location.origin + '/one-tap/#' + (await call('POST','link',{})).code;
export const cancel = id => call('DELETE','jobs/' + id);
export async function apply(job) {
  const request = requestFor(job), {job:record} = await call('POST','jobs',request);
  const listing = {title:job.title,company:job.company,location:job.location ?? '',applyUrl:request.url,source:job.source ?? '',salaryText:job.salaryText ?? '',countries:job.countries ?? [],canada:request.canada};
  saveLocal('oneTapJobs',{...object(readLocal('oneTapJobs',{})),[record.id]:listing});
  return record;
}
export const listingFor = record => {
  const saved = object(readLocal('oneTapJobs',{}))[record.id] ?? {location:'',applyUrl:record.url,countries:[]};
  return {...saved,title:record.title,company:record.company};
};
export function linkJob(value, canada) {
  const target = applyTarget(value.trim());
  if (!target) throw new Error('Paste a Greenhouse, Ashby, Lever or Workday job link. Other sites are not supported.');
  const {hostname,pathname} = new URL(target.url), slug = target.provider === 'workday' ? hostname.split('.')[0] : pathname.split('/')[1];
  return {title:linkTitle,company:decodeURIComponent(slug),location:canada ? 'Canada' : '',applyUrl:target.url,countries:canada ? ['canada'] : []};
}

// When the owner's laptop last asked for work. 0 means it is not connected.
export let laptopSeen = 0;
export const finished = record => call('POST','laptop/' + record.id,{state:'submitted'});

// Copy each final result into Tracker once, even when the site was closed.
export async function refresh() {
  const {jobs,laptop = 0} = await call('GET','jobs'), seen = readLocal('oneTapSeen',[]), done = new Set(Array.isArray(seen) ? seen : []);
  laptopSeen = laptop;
  let changed = false;
  for (const record of jobs) {
    if (!['submitted','unconfirmed'].includes(record.state) || done.has(record.id)) continue;
    if (recordOneTap(listingFor(record),record.state,readResume()?.name ?? '')) { done.add(record.id); changed = true; }
  }
  const ids = new Set(jobs.map(record => record.id));
  if (changed) saveLocal('oneTapSeen',[...done].filter(id => ids.has(id)));
  const listings = object(readLocal('oneTapJobs',{}));
  if (Object.keys(listings).some(id => !ids.has(id))) saveLocal('oneTapJobs',Object.fromEntries(Object.entries(listings).filter(([id]) => ids.has(id))));
  return jobs;
}
export const recordFor = (job,jobs) => { const key = applyTarget(job?.applyUrl)?.key; return key ? jobs.find(record => record.key === key) : undefined; };
export {isTracked};

export function saveAnswers(entries) {
  const setup = readSetup(), key = value => value.normalize('NFKC').toLowerCase().trim();
  const fresh = new Set(entries.map(item => key(item.question)));
  return saveLocal('oneTap',{...setup,answers:[...entries,...setup.answers.filter(item => !fresh.has(key(item.question)))].slice(0,200)});
}
