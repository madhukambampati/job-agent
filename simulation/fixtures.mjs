// Synthetic inputs for the isolated rehearsal. No profile, job feed, URL,
// permission or delivery handler can be supplied by the caller.
import {prepareApplication} from '../web/lib/application.mjs';
import {criterionLabel, scoreResume} from '../web/lib/scoring.mjs';
import {detectSkills} from '../web/lib/jobs.mjs';

export const resumes = Object.freeze([
  Object.freeze({
    id:'qa', name:'QA automation',
    text:`Taylor Example
taylor@example.test

Skills
SQL, Git, API testing, CI/CD, TypeScript, Playwright, regression testing, test automation

Experience
QA Engineer | Sample Workshop | 2022–2025
- Wrote SQL checks for billing records after a database migration.
- Built Playwright tests in TypeScript for sign-in and checkout.
- Added API testing to the CI/CD pipeline for release candidates.
- Maintained regression testing plans and tracked test automation changes in Git.`,
  }),
  Object.freeze({
    id:'dev', name:'Software development',
    text:`Taylor Example
taylor@example.test

Skills
Git, SQL, Python, React, Node.js, JavaScript, TypeScript, PostgreSQL

Experience
Software Developer | Sample Workshop | 2019–2022
- Created Python scripts to validate imported data against PostgreSQL tables.
- Developed a React dashboard in TypeScript to track inventory changes.
- Built a Node.js service in JavaScript and reviewed SQL queries in Git.`,
  }),
]);

function role(id, title, company, ageHours, outcome, description, extra={}) {
  return Object.freeze({
    id, postingId:id, title, company, ageHours, outcome, description,
    skills:Object.freeze(detectSkills(description)),
    country:'Canada', city:'Toronto', mode:'Remote', type:'Full-time', ...extra,
  });
}

const first = role('qa-1', 'SDET', 'Maple Example', 2, 'receipt',
  'Build checkout tests. Required skills include Playwright, TypeScript, API testing, SQL and Git.');

export const jobs = Object.freeze([
  first,
  role('qa-2', 'Software Developer in Test', 'River Example', 3, 'lost',
    'Improve login coverage. Required skills include test automation, Playwright, TypeScript, API testing and CI/CD.',
    {city:'Ottawa'}),
  role('qa-3', 'QA Automation Engineer', 'Birch Example', 4, 'question',
    'Maintain payment checks. Required skills include SQL, Git, CI/CD, Playwright and TypeScript.',
    {question:'How much notice can you give?'}),
  role('qa-4', 'QA Engineer', 'Quartz Example', 5, 'unknown',
    'Check order processing before release. Required skills include SQL, Git, API testing, regression testing and test automation.',
    {city:'Vancouver'}),
  role('qa-5', 'Test Automation Engineer', 'Lake Example', 6, 'verification',
    'Improve release checks. Required skills include CI/CD, Playwright, Git, TypeScript and SQL. Docker is preferred.',
    {mode:'Hybrid'}),
  role('qa-6', 'Software Engineer in Test', 'Willow Example', 7, 'failed',
    'Maintain a billing test suite. Required skills include Playwright, Git, API testing, SQL and CI/CD.',
    {city:'Montreal'}),
  role('qa-7', 'SDET', 'Harbour Example', 9, 'manual',
    'Build account checks. Required skills include TypeScript, Playwright, API testing, Git and SQL.',
    {city:'Halifax',mode:'Hybrid'}),
  role('qa-8', 'QA Automation Engineer', first.company, 11, 'receipt',
    'Investigate returns. Required skills include Git, SQL, Playwright, CI/CD and TypeScript. Cypress is preferred.'),
  Object.freeze({...first,id:'qa-copy'}),
  role('qa-interview', 'QA Engineer', 'Oak Example', 15, 'receipt',
    'Review shipment changes. Required skills include API testing, CI/CD, Git, SQL and regression testing.',
    {stage:'Interview'}),
  role('qa-offer', 'SDET', 'Pine Example', 18, 'receipt',
    'Test account recovery. Required skills include Playwright, TypeScript, Git, regression testing and API testing.',
    {stage:'Offer'}),
  role('qa-week', 'QA Automation Engineer', 'Hill Example', 96, 'receipt',
    'Verify catalogue changes. Required skills include test automation, Playwright, TypeScript, SQL and Git.',
    {city:'Calgary'}),
  role('qa-us', 'SDET', 'Mesa Example', 24, 'receipt',
    'Check imports. Required skills include SQL, Playwright, API testing, Git and TypeScript.',
    {country:'United States',city:'Seattle'}),
  role('dev-1', 'Software Developer', 'Beacon Example', 12, 'receipt',
    'Build an inventory dashboard. Required skills include React, TypeScript, JavaScript, Node.js and Git.',
    {city:'Vancouver'}),
  role('dev-2', 'Backend Developer', 'Bridge Example', 28, 'receipt',
    'Maintain reporting tools. Required skills include Python, PostgreSQL, Git, SQL and JavaScript. Docker is preferred.',
    {city:'Ottawa',mode:'Onsite',type:'Contract'}),
]);

const matches = new Map();
const drafts = new Map();

function sample(job, resumeId) {
  const role=jobs.find(item=>item.id===job?.id);
  const resume=resumes.find(item=>item.id===resumeId);
  if (!role || !resume) throw new Error('Select a sample job and resume.');
  return {role, resume, key:role.postingId+'/'+resume.id};
}

// Compare the original source, so stronger wording cannot inflate a score.
export function matchFor(job, resumeId) {
  const {role, resume, key}=sample(job,resumeId);
  if (!matches.has(key)) {
    const {score,breakdown}=scoreResume(resume.text,role.description,role.title);
    if (score===null) throw new Error('No comparable requirements in this sample.');
    const hits=breakdown.filter(row=>row.evidence);
    matches.set(key,Object.freeze({
      score,
      matched:Object.freeze(hits.map(criterionLabel)),
      gaps:Object.freeze(breakdown.filter(row=>!row.evidence).map(criterionLabel)),
      evidence:Object.freeze([...new Set(hits.map(row=>row.evidence))]),
    }));
  }
  return matches.get(key);
}

export function draftFor(job, resumeId, mode) {
  const {role,resume,key}=sample(job,resumeId);
  if (!['off','honest','aggressive'].includes(mode)) throw new Error('Choose a tailoring mode.');
  const id=key+'/'+mode;
  if (!drafts.has(id)) {
    const {resumeText,letterText,changeEvidence}=prepareApplication({
      resume:resume.text, title:role.title, company:role.company,
      description:role.description, tailoring:mode,
    });
    drafts.set(id,Object.freeze({
      ...matchFor(role,resume.id), resume:resumeText, cover:letterText,
      changes:Object.freeze(changeEvidence.map(item=>Object.freeze(item))),
    }));
  }
  return drafts.get(id);
}
