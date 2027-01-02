import {answerHint,evidenceLines} from './answer-hints.mjs';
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

/**
 * Up to five questions with an answer and the resume text behind it. Returns
 * fewer when the resume does not support more.
 * @param {{resume:string,title?:string,description?:string,employment?:string}} input
 */
export function draftAnswers({resume,title = '',description = '',employment = ''}) {
  const source=evidenceLines(resume), profile=evidenceLines(employment);
  const work=[...new Set([...source.keys(),...profile.keys()])].filter(firstPerson), used=new Set(), rows=[];
  const claims = new Map(work.map(line => [line,new Set(skillClaims(line).map(hit => hit.skill))]));
  const wanted = description.trim() ? scoreResume([resume,employment].join('\n'),description,title).breakdown.filter(row => row.evidence && row.kind === 'skill').sort((a,b) => b.weight-a.weight).map(row => row.matchedChoice ?? row.skill) : [];
  const add = (question,picked) => {
    if (!picked.length || rows.length >= 5 || rows.some(row => row.question === question)) return;
    picked.forEach(text => used.add(text));
    rows.push({question,answer:picked.map(firstPerson).join(' '),sources:picked.map(text => ({
      line:source.get(text) ?? profile.get(text), text, origin:source.has(text)?'Resume':'Profile employment'
    }))});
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

// An employer question can select an example. Its wording is never a source
// of facts. Decline closed questions, compound declarations and unsupported
// skills instead of inventing an answer or quoting an unrelated tool list.
export function draftForQuestion(question,resume,employment='') {
  if(typeof question!=='string' || !question.trim() || question.length>1000) return null;
  const ask=question.normalize('NFKC').trim();
  if(!/^(?:describe|explain|give (?:us )?an example|tell (?:us|me) about|what (?:is|was|experience|tools)|how (?:have|did|do) you)\b/i.test(ask) ||
     /[\p{Cc}\p{Cf}]|\?.+|\b(?:why|years?|months?|how long|how many|pay|salary|rate|notice|compensation|permit|sponsor\w*|legal\w*|personal|visa|authori[sz]\w*|willing|polic(?:y|ies)|agree\w*|attest\w*|certif\w*|declar\w*|status|references?|birth|address|nationality|identity|employed by|employees?|employers?|eligib\w*|identify|relationship|relatives?|responsible for hiring)\b/iu.test(ask)) return null;
  const source=evidenceLines(resume),profile=evidenceLines(employment);
  const work=[...new Set([...source.keys(),...profile.keys()])].filter(text=>firstPerson(text) && !/[?]$/.test(text));
  const hint=answerHint(ask,work.join('\n'));
  if(!hint?.draft || hint.counted || hint.missing.length) return null;
  const picked=hint.draft.split('\n');
  if(!picked.every(text=>work.includes(text))) return null;
  return {question:ask,answer:picked.map(firstPerson).join(' '),sources:picked.map(text=>({
    line:source.get(text) ?? profile.get(text),text,origin:source.has(text)?'Resume':'Profile employment'
  }))};
}
