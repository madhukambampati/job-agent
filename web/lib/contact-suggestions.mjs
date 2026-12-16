// Resume contact details are suggestions for review. Never infer a name from
// an email/handle, split a name, add a country code or infer a URL from a
// username. Accept only visible profile addresses, never hidden link targets.
import { countries } from './jobs.mjs';
/** @type {[string,RegExp][]} */
const labels = [
  ['name', /^(?:full )?name$/i],
  ['email', /^e-?mail(?: address)?$/i],
  ['tel', /^(?:tel(?:ephone)?|phone|mobile(?: phone)?|cell(?: phone)?)(?: number)?$/i],
  ['city', /^(?:current )?(?:city|location)$/i],
  ['linkedin', /^linkedin(?: profile)?(?: url| link)?$/i],
  ['github', /^github(?: profile)?(?: url| link)?$/i],
];
const contactHeading = /^(?:(?:my |personal )?contact(?: information| details| info)?|personal details):?$/i;
const section = /^(?:(?:career|professional|executive|personal|work|technical|core|key|relevant|selected|employment|industry) )?(?:summary|profile|objective|about me|experience|employment|history|skills|competencies|achievements|projects|education|qualifications|certifications?|work history|languages|awards|volunteering|interests|publications)\b/i;
const thirdParty = /\b(?:references?|referees?|recruiter|hiring manager|supervisor|previous employer|emergency contact|manager contact|employer contact|next of kin)\b/i;
const unsafe = /[\p{Cf}\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff]|[<>{}]|\b(?:ignore|instructions?|password|passcode|passport|bank account|social (?:insurance|security)|credit card|national id|date of birth)\b/iu;
const nonName = /\b(?:name|first|last|resume|résumé|curriculum|vitae|contact|phone|email|address|profile|professional|summary|objective|career|applicant|candidate|company|corporation|inc|ltd|llc|limited|agency|team|remote|canada|ontario|toronto|software|engineer(?:ing)?|developer|analyst|architect|designer|consultant|technician|manager|specialist|administrator|director|scientist|researcher|accountant|nurse|sales|coordinator|representative|assistant|technology|business|service|support|security|cybersecurity|network|systems?|cloud|devops|automation|test(?:ing|er)?|quality|assurance|qa|sdet|data|senior|junior|lead|staff|principal|certified|skills|experience|portfolio|linkedin|github|please|send|call|write|use|hire|apply|here|your|unknown)\b/i;
const githubPage = /^(?:about|account|apps|collections|contact|dashboard|enterprise|events|explore|features|issues|join|login|logout|marketplace|new|notifications|organizations|orgs|pricing|pulls|search|sessions?|settings|signup|sponsors|topics|trending)$/i;

function person(value, labeled) {
  if (value.length < 2 || value.length > 80 || nonName.test(value)) return false;
  const parts = value.split(/ +/);
  if (parts.length > 6 || (!labeled && parts.length < 2)) return false;
  return parts.every((word,i) => {
    if (i && i < parts.length-1 && /^(?:al|da|de|del|der|di|dos|la|van|von)$/.test(word)) return true;
    if (!labeled && !/^[\p{Lu}\p{Lt}]/u.test(word)) return false;
    return /^(?:\p{L}\.|[\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*)$/u.test(word);
  });
}

function email(value) {
  const [local,domain,...extra] = value.split('@');
  return !!domain && !extra.length && !local.includes('..') && !local.endsWith('.') &&
    /^[a-z0-9][a-z0-9._%+-]{0,63}$/i.test(local) && /^[a-z]{2,63}$/i.test(domain.split('.').at(-1)) &&
    domain.includes('.') && domain.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function telephone(value, labeled) {
  if (value.length > 32 || !/^\+?[\d(][\d ().-]*\d$/.test(value) || /[.-]{2}|(?:19|20)\d\d[-.]\d\d[-.]\d\d/.test(value)) return false;
  const digits = value.replace(/\D/g,'');
  if (digits.length > 15 || /^(\d)\1+$/.test(digits) || /^\+0/.test(value)) return false;
  if (/[()]/.test(value) && !/^[^()]*\(\d{1,5}\)[^()]*$/.test(value)) return false;
  // Leave bare account-like numbers and 9-digit identifiers alone. A
  // leading + supplies international context, even with no separators.
  if (value.startsWith('+')) return digits.length >= 8;
  return digits.length >= 10 && digits.length <= 12 && (labeled || /^(?:1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]\d{4}$/.test(value));
}

// A place in a contact header must carry an explicit city/location label
// or a recognized geographic suffix. Never infer a country or use an area
// code, street address, workplace or relocation preference as the city.
const countryNames = new Set([...countries].filter(([key])=>key!=='worldwide' && key!=='other')
  .map(([,name])=>name.toLowerCase()).concat(['usa','us','uk','uae']));
const canadaRegion = /^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Qu[eé]bec|Saskatchewan|Yukon)$/i;
const stateCode = /^(?:AL|AK|AZ|AR|CA|CO|CT|DC|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
function cityValue(raw, labeled) {
  const parts = raw.split(',').map(s=>s.trim());
  if (parts.length===1) {
    const suffix = raw.match(/^(.+) ([A-Z]{2})$/);
    if (suffix && (canadaRegion.test(suffix[2]) || stateCode.test(suffix[2]))) parts.splice(0,1,suffix[1].trim(),suffix[2]);
    else if (!labeled) return '';
  }
  const [city,region,country] = parts;
  if (parts.length>3 || parts.some(part=>!part)) return '';
  if (country && !countryNames.has(country.toLowerCase())) return '';
  if (region && !canadaRegion.test(region) && !stateCode.test(region) && (country || !countryNames.has(region.toLowerCase()))) return '';
  if (!/^[\p{L}][\p{L}\p{M} .’'-]{1,69}$/u.test(city) || city.split(/ +/).length>6 ||
      (nonName.test(city) && !/^Toronto$/i.test(city)) ||
      /\b(?:hybrid|based|relocate|relocation|open to|preferred|available|street|avenue|road|work|office|hiring|recruiter|client|visa|citizen|resident)\b/i.test(city) ||
      countryNames.has(city.toLowerCase()) || canadaRegion.test(city)) return '';
  return city;
}

function valid(key, value, labeled) {
  if (!value || value.length > 240) return false;
  if (key === 'name') return person(value,labeled);
  if (key === 'email') return email(value);
  if (key === 'tel') return telephone(value,labeled);
  if (key === 'city') return true; // Already checked by cityValue.
  if (key === 'linkedin') return /^https:\/\/(?:(?:www|[a-z]{2})\.)?linkedin\.com\/in\/[a-z0-9][a-z0-9_-]*\/?$/i.test(value);
  if (key === 'github') {
    const user = value.match(/^https:\/\/(?:www\.)?github\.com\/([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/?$/i)?.[1];
    return !!user && !user.includes('--') && !githubPage.test(user);
  }
  return false;
}

function field(value, header, first) {
  const explicit = value.match(/^([a-z -]{2,28})\s*:\s*(.*)$/i) ??
    value.match(/^(linkedin|github) +(?:- +)?((?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:linkedin|github)\.com\/.*)$/i);
  const key = labels.find(([,pattern])=>pattern.test(explicit?.[1].trim() ?? ''))?.[0];
  if (key==='city') return {key,value:cityValue(explicit[2],true),labeled:true};
  if (key==='linkedin' || key==='github' || (!key && header)) {
    const url = key ? explicit[2] : value;
    const domain = url.match(/^(https?:\/\/)?(?:[a-z]{2,3}\.)?(linkedin|github)\.com\b/i);
    if (domain) return {key:key ?? domain[2].toLowerCase(),value:domain[1] ? url : 'https://'+url,
      labeled:!!key, bare:!domain[1] && !key};
  }
  if (key) return {key,value:explicit[2],labeled:true};
  // Outside the header, require a contact heading and exact field labels.
  if (!header) return;
  if (value.includes('@')) return {key:'email',value};
  if (telephone(value,false)) return {key:'tel',value};
  const city = cityValue(value,false);
  if (city) return {key:'city',value:city};
  if (first && person(value,false)) return {key:'name',value};
}

// PDF extraction can put neighboring columns on one line. Only separate a
// run when every part is itself a contact field, never a sentence fragment.
function fields(value, header, first) {
  const parts = value.split(/(?<=[^\s:]) +(?=(?:https?:\/\/|(?:[a-z]{2,3}\.)?(?:linkedin|github)\.com\/|\+\d|[a-z0-9._%+-]+@|(?:e-?mail|tel|phone|mobile|city|location|linkedin|github)\s*:))|(?<=[a-z]) +(?=\(?\d{3}[) .-])/i)
    .flatMap(part=>{
      // Some PDF text layers place a city immediately after the phone/email.
      const pair = header && part.match(/^(.+\d|\S+@\S+) +(\p{L}[^,]*,.+)$/u);
      return pair && cityValue(pair[2],false) ? pair.slice(1) : [part];
    });
  if (parts.length > 1) {
    const parsed = parts.map((part,i)=>field(part,header,first && i===0));
    if (parsed.every(item=>item && valid(item.key,item.value,item.labeled))) return parsed;
  }
  const single = field(value,header,first);
  return single ? [single] : [];
}

/**
 * Return unambiguous fields from the top contact block only. A scheme-less
 * profile link includes its literal domain and path, normalized to HTTPS.
 * @param {string} text
 * @returns {Partial<Record<'name'|'email'|'tel'|'city'|'linkedin'|'github',string>>}
 */
export function contactSuggestions(text) {
  if (typeof text !== 'string' || text.length > 100_000) return {};
  const found = new Map();
  const bare = new Set();
  let header = true, remaining = 9, first = true, named = false;
  function candidate(key, value, labeled) {
    if (!valid(key,value,labeled) || (found.has(key) && found.get(key)!==value)) found.set(key,null);
    else found.set(key,value);
  }
  for (const raw of text.split(/\r\n?|\n/,2001)) {
    const line = raw.trim();
    if (!line || /^(\[Page 1\]|résumé|resume|curriculum vitae)$/i.test(line)) continue;
    if (thirdParty.test(line)) break;
    if (contactHeading.test(line)) { remaining = 7; continue; }
    if (section.test(line) || !remaining || line.length > 600) { header = false; remaining = 0; continue; }
    remaining--;
    if (unsafe.test(raw)) return {};
    const parts = line.split(/[|•·●▪;\t]| +[–—/] +|,\s+(?=(?:e-?mail|tel|phone|mobile|city|location|linkedin|github)\s*:)/i);
    for (const part of parts) {
      const value = part.trim().replace(/^(?:📍|🔗|☎|📞|✉|📧)\uFE0F?\s*/u,'');
      if (!value) continue;
      for (const item of fields(value,header,first)) {
        candidate(item.key,item.value,item.labeled);
        if (item.bare) bare.add(item.key);
        if (item.key==='name' && item.labeled) named = true;
      }
      first = false;
    }
  }
  const result = Object.fromEntries([...found].filter(([,value])=>value));
  if (!result.email && !result.tel && !result.name) {
    delete result.city;
    for (const key of bare) delete result[key];
  }
  if (!named && !Object.keys(result).some(key=>key!=='name')) delete result.name;
  return result;
}
