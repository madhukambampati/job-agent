import { employmentType } from './employment.mjs';
import { matchesDiscovery, postedTime, supportClaim } from './discovery.mjs';
export { postedTime };

export const countries = new Map([
  ['worldwide', 'Worldwide'], ['canada', 'Canada'], ['united-states', 'United States'],
  ['united-kingdom', 'United Kingdom'], ['india', 'India'], ['malaysia', 'Malaysia'],
  ['germany', 'Germany'], ['australia', 'Australia'], ['south-africa', 'South Africa'],
  ['new-zealand', 'New Zealand'], ['singapore', 'Singapore'], ['switzerland', 'Switzerland'],
  ['united-arab-emirates', 'United Arab Emirates'], ['netherlands', 'Netherlands'],
  ['ireland', 'Ireland'], ['sweden','Sweden'], ['other', 'Other Countries'],
]);

export const sponsorshipLabels = {
  available: 'Explicitly available', conditional: 'Conditional', unavailable: 'Explicitly unavailable', unknown: 'Unknown',
};

// Match the title alone. A skill, customer or company name in the search index
// should not turn an unrelated vacancy into a role match.
/** @type {[string, string, RegExp][]} */
const roles = [
  ['qa', 'QA & software testing', /\b(qa|quality assurance|quality engineer|software test(er|ing)?|test (automation|analyst|engineer|lead)|automation test(er|ing)?|manual tester|assurance qualite|testeu(r|se) logiciel(le)?|analyste (de |en )?tests? logiciels?)\b/],
  ['devops', 'DevOps & site reliability', /\b(dev ?ops|devsecops|site reliability|sre|build and release engineer)\b/],
  ['cloud', 'Cloud engineering', /\b((cloud|aws|azure|gcp) (solutions? |platform |data |infrastructure |security |network |devops )?(engineer(ing)?|architect|developer|administrator|specialist|consultant)|(engineer(ing)?|architect|developer|administrator) (cloud|aws|azure|gcp|google cloud))\b/],
  ['network', 'Network engineering', /\b(network(ing)? ((and )?security |operations |infrastructure |support |automation |software |hardware |team )?(engineer(ing)?|administrator|architect|specialist|technician|analyst|lead)|(engineer(ing)?|architect) network(ing)?|noc (engineer|analyst|technician))\b/],
  ['cybersecurity', 'Cybersecurity', /\b(cyber ?security|cyber (defen[cs]e|support|threat)|infosec|information security|devsecops|security (operations|engineer(ing)?|analyst|architect|researcher)|soc analyst|incident respon(der|se))\b/],
  ['rpa', 'RPA & process automation', /\b(rpa|robotic process automation|uipath|blue prism|automation anywhere|power automate)\b/],
  ['inference', 'AI inference', /\b((ai |ml |llm |model )?inference (engineer(ing)?|developer|specialist|architect|platform|infrastructure|optimization)|engineer (ai |ml |llm |model )?inference|model serving|llm serving)\b/],
  ['forward-deployed', 'Forward deployed engineering', /\b(forward deploy(ed|ment)? (?:\w+ ){0,3}engineer(ing)?|engineer(ing)? forward deploy(ed|ment)?|fde|fdse)\b/],
  ['business-analyst', 'Business analysis', /\b(business (systems? |process |data |intelligence )?(analyst|analysis)|ba|bsa)\b/],
  ['software', 'Software development', /\b(software (development )?(engineer(ing)?|developer)|front ?end|back ?end|full ?stack|programmer|swe|sde|(ios|android|mobile|web|application) (developer|engineer))\b/],
  ['data', 'Data & analytics', /\b(data (engineer(ing)?|analyst|scientist|architect|science|analytics)|analytics engineer|business intelligence|bi (analyst|developer))\b/],
  ['ai', 'AI & machine learning', /\b((ai|ml|machine learning|artificial intelligence|llm) (research |platform |software )?(engineer(ing)?|scientist|researcher|developer|architect)|mlops|applied scientist)\b/],
  ['project', 'Project & program management', /\b((project|program(me)?) (manager|lead|coordinator|management|director)|scrum master|pmo)\b/],
  ['product', 'Product management', /\bproduct (manager|owner|management|lead|director)\b/],
  ['design', 'Design & UX', /\b(designer|ux|ui design|user experience|graphic design|product design)\b/],
  ['support', 'Customer service & support', /\b((customer|client) (service|success|experience|care|support)|technical support|service desk|help ?desk|support (specialist|engineer|representative))\b/],
  ['sales', 'Sales & business development', /\b(sales|account (executive|manager)|business development|sdr|bdr)\b/],
  ['marketing', 'Marketing & communications', /\b(marketing|communications|public relations|social media|copywriter|seo|content (creator|writer|strategist))\b/],
  ['hr', 'Human resources & recruiting', /\b(hr|human resources|recruit(er|ment|ing)|talent acquisition|people operations)\b/],
  ['finance', 'Finance & accounting', /\b(finance|financial (analyst|planner|advisor|adviser|controller)|accountant|accounting|bookkeeper|auditor|payroll)\b/],
  ['healthcare', 'Healthcare', /\b(nurse|nursing|physician|pharmacist|therapist|patient care|clinical (research|coordinator|specialist|quality assurance|qa)|medical (assistant|director))\b/],
  ['retail', 'Retail', /\b(retail (associate|sales|manager|assistant)|store (manager|associate)|cashier|merchandiser)\b/],
];
/** @type {[string, string][]} */
export const roleOptions = roles.map(([slug, label]) => [slug, label]);
const rolePatterns = new Map(roles.map(([slug, , pattern]) => [slug, pattern]));

const skills = [
  'JavaScript', 'TypeScript', 'Python', 'SQL', 'Java', 'C++', 'C#', 'React', 'Node.js', 'AWS', 'Azure', 'Docker', 'Kubernetes', 'Terraform', 'Git', 'Playwright', 'Selenium', 'Excel', 'Accounting', 'Customer service', 'Project management', 'Communication', 'Tableau', 'Power BI', 'Figma', 'Salesforce', 'Nursing', 'Data analysis',
  'Cypress', 'Appium', 'Postman', 'JUnit', 'TestNG', 'Cucumber', 'JMeter', 'Test automation', 'Regression testing', 'API testing',
  'Linux', 'Bash', 'PowerShell', 'Google Cloud', 'Ansible', 'Jenkins', 'CI/CD', 'Helm', 'GitHub Actions', 'Prometheus', 'Grafana',
  'TCP/IP', 'DNS', 'BGP', 'OSPF', 'SD-WAN', 'VLAN', 'Wireshark', 'SIEM', 'Splunk', 'Incident response', 'IAM', 'Cybersecurity',
  'RPA', 'UiPath', 'Power Automate', 'Automation Anywhere', 'Blue Prism', 'PyTorch', 'TensorFlow', 'CUDA', 'TensorRT', 'vLLM', 'Machine learning',
  'Jira', 'Confluence', 'Business analysis', 'Requirements gathering', 'Process mapping', 'Agile', 'Scrum',
  'Gatling', 'Go', 'Rust', 'ISTQB', 'WCAG', 'axe', 'Kafka', 'Pact', 'k6', 'Locust', 'LoadRunner', 'Artillery',
  'WebdriverIO', 'TestCafe', 'Robot Framework', 'Pytest', 'RSpec', 'NUnit', 'xUnit', 'Jest', 'Mocha', 'Vitest',
  'Rest Assured', 'Karate', 'SoapUI', 'Charles Proxy', 'BrowserStack', 'Sauce Labs', 'TestRail', 'Zephyr',
  'Accessibility testing', 'Performance testing', 'Load testing', 'Contract testing', 'Security testing',
  'Unit testing', 'Functional testing', 'Exploratory testing', 'Integration testing', 'End-to-end testing',
  'Manual testing', 'Mobile testing', 'Test strategy', 'Test design', 'Test frameworks', 'BDD', 'TDD',
  'Ruby', 'Kotlin', 'Scala', 'PHP', 'Dart', 'Perl', 'Elixir', 'Groovy', 'Spring Boot', 'Django', 'Flask',
  'Angular', 'Vue', 'Next.js', 'HTML', 'CSS', 'GraphQL', 'gRPC', 'REST API', 'Microservices', 'Distributed systems',
  'PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'DynamoDB', 'Redis', 'Snowflake', 'BigQuery', 'Databricks',
  'Airflow', 'dbt', 'Apache Spark', 'ETL', 'ELT', 'Data pipelines', 'Data validation', 'Data engineering',
  'Unix', 'GitLab CI', 'CircleCI', 'Azure DevOps', 'OpenShift', 'Argo CD', 'Datadog', 'ELK', 'SonarQube',
  'Maven', 'Gradle', 'RabbitMQ', 'SQS', 'Lambda', 'CloudFormation', 'Kustomize', 'New Relic', 'OpenTelemetry',
  'AI agents', 'LLM', 'RAG', 'LangChain', 'LangGraph', 'MLOps', 'NLP', 'PySpark',
  'Debugging', 'Troubleshooting', 'Technical leadership', 'Mentorship', 'Stakeholder management',
  'CCNA', 'CCNP', 'CISSP', 'CISA', 'Security+', 'CKA', 'CKAD', 'PMP', 'ITIL', 'CPA', 'CFA',
  'Penetration testing', 'Threat modeling', 'Vulnerability management', 'Network security', 'VPN', 'SDLC',
  'Financial analysis', 'Financial modeling', 'Risk management', 'Bookkeeping', 'Payroll', 'Patient care',
  'UX research', 'Prototyping', 'SEO', 'Google Analytics', 'CRM', 'HubSpot', 'SAP', 'Power Query', 'Visio',
  'Test cases', 'Test plans', 'Defect tracking', 'Root cause analysis', 'Usability testing', 'Smoke testing',
  'User acceptance testing', 'Cross-browser testing', 'UI testing', 'Continuous integration', 'Continuous delivery',
  'Data visualization', 'Statistical analysis', 'Business intelligence', 'Process improvement', 'Documentation',
  'Code review', 'Risk assessment', 'Team leadership', 'Conflict resolution', 'Problem solving', 'Time management',
];
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Only equivalent names share evidence. Adjacent technologies remain distinct.
const aliases = {
  Go:['Golang'], 'Node.js':['NodeJS','Node JS'], 'Next.js':['NextJS'], Vue:['Vue.js'], React:['React.js','ReactJS'],
  'C#':['C sharp'], PostgreSQL:['Postgres'], 'Rest Assured':['RESTAssured','REST-Assured'], 'REST API':['REST APIs','RESTful APIs','RESTful API'],
  'CI/CD':['CI-CD','CI CD','CI / CD','CICD','continuous integration and continuous delivery','continuous integration and continuous deployment'], Kubernetes:['K8s'], 'GitLab CI':['GitLab CI/CD'], 'Argo CD':['ArgoCD'],
  'Test automation':['automated testing','automation testing','automated tests','automating tests','automate tests','test-automation','automated software tests','automated software testing','QA automation'],
  'API testing':['API tests','API test','testing APIs','tested APIs','test APIs','testing REST APIs','tested REST APIs','API-testing'],
  'Test frameworks':['test framework','automation frameworks','automation framework','automated testing frameworks','test automation frameworks','test automation framework'],
  'Test strategy':['test strategies'], 'Unit testing':['unit tests'],
  'End-to-end testing':['E2E', ...['E2E','end-to-end','end to end','end‑to‑end','end–to–end'].flatMap(prefix=>
    ['test','tests','testing','test automation','quality engineering','quality assurance','QA'].map(term=>prefix+' '+term))],
  'Integration testing':['integration tests'], 'Contract testing':['contract tests'], 'Regression testing':['regression tests'],
  'AI agents':['AI agent'], LLM:['LLMs','large language models','large language model'], 'Data pipelines':['data pipeline'],
  BDD:['behavior driven development','behaviour driven development'], TDD:['test driven development'],
  ISTQB:['CTFL','CTAL'], WCAG:['Web Content Accessibility Guidelines'], 'axe':['axe-core','axe DevTools'],
  JavaScript:['JS','ECMAScript'], TypeScript:['TS'], AWS:['Amazon Web Services'], 'Google Cloud':['GCP','Google Cloud Platform'],
  'Power BI':['PowerBI'], 'GitHub Actions':['GitHub Action'], Cybersecurity:['cyber security','cyber-security'],
  'Machine learning':['machine-learning'], 'Data analysis':['data analytics','analyzing data','analysing data','analyzed data','analysed data'],
  'Data visualization':['data visualisation','visualizing data','visualising data','visualized data','visualised data'],
  'Project management':['managed projects','managing projects','project-management'], 'Business intelligence':['business-intelligence'],
  'Risk assessment':['risk assessments','assessed risks','assessing risks'], 'Team leadership':['led teams','leading teams','led a team'],
  'Problem solving':['problem-solving'], 'Process improvement':['process improvements'], 'Requirements gathering':['gathered requirements','gathering requirements','requirements elicitation'],
  'Code review':['code reviews','reviewed code','reviewing code','peer review of code','pull request reviews','pull request review','reviewed pull requests','review pull requests','reviewed merge requests','review merge requests','peer merge requests','merge request reviews'],
  'Test cases':['test case'], 'Test plans':['test plan'], 'Defect tracking':['bug tracking','tracking defects','tracked defects'],
  'Root cause analysis':['root-cause analysis','root cause analyses'], 'User acceptance testing':['UAT','user acceptance tests'],
  'Cross-browser testing':['cross browser testing','cross-browser tests'], 'UI testing':['UI tests','UI test'],
  'Financial modeling':['financial modelling'], 'Threat modeling':['threat modelling'],
  Debugging:['debugged','debug'], Troubleshooting:['troubleshoot','troubleshot'], Mentorship:['mentoring','mentored'],
  'Distributed systems':['distributed system'], Microservices:['microservice','micro-services','micro-service'],
  'Incident response':['incident-response','responded to incidents','responding to incidents'],
};
// Inflect only known phrases. Stripping arbitrary suffixes conflates names
// such as Cypress and ordinary words, or unrelated roles in a resume.
for (const name of skills.filter(name=>name.endsWith(' testing') && name!=='End-to-end testing')) {
  const root = name.slice(0,-3);
  aliases[name] = [...new Set([...(aliases[name] ?? []),root,root+'s',root+'ed'])];
}
export const skillVocabulary = Object.freeze(skills);
const skillNames = new Map(skills.flatMap(skill => [skill,...(aliases[skill] ?? [])].map(name => [name.toLowerCase(),skill])));
export const canonicalSkill = term => skillNames.get(term.toLowerCase()) ?? term;
const bounded = terms => '(?<![\\p{L}\\p{N}])(?:' + terms.map(escape).join('|') + ')(?![\\p{L}\\p{N}])';
// In "mobile and API testing", the first modifier shares the second noun.
// "Unit, API and UI tests" shares it across the whole list.
// Match only test categories joined affirmatively and keep both source offsets.
const categories = '(?:mobile|API|UI|unit|integration|regression|functional|manual|automated|exploratory|end-to-end|E2E)';
const sharedTest = String.raw`\b(${categories})(?=[ \t]+(?:(?:and|&)[ \t]+${categories}[ \t]+test(?:s|ing)?\b|test[ \t]+cases?\b)|[ \t]*[,/][ \t]*(?:${categories}[ \t]*[,/][ \t]*){0,4}(?:(?:and|&)[ \t]+)?${categories}(?:[ \t]+(?:and|&)[ \t]+${categories})?[ \t]+test(?:s|ing)\b)`;
const scan = new RegExp(sharedTest+'|'+bounded([...skillNames.keys()].sort((a,b) => b.length-a.length)), 'giu');
const skillPatterns = new Map(skills.map(skill => [skill,new RegExp(bounded([...(aliases[skill] ?? []),skill]), 'iu')]));

function isLanguage(text,index) {
  const before = text.slice(Math.max(0,index-45),index);
  const after = text.slice(index+2,index+45);
  if (/^(?:-|[ ](?:to|live|above|beyond|through|out|the|for|into|ahead|further|with|on|from)\b)/i.test(after)) return false;
  return (!before.trim() && !after.trim()) || /^\s*[,/|+)]/.test(after) || /^(?:\s+(?:or|and)\s+(?:Rust|Java|Python|Ruby|Kotlin|C\+\+)\b|\s+(?:programming|developer|development|language|engineer|code|services|applications|microservices|experience|skills?|required)\b)/i.test(after)
    || /(?:[,/|:(]|(?:in|using|languages?|with|including|skills|and|or|requires?|required|learned|know|use|used|write|wrote|built))\s*$/i.test(before);
}

// An employer building a customer service platform, or an engineer
// working with a service department, is not claiming customer service work.
function serviceContext(text,start,end) {
  const after = text.slice(end,end+85);
  return /^\s+(?:(?:and|&)\s+operations?\s+)?(?:platforms?|software|products?|solutions?|applications?|systems?|tools?|objectives?|automation)\b/i.test(after)
    || /^\s+(?:or|and) operational settings?\b/i.test(after)
    || /^\s+(?:teams?|departments?|staff)\b/i.test(after)
      && /\b(?:with|to|for|alongside|across|from)\s+(?:(?:the|our|their)\s+)?$/i.test(text.slice(Math.max(0,start-45),start));
}

// A single scan keeps the original offsets for quotes and "X or Y" groups.
export function skillMentions(text) {
  const result = [];
  for (const hit of text.matchAll(scan)) {
    if (hit[1]) {
      const skill = canonicalSkill(hit[1]+' testing');
      result.push({skill,start:hit.index,end:hit.index+hit[0].length,sharedTest:true});
      continue;
    }
    const skill = skillNames.get(hit[0].toLowerCase());
    if (skill==='Customer service' && serviceContext(text,hit.index,hit.index+hit[0].length)) continue;
    // "Excel in problem-solving" is a verb.
    if (skill === 'Excel' && (/^ (?:in|at|as)\b(?! (?:spreadsheets?|finance|accounting))/i.test(text.slice(hit.index+hit[0].length)) && /(?:\b(?:you|to|who|and|will|can|,)|,)\s*$/i.test(text.slice(0,hit.index)))) continue;
    if (skill === 'Go' && hit[0].length === 2 && !isLanguage(text,hit.index)) continue;
    // E2E is common as a standalone skill, but "E2E encryption" and
    // "end-to-end delivery" do not demonstrate testing experience.
    if (skill==='End-to-end testing') {
      if (hit[0].length===3 && !/^[ \t]*(?:$|[,;|/().:+\n\r]|(?:automation|checks?|suites?|scenarios?|coverage|flows?|frameworks?)\b)/i.test(text.slice(hit.index+3))) continue;
      if (/test automation$/i.test(hit[0])) {
        const end = hit.index+hit[0].length;
        result.push({skill:'Test automation',start:end-'test automation'.length,end});
      }
    }
    if (skill==='Test frameworks' && /^(?:automated testing|test automation) /i.test(hit[0])) {
      result.push({skill:'Test automation',start:hit.index,end:hit.index+hit[0].lastIndexOf(' ')});
    }
    if (skill==='GitLab CI' && /CI\/CD$/i.test(hit[0])) {
      result.push({skill:'CI/CD',start:hit.index+7,end:hit.index+12});
    }
    result.push({skill, start:hit.index, end:hit.index+hit[0].length});
  }
  return result;
}
export const termIndex = (text, term) => {
  const skill = canonicalSkill(term);
  if (['Go','JavaScript','TypeScript','End-to-end testing','Test automation','Customer service'].includes(skill) || (skill.endsWith(' testing') && /(?: and | & |[,\/])/i.test(text))) return skillMentions(text).find(hit => hit.skill === skill)?.start ?? -1;
  return (skillPatterns.get(skill) ?? new RegExp(bounded([term]),'iu')).exec(text)?.index ?? -1;
};
export const hasTerm = (text, term) => termIndex(text,term) >= 0;
export const detectSkills = text => {
  const found = new Set(skillMentions(text).map(hit => hit.skill));
  return skills.filter(skill => found.has(skill));
};

export function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url.href : '';
  } catch {
    return '';
  }
}

export function classifySponsorship(text) {
  const observed = new Map();
  for (const raw of text.split(/(?<=[.!?;])(?<!\b[A-Z]\.[A-Z]\.)\s+|\n+/)) {
    const sentence = raw.trim();
    if (!sentence || /\?|questions? about/i.test(sentence)) continue;
    for (const key of ['visa','permit','lmia']) {
      const claim = supportClaim(sentence,key);
      if (claim && !observed.has(claim.status)) observed.set(claim.status, claim.evidence);
    }
    // Canadian listings often exclude applicants requiring sponsorship
    // without using the word “visa”. Exclude conference or sales sponsors.
    const denial = sentence.match(/\b(?:work(?:ing)?(?: in [\p{L} .-]{1,38})? without (?:requiring |needing )?(?:employer |company )?sponsorship|(?:we|employer) (?:cannot|can['’]t|are unable to|do not|will not) (?:provide|offer) sponsorship(?=\s*(?:[.,;]|$|for (?:employment|this (?:role|position)|work \w+))))/iu);
    if (denial) observed.set('unavailable',sentence.slice(Math.max(0,denial.index-80),denial.index+200));
    if (/^sponsorship (?:may|might|can) be considered(?:[.!]|$| for (?:an? )?(?:skilled worker |employment |work )?visa)/i.test(sentence))
      observed.set('conditional',sentence.slice(0,240));
  }
  if (observed.has('unavailable') && observed.size > 1) {
    return { status:'conditional', evidence:observed.get('unavailable')+' '+(observed.get('available') ?? observed.get('conditional')) };
  }
  for (const status of ['unavailable','conditional','available']) {
    if (observed.has(status)) return { status, evidence:observed.get(status) };
  }
  return {status:'unknown'};
}

// Several Canadian place names are also US cities. Resolve explicit state
// suffixes first and keep other locations in multi-country postings intact.
const usPlace = /\b(?:Vancouver,?\s+(?:WA|Washington)|Ontario,?\s+(?:CA|California)|New Brunswick,?\s+(?:NJ|New Jersey)|Toronto,?\s+(?:OH|Ohio))\b/gi;
const canadianPlace = /\b(?:Toronto|Montreal|Vancouver|Ottawa|Calgary|Edmonton|Winnipeg|Mississauga|Gatineau|Regina|Saskatoon|Quebec|Ontario|British Columbia|Alberta|Saskatchewan|Manitoba|New Brunswick|Nova Scotia|Newfoundland|Prince Edward Island|Yukon|Northwest Territories|Nunavut)\b/i;
// Avoid ambiguous country/territory codes such as CA, NL and NT.
const canadaCode = /(?:^|,\s*| - )(?:CAN|AB|BC|MB|NB|NS|NU|ON|QC|YT)(?=$|[,;/)]| (?:only|and|or)\b)/;

export function classifyLocation(location) {
  // Working hours alone do not establish eligibility to work from Canada.
  const places = location.replace(usPlace, 'USA');
  const canadian = places.split(/[,;|/]/).map(part => part.trim())
    .filter(part => !/\b(?:time[\s-]?zones?|working hours)\b/i.test(part)).join(', ');
  const result = [...countries].filter(([id, label]) => !['worldwide','other'].includes(id)
    && hasTerm(id === 'canada' ? canadian : location, label)).map(([id]) => id);
  for (const [id, expression] of Object.entries({
    'united-states': /\b(?:USA|US only|California|New York|San Francisco|Seattle|Chicago|Atlanta)\b/i,
    'united-kingdom': /\b(?:UK|England|Scotland|Wales|London(?!,?\s+(?:Canada|Ontario|ON)\b))\b/i,
    germany: /\b(?:Berlin|Munich|Deutschland)\b/i,
    india: /\b(?:Bengaluru|Bangalore)\b/i,
    malaysia: /\bKuala\s+Lumpur\b/i,
    'united-arab-emirates': /\b(?:UAE|Dubai|Abu Dhabi)\b/i,
  })) if (expression.test(places)) result.push(id);
  if (canadianPlace.test(fold(canadian)) || canadaCode.test(canadian)) result.push('canada');
  if (result.length) return [...new Set(result)];
  return ['other'];
}

// The calendar picker and the listing detail both use the viewer's local time.
// A date-only ISO string would be parsed at UTC midnight instead.
function localMidnight(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = new Date(date + 'T00:00:00');
  const [year, month, day] = date.split('-').map(Number);
  return midnight.getFullYear() === year && midnight.getMonth() === month - 1 && midnight.getDate() === day
    ? midnight.getTime() : NaN;
}

// QA is also used for manufacturing, clinical audits and business operations.
// Reject an explicit non-software specialty unless the title itself identifies
// software testing. Neither employer names nor description keywords qualify it.
const physicalQuality = /\b(?:factory|usine|packaging|emballage|supplier|fournisseur|manufacturing|fabrication|production line|industrial|assembly|automotive|autonomous vehicle|construction|hvac|mep|hardware|materiel|consumer devices?|wireless|interconnects?|electrical|mechanical|food (?:production|safety|quality)|test(?:ing)? (?:equipment|lab)|laboratoire|laboratory|inspection)\b/;
// An isolated “mobile” qualifier can describe the equipment in physical tests.
const equipmentTesting = /\b(?:camera|electromagnetic|actuation|flight test|aviation|aircraft|ssd|semiconductor|silicon|chipset|electronic components?|circuit board|weapon|hil|hardware in the loop)\b/;
const businessQuality = /\b(?:clinical|nurs(?:e|ing)|physician|patient care|pharmaceutical|medical (?:device|records)|medicare|cqv|cmc|financial crimes?|curriculum|marketing|campaigns?|call cent(?:er|re)|contact cent(?:er|re)|customer service|training supervisor|data annotation|art qa|audio qa|qa verifications?|compliance quality assurance)\b/;
const explicitSoftware = /\b(?:software|web|mobile (?:app|apps|applications?)|logiciels?|logicielle|sdet|sde t|s d e t|api|ios|android|playwright|selenium|cypress|devops|saas|salesforce)\b/;
function titleMatches(title, role) {
  if (role === 'qa') {
    const specialty = equipmentTesting.test(title) ||
      (physicalQuality.test(title) || businessQuality.test(title)) && !/\bmobile\b/.test(title);
    if (specialty && !explicitSoftware.test(title)) return false;
    if (inTest.test(title)) return true;
  }
  if (!rolePatterns.get(role)?.test(title)) return false;
  return !(['network', 'cloud'].includes(role) && /\bsales engineer\b/.test(title));
}

const fold = text => (text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
// Normalize common spelling variants before punctuation is split. Keep
// recognizable technical names and compound role constraints intact.
const searchText = text => fold(text)
  .replace(/\bs[ ._\p{Pd}]*d[ ._\p{Pd}]*e[ ._\p{Pd}]*t\b\.?/gu,'sdet')
  .replace(/\bq[ ._\p{Pd}]+a\b\.?/gu,'qa')
  .replace(/\bdev[ ._/\p{Pd}]+ops\b/gu,'devops')
  .replace(/\bsite[ _\p{Pd}]+reliability[ _\p{Pd}]+engineer\b/gu,'sre')
  .replace(/\bamazon web services\b/g,'aws')
  .replace(/\bgoogle cloud(?: platform)?\b/g,'gcp')
  .replace(/\bcyber[ ._\p{Pd}]+security\b/gu,'cybersecurity')
  .replace(/\b(front|back)[ _\p{Pd}]+end\b/gu,'$1end')
  .replace(/\bfull[ _\p{Pd}]+stack\b/gu,'fullstack')
  .replace(/\bci\s*[/\p{Pd} ]\s*cd\b/gu,'cicd')
  .replace(/\b(sr|jr)\.(?=\s|$)/g,'$1');
const normalizeTitle = title => searchText(title).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Keep a seniority modifier between a French job title and its specialization.
// "Développeur senior de tests automatisés" means "Senior SDET".
const englishInTest = /(?:software )?(?:(?:development |dev )?engineer|developer) in test(?:ing)?/;
const frenchInTest = /(?:developpeur|developpeuse|ingenieure?)(?: se| euse| e)?(?: (senior|junior|principale?|sr|jr))? (?:(?:(?:de )?logiciel(?:le|s)?|en developpement logiciel) en tests?|(?:logiciel(?:le)? |en developpement(?: logiciel)? )?(?:(?:de|en) tests? (?:automatises?|logiciels?)|en automatisation (?:de|des) tests?))/;
const inTest = new RegExp('\\b(?:sdet|sde t|s d e t|' + englishInTest.source + '|' + frenchInTest.source + ')\\b');
const inTestAliases = new RegExp(inTest.source, 'g');
const qaAliases = /\b(?:qa|software testing|quality assurance|assurance qualite)\b/;

// Keep technology names like C++, C# and Node.js intact in compound queries.
const testingText = query => searchText(query)
  .replace(/\b(sr|jr)\./g, '$1').replace(/\bdeveloppeur\.(euse|se)\b/g,'developpeur $1')
  .replace(/[(),/·_:;|&[\]“”"\p{Pd}\s]+/gu, ' ').trim();

export function relatedTestingQuery(query) {
  const text = testingText(query);
  if (!inTest.test(text)) return null;
  return text.replace(inTestAliases, ' $1 ').replace(/\s+/g, ' ').trim();
}

// Evidence is a literal short phrase in the source. A mention is never
// evidence that the position is a test engineer role.
export function testingMention(job) {
  return job.testingMention ?? job.description?.match(/\b(?:(?:software|unit|integration|automated|API|regression|end[ -]to[ -]end|performance) test(?:s|ing)?(?! equipment)|test automation|Playwright|Selenium|Cypress|Appium|JUnit|TestNG|JMeter)\b/i)?.[0];
}

export function testingQuery(query) {
  const text = testingText(query);
  if (inTest.test(text)) return 'sdet';
  if (qaAliases.test(text) || /\b(software test|test automation|test engineer|software tester)\b/.test(text)) return 'qa';
  return '';
}

// Browsing groups related titles. Keep this out of matchesJob itself:
// queues and scheduled reviews must retain their stricter search criteria.
// Remove only the role phrases, so “Senior SDET QA Automation Java” still
// requires Senior and Java. The QA gate below checks the actual job title.
const testingTitles = /\b(?:software )?(?:(?:automation )?(?:qa|quality assurance|assurance qualite)(?: test)?(?: automation)?(?: engineer| developer| tester)?|quality engineer|test automation(?: engineer| developer)?|(?:automated |automation )test(?:er|ing| engineer| developer)?|test engineer|software test(?:er|ing)?)\b/g;
export function matchesListing(job, filter, now = Date.now()) {
  if (!filter.query) return matchesJob(job,filter,now);
  const query = testingText(filter.query);
  const other = query.replace(inTestAliases,' $1 ').replace(testingTitles,' ');
  return matchesJob(job,other===query ? filter : {...filter,query:'qa '+other.trim()},now);
}

// Relevance orders already-eligible results. A title match is stronger than
// a mention elsewhere, and no title or text is ever changed for display.
export function searchRelevance(job, query) {
  const words = testingText(query);
  if (!words) return 0;
  const title = testingText(job.title);
  if ((' '+title+' ').includes(' '+words+' ')) return 3;
  if (inTest.test(words) && inTest.test(title)) return 2;
  if (/\b(?:automation|automated)\b/.test(words) &&
      /\b(?:automation|automated|automatisation|automatises?)\b/.test(title)) return 2;
  return titleMatches(title,'qa') && /\b(?:engineer|developer|automation)\b/.test(title) && testingQuery(words) ? 1 : 0;
}

function matchesQuery(job, query, title, role) {
  const text = (query ?? '').toLowerCase().trim();
  if (!text) return true;
  const haystack = job.search ?? [job.title, job.company, job.location, job.industry, ...(job.skills ?? [])].join(' ').toLowerCase();
  // Only a title can establish the role. Extra terms still constrain the job.
  const kind = testingQuery(text);
  const testing = kind || role === 'qa';
  if (testing && (!titleMatches(title,'qa') || (kind==='sdet' && !inTest.test(title)))) return false;
  const terms = kind === 'sdet' ? relatedTestingQuery(text) : testingText(text).replace(qaAliases, ' ').trim();
  if (!terms) return Boolean(kind);
  if (!role && /(?:^devops$|\bdevops (?:engineer|developer|specialist|architect)\b)/.test(terms) && !titleMatches(title,'devops')) return false;
  const normalized = searchText(haystack);
  const fields = normalized.includes('sre') || normalized.includes('gcp') || normalized.includes('aws')
    ? normalized+' '+fold(haystack) : normalized;
  return terms.split(/\s+/).every(term => {
    if (!term) return true;
    // ADET is distinct from SDET and cadet. Likewise Java is not JavaScript.
    if (testing || term==='adet' || term.length<4 || skillNames.has(term)) return hasTerm(fields,term);
    return fields.includes(term);
  });
}

export function matchesJob(job, filter, now = Date.now()) {
  if (filter.company && !job.company.toLowerCase().includes(filter.company.trim().toLowerCase())) return false;
  if (filter.skills || filter.mustExclude) {
    const terms=value=>(value || '').split(',').map(term=>term.trim()).filter(Boolean);
    const text=[job.title,job.search,job.description,...(job.skills??[])].join(' ');
    if (terms(filter.skills).some(term=>!hasTerm(text,term))) return false;
    if (terms(filter.mustExclude).some(term=>hasTerm(text,term))) return false;
  }
  const title = filter.role || filter.query ? normalizeTitle(job.title) : '';
  if (filter.role && !titleMatches(title, filter.role)) return false;
  if (filter.days || filter.since) {
    const posted = postedTime(job.posted);
    if (!(posted <= now)) return false;
    if (filter.since && !(posted >= localMidnight(filter.since))) return false;
    if (filter.days && (!['1', '2', '3', '7', '30'].includes(filter.days) || now - posted > Number(filter.days) * 86_400_000)) return false;
  }
  return matchesQuery(job, filter.query, title, filter.role)
    && matchesDiscovery(job,filter,now)
    && (!filter.sponsorship || job.sponsorship.status === filter.sponsorship)
    && (!filter.type || employmentType(job) === filter.type || !!filter.includeUnknown && !employmentType(job))
    && (!filter.level || job.level === filter.level)
    && (!filter.location || job.location.toLowerCase().includes(filter.location.toLowerCase()))
    && (!filter.relocation || job.relocation === 'available');
}

// Recheck scheduled end dates even when the local feed has gone stale.
export function isExpired(job, now = Date.now()) {
  return job.availability === 'expired' || job.availability === 'closed'
    || (job.expiresAt != null && !(postedTime(job.expiresAt) > now));
}
