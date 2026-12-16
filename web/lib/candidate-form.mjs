import {manualQuestion, questionKey} from '../../extension/validation.mjs';

// These are local review suggestions only. The employer controls its own
// form and may ask further questions after sign-in.
const contact = new Map([
  ['first_name',['givenName',/^first name$/i,'input_text']],
  ['last_name',['familyName',/^last name$/i,'input_text']],
  ['email',['email',/^e-?mail(?: address)?$/i,'input_email']],
  ['phone',['tel',/^phone(?: number)?$/i,'input_tel']],
]);
const extra = [
  ['linkedin',/^linkedin(?: profile)?(?: url| link)?$/i],
  ['github',/^github(?: profile)?(?: url| link)?$/i],
  ['portfolio',/^portfolio(?: website)?(?: url| link)?$/i],
  ['city',/^(?:current )?city$/i],
  ['country',/^(?:current )?country$/i],
  ['notice',/^(?:notice period|what is your notice period\?)$/i],
  ['salary',/^(?:expected salary|salary expectations?)$/i],
];
const privatePrompt = /\b(?:otp|verification|identifier|identification|identity|pin|account|code|authentication|login|captcha|background check|criminal|clearance|signature|terms|permission|eligibility|eligible|pronouns?|citizenship|orientation|sex|demographic|marital|racial|ethnicity|health|medical|accommodation|insurance|tax|history of compensation|salary history)\b/i;
const safe = text => typeof text==='string' && !!text.trim() && text.length<=240 &&
  !/[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(text) && !manualQuestion.test(text) && !privatePrompt.test(text);

function mapping({label,field,type}, answers) {
  if (!safe(label)) return {};
  const known=contact.get(field);
  if (known && known[1].test(label) && (type==='input_text' || type===known[2])) return {key:known[0]};
  if ((type==='input_file' && field==='resume' || type==='textarea' && field==='resume_text') &&
      /^(?:resume|résumé)(?:\s*\/\s*cv)?$/i.test(label)) return {document:'resume'};
  if ((type==='input_file' && field==='cover_letter' || type==='textarea' && field==='cover_letter_text') &&
      /^cover letter$/i.test(label)) return {document:'letter'};
  if (!/^question_[1-9]\d{0,19}$/.test(field) || !['input_text','textarea'].includes(type)) return {};
  const matches=answers.map((item,index)=>({item,index})).filter(({item})=>
    safe(item.question) && questionKey(item.question)===questionKey(label));
  const common=extra.find(([,pattern])=>pattern.test(label));
  // Ambiguous matches (including a bank answer competing with a profile
  // field) require the applicant to choose what to enter on the portal.
  if (common && !matches.length) return {key:common[0]};
  if (!common && matches.length===1) return {index:matches[0].index};
  return {};
}

// Return references into the applicant's own fields. No values are copied
// into untrusted question objects and no employer field can create a new key.
export function candidatePrompts(questions,answers) {
  const rows=questions.map(q=>({label:q.label,required:q.required,field:q.field,...mapping(q,answers)}));
  return rows.map(row=>{
    const duplicate=rows.some(other=>other!==row && (
      row.field===other.field || questionKey(row.label)===questionKey(other.label) ||
      row.key && row.key===other.key || row.document && row.document===other.document));
    return duplicate ? {label:row.label,required:row.required} : row;
  });
}
