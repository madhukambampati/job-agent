import { countries, roleOptions, sponsorshipLabels, postedTime, isExpired, safeHttps } from './jobs.mjs';
import { getFeedFile, validFeed, feedSignal } from './public-feed';
import { readLocal,saveLocal } from './local.mjs';
import { guard } from './records.mjs';
import { isBlocked } from './autopilot.mjs';
import { validZone } from './watch.mjs';
import { sources,validPosting } from '../../scripts/sources.mjs';
import type { prepareApplication } from './application.mjs';

import { discoveryDefaults } from './discovery.mjs';
export const initial = {
  ...discoveryDefaults, included:'', mustInclude:'', mustExclude:'', dailyCap:'5',company:'',skills:'',
  hourly:false, from:'08:00', until:'20:00', timeZone:'local', pauseInterviews:true, notifications:false,
  companyCap:'2', dryRun:false,
  country:'worldwide', role:'', query:'', days:'', minMatch:'70', limit:'3', excluded:'', type:'', level:'', sponsorship:'',
  since:'', industry:'', workplace:'', location:'', minSalary:'', currency:'', relocation:false, resumeId:'',
};
export type Filters = typeof initial;
export type PickedJob = {id:string,title:string,company:string,country:string};
export const activityLabels={
  added:'Added from Jobs', removed:'Removed from queue', checked:'Checked listings', paused:'Paused',
  failed:'Refresh failed', saved:'Preferences saved', skipped:'Skipped', opened:'Saved for handoff',
  preview:'Dry run checked', edited:'Editing preferences', expired:'Listing unavailable'
};
type Activity={action:keyof typeof activityLabels,at:number,subject:string};
export type Session = {filters:Filters, opened:string[], skipped:string[], waiting:string[], revision:string,
  picks:PickedJob[],history:Activity[],activeUntil:number,checkedAt:number,manualOpened:number,removed:string[]};
export type Card = {job:any, score:number|null, matched:string[], gaps:string[], reasons:string[], evidence:string[][], draft:ReturnType<typeof prepareApplication>};
export type Batch = {
  minimum:number, bestBelow?:{score:number, title:string, company:string, gaps:string[]}|null,
  cards:Card[], refreshed:string, checked:number, candidates:number, total:number, below:number,
  hidden:number, delayed:boolean, scanned:number, scannedAt:number, capped:number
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
  return config;
}

export function emptySession(filters:Filters=initial):Session {
  return {filters,opened:[],skipped:[],waiting:[],revision:'',picks:[],history:[],activeUntil:0,checkedAt:0,manualOpened:0,removed:[]};
}
const label=(text:unknown,max=240)=>typeof text==='string' && text.trim() && text.length<=max && !/[\p{Cc}\p{Cf}]/u.test(text);
const validPick=(job:PickedJob)=>job && label(job.id,160) && label(job.title) && label(job.company) && countries.has(job.country);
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
export function addToQueue(job:any,country='worldwide') {
  const pick:PickedJob={id:job?.id,title:job?.title,company:job?.company,country};
  if (!validPick(pick) || isExpired(job) || !safeHttps(job.applyUrl)) return {ok:false,message:'Choose a current listing with a public posting link.'};
  const current=readSession()??emptySession({...initial,country});
  if (isQueued(pick.id) || current.picks.some(other=>other.title===pick.title && other.company===pick.company && other.country===country))
    return {ok:false,message:'This job is already in your review queue.'};
  if (isBlocked(job,readLocal('tracker',[])) || current.opened.includes(pick.id)) return {ok:false,message:'Check your existing application in Tracker.'};
  if (current.picks.length>=10) return {ok:false,message:'Review or remove a job first. You can add up to 10 jobs by hand.'};
  const next=storeSession({...current,activeUntil:0,picks:[...current.picks,pick]},'added',job.title+' · '+job.company);
  return next ? {ok:true,message:'Added to Autopilot for review.'} : {ok:false,message:'Browser storage unavailable or full.'};
}

// A pick holds no URL, application data or description. Resolve the job and
// destination again using the current public country index before every review.
export async function resolvePick(pick:PickedJob,signal:AbortSignal) {
  const response=await fetch('/feed/index.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:feedSignal(signal)});
  if (!response.ok) throw new Error();
  const feed=await response.json();
  if (!validFeed(feed) || !validPick(pick)) throw new Error();
  const files=feed.segments[pick.country]??[];
  if (!files.length) return null;
  const matches=(item:any)=>item.id===pick.id && item.company===pick.company && item.title===pick.title && !isExpired(item);
  const item=(await getFeedFile(feed.indexes[pick.country],signal)).find(matches);
  if (!item || !files.includes(item.detailPath)) return null;
  const fresh=(await getFeedFile(item.detailPath,signal)).find(row=>matches(row) && row.applyUrl===item.applyUrl);
  if (!fresh || (fresh.availability && fresh.availability!=='active') || postedTime(fresh.posted)>Date.now()
    || !validPosting(sources.find(source=>source.name===fresh.source),fresh)) return null;
  return fresh;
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
  const {used,cap,perCompany}=guard(tracker,filters);
  const records = tracker.map(({title,company,country,url,status,date,interview,offer,pack})=>
    ({title,company,country,url,status,date:!!date,interview:!!interview,offer:!!offer,pack:!!pack}));
  const options = {...filters, now, resume, records, perCompany, waiting:state.waiting,
    skipped:[...state.skipped,...state.opened,...state.removed,...state.picks.map(pick=>pick.id)],
    limit:Math.min(cap-used,Number(filters.limit)-state.opened.length-state.skipped.length)};
  const profile = readLocal('profile',{}) as Record<string,string>;
  const name = profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' ');
  const worker = new Worker(new URL('./auto-worker.ts',import.meta.url),{type:'module'});
  function compute(phase:string,jobs:any[]):Promise<any> {
    return new Promise((resolve,reject) => {
      signal.throwIfAborted();
      const abort = () => reject(new Error());
      signal.addEventListener('abort',abort,{once:true});
      worker.onerror = abort;
      worker.onmessage = ({data}) => {
        signal.removeEventListener('abort',abort);
        if (data.error) reject(new Error());
        else resolve(data);
      };
      worker.postMessage({phase,jobs,options,name});
    });
  }
  try {
    const {matches,reasons} = await compute('index',index);
    // On return, revalidate the local selection against live public data.
    // Never fetch a URL stored in a private queue or supplied by a posting.
    const choices:[string,string,string][] = matches;
    const waiting = new Set(state.waiting);
    choices.sort(([a],[b]) => Number(waiting.has(b))-Number(waiting.has(a)));
    const paths = [...new Set(choices.map(row=>row[1]))].slice(0,5);
    const selected = new Map(choices.map(([id,path,url]) => [id,{path,url}]));
    const jobs:any[] = [];
    for (const path of paths) {
      if (!files.includes(path)) throw new Error();
      const rows = await getFeedFile(path,signal);
      for (const row of rows) {
        const expected = selected.get(row.id);
        if (expected?.path === path && expected.url === row.applyUrl) jobs.push(row);
      }
    }
    const result = await compute('details',jobs);
    return {...result, minimum:Number(filters.minMatch), refreshed:feed.refreshed, scanned:index.length, scannedAt:now, checked:jobs.length, candidates:choices.length,
      hidden:reasons.tracked + reasons.duplicate, capped:reasons.capped+result.capped,
      delayed:!!feed.failedSources?.length || now-postedTime(feed.refreshed)>14_400_000};
  } finally { worker.terminate(); }
}
