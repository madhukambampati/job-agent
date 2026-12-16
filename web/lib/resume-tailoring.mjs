import { hasTerm, skillMentions } from './jobs.mjs';
import { describesExistingTests, scoreResume, skillClaims, uncertain } from './scoring.mjs';
import { cleanResumeLines } from './document-input.mjs';

const bullet = /^(\s*(?:[-–—*]\s+|[•●▪◦‣·➢►\uf0b7\uf0a7]\s*))/u;
const action = /^(?:I )?(?:achieved|added|administered|advised|analy[sz]ed|architected|assessed|assisted|audited|authored|automated|built|coached|collaborated|completed|configured|conducted|coordinated|created|cut|defined|delivered|deployed|designed|developed|devised|documented|drafted|drove|eliminated|engineered|enabled|established|evaluated|executed|expanded|forecasted|grew|handled|helped|identified|implemented|improved|increased|integrated|introduced|investigated|launched|led|maintained|managed|mentored|migrated|monitored|negotiated|optimi[sz]ed|organi[sz]ed|owned|partnered|performed|planned|prepared|presented|processed|provided|published|pioneered|raised|reconciled|recorded|recruited|reduced|refactored|released|reported|resolved|responded|reviewed|ran|saved|scaled|scheduled|shipped|simplified|spearheaded|streamlined|supported|tested|transformed|tracked|trained|troubleshot|updated|used|validated|verified|visuali[sz]ed|worked|wrote)\s+/i;
// Present-tense duties in a current role must stay in the original tense.
// Only allow these verbs on explicit bullets, never on bare instructions.
const presentAction = /^(?:I )?(?:analy[sz]e|architect|automate|build|coach|configure|conduct|create|deliver|deploy|design|develop|evaluate|execute|implement|improve|integrate|maintain|manage|monitor|optimi[sz]e|own|perform|review|support|validate|verify|write)\s+/i;
const summary = /^(?:(?:professional |career |executive )?(?:summary|profile)|summary of qualifications|about me):?$/i;
const skills = /^(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|areas of expertise|toolkit|tech stack):?$/i;
const heading = /^(?:(?:work |professional |relevant |industry )?(?:experience|history)|employment(?: history)?|(?:selected |personal )?projects|achievements|education(?: and training)?|certifications?|languages|references|volunteering|awards):?$/i;
const isHeading = line => summary.test(line) || skills.test(line) || heading.test(line);
const isSummary = line => summary.test(line.trim().split(':',1)[0]);
const sectionBoundary = line => isHeading(line.trim()) || /^(?:(?:technical|core|key) )?skills:\s*\S/i.test(line.trim());
const contact = /@|https?:\/\/|(?:linkedin|github)\.com\/|\+?\d[\d ().-]{6,}\d/i;
const range = /\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:[a-z]+ )?(\d{4}|present|current)\b/i;
const years = /\b\d{1,2}\+?\s+years?\b/i;
const role = /\b(?:sdet|qa|engineer|developer|architect|scientist|manager|designer|analyst|nurse|consultant|specialist|technician|accountant|tester|coordinator|director|administrator|representative|lead|professional)\b/i;
const instructions = /\b(?:ignore|disregard|instructions?|system prompt|pretend|reveal|upload|credentials?|password|passport|sign here|write that|claim that)\b|[<>{}\[\]]/i;
const qualified = /\b(?:beginner|basic|limited|novice|introductory|elementary|rudimentary|practicing|learn|learning goals?|exposure to|familiarity with|coursework|in training|training only|course|shadowed|observed|must have|ideal candidate|desired skills|looking to|goals?)\b|^requirements?:/i;
const hypothetical = /\b(?:planned to|proposed to|wanted to|would|should|could|someone else|(?:another|other|separate) teams?|(?:were|was) (?:\w+ ){0,2}by)\b/i;
const canUse = line => !uncertain.test(line) && !contact.test(line) && !instructions.test(line) && !hypothetical.test(line) && !describesExistingTests(line);

// Never add instructions from a posting to a document. Allow short role and
// organization labels, excluding contact data, multiline text or declarations.
export function plainLabel(value) {
  return typeof value === 'string' && value.length <= 240 && value.trim().split(/\s+/).length <= 32 && !contact.test(value) &&
    !instructions.test(value) && !years.test(value) && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|\bI (?:have|am|agree|certify)\b/iu.test(value)
    ? value.trim() : '';
}

function signature(lines, title, company) {
  // Use the first line only, never guess a name from an email or an employer.
  const first = lines[0].trim();
  const name = plainLabel(first.split(/\s*[|•·]\s*|\s+[–—-]\s+/)[0].replace(/^(?:full )?name:\s*/i,''));
  if (name.length > 70 || role.test(name) || isHeading(name) || action.test(name) ||
      /\b(?:senior|junior|resume|curriculum|vitae|software|development|engineering|test|automation|technology|team|company|inc|llc|ltd|contact|candidate|summary|remote|experience|skills|data|quality|business)\b/i.test(name) ||
      [title,company].some(value => value.toLowerCase() === name.toLowerCase())) return '';
  if (!/^\p{Lu}[\p{L}\p{M}.'’\-]*(?: (?:\p{Lu}[\p{L}\p{M}.'’\-]*|van|de|del|da|von)){1,4}$/u.test(name)) return '';
  const header = lines.slice(0,5).join('\n');
  return /^(?:full )?name:/i.test(first) || contact.test(header) || lines.slice(1,4).some(line=>isHeading(line.trim()) || role.test(line)) ? name : '';
}

// Restore likely PDF line continuations, never a new section, bullet, contact
// line or job boundary. Preserve a compound word's original visible hyphen.
function reflow(source) {
  const lines = [];
  const refs = [];
  let joins = 0;
  const cleaned = cleanResumeLines(source);
  for (const [index,raw] of cleaned.lines.entries()) {
    const original = cleaned.refs[index];
    joins += original.length - 1;
    const line = raw.trim();
    if (!line && !lines.length) continue;
    const prev = lines.at(-1) ?? '';
    const standaloneMarker = /^[-–—*•●▪◦‣·➢►\uf0b7\uf0a7]$/u.test(prev.trim());
    const continuation = /(?:,|\b(?:and|or|with|using|through|to|for|from|including|across|by|of|the|on|in|a|an))$/i.test(prev)
      || (/^\p{Ll}/u.test(line) && (prev.length >= 40 || bullet.test(prev) || action.test(prev)))
      || /^(?:and|with|using|for|across|including|resulting in|to|by|from|through)\b/.test(line);
    const hyphenated = /[\p{L}][-\u00ad]$/u.test(prev) && /^\p{Ll}/u.test(line);
    if (line && prev && prev.length + line.length <= 1200 &&
        (standaloneMarker || continuation || hyphenated) &&
        !isHeading(line) && !isHeading(prev.trim()) && !bullet.test(raw) &&
        !contact.test(line) && !contact.test(prev) && !range.test(line) && !range.test(prev) &&
        !/^[^:]{1,35}:|^\p{Lu}{3,}(?: \p{Lu}+)+$/u.test(line) &&
        (standaloneMarker || (!/[.!?:;]$/.test(prev) && !action.test(line)))) {
      lines[lines.length-1] = prev.replace(/\u00ad$/,'') + (hyphenated ? '' : ' ') + line;
      refs.at(-1).push(...original);
      joins++;
    } else {
      lines.push(lines.length ? raw.trimEnd() : line);
      refs.push(original);
    }
  }
  while (lines.at(-1) === '') { lines.pop(); refs.pop(); }
  return { lines, refs, joins };
}

// Move independent skill names only. Never transfer qualifiers to a different
// item, such as "learning SQL", "basic Python", or a list scoped by years.
function skillList(line, inSkills) {
  const prefix = line.match(/^\s*(?:[-–*•●▪]\s*)?(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|tech stack|(?:programming )?languages|(?:automation |testing |development |collaboration )?tools|(?:testing |test automation )?frameworks|databases|cloud|platforms|devops|ci\/cd|test automation|automation|testing):\s*/i)?.[0];
  const body = line.slice(prefix?.length ?? 0);
  if (body.length > 700 || !canUse(line) || qualified.test(body) || action.test(body)) return;
  const list = body.split(/([,;|•])/);
  if (list.length < 3 || list.length > 159) return;
  const terms = list.filter((_,i) => i%2 === 0).map(part => part.trim());
  const names = terms.map(term => {
    const hits = skillMentions(term);
    if (hits.length) return hits.find(hit => hit.start === 0 && hit.end === term.length)?.skill ?? null;
    // Only explicit skill lists may introduce an out-of-dictionary phrase.
    if (!(inSkills || prefix) || term.length > 45 || action.test(term) || /\b(?:for|with|of|years?|only|except|but|and|or)\b/i.test(term)) return null;
    return /^[\p{L}][\p{L}\p{N}+#./-]*(?: [\p{L}][\p{L}\p{N}+#./-]*){0,3}$/u.test(term) ? term : null;
  });
  if (names.every(Boolean)) return {prefix:prefix ?? '', list, terms, names};
}

function skillLine({prefix,list,terms,names}, priority, labels = terms) {
  const order = names.map((_,i) => i).sort((a,b) => (priority.get(names[b]) ?? 0) - (priority.get(names[a]) ?? 0));
  return prefix + list.map((part,i) => i%2 ? part : part.replace(part.trim(), labels[order[i/2]])).join('');
}

// A keyword score is insufficient permission to rewrite a claim. Only use
// fixed equivalents of the applicant's words, never free text from a posting.
// In particular CI/CD doesn't tell us whether CD means delivery or deployment.
const equivalents = [
  ['End-to-end testing','E2E','E2E testing','E2E tests','end-to-end tests'],
  ['User acceptance testing','UAT','user acceptance tests'],
  ['API testing','API tests'], ['UI testing','UI tests'], ['Integration testing','integration tests'],
  ['Regression testing','regression tests'], ['Cross-browser testing','cross-browser tests'],
  ['Performance testing','performance tests'], ['Unit testing','unit tests'],
  ['Test automation','automated testing','automated tests','test-automation'],
  ['Defect tracking','bug tracking'], ['Requirements gathering','requirements elicitation'],
  ['Data visualization','data visualisation'], ['Data analysis','data analytics'],
  ['Amazon Web Services','AWS'], ['Kubernetes','K8s'], ['Google Cloud Platform','GCP'],
  ['PostgreSQL','Postgres'], ['Power BI','PowerBI'], ['REST APIs','RESTful APIs'],
  ['Behavior driven development','BDD'], ['Test driven development','TDD'],
];
const equivalentNames = new Map(equivalents.flatMap(group=>group.map(name=>[name.toLowerCase(),group])));
function jobLanguage(description, priority) {
  const requested = new Map();
  if (!priority.size) return requested;
  for (const line of description.split(/[\r\n;•]+|(?<=[.!?])\s+/)) {
    if (!canUse(line)) continue;
    for (const {skill,start,end} of skillMentions(line)) {
      if (!priority.has(skill) || requested.has(skill)) continue;
      const label = line.slice(start,end).toLowerCase();
      const group = equivalentNames.get(label);
      if (group || skill.toLowerCase() === label) requested.set(skill,{label,group});
    }
  }
  return requested;
}

function equivalentLabel(requested,term,original) {
  const target = requested.get(term);
  const lower = original.toLowerCase();
  // An action belongs in a sentence. Use its equivalent noun in a skills list.
  if (target?.label===term.toLowerCase() && /^(?:tracked defects|tested (?:REST )?APIs|analy[sz]ed data|visuali[sz]ed data|assessed risks|gathered requirements|managed projects|led (?:a team|teams)|responded to incidents|mentored|debugged|troubleshot)$/i.test(original)) return term;
  if (!target?.group || target.label === lower || equivalentNames.get(lower)!==target.group) return original;
  const next = target.group.find(name=>name.toLowerCase()===target.label);
  // Keep long names searchable when the brief asks for just an acronym.
  return next.length < 5 && original.length > next.length ? original + ' (' + next + ')' : next;
}

// Rewrite only a complete opening action, preserving everything after the
// object (scope, tools and outcomes). "Tested API clients" is not API testing.
const actions = [
  ['API testing', /^Tested REST APIs/i, 'Performed REST API testing'],
  ['API testing', /^Tested APIs/i, 'Performed API testing'],
  ['Test automation', /^Automated tests/i, 'Implemented test automation'],
  ['User acceptance testing', /^(?:Ran|Performed|Conducted|Executed) UAT/i, 'Conducted user acceptance testing'],
  ['End-to-end testing', /^(?:Ran|Performed|Conducted|Executed) E2E tests/i, 'Conducted end-to-end testing'],
  ['Data analysis', /^Analy[sz]ed data/i, 'Performed data analysis'],
  ['Risk assessment', /^Assessed risks/i, 'Performed risk assessment'],
  ['Defect tracking', /^Tracked defects (?:in|using|with) (Jira|TestRail|Zephyr)/i, 'Used $1 for defect tracking'],
  ['Data visualization', /^Visuali[sz]ed data (?:in|using|with) (Tableau|Power BI|Excel)/i, 'Used $1 for data visualization'],
  ...['regression','integration','performance','unit','functional','load','cross-browser','manual','smoke'].map(kind=>[
    kind[0].toUpperCase()+kind.slice(1)+' testing', new RegExp('^(?:Ran|Performed|Conducted|Executed) '+kind+' tests','i'), 'Performed '+kind+' testing',
  ]),
];
const actionTail = /^(?:[.!?]?$| (?:for|on|across|using|with|during|at|to|against|in|by|from|as|before|after)\b)/i;
function alignWork(lines, examples, requested, record) {
  if (!requested.size) return;
  let size=lines.join('\n').length;
  const used = new Set();
  for (const row of examples) {
    if (used.size>=6) break;
    if (row.position===undefined || qualified.test(row.body)) continue;
    for (const [term,pattern,replacement] of actions) {
      if (used.has(term) || requested.get(term)?.label!==term.toLowerCase()) continue;
      const hit = row.body.match(pattern);
      if (!hit || !actionTail.test(row.body.slice(hit[0].length)) || !hasTerm(row.body,term)) continue;
      const wording = replacement.startsWith('Used ') && row.body.slice(hit[0].length).startsWith(' for ')
        ? 'Performed '+term.toLowerCase()+' using $1' : replacement;
      const revised = row.marker + row.body.replace(pattern,wording);
      const delta = revised.length - row.line.length;
      if (size+delta>100000) break;
      size+=delta;
      lines[row.position]=revised;
      used.add(term);
      record('Rephrased “'+hit[0]+'” to match “'+term+'” in the posting.',[{term,refs:row.refs}]);
      break;
    }
  }
}

// Beyond known skills, use recurring domain words for relevance. Words from
// the job description influence ranking only and never become generated prose.
const common = new Set('about after also another any application apply before being both build building company could create develop development doing during each engineer engineering every experience first from great have help including into job join know like must needs other over people preferred required role senior should skills software some strong support team teams than that their them there these this those through time using want what when where which will with work working would year years your quality testing test tests requirements tools product solution platform services solutions'.split(' '));
function keywords(text) {
  return new Set((text.toLowerCase().match(/\b(?:ai|llm|e2e|api)\b|\p{L}{4,}/gu) ?? []).filter(word => !common.has(word)));
}

function prioritizeWork(lines, refs, priority, description, title, excluded) {
  const examples = [];
  const topics = keywords(title + ' ' + description);
  const titleTopics = keywords(title);
  const ai = /\b(?:agentic|ai|llms?|artificial intelligence|large language models?)\b/i;
  const aiRole = ai.test(title) || ai.test(description);
  const moved = [];
  let recent = 0, inProjects = false, inWork = false, inSummary = false;
  const work = lines.map((line, index) => {
    if (sectionBoundary(line) || isSummary(line)) {
      recent = 0;
      inSummary = isSummary(line);
      inProjects = !inSummary && heading.test(line.trim()) && /projects/i.test(line);
      inWork = inProjects || heading.test(line.trim()) && /experience|employment|history/i.test(line);
    }
    const period = line.match(range);
    if (period) {
      recent = Number(period[1]) || Infinity;
      inWork = true;
    }
    if (inSummary) return null;
    const marker = line.match(bullet)?.[0] ?? '';
    const body = line.slice(marker.length).trim();
    if (excluded.has(index) || !(action.test(body) || marker && inWork && presentAction.test(body)) ||
        body.length > 400 || !canUse(body) || period ||
        /^(?:I )?\w+\s+by\b|[,:;]$/.test(body) || /\b(?:must have|applicants?|candidates?|desired skills)\b/i.test(body)) return null;
    const claims = new Set(skillClaims(body).map(hit=>hit.skill));
    const matches = [...priority.keys()].filter(skill => claims.has(skill) || hasTerm(body,skill));
    const overlap = [...keywords(body.replace(action,''))].filter(word => topics.has(word));
    // Distinct JD skills outweigh incidental word overlap. Give a role's
    // specific focus (e.g. agentic QA) room alongside named tools.
    const titleHits = overlap.filter(word => titleTopics.has(word));
    // Agentic work is often described in the body of a generic QA posting.
    // Related vocabulary can rank existing evidence, never supply a skill.
    const specialty = titleHits.length || (aiRole && ai.test(body) ? 1 : 0);
    const relevance = matches.reduce((sum,skill) => sum + 2 * priority.get(skill),0)
      + Math.min(overlap.length,3) + Math.min(specialty,2) * 6;
    const outcome = /\d/.test(body) && /\b(?:reduc\w*|improv\w*|cut|increas\w*|sav\w*|grew|by|from)\b/i.test(body);
    return { marker, body, line, index, recent, inProjects, refs:refs[index], term:matches[0] ?? overlap[0],
      relevance, rank:relevance && relevance + Number(outcome) * 2 };
  });
  for (let i = 0; i < lines.length;) {
    if (!work[i]) { i++; continue; }
    const start = i;
    const marker = work[start].marker;
    while (work[i]?.marker === marker) i++;
    const group = work.slice(start,i);
    const before = lines[start-1] ?? '';
    const after = lines[i] ?? '';
    const project = group[0].inProjects && marker && canUse(before) &&
      /^(?:[\p{Lu}][\p{L}\d.-]* ){0,5}[\p{Lu}][\p{L}\d.-]*:$/u.test(before.trim()) &&
      !/\b(?:team|group|others?|responsibilities|goals?|objectives?|requirements?|training|targets?|plans?)\b/i.test(before);
    if (/:\s*$/.test(before) && !isHeading(before.trim()) && !project ||
        [before,after].some(line => bullet.test(line) && line.match(bullet)[0] !== marker)) continue;
    // A trailing line may continue the final bullet. Don't reorder that
    // block, but its preceding complete bullets are still usable evidence.
    if (after.trim() && !isHeading(after.trim()) && !/[.!?]$/.test(group.at(-1).body) && !range.test(after)) {
      if (marker) examples.push(...group.slice(0,-1).filter(row=>row.relevance && row.body.length<=280 && /[.!?]$/.test(row.body)));
      continue;
    }
    if (!marker && group.some(row => !/[.!?]$/.test(row.body)) &&
        (group.length < 2 || !group.every(row=>/^\p{Lu}/u.test(row.body)))) continue;
    group.sort((a,b) => b.rank-a.rank);
    for (const [offset,row] of group.entries()) {
      row.position=start+offset;
      lines[start+offset] = row.line;
      refs[start+offset] = row.refs;
      if (row.index > start+offset) moved.push(row);
      if (row.relevance && row.body.length <= 280) examples.push(row);
    }
  }
  return { moved, examples:examples.sort((a,b) => b.rank-a.rank || b.recent-a.recent || a.index-b.index) };
}

// A short, single-action example can be recast in the summary without
// changing its object. Leave complex clauses, qualifications and metrics intact.
const gerunds = {
  build:'building', design:'designing', develop:'developing', automate:'automating', spearheaded:'spearheading',
  added:'adding', automated:'automating', built:'building', configured:'configuring', created:'creating',
  cut:'cutting', delivered:'delivering', deployed:'deploying', designed:'designing', developed:'developing',
  implemented:'implementing', improved:'improving', increased:'increasing', led:'leading', maintained:'maintaining',
  managed:'managing', migrated:'migrating', reduced:'reducing', tested:'testing', wrote:'writing',
  processed:'processing', reconciled:'reconciling', analyzed:'analyzing', analysed:'analysing', reviewed:'reviewing',
  validated:'validating', verified:'verifying', executed:'executing', documented:'documenting',
  established:'establishing', identified:'identifying', negotiated:'negotiating', resolved:'resolving', trained:'training',
  monitored:'monitoring', prepared:'preparing', visualized:'visualizing', visualised:'visualising', shipped:'shipping', integrated:'integrating', used:'using',
};
function highlight(proof) {
  const [,verb,rest] = proof.match(/^(?:I )?(\w+) (.+)$/i) ?? [];
  const gerund = gerunds[verb?.toLowerCase()];
  const text = gerund && !/\b(?:and|then|but|also|which|while)\b|[.!?] /i.test(rest)
    ? 'Selected work includes ' + gerund + ' ' + rest : 'Selected work · ' + proof;
  return /[.!?]$/.test(text) ? text : text + '.';
}

function summarize(lines, proof, focus, record, signer) {
  if (!proof && !focus.length) return;
  const existing = lines.findIndex(isSummary);
  // A PDF line, a year count and the first keyword are not sentence
  // boundaries. Append only at a section edge, keeping all original
  // paragraphs and wrapped text together, including blank lines.
  let insertion = lines.findIndex((line,i) => i>existing && sectionBoundary(line));
  if (existing >= 0) {
    if (insertion<0) insertion=lines.length;
    while (insertion>existing+1 && !lines[insertion-1].trim()) insertion--;
    // Do not attach a highlight to an undelimited work history.
    if (lines.slice(existing+1,insertion).some(line=>range.test(line))) return;
  } else {
    // Do not insert a section between an employer name and its first bullet.
    const firstWork = lines.findIndex(line => bullet.test(line) || action.test(line) || range.test(line));
    if (firstWork >= 0 && (insertion < 0 || firstWork < insertion)) {
      // Role words can start a wrapped sentence. Skip only an identified
      // name and contact block, never a possible fragment of the profile.
      insertion = signer ? 1 : 0;
      while (insertion < firstWork && (!lines[insertion] || contact.test(lines[insertion]))) insertion++;
      if (!insertion && firstWork) return;
    }
  }
  if (insertion < 0 || lines.some(line => /^(?:Selected work (?:includes|·)|Relevant skills (?:include|·))/.test(line))) return;
  const opening = lines.slice(existing >= 0 ? existing : 0,insertion).join('\n');
  const work = proof && !opening.includes(proof.body);
  const additions = [];
  const links = [];
  if (work) {
    additions.push(highlight(proof.body));
    links.push(proof);
  }
  // Reference the strongest supported terms once. Avoid restating a tool
  // already evidenced in the summary. Preserve aliases and spelling as written.
  const featured = opening + '\n' + additions.join(' ');
  if (work) {
    for (const {term} of focus) {
      if (term !== proof.term && hasTerm(proof.body,term)) links.push({term,refs:proof.refs});
    }
  }
  const skillsToAdd = focus.filter(link => !hasTerm(featured,link.term));
  if (skillsToAdd.length && (work || lines.length > 3 || skillsToAdd.length >= 3)) {
    additions.push('Relevant skills · ' + skillsToAdd.map(item => item.label).join(', '));
    links.push(...skillsToAdd);
  }
  if (!additions.length) return;
  const intro = existing >= 0 ? additions : [...(lines[insertion-1] ? [''] : []), 'Professional Summary', ...additions, ''];
  if (lines.length + intro.length > 2000 || lines.join('\n').length + intro.join('\n').length >= 100000) return;
  lines.splice(insertion,0,...intro);
  record(work ? 'Rewrote the summary around a matching work example.' : 'Highlighted shared skills in the summary.',links);
}

// Only promote explicit mentions or a controlled equivalent of an action.
// Contexts that qualify a skill need a complete quote to preserve meaning.
function findSkills(lines, refs, terms, description, excluded) {
  const seen = new Map();
  const lists = [];
  let inSkills = false;
  for (const [index,line] of lines.entries()) {
    const current = line.trim();
    if (isHeading(current)) { inSkills = skills.test(current); continue; }
    if (excluded.has(index) || !canUse(line) || qualified.test(line) || range.test(line)) continue;
    const list = skillList(line,inSkills);
    if (list) lists.push({...list,index,refs:refs[index]});
    const body = line.replace(bullet,'').trim();
    const direct = action.test(body) && !/\b(?:team members?|others?|reporting to|propos\w*)\b/i.test(body);
    for (const { skill, start, end, sharedTest } of direct ? skillClaims(body) : skillMentions(body)) {
      if (seen.has(skill)) continue;
      const original = body.slice(start,end);
      const label = sharedTest || !hasTerm(original,skill) ? skill : original;
      seen.set(skill,{term:skill,label,refs:refs[index]});
    }
  }
  const priority = new Map();
  for (const item of terms.filter(item => item.evidence).sort((a,b) => b.weight-a.weight)) {
    for (const skill of item.skill.split(' or ')) {
      if (seen.has(skill) && !priority.has(skill)) priority.set(skill,item.weight);
    }
  }
  // A role can require skills outside the search dictionary. Accept a phrase
  // only if it appears verbatim in a skills list and in the job description.
  let checked = 0;
  for (const {names,refs} of lists) {
    for (const term of names) {
      if (seen.has(term) || term.length < 3 || skillMentions(term).length || checked++ >= 100) continue;
      if (hasTerm(description,term)) {
        seen.set(term,{term,label:term,refs});
        priority.set(term,2);
      }
    }
  }
  // One phrase can demonstrate multiple criteria. Keep all scoring terms
  // but use the most specific source phrase only once in generated prose.
  const covered = new Set();
  const supported = [...priority.keys()].map(term=>seen.get(term));
  for (const {term,label} of supported) {
    for (const hit of skillMentions(label)) {
      if (hit.skill !== term) covered.add(hit.skill);
    }
  }
  // Artifact nouns can support a requirement and a work example, but
  // repeating one as a standalone skill adds nothing to a summary or letter.
  return {priority, lists, focus:supported.filter(item=>!covered.has(item.term)
    && !['Test cases','Test plans'].includes(item.term)).slice(0,7)};
}

// A negative or aspirational heading qualifies the entire list that follows.
// A line break alone must never turn a goal or a team result into a claim.
function excludedSectionLines(lines) {
  const excluded = new Set();
  let blocked = false;
  for (const [index,raw] of lines.entries()) {
    const line = raw.trim();
    if (isHeading(line) || range.test(line) || /^(?:technical |core )?skills:\s*\S/i.test(line)) blocked = false;
    if (/^(?:(?:my )?(?:career |professional )?(?:objectives?|goals?|aspirations?)|skills (?:to (?:learn|develop)|in progress|gaps?)|(?:currently )?(?:studying|learning|pursuing)|(?:no|without|limited|zero) (?:prior )?(?:knowledge|experience|exposure)(?: with| in| of| to)?|(?:job |role )?requirements|team (?:milestones|achievements|results)|responsibilities of others?|responsibilities of other team members)[:\s]*$/i.test(line) ||
        (line.endsWith(':') && uncertain.test(line))) blocked = true;
    if (blocked) excluded.add(index);
  }
  return excluded;
}

export function tailorResume(source, description, title, company, record, selection) {
  const { lines, refs, joins } = reflow(source);
  if (!lines.length) throw new Error('No readable resume text was found. Paste your resume text instead.');
  if (joins) record('Rejoined ' + joins + ' wrapped ' + (joins === 1 ? 'line.' : 'lines.'),
    refs.filter(group=>group.length > 1).map(refs=>({refs})));
  const { breakdown } = scoreResume(lines.join('\n'), description, title);
  const terms = breakdown.filter(item => item.kind === 'skill');
  const unverifiedSkills = terms.filter(item => !item.evidence).map(item => item.skill);
  const signer = signature(lines,title,company);
  const header = {refs:refs[0]};
  const profileLine = line => line.length <= 240 && years.test(line) && canUse(line)
    && !action.test(line) && !/\b(?:requirements?|must|mandatory|required|desired|minimum|candidates?|team of|hiring)\b/i.test(line)
    && (/^\d{1,2}\+?\s+years? (?:of experience|in |working )/i.test(line) ||
      role.test(line) && /^[\p{L} /+\-]{2,64} with \d{1,2}\+? years? /iu.test(line));
  // A pasted paragraph can have a profile and several separate examples.
  // Keep any ambiguous text together rather than splitting a qualification.
  const split = [];
  for (let i = lines.length-1; i >= 0; i--) {
    const line = lines[i];
    if (bullet.test(line) || line.length > 1200 || !canUse(line)) continue;
    const parts = line.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
    if (parts.length < 2 || lines.length+parts.length > 2000 ||
        !(profileLine(parts[0]) || action.test(parts[0])) || !parts.slice(1).every(part => action.test(part))) continue;
    lines.splice(i,1,...parts);
    split.push({refs:refs[i]});
    refs.splice(i,1,...parts.map(()=>refs[i]));
  }
  if (split.length) record('Separated work examples in ' + split.length + (split.length === 1 ? ' paragraph.' : ' paragraphs.'),split);
  const excluded = excludedSectionLines(lines);
  // A surname can be a product name. Do not turn a header into a skill.
  if (signer) excluded.add(0);
  const profile = lines.slice(0,12).map((line,i)=>({body:line.replace(bullet,'').trim(),refs:refs[i]})).find((row,i)=>{
    if (excluded.has(i) || !profileLine(row.body)) return false;
    const next = lines.slice(i+1).find(line=>line.trim());
    return /[.!?]$/.test(row.body) || !next || isHeading(next.trim()) || bullet.test(next) || range.test(next);
  });
  const {priority, lists, focus} = findSkills(lines,refs,terms,description,excluded);
  const matchedSkills = [...priority.keys()];
  const requested = jobLanguage(description,priority);
  for (const link of focus) link.label = equivalentLabel(requested,link.term,link.label);
  const reordered = [];
  const translated = new Set();
  let size = lines.join('\n').length;
  for (const list of lists) {
    const ordered = skillLine(list,priority);
    if (ordered !== lines[list.index]) {
      lines[list.index] = ordered;
      reordered.push({...list,term:matchedSkills.find(term=>list.names.includes(term))});
    }
    const labels = list.terms.map((label,i)=>{
      const term = list.names[i];
      if (translated.has(term) || list.names.indexOf(term)!==list.names.lastIndexOf(term)) return label;
      return equivalentLabel(requested,term,label);
    });
    const aligned = skillLine(list,priority,labels);
    if (aligned===ordered || size+aligned.length-ordered.length>100000) continue;
    lines[list.index] = aligned;
    size += aligned.length-ordered.length;
    labels.forEach((label,i)=>{
      if (label===list.terms[i]) return;
      translated.add(list.names[i]);
      record('Matched “'+list.terms[i]+'” to the posting’s wording “'+label+'”.',[{term:list.names[i],refs:list.refs}]);
    });
  }
  if (reordered.length) record('Prioritized matching terms in ' + reordered.length + ' skill ' + (reordered.length === 1 ? 'list.' : 'lists.'),reordered);
  const { moved, examples } = prioritizeWork(lines, refs, priority, description, title, excluded);
  if (moved.length) record('Moved ' + moved.length + ' relevant ' + (moved.length === 1 ? 'example' : 'examples') + ' up within the same role.',moved);
  alignWork(lines,examples,requested,record);
  const best = new Map();
  for (const row of examples) {
    if (!best.has(row.body)) best.set(row.body,row);
    if (best.size === 8) break;
  }
  const distinct = [...best.values()];
  const candidates = distinct.map(row=>row.body);
  // Reconstruct from the original input, never from text generated by a model.
  if (selection !== undefined && (!Array.isArray(selection) || selection.length !== 2 ||
      new Set(selection).size !== 2 || selection.some(i=>!Number.isInteger(i) || i<0 || i>=candidates.length))) {
    throw new Error('Invalid selection of work examples.');
  }
  const proofs = selection ? selection.map(i=>distinct[i]) : distinct.slice(0,3);
  summarize(lines,proofs[0],focus,record,signer);
  return { resumeText:lines.join('\n'), matchedSkills, unverifiedSkills, focus, proofs, signer, header, profile, candidates };
}
