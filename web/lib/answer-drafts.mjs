import {resumeLines} from './answer-hints.mjs';
import {scoreResume,skillClaims} from './scoring.mjs';
import {doneBefore,doneNow,isLead} from './resume-tailoring.mjs';

// Drafts for questions employers often ask, written only from resume lines.
// No motivation, yes or no, count of years or personal declaration is drafted.
const solved = /\b(?:traced|debug\w*|diagnos\w*|resolved|fixed|root cause|investigat\w*|reduced|eliminated|troubleshoot\w*|troubleshot|defects?)\b/i;
const led = /\b(?:mentor\w*|coach\w*|led|acted as team lead|trained)\b/i;
const clearly = /\b(?:traced|root cause|diagnos\w*|resolved|fixed|eliminated)\b/i;
const alsoNow = /^(?:debug|diagnose|trace|troubleshoot|lead|mentor|coach|track|investigate|automate)\s+/i;
const done = line => doneBefore.test(line) || doneNow.test(line) || alsoNow.test(line);

// "Built a check; tested it" becomes "I built a check; I tested it."
export function firstPerson(line) {
  const parts = line.replace(/[.\s]+$/,'').split(/;\s+/);
  if (!done(parts[0])) return '';
  return parts.map((part,at) => {
    if (at && !done(part)) return part;
    return /^I\b/.test(part) ? part : 'I ' + part[0].toLowerCase() + part.slice(1);
  }).join('; ') + '.';
}

const same = (a,b) => a.replace(/\W+/g,'').toLowerCase().includes(b.replace(/\W+/g,'').toLowerCase().slice(0,60));

/**
 * Up to five questions with an answer and the resume text behind it. Returns
 * fewer when the resume does not support more.
 * @param {{resume:string,title?:string,description?:string}} input
 */
export function draftAnswers({resume,title = '',description = ''}) {
  const source = resume.split(/\r\n?|\n/), lines = resumeLines(resume), work = lines.filter(firstPerson), used = new Set(), rows = [];
  const claims = new Map(work.map(line => [line,new Set(skillClaims(line).map(hit => hit.skill))]));
  const wanted = description.trim() ? scoreResume(resume,description,title).breakdown.filter(row => row.evidence && row.kind === 'skill').sort((a,b) => b.weight-a.weight).map(row => row.matchedChoice ?? row.skill) : [];
  const line = text => 1 + source.findIndex(raw => raw.trim().length > 20 && (same(text,raw) || same(raw,text)));
  const add = (question,picked) => {
    if (!picked.length || rows.length >= 5 || rows.some(row => row.question === question)) return;
    picked.forEach(text => used.add(text));
    rows.push({question,answer:picked.map(firstPerson).join(' '),sources:picked.map(text => ({line:line(text),text}))});
  };
  const score = text => wanted.filter(skill => claims.get(text).has(skill)).length;
  const free = list => list.filter(text => !used.has(text));
  // Keep the clearest problem for its own question.
  const problem = work.find(text => clearly.test(text)) ?? work.find(text => solved.test(text));
  if (problem) used.add(problem);
  const best = free(work).sort((a,b) => score(b)-score(a));
  add('What experience do you have that is relevant to this role?',(wanted.length ? best.filter(score) : best).slice(0,2));
  let asked = 0;
  for (const skill of wanted) {
    if (asked === 2) break;
    const picked = free(work).filter(text => claims.get(text).has(skill)).slice(0,2);
    if (!picked.length) continue;
    add('Tell us about your experience with ' + skill + '.',picked); asked++;
  }
  add('Describe a problem you found and how you handled it.',problem ? [problem] : []);
  add('Tell us about a time you led or supported others.',free(work.filter(text => led.test(text) || isLead(text))).slice(0,1));
  return rows;
}
