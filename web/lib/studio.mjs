import {prepareApplication, letterDate} from './application.mjs';
import {validateResumeText} from './document-input.mjs';
import {detectSkills} from './jobs.mjs';
import {plainLabel} from './resume-tailoring.mjs';
import {positiveClauses,reviewMatch} from './scoring.mjs';

export function studioDraft({resume,title,company,description,name,tone,length},letters) {
  const original=validateResumeText(resume);
  if (letters && (!title.trim() || !company.trim() || !description.trim())) {
    throw new Error('Enter a job title, company and description for your letter.');
  }
  for (const [label,value] of [['job title',title],['company',company],['name',name]]) {
    if (value.trim() && !plainLabel(value)) throw new Error('Enter a short '+label+' without instructions or contact details.');
  }
  const draft=prepareApplication({resume:original,title,company,description,name,tone,length,reportFor:letters?'letter':'resume',...(letters && {letterDate:letterDate()})});
  if (!letters && !description.trim()) {
    // Formatting alone must not rewrite or reorder the applicant's source.
    draft.resumeText=original;
    draft.changes=[];
    draft.changeEvidence=[];
  }
  const report=description.trim() ? reviewMatch(original,description,title) : null;
  return {original,draft,report,title,company,description,name};
}

// Check applicant edits against affirmative source clauses. Exclude the template's
// own wording, for example a role or company containing a technical term.
function signals(text) {
  const claims=positiveClauses(text).join('\n');
  const numbers=claims.match(/\b\d+(?:[,.]\d+)*(?:[+%]|\s+(?:years?|months?)\b)?/gi) ?? [];
  const credentials=claims.match(/\b(?:certified|certification|licensed|bachelor(?:['’]s)?|master['’]s|MBA|Ph\.?D\.?|PMP|ISTQB)\b/gi) ?? [];
  return [...detectSkills(claims),...numbers,...credentials];
}

export function reviewClaims(original,generated,edited) {
  if (generated===edited) return [];
  const known=new Set([...signals(original),...signals(generated)].map(term=>term.toLowerCase()));
  return [...new Set(signals(edited).filter(term=>!known.has(term.toLowerCase())))].slice(0,20);
}

export function studioFilename(name,title,letters,format) {
  if (!['pdf','docx'].includes(format)) throw new Error('Choose PDF or DOCX.');
  const stem=(plainLabel(name) || plainLabel(title)).normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'-');
  const part=Array.from(stem).slice(0,52).join('').replace(/^-|-$/g,'');
  return (part ? part+'-' : '')+(letters?'Cover-Letter':'Resume')+'.'+format;
}
