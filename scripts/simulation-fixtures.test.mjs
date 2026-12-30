import {test} from 'node:test';
import assert from 'node:assert/strict';
import {jobs, resumes, draftFor, matchFor} from '../simulation/fixtures.mjs';
import {scoreResume} from '../web/lib/scoring.mjs';

const sample = id=>jobs.find(job=>job.id===id);

test('Auto Apply samples stay fictional and cover both time windows and employer holds',()=>{
  assert.equal(new Set(jobs.map(job=>job.id)).size,jobs.length);
  assert.equal(new Set(jobs.map(job=>job.postingId)).size,jobs.length-1);
  assert.equal(sample('qa-copy').postingId,sample('qa-1').postingId);
  assert.equal(sample('qa-8').company,sample('qa-1').company);
  assert.notEqual(sample('qa-8').postingId,sample('qa-1').postingId);
  assert.deepEqual(new Set(jobs.map(job=>job.stage).filter(Boolean)),new Set(['Interview','Offer']));
  assert.ok(jobs.some(job=>job.ageHours>48 && job.ageHours<=168));
  const eligible=jobs.filter(job=>job.country==='Canada' && job.ageHours<=48 && !job.stage && matchFor(job,'qa').score>=90);
  assert.deepEqual(new Set(eligible.map(job=>job.outcome)),new Set([
    'receipt','lost','unknown','question','verification','manual','failed',
  ]));
  for(const job of jobs) {
    assert.ok(Object.isFrozen(job) && Object.isFrozen(job.skills));
    assert.doesNotMatch(JSON.stringify(job),/https?:|@|applyUrl|endpoint|token/i);
    assert.match(job.company,/ Example$/);
  }
  for(const resume of resumes) {
    assert.ok(Object.isFrozen(resume));
    assert.match(resume.text,/@example\.test/);
  }
});

test('Sample scoring uses the standard resume, preserves gaps and links all draft changes to exact source lines',()=>{
  for(const job of jobs) for(const resume of resumes) {
    const report=matchFor(job,resume.id);
    const scored=scoreResume(resume.text,job.description,job.title);
    assert.equal(report.score,scored.score);
    assert.ok(report.matched.length+report.gaps.length>=5);
    assert.ok(report.evidence.every(quote=>resume.text.includes(quote)));
    for(const mode of ['off','honest','aggressive']) {
      const draft=draftFor(job,resume.id,mode);
      assert.equal(draft.score,report.score);
      if(mode==='off') assert.equal(draft.resume,resume.text);
      const original=resume.text.split('\n');
      for(const line of original.filter(s=>s.startsWith('- ') || s.includes('Sample Workshop'))) {
        assert.ok(draft.resume.includes(line));
      }
      assert.ok(draft.changes.length);
      for(const change of draft.changes) assert.equal(change.evidence, original[change.line-1]);
      for(const gap of report.gaps) assert.ok(!(draft.resume+draft.cover).includes(gap),gap);
      assert.ok(draft.cover.includes(job.company) && draft.cover.includes(job.title));
      assert.ok(draft.cover.endsWith('Taylor Example'));
      const words=draft.cover.split(/\s+/).length;
      assert.ok(words>=250 && words<=350);
    }
  }
});

test('Auto Apply rehearsal changes score by resume and document wording by mode',()=>{
  const qa=sample('qa-1'),dev=sample('dev-1');
  assert.ok(matchFor(qa,'qa').score>matchFor(qa,'dev').score);
  assert.ok(matchFor(dev,'dev').score>matchFor(dev,'qa').score);
  const drafts=['off','honest','aggressive'].map(mode=>draftFor(qa,'qa',mode));
  assert.equal(new Set(drafts.map(x=>x.resume)).size,3);
  assert.deepEqual(matchFor(sample('qa-8'),'qa').gaps,['Cypress']);
});

test('Auto Apply rehearsal rejects unknown inputs and cannot process supplied content or mutable records',()=>{
  const job=jobs[0];
  assert.throws(()=>matchFor({id:'remote-job'},'qa'),/sample/);
  assert.throws(()=>draftFor(job,'remote-resume','honest'),/sample/);
  assert.throws(()=>draftFor(job,'qa','unsupported'),/tailoring/);
  const sampleOnly=draftFor({...job,title:'Untrusted',company:'Untrusted',description:'Untrusted'},'qa','off');
  assert.doesNotMatch(JSON.stringify(sampleOnly),/Untrusted/);
  assert.equal(sampleOnly,draftFor(sample('qa-copy'),'qa','off'));
  assert.throws(()=>sampleOnly.matched.push('Untrusted'),TypeError);
  assert.throws(()=>{sampleOnly.changes[0].evidence='Untrusted';},TypeError);
});
