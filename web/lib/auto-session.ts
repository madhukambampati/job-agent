import { countries, roleOptions, sponsorshipLabels, postedTime } from './jobs.mjs';
import { getFeedFile, validFeed, feedSignal } from './public-feed';
import { readLocal } from './local.mjs';
import type { prepareApplication } from './application.mjs';

import { discoveryDefaults } from './discovery.mjs';
export const initial = {
  ...discoveryDefaults, included:'', mustInclude:'', mustExclude:'', dailyCap:'5',
  hourly:false, from:'08:00', until:'20:00', pauseInterviews:true, notifications:false,
  country:'worldwide', role:'', query:'', days:'', minMatch:'70', limit:'3', excluded:'', type:'', level:'', sponsorship:'',
  since:'', industry:'', workplace:'', location:'', minSalary:'', currency:'', relocation:false, resumeId:'',
};
export type Filters = typeof initial;
export type Session = {filters:Filters, opened:string[], skipped:string[], waiting:string[], revision:string};
export type Card = {job:any, score:number|null, matched:string[], gaps:string[], reasons:string[], evidence:string[][], draft:ReturnType<typeof prepareApplication>};
export type Batch = {
  cards:Card[], refreshed:string, checked:number, candidates:number, total:number, below:number,
  hidden:number, delayed:boolean, scanned:number, scannedAt:number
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
  if (![config.from,config.until].every(value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) config.hourly=false;
  return config;
}

export function readSession():Session|null {
  const data = readLocal('autopilot',null) as Session|null;
  const ids = (values:unknown) => Array.isArray(values) && values.length <= 10 && values.every(id => typeof id === 'string' && id.length <= 160);
  if (!data || typeof data.revision !== 'string' || !data.filters || !ids(data.opened) || !ids(data.skipped) || !ids(data.waiting)) return null;
  return { filters:preferences(data.filters), opened:data.opened, skipped:data.skipped, waiting:data.waiting, revision:data.revision };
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
  const response = await fetch('/feed/index.json',{cache:'no-cache',signal:feedSignal(signal)});
  if (!response.ok) throw new Error();
  const feed = await response.json();
  if (!validFeed(feed) || !countries.has(filters.country)) throw new Error();
  const files = feed.segments[filters.country] ?? [];
  const index = files.length ? await getFeedFile(feed.indexes[filters.country],signal) : [];
  const now = Date.now();
  // Only the fields needed to reject duplicates belong in the matcher.
  const records = readLocal('tracker',[]).map(({title,company,country,url,status,date,interview,offer})=>
    ({title,company,country,url,status,date:!!date,interview:!!interview,offer:!!offer}));
  const options = {...filters, now, resume, records, skipped:[...state.skipped,...state.opened],
    limit:Number(filters.limit)-state.opened.length-state.skipped.length};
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
    return {...result, refreshed:feed.refreshed, scanned:index.length, scannedAt:now, checked:jobs.length, candidates:choices.length,
      hidden:reasons.tracked + reasons.duplicate, delayed:!!feed.failedSources?.length || now-postedTime(feed.refreshed)>14_400_000};
  } finally { worker.terminate(); }
}
