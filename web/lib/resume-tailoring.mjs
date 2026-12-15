import { hasTerm, skillMentions } from './jobs.mjs';
import { scoreResume, uncertain } from './scoring.mjs';

const bullet = /^(\s*(?:[-–—*]\s+|[•●▪◦‣]\s*))/u;
const action = /^(?:I )?(?:achieved|added|administered|analy[sz]ed|architected|assessed|authored|automated|built|coached|collaborated|completed|configured|conducted|coordinated|created|cut|defined|delivered|deployed|designed|developed|documented|drove|eliminated|enabled|established|evaluated|executed|expanded|grew|handled|helped|identified|implemented|improved|increased|integrated|introduced|investigated|launched|led|maintained|managed|mentored|migrated|monitored|optimi[sz]ed|organi[sz]ed|owned|partnered|performed|planned|prepared|provided|published|raised|reduced|refactored|released|resolved|reviewed|ran|saved|scaled|shipped|simplified|streamlined|supported|tested|trained|troubleshot|updated|used|validated|worked|wrote)\s+/i;
const summary = /^(?:(?:professional |career |executive )?(?:summary|profile)|summary of qualifications|about me):?$/i;
const skills = /^(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|areas of expertise|toolkit|tech stack):?$/i;
const heading = /^(?:(?:work |professional |relevant |industry )?(?:experience|history)|employment(?: history)?|(?:selected |personal )?projects|achievements|education(?: and training)?|certifications?|languages|references|volunteering|awards):?$/i;
const isHeading = line => summary.test(line) || skills.test(line) || heading.test(line);
const contact = /@|https?:\/\/|(?:linkedin|github)\.com\/|\+?\d[\d ().-]{6,}\d/i;
const range = /\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:[a-z]+ )?(?:\d{4}|present|current)\b/i;
const years = /\b\d{1,2}\+?\s+years?\b/i;
const role = /\b(?:sdet|qa|engineer|developer|architect|scientist|manager|designer|analyst|nurse|consultant|specialist|technician|accountant|tester|coordinator|director|administrator|representative|lead|professional)\b/i;
const instructions = /\b(?:ignore|disregard|instructions?|system prompt|pretend|reveal|upload|credentials?|password|passport|sign here|write that|claim that)\b|[<>{}\[\]]/i;

// Never add instructions from a posting to a document. Allow short role and
// organization labels, excluding contact data, multiline text or declarations.
export function plainLabel(value) {
  return typeof value === 'string' && value.length <= 240 && !contact.test(value) &&
    !instructions.test(value) && !years.test(value) && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|\bI (?:have|am|agree|certify)\b/iu.test(value)
    ? value.trim() : '';
}

function signature(lines, title, company) {
  // Use the first line only, never guess a name from an email or an employer.
  const first = lines[0].trim();
  const name = plainLabel(first.split(/\s*[|•]\s*/)[0].replace(/^(?:full )?name:\s*/i,''));
  if (name.length > 70 || role.test(name) || isHeading(name) || action.test(name) ||
      /\b(?:senior|junior|resume|curriculum|vitae|software|development|engineering|test|automation|technology|team|company|inc|llc|ltd|contact|candidate|summary|remote|experience|skills|data|quality|business)\b/i.test(name) ||
      [title,company].some(value => value.toLowerCase() === name.toLowerCase())) return '';
  if (!/^\p{Lu}[\p{L}\p{M}.'’\-]*(?: (?:\p{Lu}[\p{L}\p{M}.'’\-]*|van|de|del|da|von)){1,4}$/u.test(name)) return '';
  const header = lines.slice(0,5).join('\n');
  return /^(?:full )?name:/i.test(first) || contact.test(header) || lines.slice(1,4).some(line=>isHeading(line.trim()) || role.test(line)) ? name : '';
}

// Restore likely PDF line continuations, never a new section, bullet, contact
// line or job boundary. Preserve a compound word's original visible hyphen.
function reflow(text) {
  const lines = [];
  let joins = 0;
  for (const raw of text.trim().split(/\r\n?|\n/)) {
    const line = raw.trim();
    const prev = lines.at(-1) ?? '';
    const standaloneMarker = /^[-–—*•●▪◦‣]$/u.test(prev.trim());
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
      joins++;
    } else lines.push(raw.trimEnd());
  }
  return { lines, joins };
}

// Move independent skill names only. Never transfer qualifiers to a different
// item, such as "learning SQL", "basic Python", or a list scoped by years.
function skillLine(line, inSkills, priority) {
  const prefix = line.match(/^\s*(?:[-–*•●▪]\s*)?(?:(?:technical|core|professional|key) skills|skills|technologies|technical expertise|core competencies|tech stack|(?:programming )?languages|(?:automation |testing |development |collaboration )?tools|(?:testing |test automation )?frameworks|databases|cloud|platforms|devops|ci\/cd|test automation|automation|testing):\s*/i)?.[0];
  const body = line.slice(prefix?.length ?? 0);
  if (body.length > 700 || uncertain.test(body)) return line;
  const list = body.split(/([,;|•])/);
  if (list.length < 3 || list.length > 159) return line;
  const terms = list.filter((_,i) => i%2 === 0).map(part => part.trim());
  const independent = term => {
    const hit = skillMentions(term)[0];
    return hit?.start === 0 && hit.end === term.length ||
      (inSkills || prefix !== undefined) && /^[\p{L}\p{N}+#./-]+$/u.test(term);
  };
  if (!terms.every(independent)) return line;
  const weight = term => priority.get(skillMentions(term)[0]?.skill) ?? 0;
  terms.sort((a,b) => weight(b) - weight(a));
  return (prefix ?? '') + list.map((part,i) => i%2 ? part : part.replace(part.trim(), terms[i/2])).join('');
}

// Beyond known skills, use recurring domain words for relevance. Words from
// the job description influence ranking only and never become generated prose.
const common = new Set('about after also another any application apply before being both build building company could create develop development doing during each engineer engineering every experience first from great have help including into job join know like must needs other over people preferred required role senior should skills software some strong support team teams than that their them there these this those through time using want what when where which will with work working would year years your'.split(' '));
function keywords(text) {
  return new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(word => !common.has(word)));
}

function prioritizeWork(lines, shared, description, title) {
  const examples = [];
  const topics = keywords(title + ' ' + description);
  let moved = 0;
  const work = lines.map((line, index) => {
    const marker = line.match(bullet)?.[0] ?? '';
    const body = line.slice(marker.length).trim();
    if (!action.test(body) || body.length > 400 || uncertain.test(body) || instructions.test(body) ||
        contact.test(body) || range.test(body) || /^\w+\s+by\b|[,:;]$/.test(body)) return null;
    const matches = shared.filter(skill => hasTerm(body,skill));
    const overlap = [...keywords(body)].filter(word => topics.has(word)).length;
    const relevance = matches.length * 4 + Math.min(overlap,3);
    const outcome = /\d/.test(body) && /\b(?:reduc\w*|improv\w*|cut|increas\w*|sav\w*|grew|by|from)\b/i.test(body);
    return { marker, body, line, index, relevance, rank:relevance && relevance + Number(outcome) * 2 };
  });
  for (let i = 0; i < lines.length;) {
    if (!work[i]) { i++; continue; }
    const start = i;
    const marker = work[start].marker;
    while (work[i]?.marker === marker) i++;
    const group = work.slice(start,i);
    const before = lines[start-1] ?? '';
    const after = lines[i] ?? '';
    if (/:\s*$/.test(before) && !isHeading(before.trim()) ||
        [before,after].some(line => bullet.test(line) && line.match(bullet)[0] !== marker) ||
        after.trim() && !isHeading(after.trim()) && !/[.!?]$/.test(group.at(-1).body) && !range.test(after)) continue;
    if (!marker && group.some(row => !/[.!?]$/.test(row.body))) continue;
    group.sort((a,b) => b.rank-a.rank);
    for (const [offset,row] of group.entries()) {
      lines[start+offset] = row.line;
      if (row.index > start+offset) moved++;
      if (row.relevance && row.body.length <= 280) examples.push(row);
    }
  }
  return { moved, examples:examples.sort((a,b) => b.rank-a.rank) };
}

// A short, single-action example can be recast in the summary without
// changing its object. Leave complex clauses, qualifications and metrics intact.
const gerunds = {
  added:'adding', automated:'automating', built:'building', configured:'configuring', created:'creating',
  cut:'cutting', delivered:'delivering', deployed:'deploying', designed:'designing', developed:'developing',
  implemented:'implementing', improved:'improving', increased:'increasing', led:'leading', maintained:'maintaining',
  managed:'managing', migrated:'migrating', reduced:'reducing', tested:'testing', wrote:'writing',
};
function highlight(proof) {
  const [,verb,rest] = proof.match(/^(?:I )?(\w+) (.+)$/i) ?? [];
  const gerund = gerunds[verb?.toLowerCase()];
  const text = gerund && !/\b(?:and|then|but|also|which|while)\b|[.!?] /i.test(rest)
    ? 'Selected work includes ' + gerund + ' ' + rest : 'Selected work · ' + proof;
  return /[.!?]$/.test(text) ? text : text + '.';
}

function summarize(lines, proof, focus, changes) {
  if (!proof && !focus.length) return;
  const existing = lines.findIndex(line => summary.test(line.trim()));
  let insertion = existing + 1;
  if (existing >= 0) {
    if (years.test(lines[insertion] ?? '')) insertion++;
  } else {
    // Do not insert a section between an employer name and its first bullet.
    // For an unheaded resume, stop after the identity/contact block.
    insertion = lines.findIndex(line => isHeading(line.trim()) || /^(?:technical )?skills:/i.test(line));
    const firstWork = lines.findIndex(line => bullet.test(line) || action.test(line) || range.test(line));
    if (firstWork >= 0 && (insertion < 0 || firstWork < insertion)) {
      insertion = 0;
      while (insertion < firstWork && insertion < 7) {
        const line = lines[insertion];
        if (insertion && line && !contact.test(line) && !role.test(line)) break;
        insertion++;
      }
    }
  }
  if (insertion < 0 || lines.some(line => /^(?:Selected work (?:includes|·)|Relevant skills ·)/.test(line))) return;
  const work = proof && !lines.slice(existing >= 0 ? existing : 0,insertion).some(line => line.includes(proof));
  if (!work && (focus.length < 2 || lines.length <= 3)) return;
  const addition = work ? highlight(proof) : 'Relevant skills · ' + focus.slice(0,5).join(', ');
  const intro = existing >= 0 ? [addition] : [...(lines[insertion-1] ? [''] : []), 'Professional Summary', addition, ''];
  if (lines.length + intro.length > 2000 || lines.join('\n').length + intro.join('\n').length >= 100000) return;
  lines.splice(insertion,0,...intro);
  changes.push(work ? 'Highlighted a matching work example in the summary.' : 'Highlighted shared skills in the summary.');
}

export function tailorResume(resume, description, title, company, changes, selection) {
  const { lines, joins } = reflow(resume);
  if (joins) changes.push('Rejoined ' + joins + ' wrapped ' + (joins === 1 ? 'line.' : 'lines.'));
  const { breakdown } = scoreResume(lines.join('\n'), description, title);
  const terms = breakdown.filter(item => item.kind === 'skill');
  const unverifiedSkills = terms.filter(item => !item.evidence).map(item => item.skill);
  // Never add an inferred synonym or an entire list of alternatives.
  const seen = new Map();
  for (const line of lines) {
    if (uncertain.test(line) || contact.test(line) || instructions.test(line)) continue;
    for (const { skill, start, end } of skillMentions(line)) {
      if (!seen.has(skill)) seen.set(skill, line.slice(start,end));
    }
  }
  const priority = new Map();
  for (const item of terms.filter(item => item.evidence).sort((a,b) => b.weight-a.weight)) {
    for (const skill of item.skill.split(' or ')) {
      if (seen.has(skill) && !priority.has(skill)) priority.set(skill,item.weight);
    }
  }
  const matchedSkills = [...priority.keys()];
  const focus = matchedSkills.map(skill => seen.get(skill));
  const signer = signature(lines,title,company);
  const profileLine = line => line.length <= 240 && years.test(line) && !uncertain.test(line) && !instructions.test(line) && !contact.test(line)
    && !action.test(line) && !/\b(?:requirements?|must|mandatory|required|desired|minimum|candidates?|team of|hiring)\b/i.test(line)
    && (/^\d{1,2}\+?\s+years? (?:of experience|in |working )/i.test(line) ||
      role.test(line) && /^[\p{L} /+\-]{2,64} with \d{1,2}\+? years? /iu.test(line));
  // A pasted paragraph can have a profile and several separate examples.
  // Keep any ambiguous text together rather than splitting a qualification.
  let split = 0;
  for (let i = lines.length-1; i >= 0; i--) {
    const line = lines[i];
    if (bullet.test(line) || line.length > 1200 || uncertain.test(line) || contact.test(line)) continue;
    const parts = line.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
    if (parts.length < 2 || lines.length+parts.length > 2000 ||
        !(profileLine(parts[0]) || action.test(parts[0])) || !parts.slice(1).every(part => action.test(part))) continue;
    lines.splice(i,1,...parts);
    split++;
  }
  if (split) changes.push('Separated work examples in ' + split + (split === 1 ? ' paragraph.' : ' paragraphs.'));
  const profile = lines.slice(0,12).map(line => line.replace(bullet,'').trim()).find(profileLine);
  let count = 0, inSkills = false;
  for (let i = 0; i < lines.length; i++) {
    const current = lines[i].trim();
    if (isHeading(current)) { inSkills = skills.test(current); continue; }
    const ordered = skillLine(lines[i],inSkills,priority);
    if (ordered !== lines[i]) { lines[i] = ordered; count++; }
  }
  if (count) changes.push('Prioritized matching terms in ' + count + ' skill ' + (count === 1 ? 'list.' : 'lists.'));
  const { moved, examples } = prioritizeWork(lines, matchedSkills, description, title);
  if (moved) changes.push('Moved ' + moved + ' relevant ' + (moved === 1 ? 'example' : 'examples') + ' up within the same role.');
  const candidates = [...new Set(examples.map(row => row.body))].slice(0,8);
  // Reconstruct from the original input, never from text generated by a model.
  if (selection !== undefined && (!Array.isArray(selection) || selection.length !== 2 ||
      new Set(selection).size !== 2 || selection.some(i=>!Number.isInteger(i) || i<0 || i>=candidates.length))) {
    throw new Error('Invalid selection of work examples.');
  }
  const proofs = selection ? selection.map(i=>candidates[i]) : candidates.slice(0,2);
  summarize(lines,proofs[0],focus,changes);
  return { resumeText:lines.join('\n'), matchedSkills, unverifiedSkills, focus, proofs, signer, profile, candidates };
}
