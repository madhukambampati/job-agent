import { directDestination } from './direct.mjs';
import { jobPath, trackerReceipt } from './reviews.mjs';

// Return only to Chrome's initiating document from the paired employer tab.
// Session storage is extension-only. Neither page can supply these tab IDs.
export function returnAddress({originalReview:r,application,posting},tab,jobId,now=Date.now()) {
  if (!r || !jobId || r.jobId!==jobId || application?.jobId!==jobId ||
      !Number.isSafeInteger(r.tabId) || r.tabId<=0 || r.tabId===tab?.id ||
      !Number.isSafeInteger(r.employerTabId) || r.employerTabId<=0 || r.employerTabId!==tab?.id ||
      typeof r.documentId!=='string' || !/^[\w-]{1,128}$/.test(r.documentId) ||
      !Number.isSafeInteger(r.expires) || r.expires<=now ||
      !tab?.url || directDestination(posting)?.form!==tab.url) return;
  return r;
}

const sessionKeys=['originalReview','application','posting'];
async function send(address,data,api) {
  const {tabId,documentId,id,jobId}=address;
  const reply=await api.tabs.sendMessage(tabId,{id,jobId,...data},{documentId});
  return reply?.accepted===true;
}

export async function reportStage({tabId,url,application},stage,api=chrome) {
  // A closed or changed review must never interrupt a form or trigger retries.
  if (!application?.jobId || !['review','blocked','filled','unverified'].includes(stage)) return;
  try {
    const session=await api.storage.session.get(sessionKeys);
    const [tab]=await api.tabs.query({active:true,currentWindow:true});
    if (tab?.id!==tabId || tab?.url!==url) return;
    const destination=returnAddress(session,tab,application.jobId);
    if (destination) await send(destination,{kind:'careerkit-return-stage',stage},api);
  } catch {}
}

// Freeze a minimal, user-visible outcome. Recheck the same active tab, session
// and current queue entry on click. No document text or answers are returned.
export function outcomeOffer(session,tab,row) {
  const target=returnAddress(session,tab,row?.jobId);
  if (!target || !row.id || row.url!==session.posting || row.employerPath!==jobPath(tab.url) ||
      row.title!==session.application.title || row.company!==session.application.company ||
      row.template!==session.application.template || row.resumeVersion!==session.application.resumeVersion ||
      row.delivery || (row.status==='confirmed'
        ? row.confirmation?.at!==row.at || !['observed','applicant'].includes(row.confirmation?.kind)
        : row.confirmation!==undefined)) return;
  const receipt=trackerReceipt(row);
  if (receipt) return {target,receipt,id:row.id};
}

export async function shareOutcome(offer,api=chrome) {
  const session=await api.storage.session.get(sessionKeys);
  const {queue=[]}=await api.storage.local.get('queue');
  const [tab]=await api.tabs.query({active:true,currentWindow:true});
  const check=outcomeOffer(session,tab,queue.find(row=>row.id===offer.id));
  if (!check || check.receipt!==offer.receipt || check.target.id!==offer.target.id ||
      check.target.tabId!==offer.target.tabId || check.target.documentId!==offer.target.documentId ||
      check.target.employerTabId!==offer.target.employerTabId ||
      !await send(check.target,{kind:'careerkit-return-receipt',receipt:check.receipt},api)) return false;
  // Acknowledgement means the original review can display the receipt. Saving
  // it is still up to the applicant. Never retry on a failed tab switch.
  await api.tabs.update(check.target.tabId,{active:true}).catch(()=>{});
  return true;
}
