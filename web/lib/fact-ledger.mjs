import {detectSkills} from './jobs.mjs';
import {documentLayout,textLinks} from './document-layout.mjs';
import {positiveClauses,skillClaims} from './scoring.mjs';

// What a resume states, line by line, and a check that a generated document
// states nothing else. Both read the resume text each time, so they can never
// disagree with the saved version.
const span = /(?:\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+|\b\d{1,2}[/.])?\b(?:19|20)\d{2}\b(?:\s*(?:[-–—]|to)\s*(?:(?:[a-z]{3,9}\.?\s+|\d{1,2}[/.])?(?:19|20)\d{2}|present|current|now|ongoing))?/i;
const numbers = /(?<![\p{L}\d])[$€£]?\d+(?:[.,]\d+)*(?:\s?%|[kKmM]\b|\+)?/gu;
const credentials = /\b(?:bachelor|master|doctorate|diploma|degree|MBA|Ph\.?D|PMP|ISTQB|CISSP|CSM|CPA|certified|certification|licensed)\b/gi;
const titled = /\b(?:sdet|qa|engineer|developer|architect|scientist|manager|designer|analyst|nurse|consultant|specialist|technician|accountant|tester|coordinator|director|lead|intern|associate|assistant|administrator|officer|representative|supervisor|teacher)\b/i;
const sections = [
  ['experience',/\b(?:experience|employment|work history)\b/i],['projects',/\bprojects?\b/i],['education',/\beducation\b/i],
  ['certifications',/\b(?:certifications?|licen[cs]es?)\b/i],['skills',/\b(?:skills|technologies|tech stack|toolkit|competencies|expertise)\b/i],
];
const clean = text => text.replace(/^\s*(?:[-–—*]\s+|[•●▪◦‣·➢►\uf0b7\uf0a7]\s*)/u,'').replace(/\s+/g,' ').trim();
const numeric = value => value.replace(/[\s,+]/g,'').toLowerCase();
const word = value => value.toLowerCase().replace(/['’]s$|[^\p{L}\p{N}]/gu,'');

export const factKinds = {name:'Name',contact:'Contact',employer:'Employers',title:'Job titles',dates:'Dates',education:'Education',
  certification:'Certifications',project:'Projects',skill:'Skills and tools',metric:'Numbers'};

/** @returns {{kind:string,value:string,line:number,quote:string}[]} */
export function buildLedger(resume) {
  const source = resume.split(/\r\n?|\n/), types = new Map(), facts = [], seen = new Set();
  const rows = documentLayout(resume);
  let at = 0;
  for (const row of rows) {
    while (at < source.length && source[at].trim() !== row.text.trim()) at++;
    types.set(at++,row.type);
  }
  const add = (kind,value,line) => {
    const text = clean(value).slice(0,200), key = kind + ':' + text.toLowerCase();
    if (!text || seen.has(key) || facts.length >= 600) return;
    seen.add(key); facts.push({kind,value:text,line:line+1,quote:clean(source[line]).slice(0,280)});
  };
  let section = '';
  source.forEach((raw,line) => {
    const text = clean(raw), type = types.get(line);
    if (!text) return;
    if (type === 'name') add('name',text.split(/\s*[|•]\s*/)[0],line);
    for (const link of textLinks(raw)) add('contact',link.url.replace(/^(?:mailto:|https?:\/\/(?:www\.)?)/,'').replace(/\/$/,''),line);
    if (type === 'heading') { section = sections.find(([,find]) => find.test(text))?.[0] ?? ''; return; }
    if (type === 'name' || type === 'contact') return;
    const dates = section && section !== 'skills' ? text.match(span)?.[0] : '';
    if (section === 'experience' && type === 'subheading') {
      if (dates) add('dates',dates,line);
      const parts = text.replace(dates ?? '','').split(text.includes('|') ? /\s*\|\s*/ : /\s*[•·]\s*|\s+[–—-]\s+|\s{2,}|,\s+(?=\p{Lu}[\p{L}&. ]+$)/u).map(part => part.replace(/[\s,()–—-]+$/u,'').trim()).filter(Boolean);
      const title = parts.find(part => titled.test(part));
      if (title) add('title',title,line);
      // The first part that is neither the title nor a place. Left out when unclear.
      const employer = parts.find(part => part !== title && !/,/.test(part));
      if (employer && parts.length > 1) add('employer',employer,line);
    }
    if (section === 'education') { add('education',text,line); if (dates) add('dates',dates,line); }
    if (section === 'certifications') for (const part of text.split(/\s*\|\s*/)) add('certification',part,line);
    if (section === 'projects' && raw.trim() !== text) { const label = /^([^:]{3,80}):\s/.exec(text)?.[1]; if (label) add('project',label,line); }
    for (const hit of skillClaims(text)) add('skill',hit.skill,line);
    if (['experience','projects',''].includes(section) && type !== 'subheading')
      for (const [value] of text.replace(span,' ').matchAll(numbers)) if (/[%$€£+kKmM]|\d{2,}/.test(value)) add('metric',value,line);
  });
  return facts;
}

const plan = /\bI['’]d\b|\bwould\b/i, used = /\b(?:experience|expert\w*|skill\w*|years?|used|using|worked|built|led|have|know\w*|proficien\w*)\b/i;
const commonNames = new Set(('i dear hello hiring team committee manager sincerely regards warm yours english january february march april may june july august '
  + 'september october november december monday tuesday wednesday thursday friday canada').split(' '));

/**
 * Compare a document with the resume and with text the applicant supplied,
 * such as the job title and company. Returns what neither of them states.
 * @param {{resume:string,text:string,allow?:string[]}} input
 */
export function checkClaims({resume,text,allow = []}) {
  const base = [resume,...allow].filter(Boolean).join('\n'), found = new Map();
  const known = new Set((base.match(/[\p{L}\p{N}][\p{L}\p{N}'’.+#&-]*/gu) ?? []).flatMap(item => [word(item),...item.split(/[-.]/).map(word)]));
  const amounts = new Set((base.match(numbers) ?? []).map(numeric)), skills = new Set(detectSkills(base)), awards = new Set((base.match(credentials) ?? []).map(word));
  const add = (kind,value,quote) => { const key = kind + ':' + value.toLowerCase(); if (!found.has(key)) found.set(key,{kind,value,quote:quote.slice(0,280)}); };
  const lines = text.split(/\r\n?|\n/).map(clean).filter(Boolean);
  for (const line of lines) {
    for (const [value] of line.matchAll(numbers)) if (!amounts.has(numeric(value))) add('number',value,line);
    for (const [value] of line.matchAll(credentials)) if (!awards.has(word(value))) add('credential',value,line);
    // "I'd add the missing detail to the test case" is a plan, not a past use.
    const stated = line.split(/(?<=[.!?])\s+/).filter(sentence => !plan.test(sentence) || used.test(sentence)).join(' ');
    for (const clause of positiveClauses(stated)) for (const skill of detectSkills(clause)) if (!skills.has(skill)) add('skill',skill,line);
    // A capital letter in the middle of a sentence marks a name or a product.
    for (const sentence of line.split(/(?<=[.!?:])\s+/)) for (const [index,item] of sentence.split(/\s+/).entries()) {
      const key = word(item);
      if (/^I['’]/.test(item)) continue;
      if (detectSkills(item).some(skill => skills.has(skill))) continue;
      if (index && /^[("'“]?\p{Lu}/u.test(item) && key.length > 1 && !known.has(key) && !commonNames.has(key) &&
        !item.split(/[-/]/).every(part => known.has(word(part)) || commonNames.has(word(part)) || !/^\p{Lu}/u.test(part))) add('name',item.replace(/[^\p{L}\p{N}]+$/u,''),line);
    }
  }
  return {checked:lines.length,unsupported:[...found.values()].slice(0,40)};
}
