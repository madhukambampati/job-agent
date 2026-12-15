import { validateApplication, questionKey, manualQuestion as excluded } from '../../extension/validation.mjs';
import { fields, validateProfile } from '../../extension/lib.mjs';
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
    for (const row of data[key].split(/\r?\n/).filter(r=>r.trim())) {
      const [label,value,...extra] = row.split('|').map(s=>s.trim());
      if (!label || !value || extra.length || /[\p{Cc}\p{Cf}]/u.test(row)) throw new Error('Use one skill or question and one answer per line, separated by |.');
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
  const {at,baseId,confirmation}=value;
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
  return {...rest,at,baseId,...(confirmation ? {confirmation:{kind:confirmation.kind,at:confirmation.at,...(reference ? {reference} : {})}} : {})};
}

export function companyKey(name) {
  return typeof name==='string' ? name.normalize('NFKC').trim().toLowerCase()
    .replace(/[\p{P}\s]+/gu,' ').trim().replace(/ (?:inc|incorporated|ltd|limited|corp|corporation|llc)$/,'') : '';
}
// Count openings conservatively, even if the employer has not shown a receipt.
export function guard(records,settings={},now=new Date(),company='') {
  const cap = /^[1-9]$|^[1-4]\d$|^50$/.test(String(settings.dailyCap)) ? Number(settings.dailyCap) : 5;
  const today = localDateKey(now);
  const paused = settings.pauseInterviews!==false && records.some(item=>item.status==='Interview scheduled');
  const companyCap=/^([1-9]|10)$/.test(String(settings.companyCap)) ? Number(settings.companyCap) : 2;
  const counted=records.filter(item=>item.date===today || (item.pack?.at && localDateKey(new Date(item.pack.at))===today));
  const used=counted.length, perCompany=new Map();
  for (const row of counted) {
    const key=companyKey(row.company);
    if (key) perCompany.set(key,(perCompany.get(key)??0)+1);
  }
  return {used,cap,perCompany,companyCap,reason:paused ? 'Interview scheduled. Update its status in Tracker or change the interview pause preference.' :
    used>=cap ? 'Daily limit reached. Review existing applications in Tracker and return tomorrow.' :
    (perCompany.get(companyKey(company))??0)>=companyCap ? 'Company limit reached for today. Choose another employer or return tomorrow.' : ''};
}
