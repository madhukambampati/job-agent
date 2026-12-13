import { detectSkills, hasTerm, termIndex } from './jobs.mjs';

const adjacentSkills = new Map([
  ['JavaScript', ['TypeScript']], ['TypeScript', ['JavaScript']], ['React', ['Vue', 'Angular']],
  ['AWS', ['Azure', 'Google Cloud']], ['Azure', ['AWS', 'Google Cloud']],
  ['Playwright', ['Selenium', 'Cypress']], ['Selenium', ['Playwright', 'Cypress']],
  ['SQL', ['PostgreSQL', 'MySQL', 'SQLite']], ['Power BI', ['Tableau']], ['Tableau', ['Power BI']],
]);

export function scoreResume(resume, posting, title = '') {
  const required = new Set();
  const preferred = new Set();
  const qualifications = new Set();
  let optional = false;
  for (const line of posting.split(/\n+/)) {
    if (/^\s*(?:preferred|nice to have|bonus|desirable)/i.test(line)) optional = true;
    if (/^\s*(?:required|minimum|must have)/i.test(line)) optional = false;
    if (/\b(?:degree|certification|licen[cs]e|\d+\+?\s+years?)\b/i.test(line)) qualifications.add(line.trim().slice(0, 320));
    for (const skill of detectSkills(line)) (optional ? preferred : required).add(skill);
  }
  const skills = [...required, ...[...preferred].filter(skill => !required.has(skill))];
  const positiveLines = evidenceLines(resume);
  const breakdown = skills.map(skill => {
    const evidence = positiveLines.find(line => hasTerm(line, skill));
    const related = evidence ? [] : (adjacentSkills.get(skill) ?? []).filter(term => positiveLines.some(line => hasTerm(line, term)));
    return { skill, required: required.has(skill), evidence: evidence ? evidenceQuote(evidence,skill) : undefined, related, weight: required.has(skill) ? 3 : 1 };
  });
  const denominator = breakdown.reduce((sum, item) => sum + item.weight, 0);
  const earned = breakdown.reduce((sum, item) => sum + (item.evidence ? item.weight : 0), 0);
  const titleEvidence = title.trim().length > 3 ? positiveLines.find(line => hasTerm(line, title.trim()))?.slice(0, 280) : undefined;
  return { score: denominator ? Math.round(100 * earned / denominator) : null, breakdown, qualifications: [...qualifications].slice(0, 20), titleEvidence };
}

export const uncertain = /\b(?:no|not|never|without|lack(?:ing)?|unable to|without experience|zero experience|unfamiliar|(?<!machine |deep |reinforcement )learning|training only|interested in|aspiring|hoping to|plan(?:ning)? to|seeking|can['’]t|haven['’]t|don['’]t|didn['’]t|would like to)\b|@|:\/\//i;
const evidenceLines = resume => resume.split(/\n+/).filter(line => !uncertain.test(line));

// Keep enough surrounding text to check why a term matched, even in a
// single long paragraph. Return the original text with truncation marked.
export function evidenceQuote(text, term) {
  const index = termIndex(text,term);
  if (index < 0) return '';
  const start = Math.max(0, index - 95);
  const end = Math.min(text.length, index + term.length + 145);
  return (start > 0 ? '…' : '') + text.slice(start,end).trim() + (end < text.length ? '…' : '');
}
// A summary index has distinct skill terms but no preference weights.
// Scan a resume once for the entire result set.
export function indexMatcher(resume) {
  const demonstrated = new Set(detectSkills(evidenceLines(resume).join('\n')));
  return skills => {
    const terms = [...new Set(skills)];
    return terms.length ? Math.round(100 * terms.filter(term => demonstrated.has(term)).length / terms.length) : null;
  };
}
