import test from 'node:test';
import assert from 'node:assert/strict';
import {canadaEligibility, publishedPay, paySignal, following} from '../web/lib/decision.mjs';
import {listingMatcher, compileMatchCriteria, scoreResume} from '../web/lib/scoring.mjs';
import {starters} from '../web/lib/one-tap-boards.mjs';

test('Canada remote signals require explicit source evidence and never imply visa eligibility',()=>{
  const remote={workplace:'remote',countries:['canada'],location:'Remote'};
  for (const remoteEligibility of [undefined,'unknown']) {
    assert.equal(canadaEligibility({...remote,remoteEligibility}),'Canada eligibility unknown');
  }
  assert.equal(canadaEligibility({...remote,remoteEligibility:'worldwide'}),'Canada included · worldwide');
  assert.equal(canadaEligibility({...remote,remoteEligibility:'restricted'}),'Canada listed');
  assert.equal(canadaEligibility({workplace:'hybrid'}),'');
});

test('Public salary labels preserve unit and currency and identify a partial pay overlap',()=>{
  const job={salary:{min:80000,max:110000,currency:'CAD',interval:'year'}};
  assert.equal(publishedPay(job),'CAD 80,000–110,000 / year');
  assert.equal(paySignal(job,{minSalary:'95000',currency:'CAD'}),'Pay range overlaps floor');
  assert.equal(paySignal(job,{minSalary:'80000',currency:'CAD'}),'Meets pay floor');
  assert.equal(paySignal(job,{minSalary:'120000',currency:'CAD'}),'Below pay floor');
  assert.equal(paySignal(job,{minSalary:'90000',currency:'USD'}),'');
  assert.equal(publishedPay({}),'');
  assert.equal(publishedPay({salary:{...job.salary,currency:''}}),'');
});

test('First-run company preference recognizes the existing twelve and respects an empty custom list',()=>{
  assert.equal(starters.length,12);
  assert.ok(starters.every(item=>following(starters)({company:item.name.toUpperCase()})));
  assert.equal(following([])({company:starters[0].name}),false);
  assert.equal(following(starters)({company:starters[0].name+' Consulting'}),false);
});

test('Card evidence quotes use the same criteria as the weighted score and exclude negated skills',()=>{
  const resume='QA Analyst\nSkills\nPython and SQL\nNo experience with Selenium.';
  const description='Required skills: Python, SQL, Selenium and TypeScript.';
  const job={matchCriteria:compileMatchCriteria(description)};
  const estimate=listingMatcher(resume), details=scoreResume(resume,description);
  assert.equal(estimate(job),details.score);
  assert.deepEqual(estimate.explain(job).map(row=>row.evidence),details.breakdown.map(row=>row.evidence));
  for(const row of estimate.explain(job)) if(row.evidence) assert.ok(resume.includes(row.evidence));
  assert.equal(estimate.explain(job).find(row=>row.skill==='Selenium').evidence,undefined);
  assert.deepEqual(estimate.explain({metadataOnly:true}),[]);
});
