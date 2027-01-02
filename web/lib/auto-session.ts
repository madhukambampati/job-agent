import { countries, roleOptions, sponsorshipLabels, postedTime, isExpired } from './jobs.mjs';
import { getFeedFile, validFeed, feedSignal } from './public-feed';
import { readLocal,saveLocal } from './local.mjs';
import { guard } from './records.mjs';
import { filterCandidates, isBlocked } from './autopilot.mjs';
import { QueueMatcherError, validZone } from './watch.mjs';
import {reviewDestination} from './partner-route.mjs';
import {withinPublicationWindow,publicationCutoff} from './publication-window.mjs';
import type { prepareApplication } from './application.mjs';

import {queuePages} from './queue-pages.mjs';
import { discoveryDefaults } from './discovery.mjs';
export const initial = {
  ...discoveryDefaults, included:'', mustInclude:'', mustExclude:'', dailyCap:'5',company:'',skills:'',
  hourly:false, backgroundChecks:false, from:'08:00', until:'20:00', timeZone:'local', pauseInterviews:true, pauseCompanies:false, notifications:false,
  companyCap:'2', dryRun:false,
  country:'worldwide', role:'', query:'', days:'', minMatch:'70', limit:'3', excluded:'', type:'', level:'', sponsorship:'',
  since:'', industry:'', workplace:'', location:'', minSalary:'', currency:'', relocation:false, resumeId:'',
};
export type Filters = typeof initial;
export type PickedJob = {id:string,title:string,company:string,country:string, capture?:string};
export const activityLabels={
  added:'Added for individual review', removed:'Removed from queue', checked:'Checked listings', paused:'Paused',
  failed:'Refresh failed', saved:'Preferences saved', skipped:'Skipped', opened:'Saved for handoff',
  preview:'Dry run checked', edited:'Editing preferences', expired:'Listing unavailable'
};
type Activity={action:keyof typeof activityLabels,at:number,subject:string};
export type Session = {filters:Filters, opened:string[], skipped:string[], waiting:string[], revision:string,
  picks:PickedJob[],history:Activity[],activeUntil:number,checkedAt:number,manualOpened:number,removed:string[]};
export type Card = {job:any, score:number|null, matched:string[], gaps:string[], reasons:string[], evidence:string[][], draft:ReturnType<typeof prepareApplication>};
export type Pending = {
  id:string, title:string, company:string, location:string, applyUrl:string, source:string, sourceId:string,
  detailPath:string, posted?:string, metadataOnly:true
};
export type Board = {job:any, score:number|null, matched:string[], gaps:string[]};
export type Batch = {
  boards:{matches:Board[], total:number, best:number|null, near:number, checked:number},
  pending:Pending[], closest:{score:number, title:string, company:string, terms:string[]}[],
  minimum:number, bestBelow?:{score:number, title:string, company:string, gaps:string[]}|null,
  cards:Card[], refreshed:string, checked:number, candidates:number, total:number, below:number,
  hidden:number, external:number, needsText:number, delayed:boolean, scanned:number, scannedAt:number, capped:number
};

export function preferences(value:unknown):Filters {
  const config = {...initial};
  if (!value || typeof value !== 'object') return config;
  for (const key of Object.keys(initial)) {
    const item = value[key];
    if (typeof item === typeof initial[key] && (typeof item !== 'string' || item.length <= 500)) config[key] = item;
  }
  if (!countries.has(config.country)) config.country = 'worldwide';
  if (!roleOptions.some(([key]) => key === config.role)) config.role = '';
  if (!Object.hasOwn(sponsorshipLabels,config.sponsorship)) config.sponsorship = '';
  if (!/^([1-9]|10)$/.test(config.limit)) config.limit = initial.limit;
  if (!/^(\d{1,2}|100)$/.test(config.minMatch)) config.minMatch = initial.minMatch;
  if (!/^([1-9]|[1-4]\d|50)$/.test(config.dailyCap)) config.dailyCap=initial.dailyCap;
  if (!/^([1-9]|10)$/.test(config.companyCap)) config.companyCap=initial.companyCap;
  if (![config.from,config.until].every(value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) || !validZone(config.timeZone)) {
    config.hourly=false;config.from=initial.from;config.until=initial.until;config.timeZone='local';
  }
  if (!config.hourly) config.backgroundChecks=false;
  return config;
}

export function emptySession(filters:Filters=initial):Session {
  return {filters,opened:[],skipped:[],waiting:[],revision:'',picks:[],history:[],activeUntil:0,checkedAt:0,manualOpened:0,removed:[]};
}
const label=(text:unknown,max=240)=>typeof text==='string' && text.trim() && text.length<=max && !/[\p{Cc}\p{Cf}]/u.test(text);
const validPick=(job:PickedJob)=>job && label(job.id,160) && label(job.title) && label(job.company) && countries.has(job.country)
  && (job.capture===undefined || typeof job.capture==='string' && /^[a-f0-9-]{36}$/.test(job.capture));
const stamp=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>0 && n<8.64e15;
export function readSession():Session|null {
  const data = readLocal('autopilot',null) as Session|null;
  const ids = (values:unknown,max=10) => Array.isArray(values) && values.length <= max && values.every(id => typeof id === 'string' && id.length <= 160);
  if (!data || typeof data.revision !== 'string' || !data.filters || !ids(data.opened) || !ids(data.skipped) || !ids(data.waiting)) return null;
  const picks=Array.isArray(data.picks)?data.picks.slice(0,10).filter(validPick):[];
  const history=Array.isArray(data.history)?data.history.slice(0,40).filter(row=>row && typeof row.action==='string'
    && Object.hasOwn(activityLabels,row.action) && stamp(row.at) && typeof row.subject==='string' && row.subject.length<=500):[];
  return { filters:preferences(data.filters), opened:data.opened, skipped:data.skipped, waiting:data.waiting, revision:data.revision,
    picks,history,activeUntil:stamp(data.activeUntil)?data.activeUntil:0,checkedAt:stamp(data.checkedAt)?data.checkedAt:0,
    manualOpened:Number.isSafeInteger(data.manualOpened)&&data.manualOpened>=0?data.manualOpened:0,removed:ids(data.removed,100)?data.removed:[] };
}

export function completeSession(session:Session) {
  return session.opened.length+session.skipped.length>=Number(session.filters.limit);
}
export function queueStatus(current=readSession()) {
  const state = !current?.checkedAt ? 'Off' : completeSession(current) ? 'Complete' :
    current.activeUntil>Date.now() ? 'Active' : 'Paused';
  return {state, waiting:current ? current.waiting.length+current.picks.length : 0,
    opened:current ? current.opened.length+current.manualOpened : 0,
    skipped:current?.skipped.length??0, dryRun:current?.filters.dryRun??false} as const;
}
export function storeSession(session:Session, action:keyof typeof activityLabels, subject='') {
  const next={...session,revision:crypto.randomUUID(),history:[{action,subject:subject.slice(0,500),at:Date.now()},...session.history].slice(0,40)};
  if (!saveLocal('autopilot',next)) return null;
  window.dispatchEvent(new Event('careerkit:queue'));
  return next;
}
export function pauseQueue() {
  const current=readSession();
  return !!current && !!storeSession({...current,activeUntil:0},'paused');
}
export function isQueued(jobId:string) {
  const current=readSession();
  return !!current && (current.waiting.includes(jobId) || current.picks.some(job=>job.id===jobId));
}
// Never use the queue or captured text as a navigation source. Both the
// index and full listing are validated again for an applicant-picked job.
export function currentAts(job:any,now=Date.now()):string {
  return job && !isExpired(job,now) && withinPublicationWindow(job,now) ? reviewDestination(job,now) : '';
}
const capturePrefix='careerkit:picked-description:';
const validText=(text:unknown):text is string=>typeof text==='string' && !!text.trim() && text.length<=100000 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffe\uffff\p{Cs}]/u.test(text);
function descriptionForPick(job:any,pick:PickedJob,now:number) {
  if (!pick.capture || job.metadataOnly!==true || pick.id!==job.id || pick.title!==job.title || pick.company!==job.company) return null;
  const target=currentAts(job,now);
  if (!target) return null;
  let saved;
  try {saved=JSON.parse(sessionStorage.getItem(capturePrefix+pick.capture) || 'null');} catch {return null;}
  if (!saved || saved.id!==pick.id || saved.target!==target || saved.title!==pick.title || saved.company!==pick.company ||
      saved.source!==job.source || saved.sourceId!==job.sourceId || !validText(saved.description) ||
      !stamp(saved.until) || saved.until<=now || saved.until>now+86_400_000) return null;
  const until=Math.min(saved.until,publicationCutoff(job,now),job.expiresAt==null?Infinity:postedTime(job.expiresAt));
  return {text:saved.description,until};
}

// Reuse only a description explicitly kept for this exact pick in this tab.
// No active scan is needed. Reading a draft cannot resume the queue, extend
// the applicant's retention window or grant permission to share anything.
export function reviewedDescription(job:any,now=Date.now()):{text:string,until:number}|null {
  if (job?.metadataOnly!==true) return null;
  const pick=readSession()?.picks.find(item=>item.id===job.id);
  return pick ? descriptionForPick(job,pick,now) : null;
}

export function removeCaptured(pick?:PickedJob) {
  try {
    if (pick?.capture) sessionStorage.removeItem(capturePrefix+pick.capture);
    if (!pick) for (const key of Object.keys(sessionStorage))
      if (key.startsWith(capturePrefix)) sessionStorage.removeItem(key);
  } catch { /* No access to tab storage. A stale entry cannot authorize a review. */ }
}
export function addToQueue(job:any,country='worldwide',description?:string,deadline?:number|null,activeRevision?:string) {
  const pick:PickedJob={id:job?.id,title:job?.title,company:job?.company,country};
  const target=currentAts(job);
  if (!validPick(pick) || !target) return {ok:false,message:'Choose a current listing with a verified direct employer application link.'};
  const current=readSession()??emptySession({...initial,country});
  // Only the page that already owns an active scan may keep its lease
  // when explicitly saving a description. Other pages still pause it.
  if (activeRevision && current.revision!==activeRevision)
    return {ok:false,message:'Your queue changed. Refresh it before adding a description.'};
  const existing=current.picks.find(item=>item.id===pick.id && item.title===pick.title && item.company===pick.company);
  if ((!existing || !description) && (isQueued(pick.id) || current.picks.some(other=>other.title===pick.title && other.company===pick.company && other.country===country)))
    return {ok:false,message:'This job is already in your review queue.'};
  if (isBlocked(job,readLocal('tracker',[])) || current.opened.includes(pick.id)) return {ok:false,message:'Check your existing application in Tracker.'};
  if (!existing && current.picks.length>=10) return {ok:false,message:'Review or remove a job first. You can add up to 10 jobs by hand.'};
  if (description!==undefined) {
    if (!job.metadataOnly || !validText(description) || (deadline!=null && (!Number.isFinite(deadline)||deadline<=Date.now())))
      return {ok:false,message:'Check the description and posting deadline before queueing.'};
    // Explicitly requested public text stays in this tab. Persist only an
    // opaque handle with the queue. The record never contains a resume.
    const until=Math.min(publicationCutoff(job),deadline??Infinity,Date.now()+86_400_000,
      job.expiresAt==null?Infinity:postedTime(job.expiresAt));
    pick.capture=crypto.randomUUID();
    try {
      sessionStorage.setItem(capturePrefix+pick.capture,JSON.stringify({
        id:pick.id,target,description,until,source:job.source,sourceId:job.sourceId,title:pick.title,company:pick.company,
      }));
    } catch {return {ok:false,message:'Unable to keep this description in this tab. Try preparing the job here.'};}
  }
  const picks=existing?current.picks.map(item=>item===existing?pick:item):[...current.picks,pick];
  const next=storeSession({...current,activeUntil:activeRevision ? current.activeUntil : 0,picks},'added',job.title+' · '+job.company);
  if (!next) {removeCaptured(pick);return {ok:false,message:'Browser storage unavailable or full.'};}
  if (existing) removeCaptured(existing);
  return {ok:true,message:pick.capture?'Added to Autopilot. The description is available in this tab for up to 24 hours.':'Added to Autopilot for review.'};
}

type PendingCheck={row:Pending,filters:Filters,resume:string};
export async function resolvePick(pick:PickedJob,signal:AbortSignal, check?:PendingCheck) {
  const response=await fetch('/feed/index.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:feedSignal(signal)});
  if (!response.ok) throw new Error();
  const feed=await response.json();
  if (!validFeed(feed) || !validPick(pick)) throw new Error();
  const files=feed.segments[pick.country]??[];
  if (!files.length) return null;
  const matches=(item:any)=>item.id===pick.id && item.company===pick.company && item.title===pick.title && !!currentAts(item);
  const item=(await getFeedFile(feed.indexes[pick.country],signal)).find(matches);
  if (!item || !files.includes(item.detailPath)) return null;
  const job=(await getFeedFile(item.detailPath,signal)).find(row=>matches(row) && row.applyUrl===item.applyUrl &&
    row.source===item.source && row.sourceId===item.sourceId && currentAts(row)===currentAts(item));
  if (!job) return null;
  if (check) {
    const {row,filters,resume}=check;
    // Only accept the precise listing the applicant selected. Metadata
    // changes (including new location restrictions) must pass filters again.
    if (row.source!==job.source || row.sourceId!==job.sourceId || row.applyUrl!==job.applyUrl ||
        currentAts(row)!==currentAts(job) || !filterCandidates([item],{...filters,resume}).pending.length ||
        !filterCandidates([{...job,detailPath:item.detailPath}],{...filters,resume}).pending.length) return null;
  }
  if (pick.capture) {
    const saved=descriptionForPick(job,pick,Date.now());
    if (saved) return {job,pickedDescription:saved.text,pickedUntil:saved.until};
    removeCaptured(pick);
    return null;
  }
  return {job};
}
export function incomingFilters():Filters|null {
  if (location.hash !== '#auto') return null;
  try {
    const stored = sessionStorage.getItem('careerkit:apply-filters');
    if (!stored) return null;
    sessionStorage.removeItem('careerkit:apply-filters');
    return preferences(JSON.parse(stored));
  } catch { return null; }
}

let cursor={index:'',direct:0,board:0};
export async function buildBatch(filters:Filters, resume:string, state:Session, signal:AbortSignal):Promise<Batch> {
  const response = await fetch('/feed/index.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:feedSignal(signal)});
  if (!response.ok) throw new Error();
  const feed = await response.json();
  if (!validFeed(feed) || !countries.has(filters.country)) throw new Error();
  const files = feed.segments[filters.country] ?? [];
  const index = files.length ? await getFeedFile(feed.indexes[filters.country],signal) : [];
  const now = Date.now();
  // Only the fields needed to reject duplicates belong in the matcher.
  const tracker=readLocal('tracker',[]);
  const {used,cap,perCompany,heldCompanies}=guard(tracker,filters);
  const records = tracker.map(({title,company,country,url,status,date,interview,offer,pack})=>
    ({title,company,country,url,status,date:!!date,interview:!!interview,offer:!!offer,pack:pack?{sourceUrl:pack.sourceUrl}:false}));
  const options = {...filters, now, resume, records, perCompany, heldCompanies, waiting:state.waiting,
    skipped:[...state.skipped,...state.opened,...state.removed,...state.picks.map(pick=>pick.id)],
    limit:Math.min(cap-used,Number(filters.limit)-state.opened.length-state.skipped.length)};
  const profile = readLocal('profile',{}) as Record<string,string>;
  const name = profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' ');
  let worker:Worker;
  try {worker = new Worker(new URL('./auto-worker.ts',import.meta.url),{type:'module'});}
  catch {throw new QueueMatcherError();}
  function compute(phase:string,jobs:any[]):Promise<any> {
    return new Promise((resolve,reject) => {
      signal.throwIfAborted();
      const abort=()=>reject(signal.reason);
      const fail=()=>{
        signal.removeEventListener('abort',abort);
        reject(new QueueMatcherError());
      };
      signal.addEventListener('abort',abort,{once:true});
      worker.onerror=fail;
      worker.onmessageerror=fail;
      worker.onmessage=({data})=>{
        signal.removeEventListener('abort',abort);
        if (!data || data.error) fail();
        else resolve(data);
      };
      try {worker.postMessage({phase,jobs,options,name});}
      catch {fail();}
    });
  }
  try {
    const {matches,reasons,pending,boards:boardOffsets} = await compute('index',index);
    const published = new Set(files);
    const links:Pending[] = pending.map((offset:number)=>index[offset]).filter((row:Pending)=>published.has(row.detailPath));
    // On return, revalidate the local selection against live public data.
    // Never fetch a URL stored in a private queue or supplied by a posting.
    const choices:[string,string,string,string,string,string,string][] = matches;
    const waiting = new Set(state.waiting);
    choices.sort(([a],[b]) => Number(waiting.has(b))-Number(waiting.has(a)));
    const indexKey=filters.country+'|'+feed.refreshed;
    const previous=cursor.index===indexKey ? cursor : {direct:0,board:0};
    const pinned=new Set(choices.filter(row=>waiting.has(row[0])).map(row=>row[1]));
    const {pages:paths,next:direct}=queuePages(choices.map(row=>row[1]),pinned,previous.direct);
    const selected = new Map(choices.map(([id,path,url,company,title,source,sourceId]) => [id,{path,url,company,title,source,sourceId}]));
    const jobs:any[] = [];
    for (const path of paths) {
      if (!files.includes(path)) throw new Error();
      const rows = await getFeedFile(path,signal);
      for (const row of rows) {
        const expected = selected.get(row.id);
        if (expected && expected.path === path && expected.url===row.applyUrl && expected.title===row.title &&
            expected.company===row.company && expected.source===row.source && expected.sourceId===row.sourceId && currentAts(row))
          jobs.push(row);
      }
    }
    const result = await compute('details',jobs);
    // Board listings have their own small page budget. Match every loaded
    // row to its index entry, as for direct postings above.
    const wanted:any[] = boardOffsets.map((offset:number)=>index[offset]);
    const {pages:boardPaths,next:board}=queuePages(wanted.map(row=>row.detailPath),new Set(),previous.board);
    const boardJobs:any[] = [];
    for (const path of boardPaths) {
      if (!published.has(path)) throw new Error();
      const expected = new Map(wanted.filter(row=>row.detailPath===path).map(row=>[row.id,row]));
      for (const row of await getFeedFile(path,signal)) {
        const listed = expected.get(row.id);
        if (listed && ['applyUrl','title','company','source','sourceId'].every(field=>listed[field]===row[field])) boardJobs.push(row);
      }
    }
    const boards = {...await compute('boards',boardJobs),checked:boardJobs.length};
    if(!signal.aborted) cursor={index:indexKey,direct,board};
    return {...result, boards, pending:links, minimum:Number(filters.minMatch), refreshed:feed.refreshed, scanned:index.length, scannedAt:now, checked:jobs.length, candidates:choices.length,
      external:reasons.external, needsText:reasons.needsText, hidden:reasons.tracked + reasons.duplicate, capped:reasons.capped+result.capped,
      delayed:!!feed.failedSources?.length || now-postedTime(feed.refreshed)>14_400_000};
  } finally { worker.terminate(); }
}
