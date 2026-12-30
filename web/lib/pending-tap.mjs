import {cloudTarget} from '../../cloud/request.mjs';
import {resolveAtsUrl} from '../../scripts/ats-url.mjs';
import {countries,isExpired} from './jobs.mjs';
import {withinPublicationWindow} from './publication-window.mjs';

// A short-lived bookmark, never a request to submit. No application URL,
// answers or contact data are copied into tab storage or the address bar.
const storageKey='careerkit:pendingTap', lifetime=30*60_000;

export function forgetTap() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
}

function valid(selection,now) {
  return Number.isSafeInteger(selection?.until) && now<selection.until && selection.until<=now+lifetime
    && typeof selection.key==='string' && selection.key.length<=256
    && /^(?:greenhouse|ashby):[\w.-]+:[\w-]+$/.test(selection.key)
    && (selection.followedId
      ? typeof selection.followedId==='string' && /^(?:greenhouse|ashby):[\w.-]{1,80}$/.test(selection.followedId)
        && selection.key.startsWith(selection.followedId+':')
      : countries.has(selection.country));
}

export function pendingTap(now=Date.now()) {
  try {
    const raw=sessionStorage.getItem(storageKey);
    if(!raw) return null;
    const selection=raw.length<=512 && JSON.parse(raw);
    if(valid(selection,now)) return selection;
  } catch { /* Unavailable or corrupt tab storage. */ }
  forgetTap();
  return null;
}

export function rememberTap(job,now=Date.now()) {
  forgetTap();
  const target=cloudTarget(job?.applyUrl);
  if(!target || isExpired(job,now)) return;
  const selection={key:target.key,until:now+lifetime};
  if(job.followedId && job.oneTap===true) selection.followedId=job.followedId;
  else {
    if(!resolveAtsUrl(job) || !withinPublicationWindow(job,now)) return;
    selection.country=(Array.isArray(job.countries) && job.countries.find(country=>countries.has(country))) || 'worldwide';
  }
  if(!valid(selection,now)) return;
  try { sessionStorage.setItem(storageKey,JSON.stringify(selection)); } catch { /* Setup still works. */ }
}

// Only current results can supply the destination and job details. An old
// bookmark cannot revive a closed posting or turn a public row into a board job.
export function selectedJob(selection,rows,followedId='',now=Date.now()) {
  if(!valid(selection,now) || (selection.followedId || '')!==followedId) return null;
  return rows.find(job=>cloudTarget(job?.applyUrl)?.key===selection.key && !isExpired(job,now)
    && (followedId ? job.oneTap===true && job.followedId===followedId
      : resolveAtsUrl(job) && withinPublicationWindow(job,now))) ?? null;
}
