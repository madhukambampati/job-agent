import { postedTime, safeHttps } from './jobs.mjs';

export type Feed = {
  release:string, refreshed:string, newestPosted?:string, sourceChecks?:Record<string,string>, failedSources?:string[],
  workplaces?:Record<string,string[]>, segments:Record<string,string[]>, indexes:Record<string,string>,
  employerPages?:Record<string,string[]>, employerBookmarks?:string[]
};
export type Region = { feed:Feed, key:string, page:number, jobs:any[], index:any[] | null, employerPage:boolean };
const feedFile = /^[a-f0-9]{24}\/[a-z0-9-]+\.json$/;
// Older browsers can still cancel on navigation even without timeout composition.
export function feedSignal(signal:AbortSignal) {
  return typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.any([signal,AbortSignal.timeout(20_000)]) : signal;
}
export function validFeed(feed:Feed) {
  return /^[a-f0-9]{24}$/.test(feed?.release) && Number.isFinite(postedTime(feed.refreshed))
    && feed.segments?.worldwide?.length && Object.entries(feed.segments).every(([key, files]) =>
      Array.isArray(files) && (!files.length || feed.indexes?.[key] === feed.release + '/' + key + '-search.json')
      && files.every((file, i) => file === feed.release + '/' + key + '-' + (i+1) + '.json'));
}
export async function getFeedFile(path: string, signal?: AbortSignal) {
  if (!feedFile.test(path)) throw new Error('Invalid feed path.');
  const options:RequestInit = { signal:signal ? feedSignal(signal) : undefined, credentials:'omit', redirect:'error' };
  let response = await fetch('/feed/' + path, options);
  // Immediately after publication an edge can serve the new manifest
  // before a referenced static file. Retry only that exact release once.
  if (response.status === 404) {
    await response.body?.cancel();
    await new Promise(resolve=>setTimeout(resolve,650));
    options.signal?.throwIfAborted();
    response = await fetch('/feed/' + path, {...options,cache:'no-store'});
  }
  if (!response.ok) throw new Error('Unable to load this feed page.');
  const entries = await response.json();
  if (!Array.isArray(entries) || !entries.length || !entries.every(job =>
    job?.id && ['title','company','location','source'].every(field => typeof job[field] === 'string')
    && typeof job.sponsorship?.status === 'string' && safeHttps(job.applyUrl)
    && (path.endsWith('-search.json') ? feedFile.test(job.detailPath) && job.detailPath.startsWith(path.slice(0,25)) : typeof job.description === 'string')
  )) throw new Error('Invalid feed page.');
  return entries;
}
// A malformed optional directory must not break ordinary browsing or let
// another region or release choose the URL requested for this one.
export function employerFiles(feed:Feed | undefined, key:string) {
  const pages=feed?.employerPages?.[key];
  return feed && Array.isArray(pages) && pages.length<=150 && feed.segments[key]?.length &&
    pages.every((path,i)=>path===feed.release+'/'+key+'-employers-'+(i+1)+'.json') ? pages : [];
}

export async function getRegion(feed:Feed, key:string, indexed:boolean, signal:AbortSignal, preferEmployers=false):Promise<Region> {
  const file = feed.segments[key]?.[0];
  const first = preferEmployers && !indexed && employerFiles(feed,key)[0];
  if (first) {
    try {
      const jobs=await getFeedFile(first,signal);
      return {feed,key,page:0,jobs,index:null,employerPage:true};
    } catch {
      // An edge may still be missing this derived file. Apply the same
      // direct filter to the complete regional index, never substitute boards.
      signal.throwIfAborted();
      indexed=true;
    }
  }
  const [jobs,index] = await Promise.all([
    file ? getFeedFile(file,signal) : [],
    file && indexed ? getFeedFile(feed.indexes[key],signal) : null,
  ]);
  return { feed, key, jobs, index, page:0, employerPage:false };
}
