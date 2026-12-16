import {validatePartners,partnerFor,exactRecord} from '../../extension/employer-target.mjs';
import {fixture,partners} from '../../extension/partners.mjs';
import {approvedIntakeUrl} from './partner-route.mjs';
import {employerForms} from './employer-forms.mjs';

const intake = validatePartners(partners,fixture);
const forms = validatePartners(employerForms,fixture);
for (const form of forms) {
  if (!intake.some(row=>row.origin===form.origin && row.company===form.company &&
    row.approval!==form.approval && row.expires>=form.expires)) {
    throw new Error('Check the separate employer form authorizations.');
  }
}

export function formHeaders(headers,now=Date.now()) {
  if (fixture || !forms.length) return headers;
  const sources=forms.filter(row=>Date.parse(row.expires)>now).map(row=>row.origin+'/jobs/');
  if (!sources.length) return headers;
  if (headers.includes('frame-src ') || !headers.includes("object-src 'none'")) throw new Error('Check the site frame policy.');
  return headers.replace("object-src 'none'", "object-src 'none'; frame-src "+sources.join(' '));
}

export function formTarget(job,session,now=Date.now()) {
  if (!forms.length || !session?.checkedAt || !(session.activeUntil>now) || session.filters?.dryRun!==false ||
      !Array.isArray(session.waiting) || !session.waiting.includes(job?.id) ||
      typeof job?.description!=='string' || !job.description.trim()) return;
  const url=approvedIntakeUrl(job,now);
  const grant=partnerFor(forms,url,job.company,now);
  if (!grant) return;
  const {origin,company,approval,expires}=grant;
  return {origin,company,approval,expires,job:job.sourceId,title:job.title,url:url+'/careerkit/review'};
}

// Transfer no personal information in the initial handshake. The reply
// must come over the transferred port. There is no global message handler,
// redirect URL, employer-selected field list or submission capability.
export function beginPrefill(frame,target,packet,current,update) {
  const {port1,port2}=new MessageChannel();
  const {company,title,job,approval,origin}=target;
  const match={company,title,job,approval};
  let sent=false,closed=false;
  const deadline=Date.now()+15000;
  const timer=setTimeout(stop,15000);
  function close(){
    closed=true;
    clearTimeout(timer);
    port1.close();
  }
  function stop(filled=false) {
    if (closed) return;
    close();
    update(filled ? 'filled' : sent ? 'uncertain' : 'blocked');
  }
  port1.onmessageerror=()=>stop();
  port1.onmessage=({data})=>{
    if (closed) return;
    if (sent) {
      stop(exactRecord(data,['kind','attempt']) && data.kind==='careerkit:filled-v1' && data.attempt===packet.attempt);
      return;
    }
    if (!exactRecord(data,['kind',...Object.keys(match)]) || data.kind!=='careerkit:ready-v1' ||
        !Object.entries(match).every(([key,value])=>data[key]===value) ||
        frame.src!==target.url || !frame.isConnected || Date.now()>=deadline || Date.parse(target.expires)<=Date.now()) return stop();
    try {
      if (!current()) return stop();
      port1.postMessage({kind:'careerkit:fill-v1',...packet});
      sent=true;
      update('sending');
    } catch { stop(); }
  };
  try {
    if (frame.src!==target.url || !frame.contentWindow) stop();
    else frame.contentWindow.postMessage({kind:'careerkit:connect-v1',...match},origin,[port2]);
  } catch { stop(); }
  return close;
}
