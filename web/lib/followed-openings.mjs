import {companyNames,historyKey,titleWords} from '../../cloud/history.mjs';
import {employmentType} from './employment.mjs';
import {cloudTarget} from '../../cloud/request.mjs';
import {validBoard} from '../../cloud/boards.mjs';
import {resolveAtsUrl} from '../../scripts/ats-url.mjs';
import {isExpired,postedTime,safeHttps} from './jobs.mjs';
import {postingAge} from './discovery.mjs';

// Only live board responses are admitted here. The marker is deliberately
// lost on save/restore. Never promote a stored URL or a public feed flag.
const live = new WeakSet();
export const boardLifetime = 30 * 60_000;
export const isFollowedOpening = job => live.has(job);
export const stillCurrent = (job,now=Date.now()) => live.has(job) &&
  now-postedTime(job.verified)<boardLifetime && postingAge(job,now)!=='older';

export function followedOpenings(company,rows,now=Date.now()) {
  if (!validBoard(company) || !Array.isArray(rows)) return [];
  const board = company.provider+':'+company.board.toLowerCase();
  const openings=[];
  for (const row of rows) {
    const target = cloudTarget(row?.applyUrl);
    if (!target?.key.startsWith(board+':') || row.followedId!==board || row.oneTap!==true ||
        !safeHttps(row.readUrl) || typeof row.title!=='string' || !row.title.trim() ||
        typeof company.name!=='string' || !company.name.trim() || !Array.isArray(row.countries) ||
        isExpired(row,now) || postingAge(row,now)==='older' || postedTime(row.posted)>now) continue;
    const opening=Object.freeze({
      id:'followed:'+target.key, source:'Employer job page', sourceId:target.key,
      provider:company.provider, followedId:board, company:company.name, title:row.title,
      applyUrl:target.url, readUrl:row.readUrl, directEmployer:true, oneTap:true,
      location:row.location,countries:row.countries,workplace:row.workplace,remoteEligibility:row.remoteEligibility,
      type:row.type,salary:row.salary,posted:row.posted,verified:new Date(now).toISOString(),
      metadataOnly:true, sponsorship:{status:'unknown'}, skills:[], description:'',
    });
    live.add(opening);
    openings.push(opening);
  }
  return openings;
}

export function currentOpenings(rows,country,now=Date.now()) {
  const byKey=new Map();
  for (const row of rows) {
    if (stillCurrent(row,now) &&
        (country==='worldwide' || row.countries.includes(country))) byKey.set(row.sourceId,row);
  }
  return byKey;
}

// Deduplicate by posting, never by job title. Keep the public ID and
// description so detail loading and existing bookmarks continue to work.
function overlapKey(row,current) {
  if (!current.size || !row.directEmployer) return '';
  const key=historyKey(row.applyUrl);
  return current.has(key) && resolveAtsUrl(row) ? key : '';
}

export function enrichOpening(row,current) {
  const extra=current.get(overlapKey(row,current));
  if (!extra) return row;
  // A non-routable public link can identify a duplicate but cannot grant access.
  if (!cloudTarget(row.applyUrl)) return extra;
  // Do not change any public date, source or verification evidence.
  const type=employmentType({...row,type:[row.type,extra.type].flat()});
  return {...row,type,salary:row.salary ?? extra.salary,workplace:row.workplace || extra.workplace};
}

export function mergeOpenings(listings,current) {
  if (!current.size) return listings;
  const remaining=new Map(current);
  const result=[];
  for (const row of listings) {
    const key=overlapKey(row,current);
    if (!key) result.push(row);
    else if (remaining.delete(key)) result.push(enrichOpening(row,current));
  }
  return result.concat([...remaining.values()]);
}

// Job boards repeat an employer's own posting under another address. Hide that
// copy only while the direct posting is in the same result. Direct postings are
// never combined with each other: equal titles can be separate openings.
export function hideBoardCopies(rows,direct) {
  const own=new Map();
  const ids=row=>[...companyNames(row.company ?? '')].map(name=>name+'|'+titleWords(row.title ?? ''));
  const originals=new Set(rows.filter(direct));
  for (const row of originals) for (const id of ids(row)) own.set(id,[...(own.get(id) ?? []),...(row.countries ?? [])]);
  if (!own.size) return rows;
  return rows.filter(row=>originals.has(row) || !ids(row).some(id=>own.get(id)?.some(code=>row.countries?.includes(code))));
}

export function refreshBookmark(saved,current) {
  const row=current.get(saved.sourceId);
  if (row && row.id===saved.id && row.applyUrl===saved.applyUrl) return row;
  return live.has(saved) ? {...saved} : saved;
}
