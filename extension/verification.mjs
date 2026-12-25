import { directDestination } from './direct.mjs';
import { progressFor } from './attempts.mjs';
import { notifyCount } from './alerts.mjs';
import { jobPath, outcomeFields } from './reviews.mjs';

// Keep a reminder, never a login URL, challenge contents, credentials, form
// state or a second copy of the application. Tab IDs expire with this session.
const instructions = {
  captcha:'Complete the CAPTCHA on the employer page.',
  mfa:'Complete the employer’s verification step yourself.',
  login:'Sign in on the employer page.',
};
const lock = callback => navigator.locks.request('careerkit-review-queue',callback);
const tabKey = id => 'verification:' + id;
export const fingerprint = async url => {
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(jobPath(url)));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
};
export function samePack(check, application) {
  if (!check.pack) return !application;
  return check.jobId === (application?.jobId || '') &&
    check.company === application?.company && check.title === application?.title;
}
export async function pendingCheck(url) {
  const { checks = [] } = await chrome.storage.local.get('checks');
  if (!checks.length) return;
  const path = await fingerprint(url);
  return checks.find(row => row.path === path);
}
async function remind(count) {
  await chrome.action.setBadgeText({text:count ? String(count) : ''});
}

// A review interrupted during a write retains both its duplicate protection
// and its charged attempt. This job leaves the active slot so other jobs can
// proceed. A profile-only scan with no associated job leaves no history.
export async function pauseForCheck({url, tabId, application, posting, reason, auto, reviewId, started}) {
  if (!Object.hasOwn(instructions,reason)) return false;
  return lock(async () => {
    const {checks=[],queue=[]} = await chrome.storage.local.get(['checks','queue']);
    const path = await fingerprint(url);
    const existing = checks.find(item => item.path === path);
    const review = queue.find(row => row.status === 'review' &&
      (reviewId ? row.id === reviewId && row.assisted : !row.assisted && jobPath(row.url) === jobPath(url)));
    if ((reviewId && !review) || (!existing && !review && !auto && !application?.jobId)) return false;
    if ((existing && !samePack(existing,application)) || (!existing && checks.length >= 20)) return false;
    const record = existing || {
      id:crypto.randomUUID(), path, origin:new URL(url).origin, at:new Date().toISOString(),
      auto, pack:Boolean(application), jobId:application?.jobId || '',
      title:application?.title || review?.title, company:application?.company || '',
      // If the fill had started, even an interrupted write may have disclosed
      // values. Never replay that write or infer a submission.
      manualOnly:Boolean(started),
    };
    // Only an explicitly retained public posting or already approved review
    // may be returned to Tracker. Never retain a login page or challenge URL.
    const link = review?.url || posting;
    const progress = progressFor(url,'verification',reason);
    if (progress) {
      record.progress = progress;
      if (directDestination(link)) record.url = link;
    }
    const next = [{...record,reason},...checks.filter(row => row !== existing)];
    const data = {checks:next};
    if (review) data.queue = queue.map(row => row === review ? {...row,status:'verification',checkId:record.id} : row);
    await chrome.storage.session.set({[tabKey(record.id)]:tabId});
    await chrome.storage.local.set(data);
    await remind(next.length);
    if (!existing) await notifyCount('verification',next.length);
    return true;
  });
}

export function finishCheck(check, cancel = false) {
  return lock(async () => {
    const {checks=[],queue=[],paused,interview} = await chrome.storage.local.get(['checks','queue','paused','interview']);
    if (!checks.some(row => row.id === check.id)) return 'This reminder changed. Open AspirantsForYou again.';
    if (!cancel && (paused || interview)) return 'The queue is paused. Resume it in settings before continuing.';
    const review = queue.find(row => row.status === 'verification' && row.checkId === check.id);
    if (!cancel && queue.some(row => row.status === 'review')) return 'Finish the current application review first.';
    const data = {checks:checks.filter(row => row.id !== check.id)};
    if (review) {
      const restored = {...review,status:'review'};
      delete restored.checkId;
      // A cancelled review with a possible write must remain duplicate-guarded.
      if (cancel) Object.assign(restored, outcomeFields('unverified'));
      data.queue = queue.map(row => row === review ? restored : row);
    }
    await chrome.storage.local.set(data);
    await chrome.storage.session.remove(tabKey(check.id));
    await remind(data.checks.length);
    return '';
  });
}

function element(tag,text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export async function showChecks({tab,application,origins,resume,reset}) {
  const panel = document.getElementById('verification');
  const list = document.getElementById('verification-list');
  const {checks=[]} = await chrome.storage.local.get('checks');
  await remind(checks.length);
  const path = tab?.url && await fingerprint(tab.url);
  const refs = await chrome.storage.session.get(checks.map(item => tabKey(item.id)));
  const items = [];
  for (const check of checks) {
    const item = element('li','');
    const message = element('p','');
    message.setAttribute('role','status');
    item.append(element('strong',[check.company,check.title].filter(Boolean).join(' · ')),
      element('small',check.origin + ' · ' + new Date(check.at).toLocaleString()),
      element('p',instructions[check.reason]));
    const action = (text,kind,handler) => {
      const button = element('button',text);
      button.className = kind;
      button.onclick = async () => {
        button.disabled = true;
        try { await handler(); }
        catch { message.textContent = 'Could not continue. Open the original employer form and try again.'; }
        finally { button.disabled = false; }
      };
      item.append(button);
      return button;
    };
    const original = refs[tabKey(check.id)];
    const open = Number.isInteger(original) && await chrome.tabs.get(original).catch(()=>null);
    if (open && original !== tab?.id) {
      action('Complete verification','return-check',async () => {
        await chrome.windows.update(open.windowId,{focused:true});
        await chrome.tabs.update(original,{active:true});
      });
    } else if (path !== check.path) {
      item.append(element('p','Return to the original application form and reopen AspirantsForYou to recheck.'));
    } else if (!samePack(check,application)) {
      item.append(element('p',check.pack ? 'Reopen this job’s reviewed application in AspirantsForYou before continuing.' : 'Clear the unrelated application from this session before continuing.'));
    } else {
      if (check.manualOnly) item.append(element('p','Filling was interrupted. Check the fields manually. AspirantsForYou won’t repeat the fill.'));
      const needed = !origins.includes(check.origin);
      const permission = document.createElement('input');
      if (needed) {
        permission.type = 'checkbox';
        const label = element('label',' This employer permits a fresh review on this tab.');
        label.prepend(permission);
        item.append(label);
      }
      const button = action('I completed verification · recheck','recheck',async () => {
        if (needed && !permission.checked) return;
        await resume(check,needed);
      });
      button.disabled = needed;
      permission.onchange = () => { button.disabled = !permission.checked; reset(); };
    }
    action('Cancel reminder','cancel-check',async () => {
      if (!confirm('Stop this reminder? Any started review will remain unverified to prevent a duplicate.')) return;
      reset();
      message.textContent = await finishCheck(check,true);
    });
    item.append(message);
    if (path === check.path) items.unshift(item);
    else items.push(item);
  }
  list.replaceChildren(...items);
  panel.hidden = !checks.length;
}
