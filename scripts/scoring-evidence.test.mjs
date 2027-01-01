import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criterionLabel, evidenceQuote, indexMatcher, scoreResume } from '../web/lib/scoring.mjs';

const tenure = '5+ years of experience in software development, test automation, software quality engineering, or a related technical discipline';
const evidence = (resume, requirement) => scoreResume(resume,requirement).breakdown[0].evidence;

test('one directly scoped QA or software tenure satisfies a multi-path minimum', () => {
  for (const statement of [
    'Senior SDET with over 8 years of experience building test frameworks.',
    'Quality engineer with more than five years of experience.',
    'Software tester with 5+ years of experience.',
    'QA Engineer, 6 years of professional experience.',
    '7 years as a developer in test.',
    '6 years in test engineering.',
    'QA automation engineer with 6 years of experience in designing and implementing Selenium frameworks.',
    '8 years of API testing.',
    'SDET with 7 years’ experience developing Java frameworks.',
  ]) {
    const report = scoreResume(statement,tenure);
    assert.equal(report.breakdown.length,1);
    assert.equal(report.breakdown[0].evidence,statement,statement);
  }
  for (const statement of [
    'SDET with 9 years in finance.',
    'Senior SDET with over 10 years in accounting.',
    'Software developer with 9 years of experience working in finance.',
    'Supported a QA team with 10 years of experience.',
    'Worked with an SDET with 9 years of experience.',
    '10 years of SQL. An SDET for 2 years.',
    'QA, Selenium, Python. 8 years of experience.',
    '5 years in sales. Learning QA.',
    'Professional profile. QA Engineer 2015–2025.',
    '3 years of QA, 4 years of software development.',
    'Software tester with nearly 5 years of experience.',
  ]) assert.equal(evidence(statement,tenure),undefined,statement);
  assert.equal(evidence('7 years as a software developer in test','5 years of software development'),undefined);
});

test('technical leadership and distributed systems use direct quotes and contextual equivalents', () => {
  const requirement = 'Technical leadership and distributed systems required.';
  for (const [lead,system] of [
    ['Technical Lead','Built a distributed architecture.'],
    ['Served as a tech lead.','Tested distributed applications.'],
    ['Led a team of 5 QA engineers.','Designed distributed microservices.'],
    ['Led a team of five QA engineers.','Tested distributed computing services.'],
    ['Led software engineering teams.','Maintained distributed backend services.'],
    ['QA Lead','Tested distributed event-driven systems.'],
  ]) {
    const resume = lead+'\n'+system;
    const report = scoreResume(resume,requirement);
    assert.deepEqual(report.breakdown.map(row=>row.evidence),[lead,system],resume);
    assert.equal(indexMatcher(resume)(['Technical leadership','Distributed systems']),100,resume);
    assert.equal(evidenceQuote(lead,'Technical leadership'),lead);
    assert.equal(evidenceQuote(system,'Distributed systems'),system);
  }
  for (const statement of [
    'Mentored colleagues on distributed teams.',
    'Led a team of sales representatives.',
    'Reported to the technical lead and worked on microservices.',
    'Reported to technical leadership in our distributed team.',
    'Learning distributed architecture and hoping to serve as a tech lead.',
    'Worked with a QA lead in a geographically distributed organization.',
  ]) {
    const report = scoreResume(statement,requirement);
    assert.ok(report.breakdown.every(row=>!row.evidence),statement);
    assert.equal(indexMatcher(statement)(['Technical leadership','Distributed systems']),0,statement);
  }
  const nearby = scoreResume('Mentored colleagues on microservices.',requirement);
  assert.deepEqual(nearby.breakdown.map(row=>row.related),[['Mentorship'],['Microservices']]);
});

test('short PDF wraps preserve scope, while unlinked roles and tenure need review', () => {
  const statement = 'Eight plus years of experience in\nsoftware testing. Provided technical\nleadership on distributed\nsystems.';
  const report = scoreResume(statement,tenure+'\nTechnical leadership, distributed systems');
  assert.ok(report.breakdown.every(row=>row.evidence && statement.replaceAll('\n',' ').includes(row.evidence)));
  assert.equal(evidence('5+ years\nin QA',tenure),'5+ years in QA');
  assert.equal(evidence('5 years of\nexperience in software testing',tenure),'5 years of experience in software testing');
  for (const resume of ['QA Engineer\n7 years','7 years\n\nin QA','7 years\n• QA Engineer']) {
    const row = scoreResume(resume,tenure).breakdown[0];
    assert.equal(row.evidence,undefined,resume);
    assert.match(row.mention,/QA/,resume);
  }
  assert.equal(evidence('No technical\nleadership.','Technical leadership required'),undefined);
  assert.equal(evidence('6 years of penetration testing.','5 years in QA'),undefined);
});

test('a required alternative replaces general and preferred repetitions, independent of candidate or order', () => {
  const intro = 'Our ELT platform supports data pipelines.';
  const requirement = 'Required: Advanced SQL and experience validating data pipelines, ETL, or ELT processes';
  for (const jd of [intro+'\n'+requirement, requirement+'\nResponsibilities\n'+intro+'\nPreferred: ETL']) {
    const gap = scoreResume('SQL',jd);
    assert.deepEqual(gap.breakdown.map(row=>row.skill),['SQL','Data pipelines or ETL or ELT']);
    assert.equal(gap.score,50);
    assert.equal(gap.cap,60);
    const pipeline = gap.breakdown[1];
    assert.equal(pipeline.weight,4);
    assert.match(pipeline.source,/data pipelines, ETL, or ELT/);
    for (const [statement,expected] of [
      ['Owned an extract, transform and load process.','ETL'],
      ['Maintained extract-load-transform workflows.','ELT'],
      ['Built data pipelines.','Data pipelines'],
    ]) {
      const result = scoreResume('SQL\n'+statement,jd);
      assert.equal(result.breakdown.length,2);
      assert.equal(criterionLabel(result.breakdown[1]),expected);
      assert.equal(result.breakdown[1].evidence,statement);
    }
  }
  assert.equal(evidence('Maintained ELT pipelines.','ETL required'),undefined);
  assert.equal(evidence('Maintained ETL pipelines.','ELT required'),undefined);
});

test('independent mandates and non-equivalent alternatives retain their own gates', () => {
  const report = scoreResume('ELT','Required: ETL or ELT\nETL\nSQL or data pipelines\nSQL or Java');
  assert.deepEqual(report.breakdown.map(row=>row.skill),['ETL','SQL or Data pipelines','SQL or Java']);
  assert.equal(report.score,0);
  assert.equal(scoreResume('ELT','Required: ETL and ELT').score,50);
  assert.equal(scoreResume('Java','Distributed systems or Java').breakdown.length,1);
});

test('named frameworks and risk-based testing are shown as evidence without adding to a posting', () => {
  const row = (resume,posting) => scoreResume(resume,posting).breakdown[0];
  const wanted = 'Experience building test frameworks required';
  assert.match(row('Skills\nRobot Framework, TestNG',wanted).evidence,/Robot Framework/);
  assert.match(row('Projects\n• Playwright API Test Framework: typed service clients.',wanted).evidence,/API Test Framework/);
  assert.equal(row('Skills\nlearning JUnit',wanted).evidence,undefined);
  assert.deepEqual(scoreResume('Skills\nSQL','JUnit required').breakdown.map(item=>item.skill),['JUnit']);
  const risk = row('• Used risk-based testing to plan releases.','Risk management required');
  assert.equal(risk.evidence,undefined);
  assert.deepEqual(risk.related,['Risk-based testing']);
});
