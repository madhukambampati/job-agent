// Only used by the trusted extension page. No service worker, message handler,
// import or stored setting can start or resume a run.
import { documentAttachment } from './application.mjs';
import { preflight, deliver } from './employer.mjs';
import { budgetError, countAttempt, guardKeys, jobPath, outcomeFields, priorReview } from './reviews.mjs';
import { fingerprint } from './verification.mjs';
import { notifyCount } from './alerts.mjs';

const DAY = 86_400_000;
const keys = [...guardKeys,'deliveryEpoch','deliveryCooldowns'];
const locked = fn => navigator.locks.request('careerkit-review-queue',fn);
const normalize = s => (s ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
const originOf = target => target.partner.origin;
export const postingOf = target => originOf(target)+'/jobs/'+target.job;
export const grantTime = 10 * 60_000;

// The epoch has no authority of its own. Changing it invalidates all prior
// previews, even when a second options tab rapidly pauses and resumes.
export async function readEpoch() {
  return locked(async()=>{
    const {deliveryEpoch}=await chrome.storage.local.get('deliveryEpoch');
    if (deliveryEpoch) return deliveryEpoch;
    const id=crypto.randomUUID();
    await chrome.storage.local.set({deliveryEpoch:id});
    return id;
  });
}

export function duplicate(queue, target) {
  const path=postingOf(target);
  return !!priorReview(queue,path,target.application,path) ||
    queue.some(row=>jobPath(row.url)===path || row.employerPath===path);
}

export function reasonToHold(state,target,grant,now=Date.now()) {
  if (!grant.epoch || state.deliveryEpoch!==grant.epoch || !Number.isSafeInteger(grant.since) || now<grant.since || now>=grant.since+grantTime)
    return 'Permission expired. Review these jobs again.';
  if (!Number.isInteger(grant.companyLimit) || grant.companyLimit<1 || grant.companyLimit>10)
    return 'Choose a company limit from 1 to 10.';
  if (!(Date.parse(target.partner.expires)>now)) return 'Employer permission expired.';
  const {queue=[],checks=[],deliveryCooldowns=[]}=state;
  const {application}=target;
  if (duplicate(queue,target)) return 'Already tracked. Check your outcomes before applying.';
  if (queue.length>=300) return 'The extension queue is full.';
  if (checks.some(row=>row.path===grant.path || row.jobId===application.jobId ||
    (normalize(row.company)===normalize(application.company) && normalize(row.title)===normalize(application.title))))
    return 'Verification is pending. Complete it manually.';
  const {session,daily}=state;
  if ((session!==undefined && (!Number.isInteger(session?.limit) || session.limit<1 || session.limit>10 ||
      !Number.isInteger(session.opened) || session.opened<0)) ||
      (daily!==undefined && (!Number.isInteger(daily?.limit) || daily.limit<1 || daily.limit>50 ||
      !Array.isArray(daily.attempts) || daily.attempts.some(value=>!Number.isSafeInteger(value)))))
    return 'Check the extension session limits before continuing.';
  const budget=budgetError(state);
  if (budget) return budget;
  if (deliveryCooldowns.some(row=>row.origin===originOf(target) && row.until>now))
    return 'This employer requested a rate limit. Wait before starting another batch.';
  const recent=queue.filter(row=>normalize(row.company)===normalize(application.company) &&
    Date.parse(row.attemptAt || row.at)>now-DAY);
  if (recent.length>=grant.companyLimit) return 'Company limit reached for the past 24 hours.';
  if (recent.some(row=>row.resumeVersion && row.resumeVersion!==application.resumeVersion))
    return 'Check the resume version used for this employer in the past 24 hours.';
  return '';
}

const stateNow=()=>chrome.storage.local.get(keys);
const timeLeft = grant => grant.since+grantTime-Date.now();
const delay = (ms,signal)=>new Promise(resolve=>{
  const timer=setTimeout(done,ms);
  function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve();}
  signal.addEventListener('abort',done,{once:true});
  if (signal.aborted) done();
});

// Persist a complete record before network dispatch. A crash at any point
// after this write leaves an uncertain outcome and permanently blocks replay.
async function reserve(target,grant,signal) {
  return locked(async()=>{
    const state=await stateNow();
    const reason=reasonToHold(state,target,grant);
    if (reason || signal.aborted) return {reason:reason||'Stopped.'};
    const {jobId,title,company,template,resumeVersion,resumeText,letterText}=target.application;
    const url=postingOf(target);
    const attemptAt=new Date().toISOString();
    const row={id:crypto.randomUUID(),delivery:true,assisted:true,jobId,title,company,url,employerPath:url,
      template,resumeVersion,resumeText,letterText,answers:[],attemptAt,status:'unverified',at:attemptAt};
    await chrome.storage.local.set({queue:[...(state.queue??[]),row],...countAttempt(state)});
    return {row};
  });
}

async function recordReceipt(attempt,receipt) {
  return locked(async()=>{
    const {queue=[]}=await chrome.storage.local.get('queue');
    const current=queue.find(row=>row.delivery && row.id===attempt.id && row.jobId===attempt.jobId);
    if (current?.status!=='unverified' || queue.some(row=>row.receipt===receipt &&
        new URL(row.url).origin===new URL(attempt.url).origin)) return false;
    const confirmed={...current,...outcomeFields('confirmed','observed'),receipt};
    confirmed.confirmation.reference=receipt;
    await chrome.storage.local.set({queue:queue.map(item=>item===current?confirmed:item)});
    return true;
  });
}

async function cooldown(origin,grant) {
  return locked(async()=>{
    const {deliveryEpoch,deliveryCooldowns=[]}=await stateNow();
    if (deliveryEpoch!==grant.epoch) return;
    const live=deliveryCooldowns.filter(row=>row.origin!==origin && row.until>Date.now());
    await chrome.storage.local.set({deliveryCooldowns:[...live,{origin,until:Date.now()+DAY}]});
  });
}

export async function sendBatch(targets,grant,signal,update) {
  if (!Array.isArray(targets) || !targets.length || targets.length>10 || !Number.isSafeInteger(grant.since))
    throw new Error('Select 1 to 10 reviewed applications.');
  return navigator.locks.request('careerkit-automatic-submission',{ifAvailable:true}, async lock=>{
    if (!lock) return 'Another submission batch is running.';
    const halted=new Set();
    let lastContact=0;
    for (const target of targets) {
      if (signal.aborted || timeLeft(grant)<=0) return 'Stopped. Review remaining applications to start again.';
      const employer=originOf(target);
      if (halted.has(employer)) {
        update(target,'Manual · Employer unavailable for the rest of this batch.');
        continue;
      }
      const permission={...grant,path:await fingerprint(postingOf(target))};
      let attempt;
      try {
        const problem=reasonToHold(await stateNow(),target,permission);
        if (problem) {update(target,'Skipped · '+problem);continue;}
        update(target,'Preparing both DOCX files on this device…');
        const {resumeText,letterText,template}=target.application;
        const resume=await documentAttachment(resumeText,'resume',template);
        const letter=await documentAttachment(letterText,'letter',template);
        // One job at a time. An employer can close access on every preflight.
        await delay(Math.max(0,lastContact+2000-Date.now()),signal);
        const wait=reasonToHold(await stateNow(),target,permission);
        if (wait || signal.aborted) {update(target,'Skipped · '+(wait||'Stopped.'));continue;}
        update(target,'Checking employer permission and job availability…');
        lastContact=Date.now();
        if (await preflight(target,signal)!==true) throw new Error();
        const {row,reason}=await reserve(target,permission,signal);
        if (!row) {update(target,'Skipped · '+reason);continue;}
        attempt=row;
        // Re-read after the durable write. Nothing asynchronous may separate
        // this final cancellation check from the transport starting its POST.
        const state=await stateNow();
        if (signal.aborted || timeLeft(grant)<=0 || state.deliveryEpoch!==grant.epoch ||
            state.paused || state.interview || !state.queue?.some(item=>item.id===row.id && item.status==='unverified'))
          throw new Error();
        update(target,'Submitting · Waiting for an employer receipt…');
        lastContact=Date.now();
        const receipt=await deliver(target,row.id,{resume,letter},signal);
        if (!receipt || !await recordReceipt(row,receipt)) throw new Error();
        update(target,'Confirmed · '+receipt);
        await notifyCount('confirmed',1);
      } catch(error) {
        if (attempt || error?.haltOrigin) halted.add(employer);
        update(target,attempt?'Unverified · Check with the employer. Do not submit again.':
          signal.aborted?'Stopped before submission.':
          error?.manual==='closed'?'Skipped · The employer closed this job.':
          error?.manual==='verification'?'Manual · Verification required. Complete this application on the employer site.':
          error?.manual==='screening'?'Manual · The employer needs screening answers. Complete this application on the employer site.':
          error?.rateLimited?'Manual · Rate limit reached. Automatic checks for this employer are paused for 24 hours.':
          'Manual · Employer approval, availability or document checks failed. Check the posting yourself.');
        if (error?.rateLimited) await cooldown(employer,permission);
      }
    }
    return signal.aborted?'Stopped. Check the recorded outcomes before continuing.':'Batch finished. Check each result and return outcomes to Tracker.';
  });
}
