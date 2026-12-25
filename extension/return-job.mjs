import { publicPosting, readPosting } from './posting.mjs';

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const label = text => typeof text==='string' && text.trim() && text.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(text);
const keys = ['id','tabId','documentId','employerTabId','link','title','company','expires'];

// Only the paired AspirantsForYou bridge creates requests. A URL in the employer
// document cannot specify the receiving tab, document or message contents.
export async function requestedJob(tab) {
  const source=publicPosting(tab?.url);
  if (!source || !tab.id) return null;
  const {careerkitRequest:request} = await chrome.storage.session.get('careerkitRequest');
  if (!request || typeof request.id!=='string' || !uuid.test(request.id) || request.link!==source.link ||
      !Number.isSafeInteger(request.tabId) || request.tabId<=0 || request.tabId===tab.id ||
      typeof request.documentId!=='string' || !/^[\w-]{1,128}$/.test(request.documentId) ||
      (request.employerTabId!==undefined && request.employerTabId!==tab.id) ||
      !label(request.title) || !label(request.company) ||
      !Number.isSafeInteger(request.expires) || request.expires<=Date.now()) return null;
  return request;
}

async function confirmRequest(tab, request) {
  const [active]=await chrome.tabs.query({active:true,currentWindow:true});
  if (active?.id!==tab.id || active.url!==tab.url) throw new Error();
  const current=await requestedJob(active);
  if (!current || keys.some(key=>current[key]!==request[key])) throw new Error();
}

export async function returnJob(tab, request) {
  await confirmRequest(tab,request);
  const {provider}=publicPosting(tab.url);
  const [page]=await chrome.scripting.executeScript({
    target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:readPosting,args:[{url:tab.url,provider}],
  });
  if (!page?.documentId || page.frameId!==0 || !page.result) throw new Error();
  const {title,company,description,validUntil}=page.result;
  const [check]=await chrome.scripting.executeScript({
    target:{tabId:tab.id,documentIds:[page.documentId]},world:'ISOLATED',
    func:expected=>window===window.top && location.href===expected,args:[tab.url],
  });
  if (!check?.result || check.frameId!==0 || check.documentId!==page.documentId) throw new Error();
  await confirmRequest(tab,request);
  if (validUntil!==null && !(Number.isFinite(validUntil) && validUntil>Date.now())) throw new Error();
  // Exclude page parameters, profile data and arbitrary fields. The receiving
  // document must accept the one-time request before we switch tabs.
  const reply=await chrome.tabs.sendMessage(request.tabId,{
    kind:'careerkit-return-job',id:request.id,link:request.link,title,company,description,validUntil,
  },{documentId:request.documentId});
  if (reply?.accepted!==true) throw new Error();
  try {
    const destination=await chrome.tabs.update(request.tabId,{active:true});
    if (destination?.windowId && destination.windowId!==tab.windowId) {
      await chrome.windows.update(destination.windowId,{focused:true});
    }
    return true;
  } catch { return false; }
}
