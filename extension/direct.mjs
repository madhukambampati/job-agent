import { publicPosting, postingAllowsForm } from './posting.mjs';
import { portalFor } from './portals.mjs';
import { validateApplication, manualQuestion } from './validation.mjs';

const label=value=>typeof value==='string' && value.trim() && value.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(value);
const uuid=value=>typeof value==='string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);

// The public page can choose a supported listing, never a command, a tab
// identifier, an arbitrary destination, a script or a form selector.
export function connectedJob(url) {
  const posting=publicPosting(url);
  if (!posting || new URL(url).hash) return null;
  const current=new URL(url);
  const identifier=current.pathname.split('/').at(-1);
  if (current.search && !(posting.provider==='Greenhouse' &&
      ['?gh_jid='+identifier,'?t=gh_src=&gh_jid='+identifier].includes(current.search))) return null;
  const suffix={Greenhouse:'',Lever:'/apply',Ashby:'/application'}[posting.provider];
  const form=suffix===undefined ? '' : posting.link.replace(/\/$/,'') + suffix;
  if (form && (!portalFor(form)?.job || !postingAllowsForm(form,{source:posting.origin},posting.link))) return null;
  return {...posting,form};
}

export function siteMessage(message,sender,site,now=Date.now()) {
  if (!site || sender?.origin!==site || sender.frameId!==0 || !sender.tab?.active || !Number.isInteger(sender.tab.id) ||
      !sender.documentId || !URL.canParse(sender.url) || new URL(sender.url).origin!==site ||
      !/^\/(?:autopilot\/|jobs\/(?:[a-z0-9-]+\/)*)?$/.test(new URL(sender.url).pathname) ||
      !uuid(message?.id) || !Number.isSafeInteger(message.until) || message.until<=now || message.until>now+10000) return;
  const {id,kind}=message;
  if (kind==='read' && Object.keys(message).length===6) {
    const target=connectedJob(message.url);
    if (!target || !label(message.title) || !label(message.company)) return;
    return {kind,target,request:{id,tabId:sender.tab.id,documentId:sender.documentId,link:target.link,
      title:message.title,company:message.company,expires:now+10*60_000}};
  }
  if (kind==='prepare' && Object.keys(message).length===4) {
    const packet=message.packet;
    if (packet?.version!==2 || !uuid(packet.jobId)) return;
    const target=connectedJob(packet.sourceUrl);
    if (!target?.form) return;
    try {
      const application=validateApplication(packet);
      if (application.answers.some(({question})=>manualQuestion.test(question.normalize("NFKC")))) return;
      return {kind,target,application,posting:packet.sourceUrl};
    } catch { return; }
  }
}
