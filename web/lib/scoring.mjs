import { canonicalSkill, hasTerm, skillMentions, termIndex } from './jobs.mjs';

const adjacentSkills = new Map([
  ['JavaScript', ['TypeScript']], ['TypeScript', ['JavaScript']], ['React', ['Vue', 'Angular']],
  ['AWS', ['Azure', 'Google Cloud']], ['Azure', ['AWS', 'Google Cloud']],
  ['Playwright', ['Selenium', 'Cypress']], ['Selenium', ['Playwright', 'Cypress']],
  ['SQL', ['PostgreSQL', 'MySQL', 'SQLite']], ['Power BI', ['Tableau']], ['Tableau', ['Power BI']],
  ['Risk management', ['Risk assessment','Risk-based testing']], ['Risk assessment', ['Risk management','Risk-based testing']],
  ['Distributed systems', ['Microservices']], ['Manual testing', ['Exploratory testing','Functional testing']],
  ['Test plans', ['Test strategy','Test design','Test cases']], ['Test cases', ['Test strategy','Test design','Test plans']],
  ['User acceptance testing', ['System testing','Functional testing']], ['Technical leadership', ['Team leadership','Mentorship']],
  ['Scrum', ['Agile','Kanban']], ['Agile', ['Scrum','Kanban']],
  ['MongoDB', ['DynamoDB','Redis','Elasticsearch']], ['Data validation', ['Data quality','Test data management']],
]);

export const uncertain = /\b(?:no|none|not|never|without|lack(?:s|ed|ing)?|unable to|zero experience|unfamiliar|cannot|(?<!machine |deep |reinforcement )learning|training only|interested in|aspiring|hoping to|plan(?:ning)? to|seeking|(?:can|haven|hasn|don|doesn|didn|isn|wasn|won)['’]t|would like to|in progress|studying|pursuing|expected|pending|expired|preparing for|working toward(?:s)?|not yet|want to|aim to|intend to|would love to|wish to|willing to learn)\b|@|:\/\//i;

// Remove only the contact token, preserving the neighboring claim. Never
// accept a keyword from an address, profile handle or a URL as evidence.
const contacts = /(?:\b(?:[a-z]+:\/\/|www\.)[^\s|<>]+|(?<![\p{L}\d._%+-])(?:mailto:)?[\p{L}\d._%+-]*@[\p{L}\d._-]+|\b(?:github|linkedin)\.com\/[^\s|<>]+)/giu;
const numbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const yearCount = '(\\d{1,2}|'+numbers.slice(1).join('|')+')';
const years = new RegExp('\\b'+yearCount+'(?:\\s*(?:[-–—]|to)\\s*\\d{1,2})?(?:\\s*(?:\\+|plus|or more))?[- \\t]*(?:years?|yrs?)\\b(?:\\.(?= (?:in|as|of|with)\\b))?','gi');
const splitCount = new RegExp('\\b'+yearCount+'((?:[ \\t]*(?:\\+|plus|or more))?)[ \\t]*\\r?\\n[ \\t]*(?=(?:\\+ *)?(?:years?|yrs?)\\b)','gi');
const splitConnector = new RegExp('\\b(with|bringing|offering|over|at least|more than|under|nearly|less than)[ \\t]*\\r?\\n[ \\t]*(?='+yearCount+'\\b)','gi');
const boundary = /[;\r\n|•]+|(?<=[.!?])(?<!\byrs?\.)\s+|\b(?:but|however|whereas)\b\s*|(?:,|\band\b)\s+(?=(?:I |currently )?(?:have|use|used|worked|built|developed|managed|implemented|learning|studying|pursuing|seeking|lack|never|not|no|without|unfamiliar|interested in|experienced in|proficient in|do not|don['’]t)\b)/i;
function resumeClauses(resume) {
  // A PDF can place a single line break inside a qualification. Join only
  // these continuations, preserving paragraph, bullet and sentence breaks.
  const text = resume.replace(contacts,'…')
    .replace(splitCount,'$1$2 ')
    .replace(splitConnector,'$1 ')
    .replace(/\b(quality|software|test|distributed|microservices?)[ \t]*\r?\n[ \t]*(?=(?:assurance|testing|automation|quality|development|engineering|microservices?|architectures?)\b)/gi,'$1 ')
    .replace(/\b((?:qa|test automation|software|quality assurance) (?:engineer|analyst|tester|lead)|sdet)[ \t]*\r?\n[ \t]*(?=with\b)/gi,'$1 ')
    .replace(/\b(led|spearheaded|managed|headed|directed|led a team of)[ \t]*\r?\n[ \t]*(?=(?:(?:an?|the|[0-9]+) )?(?:qa|engineering|test|sdet|quality|software)\b)/gi,'$1 ')
    .replace(/\b(manual|automated|manual and|automated and)[ \t]*\r?\n[ \t]*(?=(?:and )?(?:automated|manual) tests?\b)/gi,'$1 ')
    .replace(/\b(manual|automated)[ \t]*\r?\n[ \t]*(?=test cases?\b)/gi,'$1 ')
    .replace(/\b(distributed|technical|tech)[ \t]*\r?\n[ \t]*(?=systems?|architecture|applications?|services?|lead(?:er(?:ship)?)?\b)/gi,'$1 ')
    .replace(/\b((?:years?|yrs?\.?)(?: of)?(?: (?:professional|hands-on|industry|relevant|IT))?(?: experience)?)[ \t]*\r?\n[ \t]*(?=(?:of|in|as|with|experience)\b)/gi,'$1 ')
    .replace(/\b((?:years?|yrs?\.?)(?: of)?(?: (?:professional|hands-on|industry|relevant|IT))?(?: experience)? (?:in|with|as|of))[ \t]*\r?\n[ \t]*(?=[\p{L}])/giu,'$1 ');
  const parts = text.split(boundary).map(line=>line.trim()).filter(Boolean);
  // A qualifier in "SQL, Python (learning), Java" belongs to Python. In
  // "no experience with SQL, Python, Java" it applies to the entire list.
  return parts.flatMap(line=>line.includes(',') && line.includes('(') && !uncertain.test(line.replace(/\([^()]{1,100}\)/g,''))
    ? line.split(/,\s*(?=[^()]{0,90}\([^()]{1,80}\))|(?<=\)),\s*/) : [line]);
}
// "Automated tests" can be the subject of a sentence, not a claim that
// the applicant built them. Never turn a report on an existing suite into
// a first-person achievement. An explicit "I automated" remains an action.
export function describesExistingTests(line) {
  const start = /^\s*(?:[-–—*•●▪◦‣·➢►\uf0b7\uf0a7]\s*)?(?:(?:manual|automated) (?:and |& ))?(?:manual|automated) tests?\b/iu.exec(line);
  if (!start) return false;
  const clause = line.slice(start[0].length).split(/\b(?:and|then)\s+(?=reduced|saved|improved|cut|increased|eliminated|detected|found)/i,1)[0];
  return /\b(?:is|are|was|were|have|has|had|failed|passed|caught|detected|found|revealed|exposed|existed|ran|(?<!to |that |which )run|took|covered|required|remain(?:ed)?|written by|owned by|maintained by|created by|developed by|designed by)\b/i.test(clause);
}
// A topic label may name another person's work or a future requirement.
// Check it before stripping bullet labels or converting examples to "I ...".
export const attributedElsewhere = /^(?:[\s•*▪–—-]*)(?:(?:my|our|the|a) )?(?:teams?|groups?|managers?|supervisors?|colleagues?|others?|responsibilities|goals?|objectives?|requirements?|training|targets?|plans?|planned|proposed|future|learning|to[ -]?do)\s*:/i;
function ambiguous(line) {
  return attributedElsewhere.test(line) || describesExistingTests(line) || uncertain.test(line.replace(/\b(?:not only|(?:without|no|zero) (?:any )?(?:downtime|incidents|regressions|outages|disruption|defects))\b/gi,''));
}
export const positiveClauses = resume => resumeClauses(resume).filter(line=>!ambiguous(line));

function quote(text, start, end) {
  const from = Math.max(0, start - 95);
  const to = Math.min(text.length, Math.min(end,start+110) + 145);
  return (from > 0 ? '…' : '') + text.slice(from,to).trim() + (to < text.length ? '…' : '');
}

export function evidenceQuote(text, term) {
  const index = termIndex(text,term);
  if (index >= 0) return quote(text,index,index+term.length);
  const claim = skillClaims(text).find(hit=>hit.skill===term);
  return claim ? quote(text,claim.start,claim.end) : '';
}

// Context matters for role names. Reporting to a tech lead, a distributed
// team or the use of microservices alone cannot prove these skills.
const leader = /^(?:[-–—*]\s*)?(?:(?:I )?(?:(?:(?:served|worked|acted|serving|acting) )?as|(?:was )?promoted to) (?:an? |the )?)?(?:senior )?(?:(?:tech(?:nical)?|QA(?: automation| test)?|SDET|engineering|quality assurance|quality engineering|test(?: automation)?) (?:team )?lead(?:er)?|lead (?:SDET|(?:QA(?: automation)?|test(?: automation)?|quality assurance|quality) (?:engineer|developer|analyst)))\b(?!\s*(?::|(?:is|was|has|had|will|must|should|required|wanted|assigned|instructed|asked|gave|taught|mentored|coached|provided|reviewed|approved|guided|at my company)\b))/gi;
// Require both a leadership action and a technical object. Mentoring by
// itself, work on a team or leading nontechnical staff is not equivalent.
const leadTeam = /(?:^(?:[-–—*]\s*)?|\b(?:and |I ))(?:led|managed|headed|directed|leading|oversaw)(?: (?:and|&) (?:mentored|coached|managed))? (?:an? |the )?(?:(?:cross[- ]functional|distributed|global|remote|offshore|onshore|agile) )?(?:team of )?(?:(?:\d+\+?|two|three|four|five|six|seven|eight|nine|ten) )?(?:(?:QA(?: automation)?|SDET|test automation|automation|software(?: engineering| development)?|engineering|quality assurance|technical|development) (?:teams?|engineers?|developers?|testers?|analysts?|initiatives?)|SDETs|engineers|developers)\b/gi;
const leadWork = /(?:^(?:[-–—*]\s*)?|\b(?:and |I ))(?:led|directed|headed|managed|leading|spearheaded|oversaw|drove|owned) (?:an? |the )?(?:end[- ]to[- ]end )?(?:(?:test|QA) automation(?! (?:scripts?|suites?|tools?|tests?|frameworks?|code|repositories|pipelines?)\b)|(?:technical|engineering|test(?:ing)?|QA|quality engineering|quality assurance|automation) (?:strategy|initiatives?|efforts?|practice))\b/gi;
const claimPatterns = [
  ['Technical leadership',leader],
  ['Technical leadership',leadTeam],
  ['Technical leadership',leadWork],
  ['Technical leadership',/^(?:[-–—*]\s*)?(?:I )?(?:provided|set|gave) technical (?:direction|guidance) (?:to|for) (?:an? |the )?(?:(?:QA|engineering|development|software|test automation) )?(?:teams?|engineers?|developers?|testers?)\b/gi],
  ['Distributed systems', /\bdistributed[ -](?:(?:software|event[- ]driven|backend|web|enterprise|cloud(?:[- ]native)?|microservices?[- ]based)[ -])?(?:systems?|architectures?|applications?|platforms?|services?|micro[- ]?services?|computing|databases?)\b/gi],
  // An architecture or service-to-service interaction shows distribution.
  // A technology list containing only "microservices" remains related.
  ['Distributed systems', /\b(?:micro[- ]?services?(?:[- ]based)? (?:system|architecture)s?|(?:communication|messaging|interactions?|integration|transactions?) (?:between|across) (?:multiple |independent )?micro[- ]?services|(?:event[- ]driven|interconnected|communicating) micro[- ]?services)\b/gi],
  // "Test web apps end to end with Playwright" describes the practice without
  // naming it. An end-to-end product, process or delivery does not.
  ['End-to-end testing', /\b(?:test|tests|tested|testing)\b(?:[^.;:,\n]|\.(?=\S)){1,60}? end[- ]to[- ]end(?=\s*(?:$|[.,;)]|(?:with|using|in|across|through|via)\b))/gim],
  ['UI testing', /\bUI(?:(?: and | & |\/)(?:API|backend|mobile|integration))? (?:test )?automation\b/g],
  ['API testing', /\bAPI(?:(?: and | & |\/)(?:UI|backend|mobile|integration))? (?:test )?automation\b/g],
  ['ETL', /\bextract(?:ion)?[ ,/-]+transform(?:ation)?[ ,/-]+(?:and )?load(?:ing)?\b/gi],
  ['ELT', /\bextract(?:ion)?[ ,/-]+load(?:ing)?[ ,/-]+(?:and )?transform(?:ation)?\b/gi],
];

export function skillClaims(text) {
  const result = skillMentions(text);
  const seen = new Set(result.map(hit=>hit.skill+'|'+hit.start));
  for (const [skill,pattern] of claimPatterns) {
    for (const hit of text.matchAll(pattern)) {
      if (seen.has(skill+'|'+hit.index)) continue;
      result.push({skill,start:hit.index,end:hit.index+hit[0].length});
    }
  }
  return result.filter(({skill,start,end})=>{
    if (skill==='Technical leadership') {
      return !/\b(?:(?:report(?:ed|ing)?|presented|updates?) to|worked with|supported|under|coordinated with|met with|collaborated with|partnered with|from|alongside) (?:the |our |senior |company['’]s )*$/i.test(text.slice(Math.max(0,start-70),start));
    }
    if (skill==='Distributed systems') return !/^\s+(?:team|teams|department|group)\b/i.test(text.slice(end));
    return true;
  }).sort((a,b)=>a.start-b.start);
}

const optional = /\b(?:preferred|nice[- ]to[- ]have|desirable|bonus|optional|ideally|is a plus|an asset|would be a plus|good to have|not (?:strictly )?required)\b/i;
// "An essential industry" describes the business. Reserve essential for
// express skill requirements and keep generic hiring copy out of the score.
const mandatory = /\b(?:(?<!\bas )required|mandatory|must|minimum|at least|need to have|non[- ]negotiable|(?:is|are) essential(?! (?:to|for) (?:our|the company)))\b|^essential(?:\s*[:–-]|\s+(?:skills?|qualifications?|requirements?)\b)|\bessential[.!]?$/i;
const hiringCopy = /^(?:(?:recruitment |staffing )?agencies (?:are|must|should|may)\b|(?:if (?:a )?)?reasonable accommodations?\b|(?:pay )?rate:\s*[$£€\d]|(?:apply|send your (?:resume|cv)) (?:now|today)\b)/i;
// Company copy, hiring steps and conditions checked after an offer. None is a
// manual requirement. Skills named in the same line still count.
const companyCopy = /^(?:(?:at [\p{L}\d .&'’-]{2,40}, )?(?:we|our|we['’](?:re|ve))\b|connect with us\b|learn (?:more|what)\b|originally posted on\b|(?:this is an? )?(?:remote|hybrid|on-?site|full[- ]time|part[- ]time|permanent)(?: (?:role|position|job|work environment))?[.]?$|[$£€]\s?\d|rates?\s*:|\(?please read\b|(?:some|a few) of the (?:benefits|perks)\b|competitive (?:salary|pay|compensation)\b|final hiring decisions?\b)|\b(?:(?:criminal|background|credit|reference) checks?|social insurance|(?:2[1-9]|[3-9]\d)\+? years)\b|\bas (?:required|needed)[.]?$/iu;
// "Acme provides risk management software to organizations" says what the
// employer sells. It asks the applicant for nothing.
const sells = /^(?!(?:You|This|These|We|In|As|The (?:role|position|candidate|successful))\b)[\p{Lu}][^.]{0,80}?\b(?:provides?|helps?|empowers?|offers?|sells?|makes|is an? (?:leading |global )?(?:provider|maker|developer) of)\b(?=.{0,200}\b(?:software|platforms?|solutions|products|services|systems?|tools)\b)(?=.{0,220}\b(?:organi[sz]ations|customers|companies|businesses|clients|enterprises|industr(?:y|ies))\b)/u;
const describesProduct = line => sells.test(line) && !/\b(?:you|your|candidates?|applicants?|experience|requires?|required|must|responsible)\b/i.test(line);
// "The product must scale" is about the product. A bare "must" sets a
// requirement only at the start or when its subject is the applicant.
const otherSubject = line => {
  const hit = /\bmust\b/i.exec(line);
  if (!hit || mandatory.test(line.replace(/\bmust\b/gi,''))) return false;
  const before = line.slice(0,hit.index).trim();
  return !!before && !/\b(?:you|candidates?|applicants?|individuals?|who|person|engineers?|testers?|developers?|analysts?|consultants?|resources?|also|and)$/i.test(before);
};
// An invitation to apply despite gaps is not another missing credential.
const encouragement = /^(?:you (?:do not|don['’]t) need to (?:match|meet|satisfy) (?:all|every) (?:the )?(?:lines?|requirements?|qualifications?|skills?|criteria)(?: (?:below|above|listed))?|if (?:most of )?(?:it|this|that|the above) describes you, (?:please )?apply(?: anyway)?)[.!:]?$/i;
const headings = [
  // One fact beside the requirements, not the start of another section.
  ['label', /^(?:(?:position |job )?locations?|travel(?: required)?|(?:base )?(?:salary|pay)(?: (?:range|transparency|band))?|work authori[sz]ation|parental leave|flexible paid time off|(?:working|work) (?:hours|environment)|physical demands|public page|remote[- ]global|start date|reports to|employment type|department|team)$/i],
  ['preferred', /^(?:desired(?: skills)?(?: (?:and|&) (?:experience|qualifications))?|(?:it )?would be great if you ha(?:d|ve)|what will set you apart|experience we consider a plus|bonus points \(not required\)|extra credit|pluses)$/i],
  ['required', /^(?:other required|(?:minimum )?knowledge, skills,? (?:and|&) abilities|what you(?: will|['’]ll)? need|who you are|what are we looking for|skills (?:and|&) qualifications|qualifications (?:and|&) skills|(?:skills|experience) (?:and|&) (?:experience|skills))$/i],
  ['ignore', /^(?:(?:what )?we(?: can)? offer(?: you)?|offer|what you can expect(?: from us)?|what you(?: will|['’]ll)? get|compensation(?:,| and| &) .{2,60}|important information(?: for candidates)?|what['’]s cool about the role|.{0,30}resource groups|how .{2,40} supports .{2,40}|(?:our )?(?:culture|values)|well-?being|benefits that matter|who we are|why you['’]ll want to join us|how we use ai in hiring|team operating rhythms|growth and development fund|(?:interviewing|working) (?:with|at) .{2,40}|application (?:instructions|notes?)|take-home assignment.{0,40}|about the team|about (?!you$|the (?:role|job|position)$)[\p{Lu}][\p{L}\d .&'’-]{1,40})$/iu],
  ['preferred', /^(?:nice[- ]to[- ]haves?(?: skills| qualifications)?|preferred(?: skills| qualifications| experience)?|bonus(?: points)?|optional|good to have|desirable(?: skills)?)$/i],
  ['required', /^(?:must[- ]haves?(?: skills| qualifications)?|you have|required|minimum|essential|mandatory|(?:(?:key|basic|minimum|required|essential|technical|mandatory|job) )?(?:qualifications|skills|requirements|experience)|(?:core|soft|professional) (?:qualifications|skills)|technical\s*[-–—]+\s*must have|what you(?: will|['’]ll)? (?:bring|need)|this role might be for you.{0,40}|to be successful in this role you will|what we(?: are|['’]re) looking for)$/i],
  ['ignore', /^(?:about (?:us|the company)|(?:(?:overview of|our|company|flexible|compensation (?:and|&)) )?benefits(?: package)?|perks|what we offer|why you(?: will|['’]ll) love it here|how to apply|equal opportunity|compensation|why (?:you(?: will|['’]ll) love working (?:here|with us)|(?:join|work (?:at|with|for)) .{2,40})|(?:perks|benefits) (?:and|&) (?:perks|benefits)|(?:employee|some of the|we provide) (?:benefits|perks)\b.{0,60}|what['’]s in it for you|working for you|life at .{2,40}|(?:our |the )?(?:interview|hiring|recruitment|application) process|(?:our commitment to )?(?:diversity|equity|inclusion)(?:[ ,&]+(?:and |& )?(?:diversity|equity|inclusion|belonging)){1,3}|you should(?: not|n['’]t) apply if)$/i],
  ['general', /^(?:additional information|about (?:you|the role)|responsibilities|job description|the role|what you(?: will|['’]ll) (?:be doing|do)|role overview|key responsibilities|duties|your (?:role|mission|responsibilities)(?: as .{2,70})?|(?:in this role,? )?you(?: will|['’]ll)(?: be (?:responsible for|expected to))?|success outcomes|role summary|job summary|highlights|current vacancy|what success looks like|next steps)$/i],
];

// A posting can break a sentence across lines. "…when an agent\nis wrong."
// is one requirement, not two. Short lower-case lists of tools stay apart.
const unwrap = posting => posting
  .replace(/\b(in|with|using|including|between|and|or|for|to)[ \t]*\r?\n[ \t]*(?=[a-zA-Z])/g,'$1 ')
  .replace(/([^\s.!?:;•])[ \t]*\r?\n[ \t]*(?=(?:is|are|when|where|that|which|who|whether|while)\s)/g,'$1 ')
  .replace(/^(?=.{50})(.*[^\s.!?:;•])[ \t]*\r?\n(?=[a-z][^\n]*[ .])/gm,'$1 ');

function* criteriaLines(posting) {
  let section = 'general';
  for (let line of unwrap(posting).split(/[\r\n;•]+|(?<=[.!?])(?<!\b(?:e\.g|i\.e|etc|incl|vs|approx)\.)\s+/i)) {
    line = line.replace(/\*\*|__/g,'').replace(/^\s*[-*–—●▪◦]\s*/,'').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    const heading = (colon < 0 ? line : line.slice(0,colon)).replace(/[?!]\s*$/,'').trim();
    const found = headings.find(([,pattern]) => pattern.test(heading));
    if (found) {
      section = found[0];
      if (colon < 0) continue;
      line = line.slice(colon+1).trim();
    }
    if (!line || section === 'ignore' || hiringCopy.test(line) || encouragement.test(line) || describesProduct(line)) continue;
    // Isolate changes of priority in prose without breaking lists of alternatives.
    for (const part of line.split(/,\s+(?=(?:preferred|optional|required|mandatory|must[- ]have|nice[- ]to[- ]have)\b)|(?<=\brequired|\bpreferred|\boptional|\bmandatory),\s+/i)) {
      if (/^(?:no|without)\b.*\brequired\b/i.test(part)) continue;
      const primary = part.replace(/\([^)]{0,200}\)/g,'');
      const explicit = mandatory.test(primary) && !otherSubject(primary);
      const preferred = optional.test(primary) || /\((?:preferred|optional|bonus|nice to have)\)/i.test(part)
        || (!explicit && section === 'preferred');
      const strict = !preferred && (explicit || section === 'required');
      // A line that only introduces a list asks for nothing by itself.
      const manual = strict && !/:$/.test(part) && !companyCopy.test(part) && !/^join (?:us|our|the)\b/i.test(part) && (explicit || (part.length < 80 && !otherSubject(primary)) || /\b(?:have|knowledge of|experience|fluency|proficien(?:t|cy))\b/i.test(part));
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
  for (const hit of skillClaims(line)) {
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
    const name = hit[0].toLowerCase().replaceAll('.','');
    // "You master one container tool" is a verb.
    if (name==='master' && /\b(?:you|to|will|can|who)\s*$/i.test(line.slice(0,hit.index))) continue;
    first ??= hit.index;
    end = hit.index+hit[0].length;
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

const domains = [
  ['QA', /\b(?:qa|sqa|quality assurance|quality engineers?|quality engineering|software test(?:ing|ers?)?|test engineers?|test engineering|sdet|(?:developer|engineer) in test)\b/i],
  ['Software development', /\b(?:software (?:development|engineering|developer|engineer)(?! (?:engineer )?in test)|programming)\b/i],
  ['DevOps', /\bdevops\b/i], ['Banking', /\bbanking\b/i], ['Finance', /\bfinanc(?:e|ial services)\b/i],
  ['Healthcare', /\bhealthcare\b/i], ['Management', /\b(?:management|managing teams?)\b/i],
];

function durationTerms(text) {
  return [...new Set([...skillClaims(text).map(m=>m.skill), ...domains.filter(([,pattern])=>pattern.test(text)).map(([name])=>name)])];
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
    const before = line.slice(Math.max(0,hit.index-95),hit.index);
    const tail = line.slice(end,Math.min(hits[i+1]?.index ?? Infinity,end+140));
    if (count <= 0 || /(?:less than|under|up to|almost|nearly|fewer than|last|past|next|<|\d\.)\s*$/i.test(before)
      || /^\s*(?:old|ago|of age|of service|in business|anniversary|of operation|of growth|at the company|of company)\b/i.test(tail)
      || /\b(?:our company|our team|my team|the company|we have|founded|established)\b/i.test(before)
      || /\b(?:recruited|hired|interviewed|mentored|worked with|reported to|supported|under|collaborated with)\b.{0,48}\b(?:SDET|candidate|engineer|tester|developer|consultant|analyst|team|lead|manager)s? (?:with|offering|having|for) (?:over |at least |more than )?$/i.test(before)) continue;
    const focus = /^\s*(?:of (?:relevant |professional )?experience\s*)?[,/]/i.test(tail) ? '' :
      tenureScope(tail.split(/(?:[, ]+(?:and\s+)?(?:a |an )?(?:(?:bachelor|master|certif|degree|ISTQB|CTFL|CTAL|PMP)|\d)|\b(?:plus|as well as|required|preferred)\b|[.;])/i)[0]);
    const terms = durationTerms(focus);
    let automation = false;
    // Include "Python: 5 years" without borrowing a technology from an
    // earlier, unrelated claim in the same sentence.
    const role = before.replace(/(?:,?\s+(?:with|offering|bringing|having|possessing|for)|:|,)\s*(?:(?:over|more than|at least) )?$/i,'');
    if (role !== before && !/\b(?:reported to|reporting to|worked with|under|supported|hired|recruited|mentored|coached|collaborated with|managed|seeking|looking for)\b/i.test(role)) {
      const prefix = role.split(',').at(-1).trim();
      const field = durationTerms(prefix);
      // “SDET with over 8 years of experience building test frameworks”
      // names the role first. Never transfer “8 years in finance” to QA.
      const work = focus.trim().replace(/^['’]?\s*(?:of )?(?:(?:hands-on|professional|industry|relevant|progressive|overall) ){0,3}experience\b\s*/i,'');
      if (!terms.length && (!work || /^across\b/i.test(work))) terms.push(...field);
      else if (/^(?:(?:in|of) )?(?:building|writing|creating|developing|designing|using|implementing|testing|automating|delivering|working on)\b/i.test(work)
        && !domains.some(([name])=>terms.includes(name))) {
        for (const [name] of domains) if (field.includes(name) && !terms.includes(name)) terms.push(name);
        // The title itself says automation: "QA Automation Engineer with 8 years".
        automation = field.includes('Test automation');
      }
    }
    const alternatives = /\bor\b|\//i.test(focus.replace(/(?:CI\/CD|TCP\/IP)/gi,''));
    const skill = count+'+ years' + (terms.length ? ' in '+terms.join(alternatives ? ' or ' : ' and ') : '');
    result.push({skill, kind:'experience', count, terms, alternatives, automation, start:hit.index, end, scopeEnd:end+focus.length});
  }
  return result;
}

const qaPractice = new Set(['Test automation','API testing','UI testing','Regression testing','Functional testing',
  'Manual testing','Exploratory testing','Integration testing','End-to-end testing','Mobile testing','Cross-browser testing']);

function durationMatches(target, claim) {
  const overlaps = term => claim.terms.includes(term) || (term==='QA' && claim.terms.some(value=>qaPractice.has(value)))
    || (term==='Test automation' && claim.automation);
  return claim.count >= target.count && (!target.terms.length || (target.alternatives
    ? target.terms.some(overlaps) : target.terms.every(overlaps)));
}

// Resume wording that shows a skill without naming it. Never applied to a
// posting: a job asking for JUnit does not also ask for "test frameworks".
const resumeSigns = [
  ['Test frameworks', /\b(?:Robot Framework|TestNG|JUnit|NUnit|xUnit|PyTest|Jest|Mocha|Cucumber)\b/i],
  ['Test frameworks', /\b(?:[\p{L}/]+ ){0,3}(?:test|testing|automation|evaluation) frameworks?\b/iu],
  ['Risk-based testing', /\brisk[- ]based test(?:ing|s)?\b/i],
  ['Troubleshooting', /\b(?:debug(?:ged|ging|s)? (?:\w+ ){0,3}(?:failures?|issues?|problems?|defects?|errors?)|traced (?:\w+[- ]?){0,4}(?:defects?|failures?|bugs?)|root cause)\b/i],
  ['Root cause analysis', /\b(?:root cause|traced (?:\w+[- ]?){0,4}(?:defects?|failures?|bugs?) to)\b/i],
  ['Mobile testing', /\b(?:Appium|XCUITest|Espresso tests?|mobile (?:[\p{L}&/-]+ ){0,2}(?:testing|tests?|checks?|automation))\b/iu],
  ['REST API', /\b(?:REST(?:ful)?(?:(?: and|,|\/) ?\w+){0,2} (?:APIs?|services?)|REST ?Assured)\b/i],
  ['AI agents', /\bagentic\b/i],
  ['Data validation', /\b(?:(?:data(?:base)?|SQL|back[- ]?end) (?:(?:quality|integrity|record|results?|query|data) ){0,2}validation|validat(?:e|es|ed|ing) (?:[\w-]+,? ){0,4}(?:data|databases?|SQL(?! injection)|back[- ]?ends?))\b/i],
  ['Data validation', /\b(?:(?:SQL|PostgreSQL|MySQL|databases?) (?:[\w-]+ ){0,4}(?:validat(?:e|ed|ing)|verif(?:y|ied|ying)|reconcil(?:e|ed|ing)) (?:[\w-]+ ){0,3}(?:data|records?|rows?|totals?|values?|balances?)|(?:validated|verified|reconciled) (?:[\w-]+ ){0,3}(?:records?|rows?|totals?|values?|balances?) (?:in|using|with|against) (?:a |the )?(?:SQL|PostgreSQL|MySQL|databases?))\b/i],
  ['Team leadership', /\b(?:(?:acted|served|worked) as (?:an? |the )?team lead|led (?:an? |the )?(?:\w+ ){0,2}team)\b/i],
];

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
    for (const [skill,pattern] of resumeSigns) {
      const hit = pattern.exec(line), context = uncertainLine ? mentions : terms;
      if (hit && !context.has(skill)) context.set(skill,quote(line,hit.index,hit.index+hit[0].length));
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
      if (item.kind==='experience') {
        const partial = item.terms.map(term=>terms.get(term) ?? mentions.get(term)).find(Boolean);
        if (partial) return partial;
        for (const [name,pattern] of domains) {
          if (!item.terms.includes(name)) continue;
          const line = lines.find(line=>pattern.test(line));
          if (line) return evidenceQuote(line,pattern.exec(line)[0]);
        }
      }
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

// A description can mention individual tools in its introduction, then
// require only one of them. Compare canonical alternatives before scoring,
// independently of the candidate. At the same priority keep the stricter
// subset. Different or only partially overlapping requirements stay distinct.
function distinctCriteria(criteria) {
  const groups = [...criteria.values()];
  const accepted = [];
  const skills = groups.filter(group=>group.choices);
  if (!skills.some(group=>group.choices.size>1)) return groups.map(group=>group.row);
  const redundant = new Set();
  for (const group of skills.sort((a,b)=>b.row.weight-a.row.weight || a.choices.size-b.choices.size)) {
    const overlap = accepted.some(other=>{
      if (other.choices.size===group.choices.size) return false; // Equal sets already share a key.
      const [a,b] = other.choices.size<group.choices.size ? [other,group] : [group,other];
      return [...a.choices].every(value=>b.choices.has(value));
    });
    if (overlap) redundant.add(group);
    else accepted.push(group);
  }
  return groups.filter(group=>!redundant.has(group)).map(group=>group.row);
}

// Keep a requirement readable as a label. Drop a list of examples in
// brackets first, and end on a whole word.
function shortLabel(label) {
  const text = label.length > 120 ? label.replace(/\s*\((?:e\.g|i\.e)\.[^)]*\)/gi,'') : label;
  return text.length <= 120 ? text : text.slice(0,118).replace(/[\s,;:(]+\S*$/,'') + '…';
}

function extractCriteria(posting) {
  const qualifications = new Set();
  const criteria = new Map();
  for (const { line, preferred, strict, manual } of criteriaLines(posting)) {
    // No posting asks for decades. That is the employer describing itself.
    const tenures = durations(line).filter(t=>t.count<=20);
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
      if (label.length > 2 && !/^(?:preferred|required|requirements?|education|experience|qualifications?)[.:]?$/i.test(label)) terms.push({skill:shortLabel(label),kind:'requirement',start:0,end:line.length});
    }
    if (terms.some(t=>t.kind!=='skill') && qualifications.size<20) qualifications.add(line.slice(0,320));
    for (const choices of alternatives(line,terms.sort((a,b)=>a.start-b.start))) {
      const options = [...new Map(choices.map(term=>[term.skill,term])).values()];
      const must = strict || (!preferred && options.some(term=>term.kind!=='skill'));
      const weight = preferred ? 1 : must ? 4 : 3;
      const key = options.map(term=>term.skill).sort().join('|').toLowerCase();
      if ((criteria.get(key)?.row.weight ?? 0) >= weight) continue;
      if (criteria.size >= 200) break;
      const row = {
        options, weight, required:!preferred, mandatory:must,
        source:quote(line,options[0].start,options.at(-1).end),
      };
      criteria.set(key,{row,choices:options.every(term=>term.kind==='skill') ? new Set(options.map(term=>term.skill)) : null});
    }
  }

  return {rows:distinctCriteria(criteria),qualifications:[...qualifications]};
}

// The index needs the exact scoring rules, never employer prose, excerpts
// or a candidate. Alternative terms share a weight. A null alternative is
// a manual requirement that no resume keyword can establish.
export function compileMatchCriteria(posting) {
  const term = item => {
    if (item.kind==='requirement') return null;
    if (item.kind==='education') return {names:[...item.names],fields:item.fields};
    if (item.kind==='experience') return {count:item.count,terms:item.terms,alternatives:item.alternatives};
    return item.skill;
  };
  return extractCriteria(posting).rows.map(({weight,options})=>[weight,...options.map(term)]);
}

// Personal strengths cannot be shown or ruled out by words on a resume.
const personalSkills = new Set(['Communication','Problem solving','Documentation','Teamwork','Collaboration','Time management','Attention to detail','Critical thinking','Leadership','Conflict resolution']);

/**
 * supported: quoted from the resume. unverified: something points to it, or
 * only the applicant can confirm it. missing: nothing on the resume names it.
 * @returns {'supported'|'unverified'|'missing'}
 */
export function matchStatus(row) {
  if (row.evidence) return 'supported';
  return row.mention || row.related?.length || row.kind==='requirement' || personalSkills.has(row.skill) ? 'unverified' : 'missing';
}

// Say in one short sentence why a term is not counted, so "not found" never
// looks like a mistake in reading the resume.
export function matchNote(row) {
  if (row.evidence) return '';
  if (row.mention) return 'Your resume mentions this, but not as work you did.';
  if (row.related?.length) return 'Your resume shows ' + new Intl.ListFormat('en').format(row.related) + '. That is close, but not the same.';
  if (row.kind==='requirement' || personalSkills.has(row.skill)) return 'Only you can confirm this. A resume keyword cannot prove it.';
  return 'Your resume does not name this. Add it only if you have done it.';
}

function scoreTotals(breakdown) {
  const total = breakdown.reduce((sum,item)=>sum+item.weight,0);
  const earned = breakdown.reduce((sum,item)=>sum+(item.evidence ? item.weight : 0),0);
  const missing = breakdown.filter(item=>item.mandatory && !item.evidence).length;
  const reasons = [];
  // A must-have without evidence already costs four points. A second
  // deduction obscured differences in evidence across otherwise strong jobs.
  // One shared word is weak evidence. The ceiling rises with each criterion.
  const cap = total && breakdown.length < 5 ? [50,60,70,79][breakdown.length-1] : null;
  if (cap) reasons.push('Fewer than five distinct criteria were detected. The estimate is limited to '+cap+'%.');
  if (missing) reasons.push(missing + (missing===1 ? ' must-have is' : ' must-haves are') + ' unverified. Check before applying.');
  const score = total ? Math.min(cap ?? 100,Math.round(100*earned/total)) : null;
  return {score,earned,total,cap,reasons};
}

export function scoreResume(resume, posting, title = '') {
  const proof = resumeEvidence(resume);
  const {rows,qualifications}=extractCriteria(posting);
  const breakdown = rows.map(({options,...criterion}) => {
    const quotes = options.map(proof.find);
    const matched = quotes.findIndex(Boolean);
    const evidence = quotes[matched];
    const mention = evidence ? undefined : options.map(proof.mention).find(Boolean);
    const related = evidence ? [] : [...new Set(options.flatMap(term=>adjacentSkills.get(term.skill) ?? []).filter(name=>proof.terms.has(name)))];
    return {
      ...criterion, skill:options.map(term=>term.skill).join(' or '), kind:options[0].kind,
      matchedChoice:options.length>1 && evidence ? options[matched].skill : undefined,
      evidence, mention, related,
    };
  });
  const titleEvidence = title.trim().length > 3 ? proof.lines.find(line=>hasTerm(line,title.trim()))?.slice(0,280) : undefined;
  return { ...scoreTotals(breakdown), breakdown, qualifications, titleEvidence };
}

// A line or two of a posting cannot support a percentage either way. The
// review keeps the terms it found and asks for the full posting instead.
export function reviewMatch(resume, posting, title = '') {
  const report = scoreResume(resume,posting,title);
  const text=posting.trim();
  const snippet=!/[\r\n]/.test(text) && !/^(?:required|requirements|qualifications|must have|skills)\s*:/i.test(text) &&
    !/[.!?]\s+\S/.test(text) && text.split(/\s+/).length < 18;
  const thin = report.breakdown.length > 0 && (snippet || report.breakdown.length < 3 && (text.match(/\S+/g)?.length ?? 0) < 40);
  return thin ? {...report,thin,score:null,reasons:['This description is too short for a match score. Add the full posting to see one.']} : {...report,thin};
}

const stringList = list => Array.isArray(list) && list.length<=256 &&
  list.every(value=>typeof value==='string' && value.length<=240);
function readCriterion(value) {
  if (value===null) return {kind:'requirement'};
  if (typeof value==='string' && value && value.length<=240) return {kind:'skill',skill:value};
  if (stringList(value?.names) && stringList(value?.fields))
    return {kind:'education',names:new Set(value.names),fields:value.fields};
  if (Number.isInteger(value?.count) && value.count>=0 && value.count<=99 &&
      stringList(value.terms) && typeof value.alternatives==='boolean')
    return {kind:'experience',count:value.count,terms:value.terms,alternatives:value.alternatives};
  return null;
}

// One resume analysis per resume, one score per public index record. Never
// substitute skill overlap for the full estimate on old or malformed feeds.
export function listingMatcher(resume) {
  const proof=resumeEvidence(resume);
  const cache=new WeakMap();
  function assess(job, explain=false) {
    if (!job || typeof job!=='object' || job.metadataOnly) return null;
    if (!explain && cache.has(job)) return cache.get(job);
    const rows = job.matchCriteria ?? (job.description ? compileMatchCriteria(job.description) : null);
    if (!Array.isArray(rows) || rows.length>200) return null;
    const breakdown=[];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length<2 || row.length>257 || ![1,3,4].includes(row[0])) return null;
      const options=row.slice(1).map(readCriterion);
      if (options.some(item=>!item)) return null;
      const weight=row[0];
      if (!explain) breakdown.push({weight,mandatory:weight===4,evidence:options.some(proof.find)});
      else {
        const quotes=options.map(proof.find), hit=quotes.findIndex(Boolean);
        const label=term=>term.skill || (term.kind==='experience'
          ? term.count+'+ years'+(term.terms.length?' in '+term.terms.join(term.alternatives?' or ':', '):'')
          : term.kind==='education' ? [...term.names,...term.fields].join(' · ') || 'Education' : 'Requirement to review');
        breakdown.push({weight,mandatory:weight===4,evidence:quotes[hit],
          skill:hit>=0 ? label(options[hit]) : options.map(label).join(' or ')});
      }
    }
    if (explain) return breakdown;
    const {score}=scoreTotals(breakdown);
    cache.set(job,score);
    return score;
  }
  // Build quotes only for visible cards. Keep the score-only fast path for sorting.
  const score=job=>assess(job);
  score.explain=job=>assess(job,true) ?? [];
  return score;
}

// Skill overlap explains individual tags and prioritizes legacy records.
// Match thresholds use weighted criteria. Scan once per resume.
export function indexMatcher(resume) {
  const demonstrated = new Set(positiveClauses(resume).flatMap(line=>skillClaims(line).map(hit=>hit.skill)));
  return skills => {
    const terms = [...new Set(skills.map(canonicalSkill))];
    return terms.length ? Math.round(100 * terms.filter(term => demonstrated.has(term)).length / terms.length) : null;
  };
}
