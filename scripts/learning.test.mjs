import {test} from 'node:test';
import assert from 'node:assert/strict';
import {learningLinks} from '../web/lib/learning.mjs';
import {skillVocabulary} from '../web/lib/jobs.mjs';

test('learning recommendations use fixed TechVisual pages, no job parameters or private input',()=>{
  const entry=skill=>({skill,kind:'skill',weight:3});
  const links=learningLinks([entry('WCAG'),entry('axe'),entry('MissingPrivateMarker'),entry('https://invalid.test'),{...entry('SQL'),evidence:'Private text'}, {...entry('Docker'),weight:4}]);
  assert.deepEqual(links.map(link=>link.label),['Docker images','Web accessibility']);
  for(const skill of skillVocabulary) {
    const paths=learningLinks([entry(skill)]);
    for(const {href} of paths) assert.match(href,/^https:\/\/techvisual-fresher-roadmaps\.techvisual\.pages\.dev\/(?:learn|career-paths)\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/);
  }
  assert.equal(learningLinks([...skillVocabulary].map(entry)).length,5);
});
