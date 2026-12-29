import assert from 'node:assert/strict';
import { indexMatcher } from '../web/lib/scoring.mjs';
import { test } from 'node:test';
import { classifyLocation, detectSkills, matchesJob, matchesListing, postedTime, relatedTestingQuery, roleOptions, testingMention, testingQuery } from '../web/lib/jobs.mjs';

test('city-only listings reach the correct country filters', () => {
  assert.deepEqual(classifyLocation('Kuala Lumpur'), ['malaysia']);
  assert.deepEqual(classifyLocation('Bengaluru'), ['india']);
  assert.deepEqual(classifyLocation('Bangalore, India'), ['india']);
  assert.deepEqual(classifyLocation('Atlanta'), ['united-states']);
  assert.deepEqual(classifyLocation('Bengaluru or Kuala Lumpur'), ['india', 'malaysia']);
  assert.deepEqual(classifyLocation('APAC'), ['other']);
});

test('Canadian locations include provinces and city suffixes while respecting US namesakes and time zones', () => {
  for (const location of ['Québec', 'Québec City, QC', 'Ottawa, ON', 'London, ON', 'Waterloo, ON', 'Montréal', 'Toronto',
    'Calgary, AB', 'Edmonton', 'Alberta', 'Winnipeg', 'Vancouver, BC', 'Victoria, BC', 'Halifax, NS', 'Remote - CAN']) {
    assert.deepEqual(classifyLocation(location), ['canada'], location);
  }
  for (const location of ['Vancouver, WA', 'Vancouver, Washington', 'Ontario, CA', 'Ontario, California', 'New Brunswick, NJ']) {
    assert.deepEqual(classifyLocation(location), ['united-states'], location);
  }
  assert.deepEqual(classifyLocation('London, UK'), ['united-kingdom']);
  assert.deepEqual(classifyLocation('London, ON and London, UK').sort(), ['canada','united-kingdom']);
  assert.deepEqual(classifyLocation('Vancouver, WA; Ottawa, ON').sort(), ['canada','united-states']);
  assert.deepEqual(classifyLocation('Germany, Canada time zone'), ['germany']);
  for (const location of ['Canada timezones', 'Toronto working hours', 'North America', 'Work on site', 'CA',
    'Amsterdam, NL', 'Darwin, NT', 'Bratislava, SK']) {
    assert.ok(!classifyLocation(location).includes('canada'), location);
  }
});

test('role presets recognize common title variations including specialties and acronyms', () => {
  const examples = {
    qa: ['QA Engineer', 'Senior SDET', 'Quality Assurance Analyst', 'Software Engineer in Test', 'Test Automation Lead'],
    devops: ['DevOps Engineer', 'Dev-Ops Specialist', 'SRE II', 'Site Reliability Engineer'],
    cloud: ['Cloud Engineer', 'AWS Solutions Architect', 'Azure Cloud Platform Engineer'],
    network: ['L2 NOC Network Engineer', 'Network Security Analyst', 'Network Administrator'],
    cybersecurity: ['Cybersecurity Engineer', 'Cyber Security Analyst', 'SOC Analyst', 'InfoSec Manager', 'Security Engineer'],
    rpa: ['RPA Developer', 'Robotic Process Automation Engineer', 'UiPath Developer'],
    inference: ['Inference Engineer', 'Engineer, LLM Inference', 'Model Serving Engineer'],
    'forward-deployed': ['Forward Deploy Engineer', 'Forward-Deployed Software Engineer', 'FDSE'],
    'business-analyst': ['Business Analyst', 'Business Systems Analyst', 'BA (Insurance)'],
    software: ['Full-Stack Developer'], data: ['Data Scientist'], ai: ['ML Engineer'],
    project: ['Project Manager'], product: ['Product Owner'], design: ['UX Researcher'],
    support: ['Customer Service Representative'], sales: ['Account Executive'],
    marketing: ['Content Writer'], hr: ['Recruiter'], finance: ['Accountant'],
    healthcare: ['Registered Nurse'], retail: ['Store Manager'],
  };
  assert.deepEqual(roleOptions.map(([slug]) => slug).sort(), Object.keys(examples).sort());
  for (const [role, titles] of Object.entries(examples)) {
    for (const title of titles) assert.ok(matchesJob({ title }, { role }), role + ' / ' + title);
  }
});

test('role filtering only matches titles and combines with other local filters', () => {
  const job = {
    title: 'Senior Cloud Engineer', location: 'Toronto', company: 'QA DevOps',
    skills: ['RPA'], description: 'Network Engineer', workplace: 'remote',
  };
  assert.ok(matchesJob(job, { role: 'cloud', query: 'DevOps Toronto', workplace: 'remote' }));
  assert.ok(!matchesJob(job, { role: 'cloud', query: 'QA Toronto', workplace: 'remote' }));
  assert.ok(!matchesJob(job, { role: 'cloud', workplace: 'hybrid' }));
  for (const role of ['qa', 'network', 'devops', 'rpa', 'unknown']) assert.ok(!matchesJob(job, { role }));
  assert.ok(!matchesJob({ title: 'Database Administrator' }, { role: 'business-analyst' }));
  assert.ok(!matchesJob({ title: 'Account Executive, Cloud' }, { role: 'cloud' }));
  assert.ok(!matchesJob({ title: 'Data Scientist, Causal Inference' }, { role: 'inference' }));
});

test('engineering role filters recognize inverted specialties and exclude unrelated roles', () => {
  const inRole = (title, role) => matchesJob({ title }, { role });
  const medical = 'Clinical Quality Assurance Lead (Physician, NP, or PA)';
  assert.ok(inRole(medical, 'healthcare'));
  assert.ok(!inRole(medical, 'qa'));
  assert.ok(!inRole('QA Manager, Clinical Trials', 'qa'));
  assert.ok(inRole('QA Engineer, Clinical Software', 'qa'));
  assert.ok(inRole('Open Source Networking Software Engineer - ToR Switch / SmartNIC / DPU', 'network'));
  assert.ok(inRole('Engineering Manager/Network Team Lead', 'network'));
  assert.ok(inRole('Software Engineer, Networking', 'network'));
  assert.ok(!inRole('Talent Sourcer - Technology & Creative Network', 'network'));
  assert.ok(!inRole('Sales Engineer, Networking', 'network'));
  assert.ok(inRole('Security Engineer, Cloud', 'cloud'));
  assert.ok(inRole('Security Engineer, Cloud', 'cybersecurity'));
  assert.ok(inRole('Senior AWS Data Engineer', 'cloud'));
  assert.ok(inRole('Enterprise Architect - Cloud Solutions', 'cloud'));
  assert.ok(!inRole('Sales Engineer, Cloud', 'cloud'));
  assert.ok(!inRole('Technical Product Manager (Cloud)', 'cloud'));
  assert.ok(inRole('Forward Deployed AI Engineer', 'forward-deployed'));
  assert.ok(!inRole('Forward Deployed Product Manager', 'forward-deployed'));
});

test('Posted since uses local midnight, including on daylight saving transitions', () => {
  for (const since of ['2026-03-08', '2026-11-01']) {
    const [year, month, day] = since.split('-').map(Number);
    const midnight = new Date(year, month - 1, day).getTime();
    const now = new Date(year, month - 1, day, 23, 30).getTime();
    const includes = time => matchesJob({ posted: new Date(time).toISOString() }, { since }, now);
    assert.ok(!includes(midnight - 1));
    assert.ok(includes(midnight));
    assert.ok(includes(now));
    assert.ok(!includes(now + 1));
    // An offset can place the source's display date on the other side of midnight.
    const fromOffset = (instant, hours) => new Date(instant + hours * 3_600_000).toISOString().slice(0, -1)
      + (hours > 0 ? '+' : '-') + Math.abs(hours) + ':00';
    assert.ok(matchesJob({ posted: fromOffset(midnight, -11) }, { since }, now));
    assert.ok(!matchesJob({ posted: fromOffset(midnight - 1, 14) }, { since }, now));
  }
});

test('Posted since rejects invalid dates and future times even on the selected day', () => {
  const now = new Date(2026, 2, 1, 12).getTime();
  const since = '2026-03-01';
  for (const posted of [undefined, null, '', 'invalid', '2026-03-01', '2026-02-29T12:00:00Z', new Date(now + 1).toISOString()]) {
    assert.ok(!matchesJob({ posted }, { since }, now));
  }
  const job = { posted:new Date(now).toISOString() };
  for (const date of ['2026-03-02', '2026-02-29', '2026-00-01', 'invalid']) {
    assert.ok(!matchesJob(job, { since:date }, now));
  }
});

test('relative posting windows include the exact lower boundary and exclude older or future listings', () => {
  const now = Date.parse('2026-03-09T01:00:00.000Z');
  for (const days of ['1', '3', '7', '30']) {
    const cutoff = now - Number(days) * 24 * 60 * 60 * 1000;
    const includes = time => matchesJob({ posted: new Date(time).toISOString() }, { days }, now);
    assert.ok(includes(cutoff));
    assert.ok(includes(now));
    assert.ok(!includes(cutoff - 1));
    assert.ok(!includes(now + 1));
  }
});

test('source time offsets and missing timestamps never substitute verification time for posting time', () => {
  const now = Date.parse('2026-01-02T12:00:00Z');
  assert.equal(postedTime('2026-01-02T12:00:00'), now);
  assert.equal(postedTime('2026-01-02T17:30:00+05:30'), now);
  assert.ok(matchesJob({ posted: '2026-01-01T07:00:00-05:00' }, { days: '1' }, now));
  assert.ok(!matchesJob({ posted: '2026-01-01T06:59:59-05:00' }, { days: '1' }, now));
  for (const posted of [null, undefined, '', '2026-01-02', '2025-12-32T12:00:00Z', '2025-12-31T24:00:00Z', '2025-12-31T13:01:00Z bad', 'invalid']) {
    const job = { posted, verified: new Date(now).toISOString() };
    assert.ok(!matchesJob(job, { days: '7' }, now));
    assert.ok(matchesJob(job, { days: '' }, now));
  }
  assert.ok(Number.isNaN(postedTime('2026-02-29T00:00:00Z')));
  assert.ok(Number.isFinite(postedTime('2028-02-29T00:00:00Z')));
  const beforeLocalDay = new Date(2026, 0, 1, 23, 59, 59).toISOString();
  assert.ok(!matchesJob({ posted: beforeLocalDay }, { since: '2026-01-02', days: '3' }, now));
});

test('specialized skill dictionary respects word boundaries, case and punctuation', () => {
  const text = 'CI/CD, uipath, OSPF, vLLM, Appium, SIEM, Jira, Power Automate, and ci/cd';
  assert.deepEqual(detectSkills(text).sort(), ['CI/CD', 'UiPath', 'OSPF', 'vLLM', 'Appium', 'SIEM', 'Jira', 'Power Automate'].sort());
  assert.deepEqual(detectSkills('RPAx xidns, Helmets, vLLMs, GitHub, SCRUMMAGE, AzureX'), []);
});

test('regional match filtering compares unique skills only once and keeps machine learning evidence', () => {
  const match = indexMatcher('Machine learning and SQL\nLearning Python');
  assert.equal(match(['SQL','SQL','Python']),50);
  assert.equal(match(['Machine learning']),100);
  assert.equal(match([]),null);
});

test('SDET and expanded titles work both ways while retaining extra search criteria', () => {
  for (const title of ['Senior SDET', 'Senior Software Development Engineer in Test',
    'Senior Software Developer in Test', 'Senior Software Engineer in Test', 'Senior SDE-T', 'Senior S.D.E.T.',
    'Développeur Senior de tests automatisés (SDET)', 'Développeur Senior de tests automatisés',
    'Développeuse sénior en automatisation des tests', 'Ingénieur senior en développement de tests automatisés']) {
    const job = { title, skills:['Java'], company:'Fixture', workplace:'remote' };
    for (const query of ['Sdet', 'SDET', 'software development engineer in test', 'Senior SDET Java',
      'S.D.E.T.', 'SDE-T', 'Software Developer in Test', 'développeur de tests automatisés']) {
      assert.equal(testingQuery(query), 'sdet');
      assert.ok(matchesJob(job,{query, role:'qa'}), title+' / '+query);
      assert.ok(!matchesJob(job,{query, workplace:'hybrid'}));
    }
    assert.ok(!matchesJob(job,{query:'Junior SDET'}));
    assert.ok(!matchesJob(job,{query:'SDET Python'}));
  }
  assert.ok(!matchesJob({title:'Revenue Operations Analyst',company:'QAD Inc.'},{query:'qa'}));
  assert.ok(!matchesJob({title:'Clinical Quality Assurance Lead'},{query:'qa'}));
  assert.ok(matchesJob({title:'Staff Software Quality Engineer'},{query:'QA'}));
  assert.ok(!matchesJob({title:'Senior QA Analyst'},{query:'SDET'}));
  assert.ok(!matchesJob({title:'Senior SDET',skills:['JavaScript']},{query:'Senior SDET Java'}));
});

test('optional QA expansion removes only the SDET alias and preserves compound constraints', () => {
  for (const alias of ['Sdet', 'SDE-T', 'S.D.E.T.', 'Software Developer in Test', 'Développeur de tests automatisés']) {
    assert.equal(relatedTestingQuery(alias), '');
    assert.equal(relatedTestingQuery('Senior ' + alias + ' Java'), 'senior java');
    assert.equal(relatedTestingQuery(alias + ' C++ C# Node.js'), 'c++ c# node.js');
  }
  assert.equal(relatedTestingQuery('Développeur Senior de tests automatisés (SDET) SQL'), 'senior sql');
  const related = { role:'qa', query:relatedTestingQuery('Senior SDET Java Québec') };
  const job = { title:'Senior QA Engineer', location:'Québec', skills:['Java'] };
  assert.ok(matchesJob(job, related));
  assert.ok(!matchesJob({ ...job, skills:['JavaScript'] }, related));
  for (const query of ['ADET','Software testing','QA','Quality Trust Engineer','']) {
    assert.equal(relatedTestingQuery(query), null);
  }
  assert.equal(testingQuery('ADET'), '');
  assert.ok(!matchesJob({title:'Senior SDET'}, {query:'ADET'}));
  assert.ok(!matchesJob({title:'Training Cadet'}, {query:'adet'}));
  assert.ok(matchesJob({title:'Senior ADET'}, {query:'adet'}));
});

test('French in-test equivalents support inclusive titles and explicit software testing', () => {
  for (const title of ['Développeur en tests automatisés', 'Développeur(se) de tests automatisés',
    'Développeur·e de tests automatisés', 'Développeur.euse de tests automatisés', 'Ingénieur(e) en développement logiciel en test',
    'Développeur logiciel en test', 'Développeur de logiciels en test', 'Développeur Sr. de tests automatisés']) {
    assert.ok(matchesJob({title}, {query:'SDET'}), title);
    assert.ok(matchesJob({title}, {role:'qa'}), title);
    assert.equal(testingQuery(title),'sdet', title);
  }
  for (const title of ['Hardware Engineer in Test Lab', 'Engineer in Testing Equipment',
    'Manufacturing Engineer in Test', 'Ingénieur en tests de laboratoire', 'Développeur logiciel']) {
    assert.ok(!matchesJob({title}, {query:'SDET'}), title);
    assert.ok(!matchesJob({title}, {role:'qa'}), title);
  }
});

test('QA and SDET searches never promote a testing mention in a description, company or older index', () => {
  for (const job of [
    { title:'Senior Software Engineer, Developer Enablement', company:'Fleetio', description:'Experience writing API tests.' },
    { title:'Director of Engineering, Agentic Engineering', company:'1Password', testingMention:'automated testing' },
    { title:'Engineer', description:'Build end-to-end tests with Playwright.' },
    { title:'Revenue Operations Analyst', company:'QA Consultants', search:'revenue operations analyst qa testing sdet software testing test automation' },
    { title:'Quality Trust Engineer', company:'Fixture', description:'Collaboration with SDET and QA teams' },
    { title:'Lead DFT Engineer', description:'Automated Test Equipment' },
    { title:'Manufacturing Quality Engineer' },
    { title:'ADET' },
  ]) {
    for (const query of ['software testing', 'SDET', 'S.D.E.T.', 'QA', 'Quality Assurance', 'test automation']) {
      assert.ok(!matchesJob(job,{query}),job.title+' / '+query);
    }
    assert.ok(!matchesJob(job,{role:'qa'}));
  }
  assert.equal(testingMention({description:'Experience writing API tests.'}), 'API tests');
  assert.equal(testingMention({testingMention:'automated testing'}), 'automated testing');
});

test('strict queue filters preserve the distinction between SDET and wider QA roles', () => {
  for (const title of ['Staff Software Quality Engineer','Test Automation Engineer','QA Analyst','Analyste en assurance qualité','Testeur logiciel']) {
    for (const query of ['Software Testing','QA','quality assurance']) {
      assert.equal(testingQuery(query),'qa');
      assert.ok(matchesJob({title},{query}), title + ' / ' + query);
    }
    assert.ok(!matchesJob({title}, {query:'SDET'}));
  }
});

test('browsing treats software testing titles as synonyms without widening queue filters', () => {
  const titles=['SDET','QA Automation','Software Engineer in Test','Software Developer in Test',
    'Test Automation Engineer','QA Engineer','Software Development Engineer in Test',
    'Q.A. Automation Tester','Quality Assurance Engineer','S.D.E.T.','Développeur en tests automatisés'];
  for (const query of [...titles,'SDET QA Automation','QA / SDET / test automation']) {
    for (const title of titles) {
      const job={title,company:'Example',location:'Toronto, Canada'};
      assert.ok(matchesListing(job,{query}),query+' → '+title);
      assert.ok(matchesListing(job,{query,role:'qa'}),query+' + QA → '+title);
    }
    for (const title of ['Marketing QA Specialist','Clinical Quality Assurance Lead','Camera Test Engineer',
      'Software Engineer','Director of Engineering','QA Analyst, Food Safety','Automation Engineer','ADET']) {
      const job={title,company:'QA Automation',search:'SDET QA Automation',description:'Write API tests.'};
      assert.equal(matchesListing(job,{query}),false,query+' → '+title);
    }
  }
  assert.equal(matchesJob({title:'QA Engineer'},{query:'SDET'}),false);
  assert.equal(matchesListing({title:'QA Engineer'},{query:'ADET'}),false);
});

test('alias expansion keeps seniority, skills, company, job type, work mode and pay constraints', () => {
  const salary={min:92000,max:111000,currency:'CAD',interval:'year'};
  const filter={query:'Senior SDET QA Automation Java',role:'qa',company:'Example',
    workplace:'flexible',type:'full-time',currency:'CAD',minSalary:'90000'};
  const job={title:'Senior Software Engineer in Test',skills:['Java'],company:'Example',
    workplace:'remote',type:'full-time',salary};
  assert.ok(matchesListing(job,filter));
  assert.ok(matchesListing({...job,workplace:'hybrid'},filter));
  for (const changes of [{workplace:'onsite'},{workplace:''},{type:'contract'},{type:'mixed'},
    {skills:['JavaScript']},{title:'Junior QA Automation Engineer'},{company:'Other'},
    {salary:{...salary,currency:'USD'}},{salary:{...salary,min:50000,max:60000}},{salary:null}]) {
    assert.equal(matchesListing({...job,...changes},filter),false,JSON.stringify(changes));
  }
  const includeUnknown={...filter,includeUnknown:'yes'};
  assert.ok(matchesListing({...job,workplace:''},includeUnknown));
  assert.equal(matchesListing({...job,workplace:'onsite'},includeUnknown),false);
  assert.equal(matchesListing({...job,title:'Senior QA Engineer (12-month contract)'},includeUnknown),false);
});
