import { canonicalSkill, detectSkills, hasTerm, skillMentions, termIndex } from './jobs.mjs';

const adjacentSkills = new Map([
  ['JavaScript', ['TypeScript']], ['TypeScript', ['JavaScript']], ['React', ['Vue', 'Angular']],
  ['AWS', ['Azure', 'Google Cloud']], ['Azure', ['AWS', 'Google Cloud']],
  ['Playwright', ['Selenium', 'Cypress']], ['Selenium', ['Playwright', 'Cypress']],
  ['SQL', ['PostgreSQL', 'MySQL', 'SQLite']], ['Power BI', ['Tableau']], ['Tableau', ['Power BI']],
]);

export const uncertain = /\b(?:no|none|not|never|without|lack(?:s|ing)?|unable to|zero experience|unfamiliar|cannot|(?<!machine |deep |reinforcement )learning|training only|interested in|aspiring|hoping to|plan(?:ning)? to|seeking|(?:can|haven|hasn|don|doesn|didn|isn|wasn|won)['’]t|would like to|in progress|studying|pursuing|expected|pending|expired|preparing for|working toward(?:s)?|not yet|want to|aim to|intend to|would love to|wish to|willing to learn)\b|@|:\/\//i;

// Remove only the contact token, preserving the neighboring claim. Never
// accept a keyword from an address, profile handle or a URL as evidence.
const contacts = /(?:\b(?:[a-z]+:\/\/|www\.)[^\s|<>]+|(?<![\p{L}\d._%+-])(?:mailto:)?[\p{L}\d._%+-]*@[\p{L}\d._-]+|\b(?:github|linkedin)\.com\/[^\s|<>]+)/giu;
const boundary = /[;\r\n|•]+|(?<=[.!?])\s+|\b(?:but|however|whereas)\b\s*|(?:,|\band\b)\s+(?=(?:I |currently )?(?:have|use|used|worked|built|developed|managed|implemented|learning|studying|pursuing|seeking|lack|never|not|no|without|unfamiliar|interested in|experienced in|proficient in|do not|don['’]t)\b)/i;
function resumeClauses(resume) {
  const parts = resume.replace(contacts,'…').split(boundary).map(line=>line.trim()).filter(Boolean);
  // A qualifier in "SQL, Python (learning), Java" belongs to Python. In
  // "no experience with SQL, Python, Java" it applies to the entire list.
  return parts.flatMap(line=>line.includes(',') && line.includes('(') && !uncertain.test(line.replace(/\([^()]{1,100}\)/g,''))
    ? line.split(/,\s*(?=[^()]{0,90}\([^()]{1,80}\))|(?<=\)),\s*/) : [line]);
}
function ambiguous(line) {
  return uncertain.test(line.replace(/\b(?:not only|(?:without|no|zero) (?:any )?(?:downtime|incidents|regressions|outages|disruption|defects))\b/gi,''));
}
export const positiveClauses = resume => resumeClauses(resume).filter(line=>!ambiguous(line));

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
  for (let line of posting.split(/[\r\n;•]+|(?<=[.!?])(?<!\be\.g\.)\s+/i)) {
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

function durationTerms(text) {
  return [...new Set([...skillMentions(text).map(m=>m.skill), ...domains.filter(([,pattern])=>pattern.test(text)).map(([name])=>name)])];
}

// Keep examples of tools or job titles outside a stated tenure. The posting
// still contributes those skills separately. If the lead-in contains no
// domain, retain the tools themselves ("4 years with Python or Java").
function tenureScope(text) {
  for (const marker of text.matchAll(/,\s*as (?:an? )?|\b(?:such as|for example|including|using|with|e\.g\.)\s+|\s*\(/gi)) {
    const lead = text.slice(0,marker.index);
    if (durationTerms(lead).length) return lead;
  }
  return text;
}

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
      tenureScope(tail.split(/(?:[, ]+(?:and\s+)?(?:a |an )?(?:(?:bachelor|master|certif|degree|ISTQB|CTFL|CTAL|PMP)|\d)|\b(?:plus|as well as|required|preferred)\b|[.;])/i)[0]);
    const terms = durationTerms(focus);
    // Include "Python: 5 years" without borrowing a technology from an
    // earlier, unrelated claim in the same sentence.
    if (!terms.length && /(?:\bwith|:)\s*$/i.test(before)) {
      const role = before.split(',').at(-1);
      terms.push(...durationTerms(role));
    }
    const alternatives = /\bor\b|\//i.test(focus.replace(/(?:CI\/CD|TCP\/IP)/gi,''));
    const skill = count+'+ years' + (terms.length ? ' in '+terms.join(alternatives ? ' or ' : ' and ') : '');
    result.push({skill, kind:'experience', count, terms, alternatives, start:hit.index, end, scopeEnd:end+focus.length});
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
  const mentions = new Map();
  const claims = [];
  const degrees = [];
  const lines = [];
  for (const line of resumeClauses(resume)) {
    const uncertainLine = ambiguous(line);
    if (!uncertainLine) lines.push(line);
    for (const {skill,start,end,kind} of credentials(line)) {
      const unconfirmed = kind === 'certification' && /\b(?:exam|course|training|workshop|preparation|candidate|aspirant|prep|scheduled)\b/i.test(line);
      const context = uncertainLine || unconfirmed ? mentions : terms;
      if (!context.has(skill)) context.set(skill,quote(line,start,end));
    }
    const school = education(line);
    if (school) degrees.push({...school, line, uncertainLine});
    for (const claim of durations(line)) claims.push({...claim,line,uncertainLine});
  }
  function find(item) {
    if (item.kind === 'requirement') return undefined;
    if (item.kind === 'education' || item.kind === 'experience') {
      const found = item.kind === 'education' ? degrees.find(claim=>!claim.uncertainLine && educationMatches(item,claim))
        : claims.find(claim=>!claim.uncertainLine && durationMatches(item,claim));
      if (found) return quote(found.line,found.start,found.end);
      return undefined;
    }
    if (item.skill === 'ISTQB' || item.skill === 'AWS certification') {
      const family = item.skill==='ISTQB' ? 'ISTQB' : 'AWS Certified ';
      for (const [name,evidence] of terms) if (name.startsWith(family)) return evidence;
    }
    return terms.get(item.skill);
  }
  // Show weaker evidence without crediting it, including a lower duration
  // for the same skill or a credential at a different level.
  function mention(item) {
    if (mentions.has(item.skill)) return mentions.get(item.skill);
    if (item.kind==='requirement') {
      const phrase = item.skill.replace(/(?:\s+(?:is\s+)?required)?[. ]*$/i,'').trim();
      const match = phrase.length>=5 && lines.find(line=>line.toLowerCase().includes(phrase.toLowerCase()));
      if (match) return evidenceQuote(match,phrase) || undefined;
    }
    if (item.kind==='experience' || item.kind==='education') {
      const related = item.kind==='experience' ? claims.find(claim=>!item.terms.length || item.terms.some(term=>claim.terms.includes(term)))
        : degrees.find(claim=>!item.names.size || [...item.names].some(name=>claim.names.has(name)));
      if (related) return quote(related.line,related.start,related.end);
    }
    if (item.kind==='certification' && /^(?:ISTQB|AWS )/.test(item.skill)) {
      const family = item.skill.startsWith('ISTQB') ? 'ISTQB' : 'AWS ';
      for (const source of [mentions,terms]) {
        for (const [name,text] of source) if (name.startsWith(family)) return text;
      }
    }
    return undefined;
  }
  return {find, mention, terms, lines};
}

// Keep adjacent alternatives as a single criterion, including Oxford-comma
// lists. Bare commas without an "or" continue to mean distinct skills.
function alternatives(line, items) {
  const groups = [];
  let commaCount = 0;
  let exampleList = false;
  for (let i=0; i<items.length; i++) {
    const item = items[i];
    const separator = i ? line.slice(items[i-1].end,item.start).trim() : '';
    if (i && exampleList && item.kind==='skill' && /^(?:,|,?\s*(?:and|or|\/))$/i.test(separator)) {
      groups.at(-1).push(item);
      commaCount = 0;
      continue;
    }
    if (i && /^(?:,?\s*(?:or|\/)|and\/or)$/i.test(separator)) {
      if (separator !== '/' && commaCount) {
        const extra = groups.splice(-commaCount).flat();
        groups.at(-1).push(...extra);
      }
      groups.at(-1).push(item);
    } else {
      groups.push([item]);
      exampleList = item.kind==='skill' && /\b(?:one of|any of|such as|for example|e\.g\.|(?:tools?|frameworks?|libraries|languages) like)[:,\s]*$/i.test(i ? separator : line.slice(0,item.start));
    }
    commaCount = separator === ',' && items[i-1].kind===item.kind ? commaCount + 1 : 0;
  }
  if (commaCount && /^\s*,?\s*or (?:similar|equivalent|comparable)\b/i.test(line.slice(items.at(-1).end))) {
    groups.push(groups.splice(-1-commaCount).flat());
  }
  return groups;
}

// The original criteria and quotes stay intact for scoring, learning links
// and the detailed evidence view. Never present every option as a match.
export function criterionLabel(row) {
  if (row.kind==='requirement' || row.kind==='education') return row.matchedChoice ?? row.skill;
  const skill = typeof row === 'string' ? row : row.matchedChoice ?? row.skill;
  if (!skill.includes(' or ')) return skill;
  const duration = /^\d+\+ years in /.exec(skill)?.[0] ?? '';
  const choices = skill.slice(duration.length).split(' or ');
  const short = choices.length > 3 ? choices.slice(0,2).join(', ') + ' (+' + (choices.length-2) + ' more)' : choices.join(', ');
  return (duration ? duration+'one of ' : 'One of ') + short;
}

export function scoreResume(resume, posting, title = '') {
  const proof = resumeEvidence(resume);
  const qualifications = new Set();
  const criteria = new Map();
  for (const { line, preferred, strict, manual } of criteriaLines(posting)) {
    const tenures = durations(line);
    // "4 years in test automation, QA or software development" offers
    // multiple career paths. QA is a domain, not a skill chip. Do not turn
    // the sole recognized skill in this list into a second, mandatory gate.
    const paths = tenures.filter(t=>t.alternatives && t.terms.length>1 && t.terms.some(term=>domains.some(([name])=>term===name)));
    const terms = credentials(line).filter(t=>t.kind!=='skill' || !paths.some(path=>
      t.start>=path.end && t.end<=path.scopeEnd && path.terms.includes(t.skill)));
    const school = education(line);
    if (school) terms.push(school);
    terms.push(...tenures);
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
      const quotes = options.map(proof.find);
      const matched = quotes.findIndex(Boolean);
      const evidence = quotes[matched];
      const mention = evidence ? undefined : options.map(proof.mention).find(Boolean);
      const related = evidence ? [] : [...new Set(options.flatMap(term=>adjacentSkills.get(term.skill) ?? []).filter(name=>proof.terms.has(name)))];
      criteria.set(key, {
        skill:options.map(term=>term.skill).join(' or '), kind:options[0].kind, required:!preferred, mandatory:must,
        matchedChoice:options.length>1 && evidence ? options[matched].skill : undefined,
        source:quote(line,options[0].start,options.at(-1).end), evidence, mention, related, weight,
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
  const demonstrated = new Set(detectSkills(positiveClauses(resume).join('\n')));
  return skills => {
    const terms = [...new Set(skills.map(canonicalSkill))];
    return terms.length ? Math.round(100 * terms.filter(term => demonstrated.has(term)).length / terms.length) : null;
  };
}
