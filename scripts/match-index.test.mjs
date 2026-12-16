import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileMatchCriteria, listingMatcher, scoreResume } from '../web/lib/scoring.mjs';
import { rankListings } from '../web/lib/discovery.mjs';
import { writeSegments } from './refresh.mjs';

const resume='Synthetic QA Engineer\nSkills\nPlaywright, SQL, Git, Java, Python, ISTQB, Postman\nExperience\n- 5 years of Python development\n- Designed manual and automated test cases.\nEducation\nBachelor of Science in Computer Science';
const jd='Required skills: SQL, Git, Python, Playwright, manual testing and test automation. Preferred: Selenium.';
const score=listingMatcher(resume);
test('the compact match estimate and full explanation agree across required and preferred evidence',()=>{
  for (const description of [jd,'Required: C# or Java. Preferred: Python or JavaScript.',
    'A bachelor’s degree in computer science is required. ISTQB required.',
    'Must have 4 years of Python development. Must have 6 years of Java experience.',
    'Required: SQL. You must have a current driving licence. Preferred: Kubernetes.',
    'We build software.','Required: SQL.','Preferred: Python, C++, Selenium.']) {
    const matchCriteria=JSON.parse(JSON.stringify(compileMatchCriteria(description)));
    for(const candidate of [resume,'Git, Python','I have never used SQL or Python.','']) {
      const compute=listingMatcher(candidate);
      assert.equal(compute({matchCriteria}),scoreResume(candidate,description).score,description);
    }
  }
});
test('unscored jobs and corrupt or legacy criteria have no invented estimate',()=>{
  for(const job of [undefined,{}, {metadataOnly:true,description:jd}, {matchCriteria:[[2,'SQL']]},
    {matchCriteria:[[4,{count:10}]]},{matchCriteria:[[4,'SQL'],[4,{}]]}, {matchCriteria:[[]]}]) assert.equal(score(job),null);
});
test('rank all pages by estimated match with freshness as a tie break, leave source order untouched', async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-match-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const now=Date.now(), release='e'.repeat(24);
  const jobs=Array.from({length:43},(_,i)=>({
    id:String(i), title:i<40?'Marketing QA Specialist':'QA Engineer', company:'Fixture', countries:['canada'],
    sponsorship:{status:'unknown'},posted:new Date(now-i*60000).toISOString(),verified:new Date(now).toISOString(),
    ...(!i?{description:'',metadataOnly:true}:{description:i<40?'Required: marketing, Adobe Photoshop, SQL and Kubernetes.':'Private introductory prose. '+jd})
  }));
  const {indexes}=await writeSegments(folder,release,jobs);
  const text=await readFile(join(folder,indexes.canada),'utf8');
  assert.doesNotMatch(text,/Private introductory prose|Synthetic QA Engineer|manual and automated test cases/);
  const rows=JSON.parse(text);
  assert.ok(rows[40].matchCriteria.length>=5);
  assert.ok(score(rows[40])>score(rows[1]));
  assert.equal(score(rows[40]),scoreResume(resume,jobs[40].description).score);
  assert.equal(score(rows[0]),null);
  const sorted=rankListings(rows,now,score);
  assert.deepEqual(sorted.slice(0,3).map(j=>j.id),['40','41','42']);
  assert.equal(sorted.at(-1).id,'0');
  assert.equal(rankListings(rows,now)[0].id,'1');
  assert.equal(rows[0].id,'0');
});
