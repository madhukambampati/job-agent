// The caller supplies the bundled partner registry. A listing, imported pack
// or website message can never supply an endpoint or a preflight grant.
import { validateApplication } from './validation.mjs';
import { portalFor } from './portals.mjs';

const registries = new WeakSet();
const resolved = new WeakSet();
const isRecord = value => value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
export const exactRecord = (value, keys) => isRecord(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value,key));
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
  value.trim() === value && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
export const validReference = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
// Echoed request identifiers and placeholder values are not proof of delivery.
export const validReceiptId = (value, identifiers=[]) => validReference(value) &&
  !/^(?:null|none|undefined|unknown|pending|invalid|n[._-]?a|[0-]+|true|false|success|ok|error|fail(?:ed|ure)?|denied|rejected|unverified|duplicate|processing|queued|sent|submitted|accepted|received|unavailable|timed?[._-]?out|rate[._-]?limited)$/i.test(value) &&
  !identifiers.some(id=>typeof id==='string' && id.toLowerCase()===value.toLowerCase());
const active = (partner, now = Date.now()) => Number.isFinite(now) && Date.parse(partner.expires) > now;

// A dedicated employer-owned HTTPS origin must be verified independently
// before inclusion. Never infer a partner from a recognized ATS hostname.
export function dedicated(origin, fixture) {
  if (typeof origin !== 'string' || !URL.canParse(origin)) return false;
  const url = new URL(origin);
  const host = url.hostname;
  if (url.origin !== origin || url.protocol !== 'https:' || url.port || host.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
      /(?:^|\.)xn--/.test(host) || portalFor(origin)) return false;
  if (/(?:^|\.)(?:workers\.dev|pages\.dev|vercel\.app|netlify\.app|github\.io|greenhouse\.com|workday\.com|workable\.com|linkedin\.com|indeed\.com|glassdoor\.com|himalayas\.app|remotefirstjobs\.com|remotive\.com|remoteok\.com|jobicy\.com|weworkremotely\.com)$/.test(host) ||
      /(?:^|\.)careerkit\./.test(host)) return false;
  if (fixture) return host.endsWith('.test');
  return !/(?:^|\.)(?:localhost|local|internal|example|invalid|test|onion|arpa|example\.(?:org|com|net))$/.test(host);
}

export function validatePartners(partners, fixture = false) {
  const error = new Error('Check the bundled employer approvals.');
  if (!Array.isArray(partners) || partners.length > 50 || typeof fixture !== 'boolean') throw error;
  const result = [];
  for (const item of partners) {
    if (!exactRecord(item,['origin','company','approval','expires']) || !dedicated(item.origin,fixture) ||
        !label(item.company) || !validReference(item.approval) || typeof item.expires !== 'string' ||
        item.expires.length !== 24 || !Number.isFinite(Date.parse(item.expires)) ||
        new Date(item.expires).toISOString() !== item.expires ||
        result.some(row => row.origin === item.origin || row.approval === item.approval)) throw error;
    result.push(Object.freeze({...item}));
  }
  registries.add(result);
  return Object.freeze(result);
}

// For displaying availability only. An exact job and company match does
// not authorize transmission of an application.
export function partnerFor(partners, sourceUrl, company, now = Date.now()) {
  if (!registries.has(partners) || typeof sourceUrl !== 'string' || sourceUrl.length > 2048 ||
      !URL.canParse(sourceUrl)) return;
  const url = new URL(sourceUrl);
  if (!/^\/jobs\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(url.pathname) ||
      sourceUrl !== url.origin + url.pathname) return;
  return partners.find(row => row.origin === url.origin && row.company === company && active(row,now));
}

export function contactProfile(profile = {}) {
  if (!isRecord(profile)) throw new Error('Check the applicant contact details.');
  const { givenName, familyName, email, tel } = profile;
  const name = profile.name || (label(givenName) && label(familyName) && givenName+' '+familyName);
  if (!label(name) || !label(email) || !/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email) ||
      (tel && (!label(tel) || !/^[+0-9(). -]{5,40}$/.test(tel) || tel.replace(/\D/g,'').length < 5)))
    throw new Error('Check the applicant name, email and optional phone number.');
  return Object.freeze({name,email,...(tel ? {tel} : {})});
}

export function isResolvedEmployer(target) {
  return resolved.has(target) && active(target.partner);
}

export function resolveEmployer(partners, packet, now = Date.now()) {
  if (!registries.has(partners) || !partners.length) throw new Error('No approved employer connection. Apply manually.');
  if (!isRecord(packet) || packet.version !== 2) throw new Error('Select a reviewed AspirantsForYou application.');
  const reviewed = validateApplication(packet);
  const partner = partnerFor(partners,packet.sourceUrl,reviewed.company,now);
  if (!partner || !label(reviewed.title))
    throw new Error('This posting has no current employer approval. Continue manually.');
  if (reviewed.answers.length) throw new Error('Review and answer screening questions on the employer site.');
  const job = packet.sourceUrl.slice(partner.origin.length+'/jobs/'.length);
  const profile = contactProfile(reviewed.profile);
  const application = Object.freeze({...reviewed,profile,answers:Object.freeze([])});
  const target = Object.freeze({partner,job,application});
  resolved.add(target);
  return target;
}
