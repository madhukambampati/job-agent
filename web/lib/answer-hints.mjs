import {skillMentions} from './jobs.mjs';
import {attributedElsewhere,skillClaims,uncertain} from './scoring.mjs';
import {reusable} from './one-tap.mjs';

// Reminders from the applicant's own resume beside an employer's question.
// Every line is quoted from the resume. Nothing here answers for the applicant:
// no yes or no, no count of years, no motivation and no personal declaration.
const personal = /\b(?:clearance|citizens?|citizenship|consent|acknowledge|export|relocat\w*|commut\w*|visa|authori[sz]\w*|secondary employment|conflict|disabilit\w*|gender|veteran|race|ethnic\w*|accommodations?|referred|privacy)\b/i;
const frameworks = /\b(?:playwright|selenium|cypress|appium|rest assured|cucumber|testng|junit|jest|robot framework|katalon|tosca|webdriverio|puppeteer|karate|pytest)\b/i;
const topics = [
  [/\b(?:automation|testing|test) (?:frameworks?|tools?|tooling)\b|\bquality tooling\b/i,frameworks],
  [/\b(?:AI|LLMs?|copilot|generative)\b/i,/\b(?:AI|LLMs?|copilot|chatgpt|claude|cursor|agentic|generative)\b/i],
  [/\b(?:mentor\w*|coach\w*|managed|led|lead)\b.*\b(?:team|engineers?|testers?|people|others?|QA)\b/i,/\b(?:mentor\w*|coach\w*|team lead|led|leadership)\b/i],
  [/\bmigrations?\b/i,/\bmigrat\w*\b/i],
  [/\b(?:UAT|user acceptance|system integration testing|SIT)\b/i,/\b(?:UAT|user acceptance|system integration testing|SIT)\b/i],
];
const bullet = /^\s*(?:[-–—*•●▪◦‣·➢►\uf0b7\uf0a7]\s*)/u;
const contact = /@|https?:|www\.|linkedin|github\.com|\d{3}[-. ]\d{3,4}/i;
const isList = line => (line.match(/[,;]/g)?.length ?? 0) + 1 >= line.split(/\s+/).length / 3;

// Join a line that a PDF broke in the middle of a sentence.
export function evidenceLines(text) {
  const rows = [];
  for (const [at,raw] of (text ?? '').split(/\r\n?|\n/).entries()) {
    const line = raw.trim();
    if (rows.at(-1)?.text && !bullet.test(line) && /^\p{Ll}/u.test(line)) rows.at(-1).text += ' '+line;
    else rows.push({line:at+1,text:line});
  }
  const evidence=new Map();
  let excluded=false;
  for (const {line,text} of rows) {
    const clean=text.replace(bullet,'').trim();
    if(/^(?:work experience|professional experience|experience|employment(?: history)?|skills|projects|education|professional summary):?$/i.test(clean)) excluded=false;
    if(/^(?:(?:team|other|their|future|learning|career|personal|project|my|our) )*(?:goals?|objectives?|requirements?|plans?|training(?: only)?|achievements of others|team achievements|wish list|to learn|skills to learn|responsibilities|hypothetical examples?|no experience|teammates?):?$/i.test(clean)) excluded=true;
    // Never detach a qualifier or a different owner from an action. Only
    // known section labels can be removed from an individual bullet.
    if(excluded || uncertain.test(clean) || (/^[^:\n]{1,80}:/.test(clean) &&
        !/^(?:test tools|tools|frameworks|technical skills|skills|mentoring|leadership|root cause analysis|migration|automation|test automation|testing|qa|api testing|api automation|data validation|quality assurance|projects?|experience):\s+/i.test(clean))) continue;
    if (text.includes(' | ') || attributedElsewhere.test(text)) continue;
    const body=text.replace(bullet,'').replace(/^[\p{L}\d &/,+-]{2,48}:\s+/u,'').replace(/\s+/g,' ').trim();
    for (const part of body.split(/(?<=[a-z\d)][.!?])\s+(?=\p{Lu})/u)) {
      if (part.length < 25 || part.length > 600 || contact.test(part) || uncertain.test(part) ||
          attributedElsewhere.test(part) || personal.test(part) ||
          /\b(?:salary|compensation|work permit|right to work|sponsorship|non[- ]?compete|criminal history|citizenship|bilingual|relatives?|driver['’]?s licen[cs]e)\b/i.test(part)) continue;
      if (!evidence.has(part)) evidence.set(part,line);
    }
  }
  return evidence;
}

export function resumeLines(text) {
  return [...evidenceLines(text).keys()];
}

export function answerHint(question, resume) {
  const ask = typeof question === 'string' ? question.slice(0,1000) : '';
  if (!ask || !resume || personal.test(ask) || !reusable({question:ask.replace(/\bprogramming languages?\b/gi,'programming'),answer:'x'})) return null;
  const lines = resumeLines(resume);
  if (/^why should we (?:hire|choose|pick) you\b/i.test(ask.trim())) {
    const summary = lines.find(line => /\b\d{1,2}\+? years\b/i.test(line) && !isList(line));
    return summary ? {lines:[summary],missing:[],draft:summary} : null;
  }
  const skills = [...new Set(skillMentions(ask).map(hit => hit.skill))];
  const patterns = topics.filter(([when]) => when.test(ask)).map(([,find]) => find);
  // A testing tool named in the question must be named in the resume too.
  const named = [...new Set([...ask.matchAll(new RegExp(frameworks,'gi'))].map(hit => hit[0]))].filter(tool => !skillMentions(tool).length);
  if (!skills.length && !patterns.length && !named.length) return null;
  // A question about tools is best answered by the resume's own tool list.
  const found = new Set(), tools = /\btools?\b/i.test(ask) && !/\bquality tooling\b/i.test(ask);
  const ranked = lines.map((line,at) => {
    const claims = new Set(skillClaims(line).map(hit => hit.skill)), hits = [...skills.filter(skill => claims.has(skill)),
      ...named.filter(tool => new RegExp('\\b'+tool+'\\b','i').test(line))];
    hits.forEach(item => found.add(item));
    return {line,at,list:isList(line),score:hits.length + patterns.filter(find => find.test(line)).length};
  }).filter(row => row.score).sort((a,b) => (a.list-b.list)*(tools ? -1 : 1) || b.score-a.score || a.at-b.at);
  const picked = ranked.slice(0,3).map(row => row.line), missing = [...skills,...named].filter(item => !found.has(item));
  if (!picked.length && !missing.length) return null;
  // A resume line cannot prove a number of years with one tool.
  const counted = /\b(?:how many|how long|years?)\b/i.test(ask);
  const story = ranked.filter(row => tools || !row.list).slice(0,2).map(row => row.line);
  return {lines:picked,missing,counted,...(!counted && story.length && {draft:story.join('\n')})};
}
