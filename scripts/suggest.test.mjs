import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesJob } from '../web/lib/jobs.mjs';
import { suggestQuery } from '../web/lib/suggest.mjs';

test('local suggestions handle typos and transpositions while preserving surrounding terms', () => {
  assert.equal(suggestQuery('adet',[]),'SDET');
  assert.equal(suggestQuery('Senior SDTE Java',[]),'Senior SDET Java');
  assert.equal(suggestQuery('QA enginer',[]),'QA engineer');
  assert.equal(suggestQuery('QA enginere',[]),'QA engineer');
  assert.equal(suggestQuery('softwrae develper',[]),'software developer');
  assert.equal(suggestQuery('devpos engineer',[]),'DevOps engineer');
  assert.equal(suggestQuery('SDET (Playwrigth) C++',[]),'SDET (Playwright) C++');
  assert.equal(suggestQuery('Manulief QA',[{company:'Manulife'}]),'Manulife QA');
  assert.equal(suggestQuery('SDET Skyalrk',[{title:'SDET Skylark'}]),'SDET Skylark');
});

test('valid words and ambiguous, short, sensitive or unsupported inputs are left alone', () => {
  const original = [{title:'Senior ADET Analyst',company:'Manulife',skills:['JavaScript']}];
  assert.equal(suggestQuery('ADET',original),'');
  assert.equal(suggestQuery('Manulife QA',original),'');
  for (const query of ['','SDET','QA','QA engineer','Python','abc','x'.repeat(150),'foo@enginer.test','https://enginer.test','qzzqzz']) {
    assert.equal(suggestQuery(query,original),'',query);
  }
  assert.equal(matchesJob({title:'Senior SDET'},{query:'ADET'}),false);
  assert.equal(matchesJob({title:'QA Engineer'},{query:'QA enginer'}),false);
});

test('role and domain spelling variants cross-match without incidental role or skill hits', () => {
  for (const [title,query] of [['Q.A. Engineer','quality-assurance engineer'], ['QA Engineer','Q.A. Engineer'],
    ['S.D.E.T.','SDE-T'],['SDE-T','S.D.E.T.'],['Dev Ops Engineer','devops engineer'],['DevOps Engineer','Dev-Ops Engineer'],
    ['Site Reliability Engineer','SRE'],['SRE','Site Reliability Engineer'],['Front-end Developer','frontend developer'],
    ['Senior Full Stack Engineer','Full-stack engineer'],['Cyber Security Engineer','Cybersecurity'],
    ['Google Cloud Engineer','GCP Engineer'],['Google Cloud Engineer','cloud'],['CI/CD Engineer','CI-CD']]) {
    assert.ok(matchesJob({title},{query}),title+' / '+query);
  }
  const qa = {title:'Q.A. Engineer',company:'Fixture',skills:['JavaScript','C++','Node.js','Kubernetes','CI/CD']};
  for (const query of ['QA (K8s)','QA, NodeJS','QA C++','QA CI/CD']) assert.ok(matchesJob(qa,{query}),query);
  for (const query of ['S.D.E.T.','QA Java','SDET','DevOps']) assert.ok(!matchesJob(qa,{query}),query);
  assert.ok(!matchesJob({title:'Software Engineer',company:'QA Engineers',skills:['SDET']},{query:'Q.A.'}));
  assert.ok(!matchesJob({title:'Sales Engineer',company:'DevOps'},{query:'DevOps Engineer'}));
  assert.ok(!matchesJob({title:'JavaScript developer'},{query:'Java'}));
  assert.ok(!matchesJob({title:'MySQL developer'},{query:'SQL'}));
});
