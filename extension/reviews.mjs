import { notifyCount } from './alerts.mjs';
import { applicationUrl } from './lib.mjs';
import { archivedAttempt, progressFor, progressReceipt, retryCount, retryLimit, vacancy } from './attempts.mjs';

const normalize = value => value?.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

// Never persist the active tab's query, fragment or browser history. Keep the
// reviewed employer path and, only if opted in, the public Tracker link.
export function jobPath(url) {
  const checked = applicationUrl(url);
  if (!checked) return '';
  const { origin, pathname } = new URL(checked);
  return origin + (pathname.replace(/\/+$/, '') || '/');
}

// The epoch has no authority of its own. Changing it invalidates all prior
// previews, even when a second options tab rapidly pauses and resumes.
export async function readEpoch() {
  return navigator.locks.request('careerkit-review-queue',async()=>{
    const {deliveryEpoch}=await chrome.storage.local.get('deliveryEpoch');
    if (deliveryEpoch) return deliveryEpoch;
    const id=crypto.randomUUID();
    await chrome.storage.local.set({deliveryEpoch:id});
    return id;
  });
}

export function priorReview(queue, url, application, posting) {
  const paths = [jobPath(url), jobPath(posting)].filter(Boolean);
  const key = vacancy(url) || vacancy(posting);
  return queue.find(row => row.assisted || ['confirmed','unverified'].includes(row.status)
    ? (key && (key === vacancy(row.employerPath) || key === vacancy(row.url))) ||
      paths.includes(jobPath(row.url)) || paths.includes(row.employerPath) ||
      (application?.jobId && application.jobId === row.jobId) ||
      (application && row.company && normalize(row.company) === normalize(application.company) &&
        normalize(row.title) === normalize(application.title))
    : false);
}

// Rolling day, shared by queue and toolbar. Cancelling a review or starting
// a fresh session cannot refund attempts. No personal identifiers in this log.
export function dailyBudget(daily, now = Date.now()) {
  const limit = Number.isInteger(daily?.limit) && daily.limit > 0 && daily.limit <= 50 ? daily.limit : 5;
  return { limit, attempts:(daily?.attempts ?? []).filter(time => time > now - 86_400_000) };
}

export const guardKeys = ['queue','paused','interview','session','daily','checks'];
export function budgetError({ paused, interview, session = {opened:0,limit:5}, daily, queue = [] }) {
  if (interview) return 'Interview pause is on. Resume after your interview in settings.';
  if (paused || session.opened >= session.limit) return 'Resume the queue or start a new review session in settings.';
  const { limit, attempts } = dailyBudget(daily);
  if (attempts.length >= limit) return 'Daily limit reached. Check the rolling 24-hour counter in settings.';
  if (queue.some(entry => entry.status === 'review')) return 'Finish the current application review first.';
  return '';
}

export function countAttempt({ daily, session = {opened:0,limit:5} }) {
  const budget = dailyBudget(daily);
  budget.attempts.push(Date.now());
  return { daily:budget, session:{ ...session, opened:session.opened + 1 } };
}

export function outcomeFields(status, kind = 'applicant') {
  const at = new Date().toISOString();
  return status === 'confirmed' ? { status, at, confirmation:{kind,at} } : { status, at };
}

export function exportOutcome(row) {
  const { title,url,status } = row;
  const data = {title,url,status};
  for (const key of ['company','jobId','template','resumeVersion','resumeText','letterText','answers','at','confirmation']) {
    if (Object.hasOwn(row,key)) data[key] = row[key];
  }
  return data;
}

function reviewedPack(application, approved, selectedResume) {
  if (!application.jobId) return {};
  const { jobId, template, resumeVersion, resumeText, letterText } = application;
  const data = { jobId, template, answers:approved.filter(field => field.key === 'answer' && !field.oneTime).map(field => ({question:field.label,value:field.value})) };
  if (approved.some(field => field.key === 'resume')) {
    if (selectedResume) data.resumeVersion = selectedResume.name;
    else Object.assign(data, { resumeVersion, resumeText });
  }
  if (approved.some(field => field.key === 'letter')) data.letterText = letterText;
  return data;
}

// Serialize with the options page. Claim a review *before* writing a field.
// Closing the popup during execution leaves a review, never an assumed success.
export async function claimReview({ url, application, posting, auto, id, approved, selectedResume }) {
  return navigator.locks.request('careerkit-review-queue', async () => {
    const state = await chrome.storage.local.get([...guardKeys,'pastFills']);
    const { queue = [], checks = [] } = state;
    if (application && checks.some(check => check.pack && (
        (application.jobId && application.jobId === check.jobId) ||
        (normalize(check.company) === normalize(application.company) && normalize(check.title) === normalize(application.title))))) {
      return 'Verification pending. Finish or cancel the original employer check before continuing.';
    }
    if (priorReview(queue, url, application, posting)) return 'Already tracked. Check your outcome before applying again.';
    const { pastFills = [] } = state;
    if (retryCount(pastFills,url) > retryLimit) return 'Retry limit reached for this job. Use your reviewed files to finish the form manually.';
    if (!auto) return '';
    if (pastFills.length >= 1200) return 'Local review history is full. Finish the application manually.';
    const problem = budgetError(state);
    if (problem) return problem;
    const employerPath = jobPath(url);
    const link = posting || employerPath;
    if (queue.length >= 300 || queue.some(entry => [jobPath(link), employerPath].includes(jobPath(entry.url)))) {
      return 'Check the review queue. This job is queued or the queue is full.';
    }
    const record = { id, title:application.title, company:application.company,
      url:link, employerPath, assisted:true, status:'review', ...reviewedPack(application,approved,selectedResume) };
    // Persist a conservative state before disclosing any approved data. A
    // closed popup must never imply a successful write or permit a replay.
    const progress = progressFor(url,'failed','interrupted');
    if (progress) record.progress = progress;
    await chrome.storage.local.set({ queue:[...queue, record], ...countAttempt(state) });
    return '';
  });
}

// Only release a claim when the isolated field script reports *no write
// attempted*. A partially filled form stays guarded until the applicant
// records its outcome. Retries require new consent and count toward the cap.
export function finishFill(id,result,approved) {
  return navigator.locks.request('careerkit-review-queue',async () => {
    const {queue=[],pastFills=[]} = await chrome.storage.local.get(['queue','pastFills']);
    const record = queue.find(row => row.id===id && row.assisted && row.status==='review');
    if (!record?.progress) return;
    const missed = approved.filter(field => !result.filled.includes(field.index));
    const reason = result.cause==='changed' || result.cause==='unsupported' ? result.cause :
      missed.some(field => field.kind==='file') ? 'attachment' : 'incomplete';
    if (result.retryable === true && result.filled.length===0) {
      const previous = archivedAttempt(record,reason);
      await chrome.storage.local.set({queue:queue.filter(row=>row!==record),pastFills:[...pastFills,previous]});
      return Math.max(0,retryLimit-retryCount(pastFills,record.employerPath));
    }
    record.progress = missed.length ? progressFor(record.employerPath,'failed',reason) :
      progressFor(record.employerPath,'filled',result.manual.length ? 'manual' : 'review');
    await chrome.storage.local.set({queue});
  });
}

export async function recordOutcome(record, outcome, kind = 'applicant') {
  return navigator.locks.request('careerkit-review-queue', async () => {
    const { queue = [], pastFills = [] } = await chrome.storage.local.get(['queue','pastFills']);
    const match = queue.find(entry => entry.assisted && entry.id === record.id);
    if (!match || match.status !== record.status) return false;
    if (match.status === 'review' && ['unverified','confirmed','cancel'].includes(outcome) ||
        match.status === 'unverified' && outcome === 'confirmed') {
      const next = outcome === 'cancel' ? queue.filter(entry => entry !== match)
        : queue.map(entry => entry === match ? { ...entry, ...outcomeFields(outcome,kind) } : entry);
      const update = { queue:next };
      if (outcome==='cancel' && match.progress) update.pastFills = [...pastFills,archivedAttempt(match,'stopped')];
      await chrome.storage.local.set(update);
      if (outcome === 'confirmed') await notifyCount('confirmed',1);
      return true;
    }
    return false;
  });
}

// The paired Tracker already has the application. Return only the minimum
// reviewed identifiers and outcome, never drafts, contact fields or answers.
export function trackerReceipt(row) {
  if (!row?.assisted || !row.jobId || !['confirmed','unverified'].includes(row.status) || !row.at) return null;
  const { jobId,title,company,status,at,url,template,resumeVersion } = row;
  const outcome = { jobId,title,company,status,at,url,template,resumeVersion };
  if (row.confirmation) outcome.confirmation = { kind:row.confirmation.kind, at:row.confirmation.at };
  if (row.delivery && row.receipt && outcome.confirmation?.kind==='observed') outcome.confirmation.reference=row.receipt;
  return JSON.stringify({ version:1, kind:'careerkit-extension-outcomes', outcomes:[outcome] });
}

// Include only the latest status for each application. An observed or
// applicant-confirmed outcome always supersedes progress for the same job.
export function trackerChoices({queue=[],checks=[],pastFills=[]}) {
  const records = new Map();
  const add = row => {
    const outcome = trackerReceipt(row);
    const receipt = outcome || progressReceipt(row);
    if (receipt) records.set(row.jobId,{id:row.id, title:row.title, company:row.company,
      status:outcome ? row.status : row.progress.status, receipt});
  };
  for (const row of pastFills) add(row);
  for (const row of queue) if (row.status==='review') add(row);
  for (const check of checks) add(check);
  for (const row of queue) if (['confirmed','unverified'].includes(row.status)) add(row);
  return [...records.values()].reverse();
}

// Serialized independently. The exact route and original document are also
// checked in the popup before the applicant-selected receipt is passed in.
export async function sendReceipt(siteOrigin, detail) {
  const valid = () => siteOrigin && window === window.top && location.origin === siteOrigin &&
    location.href === siteOrigin + '/application-tracker/' && document.designMode !== 'on';
  // The static heading can be visible before the Tracker module loads.
  // Wait only on a data-free probe. Never queue or repeat the actual transfer.
  const ready = () => !document.dispatchEvent(new Event('careerkit:tracker-ready',{cancelable:true}));
  if (!detail) {
    for (let attempt=0; attempt<80 && valid(); attempt++) {
      if (ready()) return true;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    return false;
  }
  if (!valid() || !ready()) return false;
  return !document.dispatchEvent(new CustomEvent('careerkit:receipt',{ detail, cancelable:true }));
}
