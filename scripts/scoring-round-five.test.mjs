import { atsFixture } from './queue-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileMatchCriteria, indexMatcher, listingMatcher, scoreResume} from '../web/lib/scoring.mjs';
import {rankJobs} from '../web/lib/autopilot.mjs';

const tenure='5+ years of experience in software development, test automation, software quality engineering or a related technical discipline.';
const leadership='Technical leadership';
const distributed='Distributed systems';

function checked(resume,description) {
  const report=scoreResume(resume,description);
  const matchCriteria=JSON.parse(JSON.stringify(compileMatchCriteria(description)));
  assert.equal(listingMatcher(resume)({matchCriteria}),report.score,resume);
  return report;
}

test('role-linked tenure, direct leadership and distributed architecture evidence survive common PDF wraps',()=>{
  const resume=[
    'QA Engineer\nwith over\n8+\nyears of professional experience in\nsoftware quality assurance.',
    'Led and mentored a distributed team of 4 QA automation engineers.',
    'Validated integration between multiple microservices.',
    'Python, SQL, Git.',
  ].join('\n');
  const description='What you bring\n'+tenure+'\nTechnical leadership, distributed systems, Python, SQL and Git.';
  const report=checked(resume,description);
  assert.equal(report.breakdown.length,6);
  assert.deepEqual(report.breakdown.slice(0,3).map(row=>row.evidence),[
    'QA Engineer with over 8+ years of professional experience in software quality assurance.',
    'Led and mentored a distributed team of 4 QA automation engineers.',
    'Validated integration between multiple microservices.',
  ]);
  assert.equal(report.score,100);
  assert.equal(report.earned,24);
  assert.equal(report.total,24);
});

test('recognize a scoped minimum without borrowing years from colleagues, unrelated fields or separate statements',()=>{
  for (const text of [
    'Quality assurance engineer offering 8+ years of professional experience.',
    'SDET with 8 years in designing and maintaining testing frameworks.',
    'SDET with 8 years of experience across enterprise web and mobile applications.',
    'I worked as a test engineer for 8+ years.',
    '8+ yrs. of SQA experience.',
    'Eight plus\nyears in software\ntesting.',
    '8 years of hands-on experience in\nquality\nengineering.',
    'QA engineer with 8+ years of progressive experience delivering testing solutions.',
  ]) assert.equal(checked(text,tenure).breakdown[0].evidence,text.replaceAll('\n',' '),text);
  for (const text of [
    'Mentored a test engineer for eight years.',
    'Recruited a test engineer with 8+ years in QA.',
    'Collaborated with a team with 10 years in test automation.',
    'Collaborated with an SDET offering 8+ years of experience.',
    '8 years of sales experience. One year as a QA engineer.',
    'QA Engineer with eight years of IT experience in finance.',
    'QA engineer with less than\n5 years of experience.',
    'QA Engineer with 8+\n\nyears in testing.',
    '8+ years\n• QA tester',
    '8+ years in supply chain logistics.\nExperience in software testing.',
  ]) assert.equal(checked(text,tenure).score,0,text);
});

test('technical leadership requires direct responsibility, distribution needs architecture evidence',()=>{
  for (const [skill,texts] of [
    [leadership,['QA Test Lead','Lead QA Automation Engineer','Spearheaded the test strategy.',
      'Led a team of\n5 QA analysts.','Managed an offshore team of six automation testers.',
      'Provided technical direction to the engineering team.']],
    [distributed,['Worked on distributed web applications.', 'Tested a microservices-based architecture.',
      'Built event-driven microservices.', 'Validated messaging across independent microservices.']],
  ]) {
    for(const text of texts) {
      const [criterion]=checked(text,skill).breakdown;
      assert.equal(criterion.evidence,text.replaceAll('\n',' '),text);
      assert.equal(indexMatcher(text)([skill]),100,text);
    }
  }
  for (const text of [
    'Mentored engineers and worked on microservices.',
    'Technical lead assigned a task to me.',
    'Test lead: Example Person',
    'Worked with the distributed systems team.',
    'Worked with a QA Test Lead across distributed teams.',
    'Collaborated with technical leadership on tooling.',
    'Owned test automation scripts.',
    'Learning about microservices architecture.',
    'Did not lead any teams or build distributed services.',
  ]) {
    assert.equal(checked(text,leadership+', '+distributed).score,0,text);
    assert.equal(indexMatcher(text)([leadership,distributed]),0,text);
  }
});

test('two mandatory gaps retain the weighted score and let incremental evidence change list and queue eligibility',t => {
  const description='Terraform and Kubernetes.\nRequired: SQL, Python, Java, Git, Selenium, Playwright, Docker and Jenkins.\nPreferred: Postman, TypeScript.';
  const resume='SQL, Python, Java, Git, Selenium, Playwright, Postman, TypeScript';
  const job={id:'weighted',title:'QA Engineer',company:'Test fixture',source:'Jobicy',
    applyUrl:'https://jobicy.com/jobs/12-fixture',availability:'active',description};
  for (const [more,earned,score] of [['',26,65],[', Terraform',29,73],[', Terraform, Kubernetes',32,80]]) {
    const text=resume+more;
    const report=checked(text,description);
    assert.equal(report.earned,earned);
    assert.equal(report.total,40);
    assert.equal(report.cap,null);
    assert.equal(report.score,score);
    assert.match(report.reasons.join(' '),/2 must-haves are unverified/);
    assert.equal(checked(text+'\nSQL, Python, SQL, Playwright',description).score,score);
    const queue=rankJobs([atsFixture(t,job)],{resume:text,minMatch:70});
    assert.equal(queue.total,Number(score>=70));
    if(queue.total) {
      assert.equal(queue.matches[0].score,score);
      assert.ok(['Docker','Jenkins'].every(term=>queue.matches[0].gaps.includes(term)));
    } else assert.equal(queue.bestBelow.score,score);
  }
  assert.equal(checked('Python','Python').score,50);
  assert.equal(checked('Python','').score,null);
});
