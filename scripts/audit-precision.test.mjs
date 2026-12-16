import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesJob,relatedTestingQuery} from '../web/lib/jobs.mjs';
import {opportunities} from '../web/lib/insights.mjs';
import {compileMatchCriteria,scoreResume} from '../web/lib/scoring.mjs';

test('software QA and SDET expansion exclude explicitly unrelated quality disciplines',()=>{
  const keywords={company:'Software and Web',skills:['Selenium','Playwright'],description:'Work with software teams.'};
  for(const title of ['Factory System Test Lead','Marketing QA Specialist','Supplier Packaging Quality Engineer',
    'Manager, Supplier Quality Engineer','Quality Engineer, Automotive','Factory Test Engineer','Financial Crimes QA Analyst',
    'Camera Test Engineer','Electromagnetic Effects Test Engineer','Actuation Test Engineer',
    'QA Reviewer, Data Annotation','Flight Test Lead, Device Platform (Mobile & Controller)','Staff Engineer, SSD Test Engineer',
    'QA Training Supervisor','Quality Assurance & Inspection Manager','Quality Assurance Nurse','QA Manager, Medical Records']) {
    for(const filter of [{query:'qa'},{role:'qa'},{role:'qa',query:'QA'},{role:'qa',query:relatedTestingQuery('SDET')}]){
      assert.equal(matchesJob({...keywords,title},filter),false,title+' '+JSON.stringify(filter));
    }
    // Excluding an unrelated specialty from software testing never hides the underlying listing.
    assert.equal(matchesJob({...keywords,title},{}),true);
  }
  assert.equal(matchesJob({title:'Marketing QA Specialist'},{role:'marketing'}),true);
});

test('specialty exclusions preserve explicit software QA and all combined constraints',()=>{
  const now=Date.parse('2026-12-16T09:00:00Z');
  const base={type:'full-time',workplace:'remote',posted:'2026-12-15T22:00:00Z'};
  const filter={role:'qa',query:'QA',type:'full-time',workplace:'remote',days:'1'};
  for(const title of ['QA Engineer, Clinical Software','SDET - Factory Systems','Mobile QA, Marketing','SDET - Flight Test','Software Test Engineer, Camera Platform',
    'QA Engineer (Playwright) - Packaging','QA/DevOps Engineer','Senior QA Engineer','Software Development Engineer in Test']) {
    const row={...base,title};
    assert.ok(matchesJob(row,filter,now),title);
    for(const mismatch of [{type:'contract'},{workplace:'onsite'},{posted:'2026-12-14T22:00:00Z'}]){
      assert.equal(matchesJob({...row,...mismatch},filter,now),false);
    }
  }
});

test('strong matches use weighted resume criteria, never raw skill overlap or metadata',()=>{
  const resume='Skills\nSQL, Python, Java, Playwright, CI/CD';
  const description='Required: SQL, Python, Java, Playwright, CI/CD. Preferred: Kubernetes.';
  const estimate=scoreResume(resume,description).score;
  assert.ok(estimate>=80 && estimate<100);
  const row={title:'QA Engineer',skills:['SQL','Kubernetes'],matchCriteria:compileMatchCriteria(description)};
  const jobs=[row,{...row,metadataOnly:true},{skills:['SQL']},{skills:['SQL'],description:'Required: SQL.'}];
  assert.deepEqual(opportunities(jobs,resume,estimate),{total:4,rated:2,strong:1,fresh:0,gaps:[['Kubernetes',1]]});
  assert.equal(opportunities(jobs,resume,estimate+1).strong,0);
});
