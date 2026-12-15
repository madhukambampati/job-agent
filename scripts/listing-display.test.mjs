import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardName,locationSummary} from '../web/lib/listing-display.mjs';

test('handoff notices use the actual board host, never words inside a link',()=>{
  assert.equal(boardName('https://himalayas.app/companies/example/jobs/qa'), 'Himalayas');
  assert.equal(boardName('https://www.jobicy.com/jobs/example'), 'Jobicy');
  for (const value of ['https://himalayas.app.example.test','https://jobs.test/jobicy.com','https://himalayas.app@jobs.test','http://jobicy.com','']) {
    assert.equal(boardName(value),'');
  }
});
test('location summaries retain compound ISO names and full short locations',()=>{
  const job={source:'Himalayas',location:'Canada, Anguilla, Bonaire, Sint Eustatius and Saba, Australia, Virgin Islands, British, Virgin Islands, U.S.'};
  assert.equal(locationSummary(job),'Canada, Anguilla, Bonaire, Sint Eustatius and Saba +3 more');
  assert.equal(locationSummary({source:'Jobicy',location:'Toronto, Ontario, Canada'}),'Toronto, Ontario, Canada');
  assert.equal(locationSummary({location:''}),'');
});
