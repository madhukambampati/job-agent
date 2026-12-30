// Handles explicit paired clicks. The laptop queue is separate and off until the
// owner connects it. Nothing else here polls or sends requests.
import { siteOrigin } from './generated/site.js';
import { partners, fixture } from './partners.mjs';
import { validatePartners } from './employer-target.mjs';
import { siteMessage } from './direct.mjs';
import { retryCount, retryLimit } from './attempts.mjs';
import { budgetError, guardKeys, priorReview, readEpoch } from './reviews.mjs';
import { startLaptop } from './laptop.mjs';

startLaptop();

const session=chrome.storage.session;
const failure={accepted:false};
const registry=validatePartners(partners,fixture);
const reviewPage=chrome.runtime.getURL('dispatch.html');
// Keep drafts in memory only, addressed to a single extension tab. The
// review page must claim the offer during the original activation window.
// Suspension, tab closure, or a timeout leaves the local file fallback.
const offers=new Map();
chrome.storage.onChanged.addListener((changes,area)=>{
  if (area!=='local' || !changes.deliveryEpoch) return;
  for (const offer of offers.values()) if (offer.epoch!==changes.deliveryEpoch.newValue) offer.done(false);
});
async function openReview(packet,sender,until) {
  const epoch=await readEpoch();
  const state=await chrome.storage.local.get([...guardKeys,'deliveryEpoch']);
  if (state.deliveryEpoch!==epoch || budgetError(state) || priorReview(state.queue ?? [],packet.sourceUrl,packet,packet.sourceUrl) || until<=Date.now()) return failure;
  const tab=await chrome.tabs.create({url:'about:blank',active:false,windowId:sender.tab.windowId});
  const id=tab.id;
  return new Promise(resolve=>{
    const done=accepted=>{
      clearTimeout(timer);
      offers.delete(id);
      resolve({accepted});
    };
    const timer=setTimeout(()=>done(false),Math.max(0,until-Date.now()));
    offers.set(id,{packet,done,until,epoch});
    chrome.tabs.update(id,{active:true,url:reviewPage}).catch(()=>done(false));
  });
}
async function handle(request,sender) {
  if (sender.id!==chrome.runtime.id || !siteOrigin || sender.origin!==siteOrigin || sender.frameId!==0) return failure;
  if (request?.kind==='forget') {
    const {careerkitRequest:pending}=await session.get('careerkitRequest');
    if (pending && pending.id===request.id && pending.documentId===sender.documentId && pending.tabId===sender.tab?.id)
      await session.remove('careerkitRequest');
    return failure;
  }
  const task=siteMessage(request,sender,siteOrigin,Date.now(),registry);
  if (!task) return failure;
  if (task.kind==='review') return openReview(task.packet,sender,request.until);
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
  // This does not grant activeTab access. Only the applicant opening the
  // toolbar on this tab can do that. The original review is the sole return
  // address, supplied by Chrome rather than either web page.
  const originalReview={id:request.id,jobId:application.jobId,tabId:sender.tab.id,documentId:sender.documentId,
    employerTabId:tab.id,expires:Date.now()+30*60_000};
  await session.set({application,posting,lastHandoff:application.jobId,originalReview});
  await Promise.allSettled([
    chrome.action.setBadgeText({tabId:tab.id,text:'→'}),
    chrome.action.setTitle({tabId:tab.id,title:'Open AspirantsForYou to review and fill this form'}),
  ]);
  await chrome.tabs.update(tab.id,{active:true});
  return {accepted:true};
}
chrome.runtime.onMessage.addListener((request,sender,respond)=>{
  // The internal claim runs outside the site lock held by openReview.
  if (request?.kind==='claim-review') {
    const offer=offers.get(sender.tab?.id);
    if (sender.id!==chrome.runtime.id || sender.frameId!==0 || sender.url!==reviewPage ||
        !offer || offer.until<=Date.now() || Object.keys(request).length!==1) {
      respond(failure);return;
    }
    respond({packet:offer.packet,epoch:offer.epoch});
    offer.done(true);
    return;
  }
  navigator.locks.request('careerkit-site-handoff',()=>handle(request,sender)).then(respond,()=>respond(failure));
  return true;
});
