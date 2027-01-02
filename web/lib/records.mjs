import { validateApplication, questionKey, manualQuestion as excluded } from '../../extension/validation.mjs';
import { fields, validateProfile } from '../../extension/lib.mjs';
import { directDestination } from '../../extension/direct.mjs';
import { partnerFor, validatePartners, validReference } from '../../extension/employer-target.mjs';
import { fixture, partners } from '../../extension/partners.mjs';
import { localDateKey } from './calendar.mjs';

export const bankFields = {...fields, notice:'Notice period', salary:'Salary expectation with currency',
  authorization:'Canada work authorization', sponsorship:'Sponsorship needs'};
export function reviewAnswers(data) {
  const profile = {}, manual = [], answers = [], seen = new Set();
  for (const [key,label] of Object.entries(bankFields)) {
    if (!data[key]) continue;
    const value = data[key].trim();
    if (!value) continue;
    if (value.length > 240 || /[\p{Cc}\p{Cf}]/u.test(value)) throw new Error('Check '+label+'.');
    if (['authorization','sponsorship'].includes(key)) manual.push({question:label,value});
    else profile[key]=value;
  }
  if (!profile.name) {
    const full = [profile.givenName,profile.familyName].filter(Boolean).join(' ');
    if (full) profile.name = full;
  }
  if (profile.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profile.email)) throw new Error('Check the email address.');
  for (const key of ['years','screening']) {
    if (!data[key]) continue;
    if (data[key].length>12000) throw new Error('Shorten the answer bank.');
    for (const [number,row] of data[key].split(/\r?\n/).entries()) {
      if (!row.trim()) continue;
      const [label,value,...extra] = row.split('|').map(s=>s.trim());
      if (!label || !value || extra.length || /[\p{Cc}\p{Cf}]/u.test(row)) {
        const where = (key==='years' ? 'Years of experience' : 'Screening answers')+', line '+(number+1)+' (“'+row.trim().replace(/[\p{Cc}\p{Cf}]/gu,' ').slice(0,60)+'”)';
        throw new Error(where+(extra.length ? ' has more than one | sign. Keep a single | between the two parts.'
          : !row.includes('|') ? ' has no | sign.' : !label || !value ? ' is missing the text before or after the | sign.' : ' has hidden characters. Type it again.')
          +' Example: '+(key==='years' ? 'Playwright | 4' : 'Notice period | Two weeks'));
      }
      if (key==='years' && (!/^\d{1,2}(\.\d)?$/.test(value) || Number(value)>80)) throw new Error('Use a number from 0 to 80 for years of experience.');
      const question = key==='years' ? 'How many years of experience do you have with '+label+'?' : label;
      if (question.length>240 || value.length>2000 || seen.size>=25 || seen.has(questionKey(question))) throw new Error('Use up to 25 unique questions of 240 characters and answers of 2,000 characters.');
      if (excluded.test(question)) throw new Error('Keep legal, sensitive and eligibility questions out of reusable answers. Answer them directly on the employer form.');
      seen.add(questionKey(question)); answers.push({question,value});
    }
  }
  return {profile:validateProfile(profile),manual,answers};
}

const timestamp = value => typeof value==='string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value;
export function packetFor(pack) {
  const {title,company,sourceUrl,resumeText,letterText,jobId,template,resumeVersion,profile,answers} = pack;
  return {version:2,kind:'careerkit-application',title,company,sourceUrl,resumeText,letterText,jobId,template,resumeVersion,profile,answers};
}
export function validatePack(value) {
  if (value===undefined) return;
  if (!value || !timestamp(value.at) || typeof value.baseId!=='string' || value.baseId.length>160) throw new Error('Invalid application record.');
  const {at,baseId,confirmation,deliveryApproval}=value;
  if (deliveryApproval!==undefined && !validReference(deliveryApproval)) throw new Error('Invalid review reference.');
  const packet=packetFor(value);
  if(value.sourceUrl==='') {
    // An offline, manually entered job can have a saved pack but must never
    // be exported as an extension packet without a validated destination.
    validateApplication(packet,true);
  } else validateApplication(packet);
  if (confirmation!==undefined && (!['observed','applicant'].includes(confirmation?.kind) || !timestamp(confirmation.at) || Date.parse(confirmation.at)<Date.parse(at))) throw new Error('Invalid receipt.');
  const reference=confirmation?.reference;
  if (reference!==undefined && (confirmation.kind!=='observed' || typeof reference!=='string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(reference))) throw new Error('Invalid employer reference.');
  const {kind,version,...rest}=packet;
  return {...rest,at,baseId,...(deliveryApproval ? {deliveryApproval} : {}),...(confirmation ? {confirmation:{kind:confirmation.kind,at:confirmation.at,...(reference ? {reference} : {})}} : {})};
}

// Only these codes can reach Tracker. Never persist text from a form,
// an employer's error message, a verification code or an extension command.
const portals = {greenhouse:'Greenhouse',lever:'Lever',ashby:'Ashby',workday:'Workday',smartrecruiters:'SmartRecruiters',icims:'iCIMS'};
const progressStatuses = {filled:'Ready for review',verification:'Human verification required',failed:'Failed'};
const reasons = {
  review:['filled','Filled for review','Review the form before submitting.'],
  manual:['filled','Filled with manual steps remaining','Complete missing fields and review the form.'],
  login:['verification','Sign-in required','Sign in on the employer site and return to the form.'],
  mfa:['verification','Verification code needed','Enter the code on the employer site only.'],
  captcha:['verification','Human check required','Complete the human check on the employer site.'],
  changed:['failed','The form changed','Check the current fields on the employer site.'],
  unsupported:['failed','Unsupported form','Use your reviewed documents to complete the form manually.'],
  attachment:['failed','Document attachment failed','Check the files on the form and attach missing documents.'],
  incomplete:['failed','The form could not be completed','Check the fields and finish the form manually.'],
  interrupted:['failed','The fill was interrupted','Check the employer site before continuing.'],
  stopped:['failed','The fill was stopped','Check the form before continuing.'],
};
export function progressDetails(data) {
  const {portal,reason}=data ?? {};
  if (typeof portal!=='string' || !Object.hasOwn(portals,portal) ||
      typeof reason!=='string' || !Object.hasOwn(reasons,reason)) return null;
  const [code,label,nextAction]=reasons[reason];
  const summary=portals[portal]+' · '+label;
  return {code,status:progressStatuses[code],summary,nextAction,failureReason:code==='failed' ? summary : ''};
}

const progressKeys=['kind','version','jobId','title','company','url','status','reason','at','portal'];
export function validateProgress(data,now=Date.now()) {
  if (data?.kind!=='careerkit-extension-progress' || data.version!==1 ||
      Object.keys(data).length!==progressKeys.length || !progressKeys.every(key=>Object.hasOwn(data,key)) ||
      ![data.title,data.company].every(value=>typeof value==='string' && value.trim() &&
        value.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(value)) ||
      !timestamp(data.at) || data.at.length!==24 || Date.parse(data.at)>now || typeof data.jobId!=='string' ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(data.jobId)) return null;
  const details=progressDetails(data);
  if (!details || details.code!==data.status ||
      directDestination(data.url)?.provider.toLowerCase()!==data.portal) return null;
  return details;
}

export function companyKey(name) {
  return typeof name==='string' ? name.normalize('NFKC').trim().toLowerCase()
    .replace(/[\p{P}\s]+/gu,' ').trim().replace(/ (?:inc|incorporated|ltd|limited|corp|corporation|llc)$/,'') : '';
}
const registry=validatePartners(partners,fixture);
const draftStatuses=['Saved','Interested','Preparing application','Ready for review'];

// Saving local documents does not open a posting. Preserve a slot for an
// employer handoff, including a partner authorization valid at the time of
// review, and never erase an attempt just because its status was edited.
export function isLocalPreparation(item) {
  const pack=item.pack;
  if (!pack || typeof pack.sourceUrl!=='string' || !timestamp(pack.at) ||
      !draftStatuses.includes(item.status) || item.date || item.interview || item.offer ||
      item.receipt || item.method || item.failureReason || pack.confirmation ||
      directDestination(pack.sourceUrl) || partnerFor(registry,pack.sourceUrl,pack.company,Date.parse(pack.at))) return false;
  const history=item.timeline ?? [];
  return Array.isArray(history) && history.every(event=>['created','review','match','edited'].includes(event?.kind)
    && draftStatuses.includes(event.status));
}

// Count actual applications and employer handoffs only once on each day.
export function guard(records,settings={},now=new Date(),company='') {
  const cap = /^[1-9]$|^[1-4]\d$|^50$/.test(String(settings.dailyCap)) ? Number(settings.dailyCap) : 5;
  const today = localDateKey(now);
  const paused = settings.pauseInterviews!==false && records.some(item=>item.status==='Interview scheduled');
  const companyCap=/^([1-9]|10)$/.test(String(settings.companyCap)) ? Number(settings.companyCap) : 2;
  const counted=records.filter(item=>item.date===today ||
    (item.pack?.at && localDateKey(new Date(item.pack.at))===today && !isLocalPreparation(item)));
  const used=counted.length, perCompany=new Map();
  for (const row of counted) {
    const key=companyKey(row.company);
    if (key) perCompany.set(key,(perCompany.get(key)??0)+1);
  }
  // Holds apply across days. Keep actual usage counts separate from a hold.
  const heldCompanies=new Set(settings.pauseCompanies===true ? records.filter(item=>
    ['Interview scheduled','Interview completed','Offer received'].includes(item.status)
  ).map(item=>companyKey(item.company)).filter(Boolean):[]);
  return {used,cap,perCompany,companyCap,heldCompanies,reason:paused ? 'Interview scheduled. Update its status in Tracker or change the interview pause preference.' :
    used>=cap ? 'Daily limit reached. Review existing applications in Tracker and return tomorrow.' :
    heldCompanies.has(companyKey(company)) ? 'Company paused for an interview or offer in Tracker.' :
    (perCompany.get(companyKey(company))??0)>=companyCap ? 'Company limit reached for today. Choose another employer or return tomorrow.' : ''};
}
