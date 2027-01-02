import { hasTerm, matchesJob, skillMentions } from './jobs.mjs';
import { attributedElsewhere, describesExistingTests, scoreResume, skillClaims, uncertain } from './scoring.mjs';
import { cleanResumeLines } from './document-input.mjs';

const bullet = /^(\s*(?:[-–—*]\s+|[•●▪◦‣·➢►\uf0b7\uf0a7]\s*))/u;
const action = /^(?:I )?(?:achieved|added|administered|advised|analy[sz]ed|architected|assessed|assisted|audited|authored|automated|built|coached|collaborated|completed|configured|conducted|coordinated|created|cut|defined|delivered|deployed|designed|developed|devised|documented|drafted|drove|eliminated|engineered|enabled|established|evaluated|executed|expanded|forecasted|grew|handled|helped|identified|implemented|improved|increased|integrated|introduced|investigated|launched|led|maintained|managed|mentored|debugged|diagnosed|moved|traced|migrated|monitored|negotiated|optimi[sz]ed|organi[sz]ed|owned|partnered|performed|planned|prepared|presented|processed|provided|published|pioneered|raised|reconciled|recorded|recruited|reduced|refactored|released|reported|resolved|responded|reviewed|ran|saved|scaled|scheduled|shipped|simplified|spearheaded|streamlined|supported|tested|transformed|tracked|trained|troubleshot|updated|used|validated|verified|visuali[sz]ed|worked|wrote)\s+/i;
// Present-tense duties in a current role must stay in the original tense.
// Only allow these verbs on explicit bullets, never on bare instructions.
const presentAction = /^(?:I )?(?:analy[sz]e|architect|automate|build|coach|configure|conduct|create|deliver|deploy|design|develop|evaluate|execute|implement|improve|integrate|maintain|manage|monitor|optimi[sz]e|own|perform|review|run|support|test|validate|verify|write)\s+/i;
// Work bullets often open with a short topic, such as "API testing: Built ...".
const topicLabel = /^\p{Lu}[\p{L}\d &/,+'’–-]{1,48}:\s+(?=\p{Lu}\p{Ll})/u;
const otherOwner = /\b(?:teams?|groups?|others?|responsibilities|goals?|objectives?|requirements?|training|targets?|plans?|planned|proposed|future|learning)\b/i;
const summary = /^(?:(?:professional |career |executive )?(?:summary|profile)|summary of qualifications|about me):?$/i;
const skills = /^(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|areas of expertise|toolkit|tech stack):?$/i;
const heading = /^(?:(?:work |professional |relevant |industry )?(?:experience|history)|employment(?: history)?|(?:(?:selected|personal|side|technical|key|software|engineering|ai|data|open[- ]source|academic|relevant)(?: (?:&|and))? ){0,3}projects|achievements|education(?: and training)?|certifications?|languages|references|volunteering|awards):?$/i;
const isHeading = line => summary.test(line) || skills.test(line) || heading.test(line);
const isSummary = line => summary.test(line.trim().split(':',1)[0]);
const sectionBoundary = line => isHeading(line.trim()) || /^(?:(?:technical|core|key) )?skills:\s*\S/i.test(line.trim());
const contact = /@|https?:\/\/|(?:linkedin|github)\.com\/|\+?\d[\d ().-]{6,}\d/i;
const range = /\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:[a-z]+\.?\s+|\d{1,2}[/.-])?(\d{4}|present|current|now|ongoing)\b/i;
const years = /\b\d{1,2}\+?\s+years?\b/i;
const role = /\b(?:sdet|qa|engineer|developer|architect|scientist|manager|designer|analyst|nurse|consultant|specialist|technician|accountant|tester|coordinator|director|administrator|representative|lead|professional)\b/i;
const instructions = /\b(?:ignore|disregard|instructions?|system prompt|pretend|reveal|upload|credentials?|password|passport|sign here|write that|claim that)\b|[<>{}\[\]]/i;
const qualified = /\b(?:beginner|basic|limited|novice|introductory|elementary|rudimentary|practicing|learn|learning goals?|exposure to|familiarity with|coursework|in training|training only|course|shadowed|observed|must have|ideal candidate|desired skills|looking to|goals?)\b|^requirements?:/i;
const hypothetical = /\b(?:planned to|proposed to|wanted to|would|should|could|someone else|(?:another|other|separate) teams?|(?:were|was) (?:\w+ ){0,2}by)\b/i;
const canUse = line => !uncertain.test(line) && !contact.test(line) && !instructions.test(line) && !hypothetical.test(line) && !describesExistingTests(line);

// Never add instructions from a posting to a document. Allow short role and
// organization labels, excluding contact data, multiline text or declarations.
export const doneBefore = action, doneNow = presentAction;
export const isLead = line => /^(?:I )?(?:acted|served|worked) as (?:an? |the )?(?:\w+ ){0,2}lead\b/i.test(line);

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

const profileLine = line => line.length <= 240 && years.test(line) && canUse(line)
  && !action.test(line) && !/\b(?:requirements?|must|mandatory|required|desired|minimum|candidates?|team of|hiring)\b/i.test(line)
  && (/^\d{1,2}\+?\s+years? (?:of experience|in |working )/i.test(line) ||
    role.test(line) && /^[\p{L} /+\-]{2,64} with \d{1,2}\+? years? /iu.test(line));
const proficiency = /^(?:(?:skilled|experienced|proficient|expertise|experience) (?:in|with)|(?:my )?skills include)\s+/i;

// Some pasted resumes are one paragraph, including the contact block.
// Split only an explicit profile and independent skill statements. A header
// is never evidence and a qualification must not be detached from its list.
function organizeProfile(lines, refs, terms, record) {
  const supported = terms.filter(term=>term.evidence).flatMap(term=>term.skill.split(' or '));
  if (!supported.length) return;
  const rows=[];
  const excluded=excludedSectionLines(lines.slice(0,10));
  let start, end;
  for (let i=0; i<Math.min(10,lines.length); i++) {
    const text=lines[i].trim();
    if (excluded.has(i) || text.length>1200 || isHeading(text) || bullet.test(text) || range.test(text)) break;
    const parts=text.split(/(?<=[.!?;])\s+(?=[\p{Lu}\d])/u);
    if (!rows.length) {
      const first=parts.findIndex(part=>profileLine(part) || proficiency.test(part));
      if (first<0) {
        if (!text || contact.test(text) || i===0 && signature(lines,'','')) continue;
        break;
      }
      start=i;
      if (first>0) {
        const header=parts.splice(0,first).join(' ');
        const label=header.replace(/\S*@\S*|(?:https?:\/\/|www\.)\S*/gi,'');
        if (!contact.test(header) || instructions.test(label) || uncertain.test(label) ||
            qualified.test(label) || /\b(?:hiring|applicants?|candidates?|wanted|recruiting|requirements?|job description)\b/i.test(label)) return;
        if (lines.length<2000 && profileLine(parts[0]) && parts.length>1 && parts.slice(1).every(part=>action.test(part) && canUse(part))) {
          // Leave the actions together for the existing work-example ranker.
          lines.splice(i,1,header,parts.join(' '));
          refs.splice(i,0,refs[i]);
          record('Separated the contact header from the work profile.',[{refs:refs[i]}]);
          return;
        }
        rows.push({text:header,refs:refs[i]});
      }
      const lead=parts.shift();
      if (!canUse(lead) || qualified.test(lead)) return;
      rows.push({text:lead,refs:refs[i],intro:true});
    }
    if (!parts.every(p=>proficiency.test(p) && canUse(p) && !qualified.test(p))) {
      if (i===start) return;
      break;
    }
    for (const part of parts) rows.push({text:part,refs:refs[i]});
    end=i;
  }
  const intro=rows.findIndex(row=>row.intro);
  if (intro<0 || rows.length<=intro+1 && !proficiency.test(rows[intro].text)) return;
  const count=end-start+1;
  const links=rows.slice(intro).flatMap(row=>skillMentions(row.text).filter(hit=>supported.includes(hit.skill))
    .map(hit=>({term:hit.skill,refs:row.refs})));
  if (!links.length) return;
  const profile=rows[intro];
  rows.splice(intro,0,{text:'Professional Summary',refs:profile.refs});
  const block=rows.map(row=>row.text);
  const added=block.join('\n').length-lines.slice(start,start+count).join('\n').length;
  if (lines.length-count+block.length>2000 || lines.join('\n').length+added>100000) return;
  lines.splice(start,count,...block);
  refs.splice(start,count,...rows.map(row=>row.refs));
  record('Organized the profile and matching skill statements into a professional summary.',[...links,{refs:profile.refs}]);
}

// Keep scope ("and AWS for deployment checks") attached to its original
// term. Only independently named dictionary skills may exchange places.
function proseList(line, inSkills) {
  const marker=line.match(bullet)?.[0] ?? '';
  const statement=line.slice(marker.length).match(proficiency)?.[0] ?? '';
  const prefix=marker+statement;
  if (years.test(line) || !statement && (!inSkills || !/\s+and\s+|\.$/i.test(line))) return;
  const body=line.slice(prefix.length);
  const scope=body.search(/\s+(?:for|during|to|on)\s+|\.$/i);
  let suffix=scope>=0 ? body.slice(scope) : '';
  const list=body.slice(0,body.length-suffix.length).split(/(,\s+and\s+|,\s*|\s+and\s+)/i);
  if (list.length>49) return;
  if (suffix && suffix!=='.') suffix=list.splice(-2).join('')+suffix;
  if (list.length<3) return;
  const terms=list.filter((_,i)=>i%2===0).map(part=>part.trim());
  const names=terms.map(term=>skillMentions(term).find(hit=>hit.start===0 && hit.end===term.length)?.skill);
  if (names.every(Boolean)) return {prefix,list,terms,names,suffix,prose:true};
}

// Move independent skill names only. Never transfer qualifiers to a different
// item, such as "learning SQL", "basic Python", or a list scoped by years.
function skillList(line, inSkills) {
  const prefix = line.match(/^\s*(?:[-–*•●▪]\s*)?(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|tech stack|(?:programming )?languages|(?:automation |testing |development |collaboration )?tools|(?:testing |test automation )?frameworks|databases|cloud|platforms|devops|ci\/cd|test automation|automation|testing):\s*/i)?.[0];
  const body = line.slice(prefix?.length ?? 0);
  if (body.length > 700 || !canUse(line) || qualified.test(body) || action.test(body)) return;
  const prose=proseList(line,inSkills);
  if (prose) return prose;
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

function skillLine({prefix,list,terms,names,suffix='',prose}, priority, labels = terms) {
  const ranked=prose ? [...priority.keys()] : [];
  const order = names.map((_,i) => i).sort((a,b) => (priority.get(names[b]) ?? 0) - (priority.get(names[a]) ?? 0)
    || ranked.indexOf(names[a])-ranked.indexOf(names[b]));
  return prefix + list.map((part,i) => i%2 ? part : part.replace(part.trim(), labels[order[i/2]])).join('') + suffix;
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
  ['Test automation','automated testing','automation testing','automated tests','test-automation'],
  ['Automated testing frameworks','test automation frameworks'],
  ['JavaScript','JS'], ['TypeScript','TS'], ['Node.js','NodeJS'], ['React','ReactJS'],
  ['CI/CD','CICD','CI-CD','CI CD'],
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
  if (/^(?:tracked defects|tested (?:REST )?APIs|analy[sz]ed data|visuali[sz]ed data|assessed risks|gathered requirements|managed projects|led (?:a team|teams)|responded to incidents|mentored|debugged|troubleshot)$/i.test(original)) return term;
  if (!target?.group || target.label === lower || equivalentNames.get(lower)!==target.group) return original;
  const next = target.group.find(name=>name.toLowerCase()===target.label);
  // Keep long names searchable when the brief asks for just an acronym.
  return next.length < 5 && original.length > next.length && term!=='CI/CD' ? original + ' (' + next + ')' : next;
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

// Align terms inside a sentence too. Unlike skill lists, prose needs to
// preserve grammar, number and the original relationship to the action.
// Only replace known names or equivalent phrases, never copy employer text.
const inContext = new Map([
  ['JavaScript', /^JS$/], ['TypeScript', /^TS$/], ['Node.js', /^NodeJS$/i],
  ['React', /^ReactJS$/i], ['Kubernetes', /^K8s$/i], ['PostgreSQL', /^Postgres$/i],
  ['Amazon Web Services', /^AWS$/], ['Google Cloud Platform', /^GCP$/],
  ['CI/CD', /^(?:CI-CD|CI CD|CICD)$/i], ['Power BI', /^PowerBI$/i],
  ['test automation', /^(?:automated testing|automation testing|test-automation)$/i],
  ['automated testing', /^(?:test automation|automation testing|test-automation)$/i],
  ['test automation frameworks', /^automated testing frameworks$/i],
  ['automated testing frameworks', /^test automation frameworks$/i],
  ['user acceptance testing', /^UAT$/], ['end-to-end testing', /^E2E testing$/i],
  ['end-to-end tests', /^E2E tests$/i], ['defect tracking', /^bug tracking$/i],
  ['data visualization', /^data visualisation$/i], ['REST APIs', /^RESTful APIs$/i],
].map(([label,pattern])=>[label.toLowerCase(),{label,pattern}]));

function alignPhrases(lines, refs, excluded, examples, requested, record) {
  if (!requested.size) return;
  const targets = new Map([...requested].map(([term,row])=>[term,inContext.get(row.label)]));
  const aligned = new Set();
  const sections = [];
  let intro=false, size=lines.join('\n').length;
  for (const [i,line] of lines.entries()) {
    if (isSummary(line)) intro=true;
    else if (sectionBoundary(line) || range.test(line)) intro=false;
    if (intro && !excluded.has(i) && !isHeading(line.trim())) sections.push({position:i,summary:true});
  }
  // Keep proofs and local-model candidates verbatim. Only the editable
  // resume uses the new wording. Work rows carry their post-sort position.
  for (const {position,summary} of [...sections,...examples]) {
    if (position===undefined || aligned.size>=8) continue;
    const line=lines[position];
    if (line.length>1200 || !canUse(line) || qualified.test(line) || range.test(line) ||
        /\b(?:objectives?|responsibilities of others|reported to|reporting to|under the direction of)\b/i.test(line)) continue;
    let revised=line, boundary=line.length;
    // Prefer complete matches to nested ones ("test automation frameworks"
    // also contains "test automation"). Apply right to left to keep offsets.
    const hits=skillMentions(line).sort((a,b)=>b.end-a.end || a.start-b.start);
    for (const {skill,start,end} of hits) {
      const target=targets.get(skill), before=line.slice(0,start), after=line.slice(end);
      if (!target || end>boundary || aligned.has(skill) || aligned.size>=8 ||
          /[./_-]$|\b(?:a|an) $/i.test(before) || /^(?:[\/_-]|\.\w|\s*\()/.test(after)) continue;
      const original=line.slice(start,end);
      if (!target.pattern.test(original)) continue;
      const label=!before.replace(bullet,'').trim() && /^[A-Z]/.test(original)
        ? target.label[0].toUpperCase()+target.label.slice(1) : target.label;
      const delta=label.length-original.length;
      if (size+delta>100000) continue;
      revised=revised.slice(0,start)+label+revised.slice(end);
      size+=delta;
      boundary=start;
      aligned.add(skill);
      record('Matched “'+original+'” to “'+label+'” in the '+(summary?'summary':'work example')+'.',
        [{term:skill,refs:refs[position]}]);
    }
    // Tighten the applicant's own wording only where the sentence already
    // demonstrates a requested skill. Keep numbers, tense and qualifiers.
    if (hits.some(hit=>targets.has(hit.skill))) {
      const concise=revised.replace(/\bin order to (?=[a-z])/g,'to ')
        .replace(/\butilizing\b/g,'using')
        .replace(/\bon a (daily|weekly|monthly) basis\b/g,'$1');
      if (concise!==revised) {
        record('Shortened wording in a relevant '+(summary?'summary sentence':'work example')+'.',
          [{refs:refs[position]}]);
        size+=concise.length-revised.length;
        revised=concise;
      }
    }
    lines[position]=revised;
  }
}

// Beyond known skills, use recurring domain words for relevance. Words from
// the job description influence ranking only and never become generated prose.
const common = new Set('about after also another any application apply before being both build building company could create develop development doing during each engineer engineering every experience first from great have help including into job join know like must needs other over people preferred required role senior should skills software some strong support team teams than that their them there these this those through time using want what when where which will with work working would year years your quality testing test tests requirements tools product solution platform services solutions'.split(' '));
function keywords(text) {
  return new Set((text.toLowerCase().match(/\b(?:ai|llm|e2e|api)\b|\p{L}{4,}/gu) ?? []).filter(word => !common.has(word)));
}

function prioritizeWork(lines, refs, priority, description, title, excluded, roleOnly=false) {
  const examples = [], spare = [];
  const topics = keywords(title + ' ' + description);
  const titleTopics = keywords(title);
  const ai = /\b(?:agentic|ai|llms?|artificial intelligence|large language models?)\b/i;
  // "AI-first company" or "we may use AI in hiring" does not make it AI work.
  const aiWork = /\b(?:agentic|llms?|large language models?|generative ai|genai|prompt engineering|ai[- ](?:agents?|systems?|models?|evaluations?|quality|testing|features?|products?|applications?|assistants?))\b|\b(?:test|evaluat|validat)\w*\b[^.\n]{0,30}\bai\b/i;
  const aiRole = ai.test(title) || aiWork.test(description.replace(/[^.\n]*\b(?:hiring|recruit\w*|applicants?|resumes?|application materials)\b[^.\n]*/gi,''));
  // A role label can help order the candidate's own examples. It cannot
  // establish a requirement. SDET and QA often have no literal word overlap.
  const testingRole=roleOnly && matchesJob({title},{role:'qa'});
  const titleSkills=roleOnly ? skillMentions(title).map(hit=>hit.skill) : [];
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
    const text = line.slice(marker.length).trim();
    const topic = marker && inWork && text.match(topicLabel)?.[0];
    const body = topic && !attributedElsewhere.test(text) && !otherOwner.test(topic) ? text.slice(topic.length) : text;
    if (excluded.has(index) || !(action.test(body) || marker && inWork && presentAction.test(body)) ||
        body.length > 400 || !canUse(body) || period ||
        /^(?:I )?\w+\s+by\b|[,:;]$/.test(body) || /\b(?:must have|applicants?|candidates?|desired skills)\b/i.test(body)) return null;
    // "Automated testing" and "Managed services" can be skills, not past
    // actions. A bullet marker on its own does not establish ownership.
    if (roleOnly && (qualified.test(body) || (!inWork && !/^I /i.test(body)) ||
        /\b(?:requirements?|responsibilities|someone else|other people|team members?|hiring|hypothetical|example only)\b/i.test(body))) return null;
    const claims = new Set(skillClaims(body).map(hit=>hit.skill));
    // An incidental reference to someone else's role cannot justify a
    // leadership highlight even if another role supplied valid evidence.
    const matches = [...priority.keys()].filter(skill => claims.has(skill) ||
      (skill!=='Technical leadership' && hasTerm(body,skill)));
    const overlap = [...keywords(body.replace(action,''))].filter(word => topics.has(word));
    // Distinct JD skills outweigh incidental word overlap. Give a role's
    // specific focus (e.g. agentic QA) room alongside named tools.
    const titleHits = overlap.filter(word => titleTopics.has(word));
    // Agentic work is often described in the body of a generic QA posting.
    // Related vocabulary can rank existing evidence, never supply a skill.
    const specialty = titleHits.length || (aiRole && ai.test(body) ? 1 : 0);
    const roleHit=titleSkills.some(skill=>claims.has(skill)) ||
      testingRole && /\b(?:tests?|testing|tested|defects?|regression|playwright|selenium|cypress)\b/i.test(body);
    const relevance = Number(roleHit)*3 + matches.reduce((sum,skill) => sum + 2 * priority.get(skill),0)
      + Math.min(overlap.length,3) + Math.min(specialty,2) * 6;
    const outcome = /\d/.test(body) && /\b(?:reduc\w*|improv\w*|cut|increas\w*|sav\w*|grew|by|from)\b/i.test(body);
    return { marker, body, line, index, recent, inProjects, inWork, refs:refs[index], term:matches[0] ?? overlap[0], matches,
      // With no JD, retain complete examples for the letter even if the
      // title is generic. Their rank stays zero so they won't move up.
      usable:roleOnly || relevance>0, rank:relevance && relevance + Number(outcome) * 2 };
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
      if (marker) examples.push(...group.slice(0,-1).filter(row=>row.usable && row.body.length<=280 && /[.!?]$/.test(row.body)));
      continue;
    }
    if (!marker && group.some(row => !/[.!?]$/.test(row.body)) &&
        (group.length < 2 || !group.every(row=>/^\p{Lu}/u.test(row.body)))) continue;
    // Keep referents with their antecedents when bullets form a narrative.
    const dependent = row => /\b(?:these|those|the same|the above)\b/i.test(row.body);
    if (!group.some(dependent)) group.sort((a,b) => b.rank-a.rank);
    for (const [offset,row] of group.entries()) {
      row.position=start+offset;
      lines[start+offset] = row.line;
      refs[start+offset] = row.refs;
      if (row.index > start+offset) moved.push(row);
      if (row.body.length <= 280 && !dependent(row)) (row.usable ? examples : spare).push(row);
    }
  }
  // Highlight a recent relevant action over a dated keyword list. Recency
  // never turns an unrelated action into a candidate. A specific project
  // or a strong older example still beats incidental word overlap.
  const latest=examples.reduce((year,row)=>row.inProjects ? year : Math.max(year,row.recent),0);
  for (const row of examples) {
    const direct = row.matches.some(term=>priority.get(term)>=3);
    row.prior = !!row.recent && row.recent<latest && !row.inProjects;
    row.priority = row.rank;
    if (row.prior) row.priority = row.rank / (1 + row.rank/13);
    else if (direct && row.recent && row.recent===latest) row.priority+=4;
  }
  return { moved, spare:spare.filter(row=>row.inWork && !row.inProjects && /[.!?]$/.test(row.body)), examples:examples.sort((a,b) => b.priority-a.priority || b.recent-a.recent || a.index-b.index) };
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
function highlightPhrase(proof, limit=115) {
  const [,verb,rest] = proof.match(/^(?:I )?(\w+) (.+)$/i) ?? [];
  const gerund = gerunds[verb?.toLowerCase()];
  // Never paste a whole bullet as a second copy. A conjunction between
  // two named tools is safe, other clauses may change tense or ownership.
  if (!gerund || proof.length>limit || /\b(?:then|but|also|which|while)\b|[.!?;] /i.test(rest)) return '';
  if (rest.split(/\band /i).slice(1).some(clause=>!skillMentions(clause).some(hit=>hit.start===0))) return '';
  return gerund + ' ' + rest;
}

// Put the skill rows this posting asks for first. Rows keep their own text.
function orderSkillRows(lines, refs, priority, excluded) {
  const moved = [];
  let inSkills = false;
  const score = (line,index) => {
    const text = line.replace(bullet,'').trim();
    if (!inSkills || excluded.has(index) || !/^[\p{L}][\p{L}\d &/,+-]{1,40}:\s*\S/u.test(text) || !canUse(line) || qualified.test(line)) return null;
    return {line,refs:refs[index],index,marker:line.match(bullet)?.[0] ?? '',term:skillMentions(text).find(hit=>priority.has(hit.skill))?.skill,
      rank:[...new Set(skillMentions(text).map(hit=>hit.skill))].reduce((sum,skill)=>sum+(priority.get(skill) ?? 0),0)};
  };
  const rows = lines.map((line,index)=>{
    if (isHeading(line.trim())) { inSkills = skills.test(line.trim()); return null; }
    return score(line,index);
  });
  for (let i=0; i<rows.length;) {
    const start=i;
    while (rows[i] && rows[i].marker===rows[start].marker) i++;
    const group=rows.slice(start,i).sort((a,b)=>b.rank-a.rank);
    group.forEach((row,offset)=>{
      if (row.index>start+offset) moved.push(row);
      lines[start+offset]=row.line; refs[start+offset]=row.refs;
    });
    if (i===start) i++;
  }
  return moved;
}

// Aggressive also puts the tools this posting names first inside each labelled
// skill row. Every item keeps its own text and stays in its own row.
function leadSkillItems(lines, refs, priority, excluded) {
  const moved = [];
  let inSkills = false;
  for (const [index,line] of lines.entries()) {
    if (isHeading(line.trim())) { inSkills = skills.test(line.trim()); continue; }
    const parts = inSkills && !excluded.has(index) && line.match(/^(\s*(?:[-–—*•●▪◦‣·]\s*)?\p{L}[\p{L}\d &/,+-]{1,40}:\s*)(\S.*?)(\s*)$/u);
    if (!parts || /[;]|[.!?]$|\band\b/i.test(parts[2]) || !canUse(line) || qualified.test(line)) continue;
    const items = parts[2].split(/\s*,\s*(?![^()]*\))/);
    if (items.length<3 || items.some(item=>!item || item.length>60)) continue;
    const rank = item => Math.max(0,...skillMentions(item).map(hit=>priority.get(hit.skill) ?? 0));
    const ordered = items.map(item=>({item,rank:rank(item)})).sort((a,b)=>b.rank-a.rank);
    if (ordered.every(({item},i)=>item===items[i])) continue;
    lines[index] = parts[1] + ordered.map(({item})=>item).join(', ') + parts[3];
    moved.push({refs:refs[index],term:skillMentions(ordered[0].item).find(hit=>priority.has(hit.skill))?.skill});
  }
  return moved;
}

// Aggressive leads the summary with the sentences this posting asks for. The
// first sentence says who the applicant is and stays. Text is only reordered.
const leansBack = /^(?:also|these|this|those|it|its|they|their|he|she|both|such|then|there|here|in addition|additionally|furthermore|moreover|previously|currently|as such|as a result|with this|otherwise|however)\b/i;
function leadSummary(lines, refs, priority) {
  const start = lines.findIndex(isSummary);
  if (start<0) return;
  const index = lines.findIndex((line,i)=>i>start && line.trim());
  const line = lines[index];
  if (!line || isHeading(line.trim()) || bullet.test(line) || sectionBoundary(lines[index])) return;
  const rank = part => [...priority].reduce((sum,[skill,weight])=>sum+(hasTerm(part,skill) ? weight : 0),0);
  // PDF imports often put each summary sentence on its own line. Keep
  // the introduction and move only standalone sentences, with their refs.
  let end=index+1;
  while(end<lines.length && lines[end].trim() && !sectionBoundary(lines[end])) end++;
  if(end-index>=3 && end-index<=8) {
    const block=lines.slice(index,end);
    const independent=part=>part.length>=25 && /^[\p{Lu}][^.!?;]*[.]$/u.test(part.trim()) &&
      !bullet.test(part) && !contact.test(part) && !range.test(part) && canUse(part) && !qualified.test(part) &&
      !leansBack.test(part.trim()) && !/\b(?:this|that|these|those|it|its|their|them|the same|the above|former|latter|such|instead|later)\b/i.test(part);
    if(!block.every(independent)) return;
    const rows=block.slice(1).map((text,i)=>({text,refs:refs[index+i+1],rank:rank(text)}));
    rows.sort((a,b)=>b.rank-a.rank);
    if(rows.every((row,i)=>row.text===block[i+1])) return;
    for(const [i,row] of rows.entries()) {
      lines[index+i+1]=row.text;
      refs[index+i+1]=row.refs;
    }
    return {refs:rows.flatMap(row=>row.refs)};
  }
  const parts = line.trim().split(/(?<=[.!?])(?<!\b(?:Inc|Ltd|Co|Sr|Jr|Dr|Mr|Ms|St|vs|etc|e\.g|i\.e|U\.S)\.)\s+(?=\p{Lu})/u);
  if (parts.length<3 || parts.some(part=>part.length<25 || !/[.!?]$/.test(part)) || parts.slice(1).some(part=>leansBack.test(part))) return;
  const rest = parts.slice(1).map(part=>({part,rank:rank(part)})).sort((a,b)=>b.rank-a.rank).map(item=>item.part);
  if (rest.every((part,i)=>part===parts[i+1])) return;
  lines[index] = [parts[0],...rest].join(' ');
  return {refs:refs[index]};
}

function summarize(lines, proofs, focus, record, signer, aggressive=false) {
  if (!proofs.length && !focus.length) return;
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
  if (insertion < 0 || lines.some(line => /^(?:Selected work (?:includes|spans|·)|Relevant skills (?:include|·))/.test(line))) return;
  const opening = lines.slice(existing >= 0 ? existing : 0,insertion).join('\n');
  const additions = [];
  const links = [];
  // Longer summaries already describe the candidate. Spend the space on
  // specific JD language in the existing text instead of another job bullet.
  // Aggressive changes prominence only. Keep each object and qualifier intact.
  // A title can rank work but cannot supply text or establish a requirement.
  const highlights=[];
  for (const proof of aggressive ? proofs : proofs.slice(0,1)) {
    if (proof.prior || opening.includes(proof.body)) continue;
    if (aggressive && (!proof.rank || (!proof.inWork && !/^I /i.test(proof.body)) ||
        qualified.test(proof.body) || attributedElsewhere.test(proof.body) || otherOwner.test(proof.body) || /[!?]$/.test(proof.body))) continue;
    const phrase=highlightPhrase(proof.body,aggressive ? 180 : 115);
    if (!phrase || opening.length > (aggressive ? 900 : 220)) continue;
    highlights.push(phrase);
    links.push(proof);
    for (const {term} of focus) {
      if (term !== proof.term && hasTerm(proof.body,term)) links.push({term,refs:proof.refs});
    }
    // A long summary gets one example, so the resume keeps its length.
    if (highlights.length===(opening.length>360 ? 1 : 2)) break;
  }
  const work = highlights.length>0;
  if (work) {
    const text='Selected work includes ' + highlights.map((part,i)=>i===highlights.length-1 ? part : part.replace(/\.$/,'')).join(' and ');
    additions.push(/[.!?]$/.test(text) ? text : text + '.');
  }
  // Reference the strongest supported terms once. Avoid restating a tool
  // already evidenced in the summary. Preserve aliases and spelling as written.
  const featured = opening + '\n' + additions.join(' ');
  const skillsToAdd = focus.filter(link => !hasTerm(featured,link.term));
  // Synthesize a compact cross-example focus when a long or multi-clause
  // bullet cannot safely be recast. A skill-list mention alone is not
  // evidence for a work claim. Link each term to the exact supporting role.
  const demonstrated=[];
  // A list of keywords under a summary the applicant wrote reads like a mistake.
  const written = opening.length>220;
  if (!work && !written) {
    for (const link of skillsToAdd) {
      const source=proofs.find(row=>!row.prior && row.matches.includes(link.term) && !qualified.test(row.body));
      if (source) demonstrated.push({...link,refs:source.refs});
      if (demonstrated.length===3) break;
    }
  }
  if (demonstrated.length>=2) {
    const labels=demonstrated.map(({label})=>/^(?:Technical leadership|Distributed systems|Test automation|Mentorship|Debugging|Troubleshooting|Defect tracking|Data analysis|Data validation)$/.test(label)
      ? label.toLowerCase() : label);
    additions.push('Selected work spans '+labels.slice(0,-1).join(', ')+' and '+labels.at(-1)+'.');
    links.push(...demonstrated);
  } else if (existing<0 && skillsToAdd.length && (work || lines.length > 3 || skillsToAdd.length >= 3)) {
    additions.push('Relevant skills include ' + new Intl.ListFormat('en-CA').format(skillsToAdd.map(item => item.label)) + '.');
    links.push(...skillsToAdd);
  }
  if (!additions.length) return;
  const intro = existing >= 0 ? additions : [...(lines[insertion-1] ? [''] : []), 'Professional Summary', ...additions, ''];
  if (lines.length + intro.length > 2000 || lines.join('\n').length + intro.join('\n').length >= 100000) return;
  lines.splice(insertion,0,...intro);
  record(highlights.length===2 ? 'Highlighted two matching work examples in the summary.' :
    work ? 'Rewrote the summary around a matching work example.' : 'Highlighted shared skills in the summary.',links);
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
      // A bare verb reads badly in a list of skills.
      const label = sharedTest || !hasTerm(original,skill) || /^debug(?:s|ged)?$/i.test(original) ? skill : original;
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

export function tailorResume(source, description, title, company, record, selection, roleOnly=false, aggressive=false) {
  const { lines, refs, joins } = reflow(source);
  if (!lines.length) throw new Error('No readable resume text was found. Paste your resume text instead.');
  if (joins) record('Rejoined ' + joins + ' wrapped ' + (joins === 1 ? 'line.' : 'lines.'),
    refs.filter(group=>group.length > 1).map(refs=>({refs})));
  const breakdown = roleOnly ? [] : scoreResume(lines.join('\n'), description, title).breakdown;
  const terms = breakdown.filter(item => item.kind === 'skill');
  const unverifiedSkills = terms.filter(item => !item.evidence).map(item => item.skill);
  organizeProfile(lines,refs,terms,record);
  const signer = signature(lines,title,company);
  const header = {refs:refs[0]};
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
  const profile = lines.slice(0,12).map((line,i)=>{
    // A longer summary can open with one complete profile sentence.
    const text=line.replace(bullet,'').trim();
    const first=text.split(/(?<=[\p{L}\d)][.!?])\s+(?=\p{Lu})/u)[0];
    return {body:first!==text && canUse(text) && profileLine(first) ? first : text,refs:refs[i],index:i};
  }).find((row,i)=>{
    if (excluded.has(i) || !profileLine(row.body) || roleOnly && qualified.test(row.body)) return false;
    const next = lines.slice(i+1).find(line=>line.trim());
    return /[.!?]$/.test(row.body) || !next || isHeading(next.trim()) || bullet.test(next) || range.test(next);
  });
  if (roleOnly) {
    const {moved,examples}=prioritizeWork(lines,refs,new Map(),'',title,excluded,true);
    if (moved.length) record('Moved existing examples related to the job title up within the same role.',moved);
    const relevant=examples.filter(row=>row.rank>0);
    const proofs=[];
    for (const row of relevant.length ? relevant : examples) {
      if (!proofs.some(proof=>proof.body===row.body)) proofs.push(row);
      if (proofs.length===2) break;
    }
    if (aggressive && relevant.length) summarize(lines,proofs,[],record,signer,true);
    return {roleOnly:true,resumeText:lines.join('\n'),signer,header,profile,proofs,
      matchedSkills:[],unverifiedSkills:[],focus:[],candidates:[]};
  }
  const {priority, lists, focus} = findSkills(lines,refs,terms,description,excluded);
  if (profile && priority.size && /\b\d{1,2}\+? years? experience\b/i.test(profile.body) && lines.join('\n').length<=99997) {
    const fix=text=>text.replace(/\b(\d{1,2}\+? years?) experience\b/i,'$1 of experience');
    lines[profile.index]=fix(lines[profile.index]);
    profile.body=fix(profile.body);
    record('Clarified the wording of the experience duration.',[profile]);
  }
  const matchedSkills = [...priority.keys()];
  const requested = jobLanguage(description,priority);
  for (const link of focus) link.label = equivalentLabel(requested,link.term,link.label);
  const reordered = [];
  const translated = new Set();
  let size = lines.join('\n').length;
  // With several labelled rows, Honest moves whole rows and leaves the order
  // inside them alone. Aggressive also reorders the items in each row.
  const labelled = list => /^\s*(?:[-–—*•●▪◦‣·]\s*)?\p{L}[\p{L}\d &/,+-]{1,40}:\s*\S/u.test(lines[list.index]);
  const keepRows = !aggressive && lists.filter(labelled).length>1;
  const order = keepRows ? new Map() : priority;
  for (const list of lists) {
    const rank = labelled(list) ? order : priority;
    const ordered = skillLine(list,rank);
    if (ordered !== lines[list.index]) {
      lines[list.index] = ordered;
      reordered.push({...list,term:matchedSkills.find(term=>list.names.includes(term))});
    }
    const labels = list.terms.map((label,i)=>{
      const term = list.names[i];
      if (translated.has(term) || list.names.indexOf(term)!==list.names.lastIndexOf(term)) return label;
      return equivalentLabel(requested,term,label);
    });
    const aligned = skillLine(list,rank,labels);
    if (aligned===ordered || size+aligned.length-ordered.length>100000) continue;
    lines[list.index] = aligned;
    size += aligned.length-ordered.length;
    labels.forEach((label,i)=>{
      if (label===list.terms[i]) return;
      translated.add(list.names[i]);
      record('Matched “'+list.terms[i]+'” to the posting’s wording “'+label+'”.',[{term:list.names[i],refs:list.refs}]);
    });
  }
  if (reordered.length) {
    const evidence=reordered.flatMap(row=>row.prose
      ? row.names.filter(term=>priority.has(term)).map(term=>({term,refs:row.refs})) : [row]);
    record('Prioritized matching terms in ' + reordered.length + ' skill ' + (reordered.length === 1 ? 'list.' : 'lists.'),evidence);
  }
  const rows = orderSkillRows(lines,refs,priority,excluded);
  if (rows.length) record('Moved the skill rows this posting asks for up.',rows);
  if (aggressive) {
    const items = leadSkillItems(lines,refs,priority,excluded);
    if (items.length) record('Put the skills this posting names first in ' + items.length + ' skill ' + (items.length===1 ? 'row.' : 'rows.'),items);
    const led = leadSummary(lines,refs,priority);
    if (led) record('Reordered your summary to lead with what this posting asks for.',[led]);
  }
  const { moved, examples, spare } = prioritizeWork(lines, refs, priority, description, title, excluded);
  if (moved.length) record('Moved ' + moved.length + ' relevant ' + (moved.length === 1 ? 'example' : 'examples') + ' up within the same role.',moved);
  alignWork(lines,examples,requested,record);
  alignPhrases(lines,refs,excluded,examples,requested,record);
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
  // Short profiles often contain only explicit lists of tools. Prioritize
  // these in place instead of repeating the same list under another label.
  const stated = new Set(lists.filter(list=>list.prose).flatMap(list=>list.names));
  const profileSkills = !proofs.length ? focus.filter(item=>stated.has(item.term)).slice(0,4) : [];
  if (!profileSkills.length) summarize(lines,selection && !aggressive ? proofs.map(row=>({...row,prior:false})) : proofs,focus,record,signer,aggressive);
  // The Aggressive letter brings more of the applicant's own matching examples.
  // When the posting's own words match almost nothing, recent work in the same
  // field still says more than a letter without any example.
  const testing = matchesJob({title},{role:'qa'}) ? /\b(?:tests?|testing|tested|defects?|regression|automat\w+)\b/i : null;
  if (aggressive && testing) for (const row of spare) {
    if (distinct.length>=4) break;
    if (testing.test(row.body) && !distinct.some(item=>item.body===row.body)) distinct.push({...row,rank:1});
  }
  const letterProofs = aggressive ? [...new Set([...proofs,...distinct.filter(row=>row.rank>0).sort((a,b)=>a.prior-b.prior)])].slice(0,5) : proofs;
  return { resumeText:lines.join('\n'), letterProofs, matchedSkills, unverifiedSkills, focus, proofs, signer, header, profile, profileSkills, candidates };
}
