import { makeLetter } from './application-letter.mjs';
import { hasTerm } from './jobs.mjs';
import { skillClaims } from './scoring.mjs';
import { plainLabel, tailorResume } from './resume-tailoring.mjs';
import { renderApplicationDocx } from './document-layout.mjs';

function checkText(text, kind) {
  const limit = kind === 'letter' ? 12_000 : 100_000;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter your ' + kind + ' first.');
  if (text.length > limit || text.split(/\r\n?|\n/).length > 2_000) {
    throw new Error('Your ' + kind + ' must fit within ' + limit + ' characters and 2,000 lines.');
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFFFE\uFFFF\p{Cs}]/u.test(text)) {
    throw new Error('Remove unsupported control characters from your ' + kind + '.');
  }
}

/**
 * @param {{resume:string,description?:string,title?:string,company?:string,name?:string,tone?:string,length?:string,reportFor?:'letter'|'resume'}} input
 * @param {number[]} [selection] Two validated indexes from the optional on-device ranker.
 */
export function prepareApplication({ resume, description = '', title = '', company = '', name = '', tone, length, reportFor }, selection) {
  checkText(resume, 'resume');
  if (typeof description !== 'string' || description.length > 100_000) {
    throw new Error('Use a job description of up to 100,000 characters.');
  }
  const source = resume.split(/\r\n?|\n/);
  /** @type {string[]} */
  const changes = [];
  /** @type {{change:string,line:number,evidence:string,term?:string}[]} */
  const changeEvidence = [];
  // Keep line numbers in the exact original, before reflow, section insertion
  // and sorting. Repeated sentences and wrapped lines have distinct origins.
  function record(change, links) {
    const seen = new Set();
    for (const {refs,term} of links) {
      for (const line of refs) {
        const original = source[line-1];
        // PDF list glyphs can occupy an entire input line. Link to the text
        // it accompanies so the first visible quote is meaningful.
        if (refs.length>1 && /^[\s•●▪◦‣\uf0b7]+$/u.test(original)) continue;
        const relevant = term && (hasTerm(original,term) || skillClaims(original.replace(/^\s*[•●▪◦‣]\s*/u,'')).some(hit=>hit.skill===term));
        const key = line + '/' + (relevant ? term : '');
        if (seen.has(key)) continue;
        seen.add(key);
        changeEvidence.push({change,line,evidence:source[line-1],...(relevant && {term})});
      }
    }
    if (seen.size && !changes.includes(change)) changes.push(change);
  }
  const position = plainLabel(title), employer = plainLabel(company);
  const result = tailorResume(source, description, position, employer, reportFor==='letter' ? ()=>{} : record, selection);
  const { resumeText, matchedSkills, unverifiedSkills, signer } = result;
  const signature = plainLabel(name) || signer;
  const { letterText, focus, proofs, profile } = makeLetter(position, employer, signature, result, description,tone,length);
  if (reportFor!=='resume') {
    if (focus.length) record('Matched the letter to the posting using terms in your resume.',focus);
    if (profile) record('Introduced your experience in the letter.',[profile]);
    if (proofs.length) record('Used ' + proofs.length + ' work ' + (proofs.length === 1 ? 'example' : 'examples') + ' in the cover letter.',proofs);
    if (signature && !plainLabel(name)) record('Signed the letter with the name in your resume header.',[result.header]);
  }
  return { resumeText, letterText, matchedSkills, unverifiedSkills, changes, changeEvidence, candidates:result.candidates };
}

export async function exportApplicationDocx(text, kind = 'resume', template = 'classic') {
  if (kind !== 'resume' && kind !== 'letter') throw new Error('Unknown document format.');
  checkText(text, kind);
  return renderApplicationDocx(text, kind, template);
}
