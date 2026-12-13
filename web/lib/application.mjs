import { detectSkills, hasTerm, matchesJob } from './jobs.mjs';
import { splitResume } from './resume-editor.mjs';

function checkText(text, kind) {
  const limit = kind === 'letter' ? 12_000 : 100_000;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter your ' + kind + ' first.');
  if (text.length > limit || text.split(/\r\n?|\n/).length > 2_000) {
    throw new Error('Your ' + kind + ' must fit within ' + limit + ' characters and 2,000 lines.');
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFFFE\uFFFF\p{Cs}]/u.test(text)) {
    throw new Error('Remove unsupported control characters from your ' + kind + '.');
  }
}

// Use listing metadata as short plain-text labels only. Never interpolate job
// description prose, links, instructions or suggested answers into documents.
function label(value) {
  return typeof value === 'string' && value.length <= 240 &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]|:\/\//u.test(value) ? value.trim() : '';
}

const uncertain = /\b(?:no|not|never|without|lack(?:ing)?|unfamiliar|(?<!machine |deep |reinforcement )learning|training only|interested in|aspiring|hoping to|plan(?:ning)? to|seeking|can['’]t|haven['’]t|don['’]t|didn['’]t|would like to)\b|@|:\/\//i;
const bullet = /^(\s*[-–*•●▪]\s+)(.+)$/;
const action = /^(?:I )?(?:analyzed|analysed|automated|built|coordinated|created|cut|delivered|deployed|designed|developed|documented|established|helped|implemented|improved|increased|introduced|led|maintained|managed|migrated|monitored|optimized|optimised|prepared|reduced|resolved|reviewed|supported|tested|trained|used|validated|worked|wrote)\s+/i;
const skillsSection = /^(?:(?:technical|core|professional) skills|skills|technologies|core competencies)$/i;
const experienceSection = /^(?:(?:work |professional )?experience|employment history|(?:personal |selected )?projects|achievements|volunteering)$/i;

function prioritizeSkills(line, inSkills, matched) {
  const prefix = line.match(/^\s*(?:(?:technical|core|professional) skills|skills|technologies|core competencies):\s*/i)?.[0] ?? '';
  if (!inSkills && !prefix) return line;
  const list = line.slice(prefix.length).split(',');
  // Keep qualifiers attached to their original context. Only sort lists
  // composed entirely of separate, recognizable skill names.
  if (list.length < 2 || list.length > 80 || !list.every(part =>
    detectSkills(part).some(skill => skill.toLowerCase() === part.trim().toLowerCase()))) return line;
  const priority = part => Number(matched.has(part.trim().toLowerCase()));
  const sorted = list.map(part => part.trim()).sort((a, b) => priority(b) - priority(a));
  return prefix + list.map((part, index) => part.replace(part.trim(), sorted[index])).join(',');
}

function prioritizeBullets(lines, matchedSkills, examples) {
  for (let i = 0; i < lines.length;) {
    const first = lines[i].match(bullet);
    if (!first) { i++; continue; }
    const start = i;
    const group = [];
    while (i < lines.length && bullet.test(lines[i])) {
      const [, marker, body] = lines[i].match(bullet);
      const relevance = uncertain.test(body) ? 0 : matchedSkills.filter(skill => hasTerm(body, skill)).length;
      group.push({ marker, body, relevance, line:lines[i++] });
    }
    // Leave nested lists, wrapped lines and ambiguous job boundaries in place.
    if (group.some(item => item.marker !== first[1] || /[:,;]$/.test(item.body.trim()))) continue;
    if (lines[i]?.trim() && !/[.!?]$/.test(group.at(-1).body.trim())) continue;
    // A bullet may itself be the name of the next employer. Only reorder
    // adjacent lines that all start with an action.
    if (group.every(item => action.test(item.body))) {
      group.sort((a,b) => b.relevance - a.relevance);
      lines.splice(start, group.length, ...group.map(item => item.line));
    }
    for (const { body, relevance } of group) {
      if (relevance && action.test(body) && body.length <= 250 && !/[<>\[\]{}]|^\w+\s+by\b/i.test(body)) {
        examples.push({ body:body.trim(), relevance });
      }
    }
  }
}

// Questions express interest in the role, never an assertion about the
// candidate or employer. Use a general question for unfamiliar titles.
function interest(title) {
  const topics = [
    ['qa', 'which parts of your release process need the most test coverage'],
    ['devops', 'how your team balances delivery speed and service reliability'],
    ['cloud', 'how your team balances infrastructure costs and reliability'],
    ['network', 'how your team plans network changes while maintaining availability'],
    ['cybersecurity', 'how your team prioritizes the risks it encounters'],
    ['rpa', 'how your team selects the processes that would benefit most from automation'],
    ['inference', 'how your team balances inference latency, cost and model quality'],
    ['forward-deployed', 'how customer feedback shapes your engineering priorities'],
    ['business-analyst', 'how your team turns stakeholder needs into measurable outcomes'],
    ['software', 'how your team decides which customer problems to tackle next'],
    ['data', 'which decisions your team would like better data to inform'],
    ['ai', 'how your team measures whether a model is meeting user needs'],
    ['project', 'how your team addresses competing project deadlines'],
    ['product', 'how your team prioritizes requests from different customer groups'],
    ['design', 'how user research informs design decisions on your team'],
    ['support', 'how your team identifies and resolves recurring customer issues'],
    ['sales', 'how your team builds lasting customer relationships'],
    ['marketing', 'how your team measures the impact of a campaign'],
    ['hr', 'what a positive candidate experience looks like for your team'],
    ['finance', 'how your team keeps financial reporting timely and accurate'],
    ['healthcare', 'how your team coordinates care across shifts'],
    ['retail', 'how your team maintains customer service during peak hours'],
  ];
  return topics.find(([role]) => matchesJob({ title }, { role }))?.[1] ?? 'what success would look like in the first few months';
}

function makeLetter(title, company, name, matchedSkills, examples) {
  const role = title ? 'the ' + title + ' position' : 'the open position';
  const target = role + (company ? ' at ' + company : '');
  const skills = new Intl.ListFormat('en').format(matchedSkills.slice(0, 3));
  const intro = 'I’m applying for ' + target + (target.endsWith('.') ? '' : '.') +
    (skills ? ' Your mention of ' + skills + ' caught my attention.' : '');
  const example = examples.sort((a,b) => b.relevance - a.relevance)[0]?.body;
  // Preserve the entire achievement, including any scope, dates or metrics.
  const evidence = example ? example.replace(/^(?:I )?(\w)/i, (_, initial) => 'I ' + initial.toLowerCase())
    + (/[.!?]$/.test(example) ? '' : '.') : '';
  const ask = 'I’d welcome a conversation about ' + interest(title) + ' and how I could contribute.';
  return ['Dear hiring team,', intro, evidence, ask, 'Thank you for considering my application.',
    name && 'Sincerely,\n' + name].filter(Boolean).join('\n\n');
}

export function prepareApplication({ resume, description = '', title = '', company = '', name = '' }) {
  checkText(resume, 'resume');
  if (typeof description !== 'string' || description.length > 100_000) {
    throw new Error('Use a job description of up to 100,000 characters.');
  }
  const lines = resume.replace(/\r\n?/g, '\n').trim().split('\n');
  const evidence = lines.filter(line => !uncertain.test(line)).join('\n');
  const mentioned = detectSkills(description);
  const matchedSkills = mentioned.filter(skill => hasTerm(evidence, skill));
  const unverifiedSkills = mentioned.filter(skill => !matchedSkills.includes(skill));
  const examples = [];
  const matched = new Set(matchedSkills.map(skill => skill.toLowerCase()));
  const resumeText = splitResume(lines.join('\n')).flatMap(block => {
    if (experienceSection.test(block.heading)) prioritizeBullets(block.lines, matchedSkills, examples);
    return block.lines.map(line => prioritizeSkills(line, skillsSection.test(block.heading), matched));
  }).join('\n');
  const letterText = makeLetter(label(title), label(company), label(name), matchedSkills, examples);
  return { resumeText, letterText, matchedSkills, unverifiedSkills };
}

export async function exportApplicationDocx(text, kind = 'resume') {
  if (kind !== 'resume' && kind !== 'letter') throw new Error('Unknown document format.');
  checkText(text, kind);
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const lines = text.trim().split(/\r\n?|\n/);
  const headings = new Set(kind === 'resume' ? splitResume(lines.join('\n')).slice(1).map(block => block.lines[0]) : []);
  const children = [];
  let gap = false;
  for (const line of lines) {
    if (!line.trim()) { gap = true; continue; }
    const heading = headings.has(line);
    const lead = !children.length && !heading && kind === 'resume' && line.length <= 60;
    children.push(new Paragraph({
      keepNext: heading || lead, widowControl:true,
      spacing: { before:heading || gap ? 160 : 0, after:heading || lead ? 100 : 50, line:kind === 'letter' ? 310 : 270 },
      children: [new TextRun({
        text:line, size:lead ? 34 : heading ? 24 : 22,
        bold:lead || heading, color:heading ? '12544E' : '192B3A',
      })],
    }));
    gap = false;
  }
  // Single column, every line in the document body, no floating text or links.
  const margin = kind === 'letter' ? 1440 : 1000;
  return Packer.toBlob(new Document({
    creator:'CareerKit',
    styles:{ default:{ document:{ run:{ font:'Arial' } } } },
    sections:[{ properties:{ page:{ margin:{ top:margin, bottom:margin, left:margin, right:margin } } }, children }],
  }));
}
