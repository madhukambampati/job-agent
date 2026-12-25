import { publicPosting, postingAllowsForm } from './posting.mjs';
import { resolveEmployer } from './employer-target.mjs';
import { portalFor } from './portals.mjs';
import { validateApplication, manualQuestion } from './validation.mjs';

const label=value=>typeof value==='string' && value.trim() && value.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(value);
const uuid=value=>typeof value==='string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);

// The public page can choose a supported listing, never a command, a tab
// identifier, an arbitrary destination, a script or a form selector.
export function connectedJob(url) {
  const posting=publicPosting(url);
  if (!posting || url.includes('#') || url.endsWith('?')) return null;
  const current=new URL(url);
  const identifier=current.pathname.split('/').at(-1);
  if (current.search && !(posting.provider==='Greenhouse' &&
      ['?gh_jid='+identifier,'?t=gh_src=&gh_jid='+identifier].includes(current.search))) return null;
  const suffix={Greenhouse:'',Lever:'/apply',Ashby:'/application'}[posting.provider];
  const form=suffix===undefined ? '' : posting.link.replace(/\/$/,'') + suffix;
  if (form && (!portalFor(form)?.job || !postingAllowsForm(form,{source:posting.origin},posting.link))) return null;
  return {...posting,form};
}

// Accept public postings and known form routes, without using any URL
// supplied through an employer page, redirect or query as a destination.
// A recognized posting can be prepared even when its form is unsupported.
export function directDestination(url) {
  if (typeof url!=='string' || url.length>2048 || !URL.canParse(url)) return null;
  const target=new URL(url);
  if (target.href!==url || target.protocol!=='https:' || target.username || target.password || target.port ||
      target.pathname.includes('//') || url.includes('#') || (url.includes('?') && !target.search)) return null;
  let job=connectedJob(url);
  if (!job) {
    const path=target.pathname;
    const suffix=path.match(/\/(apply|application)\/?$/)?.[1];
    if (!suffix || target.search) return null;
    job=connectedJob(target.origin+path.replace(/\/(apply|application)\/?$/,''));
    if (!job || job.provider==='Greenhouse' || suffix!==(job.provider==='Ashby'?'application':'apply')) return null;
  }
  return {...job,destination:job.form || job.link};
}

// Status text for manual checkpoints. Neither this helper nor a recognized
// URL grants permission to scan, read email, fill credentials or submit.
export function portalGuidance(url,phase) {
  if (typeof url!=='string' || !URL.canParse(url)) return '';
  const target=new URL(url);
  if (target.protocol!=='https:' || target.username || target.password || target.port) return '';
  const mock=target.hostname.match(/^(workday|smartrecruiters|icims)\.careerkit\.test$/)?.[1];
  const tenant=/^[a-z0-9-]+\.wd\d{1,3}\.myworkdayjobs\.com$/.test(target.hostname);
  const provider=mock ? {workday:'Workday',smartrecruiters:'SmartRecruiters',icims:'iCIMS'}[mock]
    : tenant ? 'Workday' : directDestination(url)?.provider;
  if (!provider) return '';
  if (phase==='login') return 'Sign in or create your account on '+provider+' using your browser password manager. AspirantsForYou never handles passwords.';
  if (phase==='mfa') return 'Enter the verification code directly on '+provider+'. Return to the same application and recheck. AspirantsForYou has no inbox access.';
  if (phase==='captcha') return 'Complete the human check on '+provider+' and return to the same application.';
  if (phase==='filled') return 'Review this step on '+provider+'. Complete missing information and continue on the employer site. Check the final review before submitting.';
  if (provider==='Workday') return 'Workday · Prepare only. Sign in or create an account using your browser password manager. Enter any code on Workday. Complete contact details, work history, documents and screening there. Review before submitting.';
  if (provider==='SmartRecruiters' || provider==='iCIMS') return provider+' · Prepare only. Open the employer posting, attach your reviewed documents and complete the form there.';
  return '';
}

export function siteMessage(message,sender,site,now=Date.now(),registry=undefined) {
  if (!site || sender?.origin!==site || sender.frameId!==0 || !sender.tab?.active || !Number.isInteger(sender.tab.id) ||
      !sender.documentId || !URL.canParse(sender.url) || new URL(sender.url).origin!==site ||
      !/^\/(?:apply\/|autopilot\/|jobs\/(?:[a-z0-9-]+\/)*)?$/.test(new URL(sender.url).pathname) ||
      !uuid(message?.id) || !Number.isSafeInteger(message.until) || message.until<=now || message.until>now+10000) return;
  const {id,kind}=message;
  // Fixed extension-owned practice page. The caller cannot supply a URL,
  // choose fields, or read the results of the exercise.
  if (kind==='practice' && Object.keys(message).length===3) return {kind};
  if (kind==='read' && Object.keys(message).length===6) {
    const target=connectedJob(message.url);
    if (!target || !label(message.title) || !label(message.company)) return;
    return {kind,target,request:{id,tabId:sender.tab.id,documentId:sender.documentId,link:target.link,
      title:message.title,company:message.company,expires:now+10*60_000}};
  }
  // A paired page can offer a minimized draft to the local review UI.
  // It cannot select a recipient, approve a batch or trigger any request.
  if (kind==='review' && Object.keys(message).length===4 && uuid(message.packet?.jobId)) {
    try {
      const {application,partner,job}=resolveEmployer(registry,message.packet,now);
      const {source,...review}=application;
      return {kind,packet:{...review,kind:'careerkit-application',version:2,sourceUrl:partner.origin+'/jobs/'+job}};
    } catch { return; }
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
