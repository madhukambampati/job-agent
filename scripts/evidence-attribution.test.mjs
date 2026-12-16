import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareApplication} from '../web/lib/application.mjs';
import {scoreResume,indexMatcher} from '../web/lib/scoring.mjs';

test('an existing test suite never becomes an invented accomplishment in a draft or score', () => {
  const description='Required: test automation.';
  for (const line of [
    'Automated tests for checkout were missing when I joined.',
    'Automated tests for the payment service are maintained by the developers.',
    'Automated tests on the old branch failed.',
    'Automated tests for checkout detected an issue I fixed.',
  ]) {
    const resume='Example Candidate\nSkills\nSQL, Java\nWork Experience\n• '+line;
    const draft=prepareApplication({title:'QA Engineer',description,resume});
    assert.equal(draft.resumeText,resume);
    assert.doesNotMatch(draft.letterText,/I (?:also )?automated tests|I implemented test automation/i);
    assert.deepEqual(draft.matchedSkills,[]);
    assert.equal(indexMatcher(resume)(['Test automation']),0);
    const [term]=scoreResume(resume,description).breakdown;
    assert.equal(term.evidence,undefined);
    assert.equal(term.mention,line);
  }
  for (const active of ['Automated tests for checkout using Selenium.', 'Automated tests for checkout to run in CI.']) {
    assert.equal(scoreResume(active,description).breakdown[0].evidence,active);
    assert.equal(indexMatcher(active)(['Test automation']),100);
  }
});

test('lead titles and years must refer to the applicant and the relevant field', () => {
  for (const line of ['My manager was promoted to QA Lead.', 'Supported an engineer who was promoted to QA lead.', 'Tech lead: Sam Example']) {
    assert.equal(indexMatcher(line)(['Technical leadership']),0,line);
    assert.equal(scoreResume(line,'Technical leadership required.').breakdown[0].evidence,undefined,line);
  }
  for (const line of ['QA Engineer with 8 years of retail experience.', 'I worked under an SDET with 10 years of experience.']) {
    assert.equal(scoreResume(line,'Required: 5+ years in QA.').breakdown[0].evidence,undefined,line);
  }
  for (const line of ['Promoted to QA Lead.', 'I was promoted to technical lead.', 'Served as an engineering lead.']) {
    assert.equal(indexMatcher(line)(['Technical leadership']),100,line);
  }
});
