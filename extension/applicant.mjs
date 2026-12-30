import { manualQuestion, questionKey } from './validation.mjs';

// Offered only after a permitted, job-bound scan. A question is untrusted
// text. An unknown field, consent, declaration or ambiguous option stays
// on the employer page. Never infer a response from the resume.
const contact = new Set(['givenName','familyName','name','email','tel','city','country','notice']);
const availability = /^(?:availability|(?:preferred |earliest )?start date|when (?:can|could) you start(?: work)?|when are you available to start(?: work)?|(?:what is your )?notice period(?: in (?:days|weeks|months))?|(?:what is your )?preferred (?:office|shift|work location)|(?:what is your )?(?:current )?time zone|(?:what is your )?current (?:company|employer|job title)|how did you hear about (?:us|this (?:job|position|role)))$/;
const experience = /^(?:(?:how many )?years of (?:[\p{L}\d.+#/-]+ ){0,5}experience(?: do you have)?(?: (?:in|with|using) [\p{L}\d.+#/-]+(?: [\p{L}\d.+#/-]+){0,4})?|how many years have you (?:worked (?:in|with)|used) [\p{L}\d.+#/-]+(?: [\p{L}\d.+#/-]+){0,4})$/u;
export function promptType({key,kind,label,required}) {
  if (!['text','textarea'].includes(kind) || typeof label!=='string' || label.length>160 ||
      /[\p{C}]/u.test(label) || manualQuestion.test(label.normalize('NFKC'))) return '';
  if (kind==='text' && required && contact.has(key)) return ['email','tel'].includes(key) ? key : 'text';
  if (key!=='answer') return '';
  const wording = questionKey(label).replace(/[?:]$/,'').trim();
  if (availability.test(wording)) return 'text';
  return experience.test(wording) ? 'years' : '';
}

// The outcome is local to this review. A successful fill, an applicant
// report or a click on Submit cannot become an observed employer receipt.
export function outcomeLabel(record) {
  if (record.status==='confirmed') return record.confirmation?.kind==='observed' ? 'Sent' : 'Confirmed by you';
  if (record.status==='unverified') return 'Submission unverified';
  if (record.progress?.status==='failed') return 'Fill interrupted';
  if (record.progress?.reason==='manual') return 'Needs input';
  return 'Awaiting your review';
}
