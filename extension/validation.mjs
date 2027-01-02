import { fields, validateProfile } from './lib.mjs';

const unsafe = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff\p{Cs}]/u;
const valid = (text, max, multiline = false) => typeof text === 'string' && text.trim() && text.length <= max && !unsafe.test(text) &&
  (multiline ? text.split(/\r\n?|\n/).length <= 2000 : !/[\r\n\t]/.test(text));
export const manualQuestion = /(?:\b(?:entitled to work|permitted to work|allowed to work|non[ -]?(?:compete|competition|solicitation)|restrictive covenants?|relatives?|family members?|spouses?|bilingual|licen[cs]es?|convicted|legal|authorized|authorised|authorization|authorisation|sponsorship|sponsor|visa|lmia|permit|right to work|eligible to work|citizen|immigration|residency|conviction|age|gender|disability|religion|ethnic|race|veteran|nationality|password|passcode|passport|bank|sin|ssn|social security|credit card|consent|agree|certify|declaration|attest|date of birth)\b|autoris(?:é|ation|er)|permis de (?:travail|conduire)|parrain|citoyen|immigra|droit de travailler|légalement|résident|genre|sexe|handicap|autochtone|minorité|ethni|combattant|condamn|judiciaire|antécédents|consen|j.accepte|confidentialité|naissance|certifi|attest|accommodement|santé)/i;
export const questionKey = text => text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

export function validateApplication(data, offlineRecord = false) {
  const invalid = new Error('Use a reviewed application exported from AspirantsForYou.');
  const shape = { title: 240, company: 240, sourceUrl: 2048, resumeText: 100_000, letterText: 12_000 };
  if (![1,2].includes(data?.version) || data.kind !== 'careerkit-application') throw invalid;
  const withoutURL = offlineRecord===true && data.version===2 && data.sourceUrl==='';
  const allowed = ['kind','version',...Object.keys(shape)];
  if (data.version === 2) allowed.push('jobId','template','resumeVersion','profile','answers');
  if (Object.keys(data).some(key => !allowed.includes(key))) throw invalid;
  for (const [key, max] of Object.entries(shape)) if (!(key==='sourceUrl' && withoutURL) && !valid(data[key], max, key.endsWith('Text'))) throw invalid;
  let source;
  if (!withoutURL) {
    try { source = new URL(data.sourceUrl); } catch { throw invalid; }
    if (source.protocol !== 'https:' || source.port || source.username || source.password) throw invalid;
  }
  const base = { title: data.title, company: data.company, source: source?.origin ?? '', resumeText: data.resumeText, letterText: data.letterText };
  if (data.version === 1) return base;
  const { jobId, template, resumeVersion, profile = {}, answers = [] } = data;
  if (!valid(jobId,128) || !['classic','modern','compact'].includes(template) || !valid(resumeVersion,240) ||
      !profile || Object.getPrototypeOf(profile) !== Object.prototype ||
      Object.entries(profile).some(([key,value]) => !Object.hasOwn(fields,key) || (value !== '' && !valid(value,240))) ||
      !Array.isArray(answers) || answers.length > 25) throw invalid;
  const seen = new Set();
  for (const item of answers) {
    if (!item || Object.keys(item).length !== 2 || !valid(item.question,240) || !valid(item.value,2000,true)) throw invalid;
    const key = questionKey(item.question);
    if (seen.has(key)) throw invalid;
    seen.add(key);
  }
  return { ...base, jobId, template, resumeVersion, profile:validateProfile(profile), answers };
}
