// Handles explicit paired clicks. No polling, outbound requests, history or employer permissions.
import { siteOrigin } from './generated/site.js';
import { siteMessage } from './direct.mjs';
import { retryCount, retryLimit } from './attempts.mjs';
import { budgetError, guardKeys, priorReview } from './reviews.mjs';

const session=chrome.storage.session;
const failure={accepted:false};
async function handle(request,sender) {
  if (sender.id!==chrome.runtime.id || !siteOrigin || sender.origin!==siteOrigin || sender.frameId!==0) return failure;
  if (request?.kind==='forget') {
    const {careerkitRequest:pending}=await session.get('careerkitRequest');
    if (pending && pending.id===request.id && pending.documentId===sender.documentId && pending.tabId===sender.tab?.id)
      await session.remove('careerkitRequest');
    return failure;
  }
  const task=siteMessage(request,sender,siteOrigin);
  if (!task) return failure;
  if (task.kind==='practice') {
    await chrome.tabs.create({url:chrome.runtime.getURL('practice.html'),windowId:sender.tab.windowId});
    return {accepted:true};
  }
  const {target}=task;
  if (task.kind==='read') {
    const tab=await chrome.tabs.create({url:target.link,active:false,windowId:sender.tab.windowId});
    await session.set({careerkitRequest:{...task.request,employerTabId:tab.id}});
    await chrome.tabs.update(tab.id,{active:true});
    return {accepted:true};
  }

  const {application,posting}=task;
  const state=await chrome.storage.local.get([...guardKeys,'pastFills']);
  if (retryCount(state.pastFills ?? [],target.form)>retryLimit || budgetError(state) || priorReview(state.queue ?? [],target.form,application,posting)) return failure;
  // Block an immediate replay. A fresh handoff replaces the session drafts
  // and still requires a separate field review on the employer tab.
  const {lastHandoff}=await session.get('lastHandoff');
  if (lastHandoff===application.jobId) return failure;
  const tab=await chrome.tabs.create({url:target.form,active:false,windowId:sender.tab.windowId});
  await session.set({application,posting,lastHandoff:application.jobId});
  await chrome.tabs.update(tab.id,{active:true});
  return {accepted:true};
}
chrome.runtime.onMessage.addListener((request,sender,respond)=>{
  navigator.locks.request('careerkit-site-handoff',()=>handle(request,sender)).then(respond,()=>respond(failure));
  return true;
});
