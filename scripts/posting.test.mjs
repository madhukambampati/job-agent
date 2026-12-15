import assert from 'node:assert/strict';
import test from 'node:test';
import { postingAllowsForm, publicPosting } from '../extension/posting.mjs';
import { portalFor } from '../extension/portals.mjs';
const id='30000000-1111-2222-3333-444444444444';
test('one public detail page, without URL parameters, is distinct from form approval',()=>{
  for (const [provider,link] of [
    ['Greenhouse','https://job-boards.greenhouse.io/demo/jobs/3245'],
    ['Greenhouse','https://boards.eu.greenhouse.io/demo/jobs/254'],
    ['Workday','https://fixture.wd3.myworkdayjobs.com/en-CA/careers/job/Toronto/Quality_R-1234'],
    ['Lever','https://jobs.lever.co/demo/'+id],
    ['Ashby','https://jobs.ashbyhq.com/demo/'+id],
  ]) {
    assert.deepEqual(publicPosting(link+'?source=test&private=1#secret'),{provider,link,origin:new URL(link).origin});
    if (provider!=='Greenhouse') assert.equal(portalFor(link).unsupported,true);
    assert.equal(publicPosting(link+'/apply'),null);
  }
});
test('capture rejects impostors, collections, account pages and application forms',()=>{
  for (const url of [
    'https://job-boards.greenhouse.io.evil.test/demo/jobs/3245',
    'https://boards.greenhouse.io/demo/jobs/3245/application',
    'https://jobs.ashbyhq.com/fixture/login','https://jobs.ashbyhq.com/fixture/'+id+'/application',
    'https://jobs.lever.co/fixture/'+id+'/apply','https://jobs.lever.co/account/'+id,
    'https://jobs.lever.co/fixture','http://jobs.lever.co/demo/'+id,
    'https://subscriber@jobs.lever.co/demo/'+id,'https://jobs.lever.co:8000/demo/'+id,
    'https://fixture.wd3.myworkdayjobs.com/candidate/job/A/Example_R1',
    'https://fixture.wd3.myworkdayjobs.com/careers/job/%61ccount/Example_R1',
    'https://fixture.wd3.myworkdayjobs.com/careers/job/A/Example%3Fsecret_R1',
    'https://fixture.wd3.myworkdayjobs.com/careers/job/A/Example%2fprivate_R1',
    'https://himalayas.app/companies/fixture/jobs/123','javascript:void(0)',undefined,
  ]) assert.equal(publicPosting(url),null);
});

test('retained direct links bind scans to one exact employer, host, role and supported form',()=>{
  for (const [origin,path,suffix] of [
    ['https://job-boards.greenhouse.io','/tenant/jobs/3245',''],
    ['https://boards.eu.greenhouse.io','/tenant/jobs/3245',''],
    ['https://jobs.lever.co','/tenant/'+id,'/apply'],
    ['https://jobs.eu.lever.co','/tenant/'+id,'/apply'],
    ['https://jobs.ashbyhq.com','/tenant/'+id,'/application'],
  ]) {
    const application={source:origin};
    const form=origin+path+suffix;
    for (const link of [origin+path+'/?utm_source=test#overview',form]) {
      assert.equal(postingAllowsForm(form+'/?ref=example#panel',application,link),true);
      for (const wrong of [
        form.replace('/tenant/','/other/'),form.replace('/tenant/','/Tenant/'),
        origin+path.slice(0,-1)+'9'+suffix,form+'/extra',form.replace('https:','http:'),
        form.replace(origin,'https://other.example.org'),form.replace('https://','https://user@'),
        form.replace(origin,origin+':8443'),'https://not-the-form.example.test/',undefined,
      ]) assert.equal(postingAllowsForm(wrong,application,link),false,wrong);
      assert.equal(postingAllowsForm(form,{source:'https://other.example.org'},link),false);
      if (suffix) assert.equal(postingAllowsForm(origin+path,application,link),false);
    }
  }
  const origin='https://fixture.wd3.myworkdayjobs.com';
  const job=origin+'/en-CA/careers/job/Toronto/Quality_R-1234';
  assert.equal(postingAllowsForm(job+'/apply',{source:origin},job),false);
  assert.equal(postingAllowsForm('https://other.example.test/',{source:origin},job),false);
  assert.equal(postingAllowsForm('https://other.example.test/',{source:origin},job+'/apply'),false);
});

test('profile-only use, board links, fixtures and manual postings retain ordinary permission checks',()=>{
  const form='https://careers.example.test/apply';
  for (const posting of [undefined,'https://himalayas.app/jobs/one','https://greenhouse.careerkit.test/demo/jobs/3245',form]) {
    assert.equal(postingAllowsForm(form,{source:'https://example.org'},posting),true);
  }
  assert.equal(postingAllowsForm(form,undefined,'https://boards.greenhouse.io/tenant/jobs/3245'),true);
});
