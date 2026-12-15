import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardName,locationSummary,portalName} from '../web/lib/listing-display.mjs';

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

test('a destination label requires the exact HTTPS application host or a Workday tenant',()=>{
  for (const [host,name] of [
    ['example.wd3.myworkdayjobs.com','Workday'], ['jobs.ashbyhq.com','Ashby'],
    ['job-boards.greenhouse.io','Greenhouse'], ['boards.eu.greenhouse.io','Greenhouse'],
    ['jobs.lever.co','Lever'], ['jobs.eu.lever.co','Lever'],
  ]) assert.equal(portalName('https://'+host+'/fixture/jobs/123'),name);
  for (const url of ['https://jobs.ashbyhq.com.example.test','http://jobs.lever.co',
    'https://test.invalid/jobs.lever.co', 'https://xmyworkdayjobs.com/job',
    'https://tenant.myworkdayjobs.com.example.test', 'https://example@jobs.lever.co/test',
    'https://boards.greenhouse.io:8443/fixture', 'https://jobicy.com/jobs/example', '']) {
    assert.equal(portalName(url),'');
  }
});
