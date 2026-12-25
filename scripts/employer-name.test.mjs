import { test } from 'node:test';
import assert from 'node:assert/strict';
import { employerMatches } from '../web/lib/employer-name.mjs';

const id='10000000-0000-4000-8000-000000000000';
test('a posting may use a brand name when the listing label is its own board', () => {
  assert.ok(employerMatches('Sample Digital','sample-digital','https://jobs.ashbyhq.com/other/'+id));
  assert.ok(employerMatches('Sample, Inc.','Sample','https://example.test/jobs/1'));
  assert.ok(employerMatches('Sample Systems','Sample','https://jobs.lever.co/sample/'+id));
  assert.ok(employerMatches('Example Commerce','sample-hq','https://jobs.ashbyhq.com/samplehq/'+id));
  assert.ok(employerMatches('Sample Foods Group','Sample Foods Ltd.','https://job-boards.greenhouse.io/samplefoodsltd/jobs/123'));
});

test('a different employer, board or website keeps the mismatch', () => {
  for (const [shown,listed,link] of [
    ['Other','Sample','https://jobs.lever.co/other/'+id],
    ['Sample Systems','Sample','https://jobs.lever.co/samplesystems/'+id],
    ['Sample Systems','Sample','https://example.test/sample/'+id],
    ['Sample Systems','Sample','https://jobs.lever.co.example.test/sample/'+id],
    ['Other','','https://jobs.lever.co/'],['Other','Sample','not a link'],
  ]) assert.equal(employerMatches(shown,listed,link),false,shown+' '+link);
});
