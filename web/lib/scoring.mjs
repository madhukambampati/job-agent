import { detectSkills, hasTerm } from './jobs.mjs';

export function scoreResume(resume, posting) {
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
  const positiveLines = resume.split(/\n+/).filter(line => !/\b(?:no experience|unfamiliar|lack experience|learning|interested in)\b/i.test(line));
  const breakdown = skills.map(skill => {
    const evidence = positiveLines.find(line => hasTerm(line, skill));
    return { skill, required: required.has(skill), evidence: evidence?.slice(0, 280), weight: required.has(skill) ? 3 : 1 };
  });
  const denominator = breakdown.reduce((sum, item) => sum + item.weight, 0);
  const earned = breakdown.reduce((sum, item) => sum + (item.evidence ? item.weight : 0), 0);
  return { score: denominator ? Math.round(100 * earned / denominator) : null, breakdown, qualifications: [...qualifications].slice(0, 20) };
}
