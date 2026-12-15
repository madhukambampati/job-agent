import { matchesJob } from './jobs.mjs';
import { plainLabel, tailorResume } from './resume-tailoring.mjs';
import { renderApplicationDocx } from './document-layout.mjs';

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

// Questions express interest in the role, never an assertion about the
// candidate or employer. Use a general question for unfamiliar titles.
function interest(title, focus) {
  const skills = focus.join(', ');
  if (/\b(?:Playwright|Cypress|Selenium)\b/i.test(skills)) return 'which user journeys need better automated test coverage';
  if (/\b(?:JMeter|k6|Gatling)\b/i.test(skills)) return 'how you set performance targets and test them under load';
  if (/\b(?:axe|WCAG|accessibility)\b/i.test(skills)) return 'where accessibility checks fit into the release process';
  if (/\b(?:CI\/CD|Jenkins|GitHub Actions)\b/i.test(skills)) return 'which checks should run before each deployment';
  if (/\b(?:Kubernetes|Terraform|Docker)\b/i.test(skills)) return 'how your team keeps deployments reliable as infrastructure changes';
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

function sentence(text) {
  return /[.!?]$/.test(text) ? text : text + '.';
}

function personalIntroduction(profile) {
  if (!profile) return '';
  if (/^\d/.test(profile)) return sentence('I have ' + profile);
  if (/^I\b/.test(profile)) return sentence(profile);
  const role = profile.replace(/^(?:an? )/i, '');
  return sentence('I’m ' + (/^(?:[aeiou]|SDET\b)/i.test(role) ? 'an ' : 'a ') + role);
}

function makeLetter(title, company, name, { focus, proofs, profile }) {
  const role = title ? 'the ' + title + ' position' : 'the open position';
  const intro = sentence('I’m applying for ' + role + (company ? ' at ' + company : ''));
  const skills = new Intl.ListFormat('en').format(focus.slice(0,3));
  const work = proofs.map((body,index) => {
    // Keep every qualifier, date and outcome in the original example.
    const firstPerson = body.replace(/^(?:I )?(\w)/i, (_, initial) => initial.toLowerCase());
    return sentence((index ? 'I also ' : 'I ') + firstPerson);
  });
  const relevance = skills && (work.length
    ? 'Your posting highlights ' + skills + '.'
    : 'I’m particularly interested in the part of the role involving ' + skills + '.');
  const topic = interest(title, focus);
  const ask = work.length
    ? 'I’d be glad to walk you through the decisions behind that work and discuss ' + topic + '.'
    : 'I’d welcome a conversation about ' + topic + ' and how I could contribute.';
  return ['Dear hiring team,', [intro,relevance].filter(Boolean).join(' '),
    [personalIntroduction(profile),...work].filter(Boolean).join(' '), ask,
    'Thank you for considering my application.', name && 'Sincerely,\n' + name].filter(Boolean).join('\n\n');
}

/**
 * @param {{resume:string,description?:string,title?:string,company?:string,name?:string}} input
 * @param {number[]} [selection] Two validated indexes from the optional on-device ranker.
 */
export function prepareApplication({ resume, description = '', title = '', company = '', name = '' }, selection) {
  checkText(resume, 'resume');
  if (typeof description !== 'string' || description.length > 100_000) {
    throw new Error('Use a job description of up to 100,000 characters.');
  }
  const changes = [];
  const position = plainLabel(title), employer = plainLabel(company);
  const result = tailorResume(resume, description, position, employer, changes, selection);
  const { resumeText, matchedSkills, unverifiedSkills, signer, proofs } = result;
  const signature = plainLabel(name) || signer;
  const letterText = makeLetter(position, employer, signature, result);
  if (proofs.length) changes.push('Used ' + proofs.length + ' work ' + (proofs.length === 1 ? 'example' : 'examples') + ' in the cover letter.');
  if (signature && !plainLabel(name)) changes.push('Signed the letter with the name in your resume header.');
  return { resumeText, letterText, matchedSkills, unverifiedSkills, changes, candidates:result.candidates };
}

export async function exportApplicationDocx(text, kind = 'resume') {
  if (kind !== 'resume' && kind !== 'letter') throw new Error('Unknown document format.');
  checkText(text, kind);
  return renderApplicationDocx(text, kind);
}
