import { detectSkills, hasTerm, skillMentions, termIndex } from './jobs.mjs';

const adjacentSkills = new Map([
  ['JavaScript', ['TypeScript']], ['TypeScript', ['JavaScript']], ['React', ['Vue', 'Angular']],
  ['AWS', ['Azure', 'Google Cloud']], ['Azure', ['AWS', 'Google Cloud']],
  ['Playwright', ['Selenium', 'Cypress']], ['Selenium', ['Playwright', 'Cypress']],
  ['SQL', ['PostgreSQL', 'MySQL', 'SQLite']], ['Power BI', ['Tableau']], ['Tableau', ['Power BI']],
]);

export const uncertain = /\b(?:no|not|never|without|lack(?:ing)?|unable to|zero experience|unfamiliar|(?<!machine |deep |reinforcement )learning|training only|interested in|aspiring|hoping to|plan(?:ning)? to|seeking|can['’]t|haven['’]t|don['’]t|didn['’]t|would like to|in progress|studying|pursuing|expected|pending|expired|preparing for|working toward(?:s)?|not yet|want to|aim to|intend to|would love to|wish to|willing to learn)\b|@|:\/\//i;
const evidenceLines = resume => resume.split(/[\r\n;]+|(?<=[.!?])\s+/).map(line=>line.trim()).filter(line => line && !uncertain.test(line));

function quote(text, start, end) {
  const from = Math.max(0, start - 95);
  const to = Math.min(text.length, Math.min(end,start+110) + 145);
  return (from > 0 ? '…' : '') + text.slice(from,to).trim() + (to < text.length ? '…' : '');
}

export function evidenceQuote(text, term) {
  const index = termIndex(text,term);
  return index < 0 ? '' : quote(text,index,index+term.length);
}

const optional = /\b(?:preferred|nice[- ]to[- ]have|desirable|bonus|optional|ideally|is a plus|an asset|would be a plus|good to have|not (?:strictly )?required)\b/i;
const mandatory = /\b(?:required|mandatory|must|essential|minimum|at least|need to have|non[- ]negotiable)\b/i;
const headings = [
  ['preferred', /^(?:nice[- ]to[- ]haves?|preferred(?: skills| qualifications| experience)?|bonus(?: points)?|optional|good to have|desirable(?: skills)?)$/i],
  ['required', /^(?:must[- ]haves?|required|minimum|essential|mandatory|(?:(?:key|basic|minimum|required|essential|technical|mandatory|job) )?(?:qualifications|skills|requirements|experience)|what you(?: will|['’]ll)? (?:bring|need)|to be successful in this role you will|what we(?: are|['’]re) looking for)$/i],
  ['ignore', /^(?:about (?:us|the company)|(?:overview of |our )?benefits|perks|what we offer|how to apply|equal opportunity|compensation(?: and benefits)?)$/i],
  ['general', /^(?:about (?:you|the role)|responsibilities|job description|the role|what you(?: will|['’]ll) (?:be doing|do)|role overview|key responsibilities|duties|your role|success outcomes|what success looks like|next steps)$/i],
];

function* criteriaLines(posting) {
  let section = 'general';
  for (let line of posting.split(/[\r\n;•]+|(?<=[.!?])\s+/)) {
    line = line.replace(/^\s*[-*–—]\s*/,'').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    const heading = (colon < 0 ? line : line.slice(0,colon)).trim();
    const found = headings.find(([,pattern]) => pattern.test(heading));
    if (found) {
      section = found[0];
      if (colon < 0) continue;
      line = line.slice(colon+1).trim();
    }
    if (!line || section === 'ignore') continue;
    // Isolate changes of priority in prose without breaking lists of alternatives.
    for (const part of line.split(/,\s+(?=(?:preferred|optional|required|mandatory|must[- ]have|nice[- ]to[- ]have)\b)|(?<=\brequired|\bpreferred|\boptional|\bmandatory),\s+/i)) {
      if (/^(?:no|without)\b.*\brequired\b/i.test(part)) continue;
      const primary = part.replace(/\([^)]{0,200}\)/g,'');
      const explicit = mandatory.test(primary);
      const preferred = optional.test(primary) || /\((?:preferred|optional|bonus|nice to have)\)/i.test(part)
        || (!explicit && section === 'preferred');
      const strict = !preferred && (explicit || section === 'required');
      const manual = strict && (explicit || part.length < 80 || /\b(?:have|knowledge of|experience|fluency|proficien(?:t|cy))\b/i.test(part));
      yield {line:part, preferred, strict, manual};
    }
  }
}

// Recognize credentials as specific claims, never promote Foundation to
// Advanced, and keep a named specialization separate from a generic badge.
const certificates = [
  ['ISTQB Advanced', /\b(?:ISTQB(?: certified tester)?[- ,]*(?:advanced|ctal)|advanced(?: level)? ISTQB|CTAL)\b/i],
  ['ISTQB Foundation', /\b(?:ISTQB(?: certified tester)?[- ,]*(?:foundation|ctfl)|CTFL)\b/i],
  ['ISTQB Expert', /\bISTQB(?: certified tester)?[- ,]*expert\b/i],
  ['ISTQB', /\bISTQB\b/i],
  ['AWS Certified Solutions Architect', /\bAWS (?:certified solutions architect|solutions architect certifi(?:ed|cation))\b/i],
  ['AWS Certified Developer', /\bAWS certified developer\b/i],
  ['AWS certification', /\bAWS (?:certification|certified|certificate)\b/i],
  ['Azure certification', /\b(?:microsoft )?azure (?:certification|certified|certificate)\b/i],
  ['Professional Scrum Master', /\b(?:professional scrum master|psm [i1])\b/i],
];
const badges = new Set(['ISTQB','CCNA','CCNP','CISSP','CISA','Security+','CKA','CKAD','PMP','ITIL','CPA','CFA']);
const degree = /\b(?:bachelor(?:['’]?s)?|master(?:['’]?s)?|ph\.?d|doctorate|b\.?sc|m\.?sc|mba|degree|diploma)\b/gi;
const majors = /\b(?:computer science|software engineering|electrical engineering|information technology|mathematics|engineering|business administration|accounting|finance|nursing|statistics|economics|physics)\b/gi;

function credentials(line) {
  const result = [];
  for (const [skill,pattern] of certificates) {
    const hit = pattern.exec(line);
    if (!hit || result.some(item=>hit.index >= item.start && hit.index < item.end)) continue;
    result.push({skill, kind:'certification',start:hit.index,end:hit.index+hit[0].length});
  }
  const named = result.slice();
  for (const hit of skillMentions(line)) {
    if (named.some(item=>hit.start >= item.start && hit.start < item.end)) continue;
    result.push({...hit,kind:badges.has(hit.skill) ? 'certification' : 'skill'});
  }
  return result;
}

function education(line) {
  const names = new Set();
  let first, end;
  for (const hit of line.matchAll(degree)) {
    if (/^degree$/i.test(hit[0]) && /^\s+of\b/i.test(line.slice(hit.index+hit[0].length))) continue;
    first ??= hit.index;
    end = hit.index+hit[0].length;
    const name = hit[0].toLowerCase().replaceAll('.','');
    if (name === 'degree') continue;
    names.add(/^(?:bachelor|bsc)/.test(name) ? 'Bachelor’s' : /^(?:master|msc)/.test(name) ? 'Master’s' :
      /^(?:phd|doctorate)/.test(name) ? 'Doctorate' : name === 'mba' ? 'MBA' : 'Diploma');
  }
  if (first === undefined) return null;
  const tail = line.slice(end,end+110).split(/\b(?:and|with|required|plus)\b/i)[0];
  const fields = /^ (?:in|of)\b/i.test(tail) ? tail.match(majors) ?? [] : [];
  const skill = ([...names].join(' or ') || 'Degree') + (fields.length ? ' in ' + fields.join(' or ') : '');
  return {skill, kind:'education', names, fields, start:first, end};
}

function educationMatches(target, claim) {
  return (!target.names.size ? !claim.names.has('Diploma') : [...target.names].some(name=>claim.names.has(name)))
    && (!target.fields.length || target.fields.some(field=>claim.fields.some(value=>value.toLowerCase()===field.toLowerCase())));
}

const numbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const years = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)(?:\s*(?:[-–—]|to)\s*\d{1,2})?\s*(?:\+|or more)?[- ]*(?:years?|yrs?)\b/gi;
const domains = [
  ['QA', /\b(?:qa|quality assurance|quality engineering|software testing|sdet|engineer in test)\b/i],
  ['Software development', /\b(?:software (?:development|engineering|developer|engineer)|programming)\b/i],
  ['DevOps', /\bdevops\b/i], ['Banking', /\bbanking\b/i], ['Finance', /\bfinanc(?:e|ial services)\b/i],
  ['Healthcare', /\bhealthcare\b/i], ['Management', /\b(?:management|managing teams?)\b/i],
];

// Never sum separate tenures. A claim must tie enough years to the same
// technology or domain. Numeric ranges count from their lower bound.
function durations(line) {
  const result = [];
  const hits = [...line.matchAll(years)];
  for (const [i,hit] of hits.entries()) {
    const count = Number(hit[1]) || numbers.indexOf(hit[1].toLowerCase());
    const end = hit.index+hit[0].length;
    const before = line.slice(Math.max(0,hit.index-45),hit.index);
    const tail = line.slice(end,Math.min(hits[i+1]?.index ?? Infinity,end+140));
    if (count <= 0 || /(?:less than|under|up to|almost|nearly|fewer than|last|past|next|<|\d\.)\s*$/i.test(before)
      || /^\s*(?:old|ago|of age|of service|in business|anniversary|of operation|of growth|at the company|of company)\b/i.test(tail)
      || /\b(?:our company|our team|my team|the company|we have|founded|established)\b/i.test(before)) continue;
    const focus = /^\s*(?:of (?:relevant |professional )?experience\s*)?[,/]/i.test(tail) ? '' :
      tail.split(/(?:\s+and\s+(?:a |an )?(?:(?:bachelor|master|certif|degree)|\d)|\b(?:plus|as well as|required|preferred)\b|[.;])/i)[0];
    const terms = [...new Set([...skillMentions(focus).map(m=>m.skill), ...domains.filter(([,pattern])=>pattern.test(focus)).map(([name])=>name)])];
    // Include "Python: 5 years" without borrowing a technology from an
    // earlier, unrelated claim in the same sentence.
    if (!terms.length && /(?:\bwith|:)\s*$/i.test(before)) {
      const role = before.split(',').at(-1);
      terms.push(...skillMentions(role).map(m=>m.skill), ...domains.filter(([,pattern])=>pattern.test(role)).map(([name])=>name));
    }
    const alternatives = /\bor\b|\//i.test(focus.replace(/(?:CI\/CD|TCP\/IP)/gi,''));
    const skill = count+'+ years' + (terms.length ? ' in '+terms.join(alternatives ? ' or ' : ' and ') : '');
    result.push({skill, kind:'experience', count, terms, alternatives, start:hit.index, end});
  }
  return result;
}

function durationMatches(target, claim) {
  const overlaps = term => claim.terms.includes(term);
  return claim.count >= target.count && (!target.terms.length || (target.alternatives
    ? target.terms.some(overlaps) : target.terms.every(overlaps)));
}

function resumeEvidence(resume) {
  const terms = new Map();
  const claims = [];
  const degrees = [];
  const lines = evidenceLines(resume);
  for (const line of lines) {
    for (const {skill,start,end,kind} of credentials(line)) {
      if (kind === 'certification' && /\b(?:exam|course|training|workshop|preparation|candidate|aspirant|prep|scheduled)\b/i.test(line)) continue;
      if (!terms.has(skill)) terms.set(skill,quote(line,start,end));
    }
    const school = education(line);
    if (school) degrees.push({...school, line});
    for (const claim of durations(line)) claims.push({...claim,line});
  }
  function find(item) {
    if (item.kind === 'requirement') return undefined;
    if (item.kind === 'education' || item.kind === 'experience') {
      const found = item.kind === 'education' ? degrees.find(claim=>educationMatches(item,claim))
        : claims.find(claim=>durationMatches(item,claim));
      if (found) return quote(found.line,found.start,found.end);
      return undefined;
    }
    if (item.skill === 'ISTQB') {
      for (const [name,evidence] of terms) if (name.startsWith('ISTQB')) return evidence;
    }
    return terms.get(item.skill);
  }
  return {find, terms, lines};
}

// Keep adjacent alternatives as a single criterion, including Oxford-comma
// lists. Bare commas without an "or" continue to mean distinct skills.
function alternatives(line, items) {
  const groups = [];
  let commaCount = 0;
  for (let i=0; i<items.length; i++) {
    const item = items[i];
    const separator = i ? line.slice(items[i-1].end,item.start).trim() : '';
    if (i && /^(?:,?\s*(?:or|\/)|and\/or)$/i.test(separator)) {
      if (separator !== '/' && commaCount) {
        const extra = groups.splice(-commaCount).flat();
        groups.at(-1).push(...extra);
      }
      groups.at(-1).push(item);
    } else {
      groups.push([item]);
    }
    commaCount = separator === ',' && items[i-1].kind===item.kind ? commaCount + 1 : 0;
  }
  if (groups.length > 1 && /\b(?:one of|any of|such as|e\.g\.)[:\s]*$/i.test(line.slice(0,items[0].start))) {
    return [groups.flat()];
  }
  if (commaCount && /^\s*,?\s*or (?:similar|equivalent|comparable)\b/i.test(line.slice(items.at(-1).end))) {
    groups.push(groups.splice(-1-commaCount).flat());
  }
  return groups;
}

export function scoreResume(resume, posting, title = '') {
  const proof = resumeEvidence(resume);
  const qualifications = new Set();
  const criteria = new Map();
  for (const { line, preferred, strict, manual } of criteriaLines(posting)) {
    const terms = credentials(line);
    const school = education(line);
    if (school) terms.push(school);
    terms.push(...durations(line));
    const credential = /\b(?:certification|licen[cs]e|certificate)\b/i.test(line);
    if ((credential && !terms.some(t=>t.kind==='certification')) || (!terms.length && manual && /\p{L}{2}/u.test(line))) {
      const label = line.replace(/^(?:(?:required|must[- ]have|mandatory|essential)[: ]+|(?:you )?must (?:have |be )?)/i,'').trim();
      if (label.length > 2 && !/^(?:preferred|required|requirements?|education|experience|qualifications?)[.:]?$/i.test(label)) terms.push({skill:label.slice(0,120),kind:'requirement',start:0,end:line.length});
    }
    if (terms.some(t=>t.kind!=='skill') && qualifications.size<20) qualifications.add(line.slice(0,320));
    for (const choices of alternatives(line,terms.sort((a,b)=>a.start-b.start))) {
      const options = [...new Map(choices.map(term=>[term.skill,term])).values()];
      const must = strict || (!preferred && options.some(term=>term.kind!=='skill'));
      const weight = preferred ? 1 : must ? 4 : 3;
      const key = options.map(term=>term.skill).sort().join('|').toLowerCase();
      if ((criteria.get(key)?.weight ?? 0) >= weight) continue;
      if (criteria.size >= 200) break;
      const evidence = options.map(proof.find).find(Boolean);
      const related = evidence ? [] : [...new Set(options.flatMap(term=>adjacentSkills.get(term.skill) ?? []).filter(name=>proof.terms.has(name)))];
      criteria.set(key, {
        skill:options.map(term=>term.skill).join(' or '), kind:options[0].kind, required:!preferred, mandatory:must,
        source:quote(line,options[0].start,options.at(-1).end), evidence, related, weight,
      });
    }
  }

  const breakdown = [...criteria.values()];
  const total = breakdown.reduce((sum,item)=>sum+item.weight,0);
  const earned = breakdown.reduce((sum,item)=>sum+(item.evidence ? item.weight : 0),0);
  const missing = breakdown.filter(item=>item.mandatory && !item.evidence).length;
  const reasons = [];
  let cap = null;
  if (total && !missing && breakdown.length < 5) {
    cap = 79;
    reasons.push('Fewer than five distinct criteria were detected. The estimate is limited to 79%.');
  }
  if (missing) {
    cap = missing === 1 ? 69 : 59;
    reasons.push(missing + (missing===1 ? ' must-have is' : ' must-haves are') + ' unverified. The estimate is limited to '+cap+'%.');
  }
  const score = total ? Math.min(cap ?? 100,Math.round(100*earned/total)) : null;
  const titleEvidence = title.trim().length > 3 ? proof.lines.find(line=>hasTerm(line,title.trim()))?.slice(0,280) : undefined;
  return { score, breakdown, qualifications:[...qualifications], titleEvidence, cap, reasons };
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
