import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectedJob, directDestination, portalGuidance } from '../extension/direct.mjs';
import { permitsScan } from '../extension/lib.mjs';
import { postingAllowsForm, publicPosting } from '../extension/posting.mjs';
import { portalFor } from '../extension/portals.mjs';
import { pinpointLink } from '../extension/pinpoint.mjs';
import { packAllowed, queueAllowed } from '../extension/attempts.mjs';

const uuid='00000000-1111-2222-3333-444444444444';
const jobs=[
  ['Greenhouse','https://job-boards.greenhouse.io/tenant/jobs/3456',''],
  ['Lever','https://jobs.lever.co/tenant/'+uuid,'/apply'],
  ['Ashby','https://jobs.ashbyhq.com/tenant.test/'+uuid,'/application'],
  ['Workday','https://tenant.wd5.myworkdayjobs.com/en-CA/jobs/job/Toronto/QA_R-1234',null],
  ['SmartRecruiters','https://jobs.smartrecruiters.com/Tenant/772223334444-qa-lead',null],
  ['iCIMS','https://careers-tenant.icims.com/jobs/1234/qa-engineer/job',null],
];
test('direct ATS destinations distinguish a known job page from permission to fill a form',()=>{
  for (const [provider,link,suffix] of jobs) {
    const {origin}=new URL(link);
    const form=suffix===null?'':link+suffix;
    const expected={origin,provider,link,form,destination:form || link};
    assert.deepEqual(directDestination(link),expected);
    assert.deepEqual(directDestination(suffix===null ? link+'/apply':form),expected);
    assert.deepEqual(publicPosting(link+'?utm_source=test#posting'),{origin,provider,link});
    if (suffix===null) {
      assert.equal(connectedJob(link).form,'');
      assert.equal(permitsScan(link+'/apply',[origin]),false);
      assert.equal(portalFor(link+'/apply').unsupported,true);
      assert.match(portalGuidance(link,'review'),/Prepare only/);
    } else {
      assert.equal(portalFor(form).name,provider.toLowerCase());
      assert.ok(postingAllowsForm(form,{source:origin},link));
      assert.equal(postingAllowsForm(form+'?redirect=elsewhere',{source:origin},link),false);
      assert.equal(permitsScan(form+'?redirect=elsewhere',[origin]),false);
    }
    for(const unsafe of [link,form||link+'/apply']) {
      for(const bad of [unsafe+'#account',unsafe+'?',unsafe+'?ticket=private',unsafe+'?redirect=https://example.org',
        unsafe.replace('https:','http:'),unsafe.replace(origin,origin+'.invalid.test'),
        unsafe.replace('://','://user:pass@'),unsafe.replace(origin,origin+':8443'),
        unsafe.replace(origin,origin+'/signin/..'),unsafe.replace(origin,origin+'/../'),
        unsafe+'/login',unsafe+'/profile']) {
        assert.equal(directDestination(bad),null,bad);
      }
    }
  }
  assert.equal(directDestination(jobs[0][1]+'?gh_jid=3456').destination,jobs[0][1]);
  assert.equal(directDestination(jobs[0][1]+'?gh_jid=3457'),null);
});
test('unsupported hosts, injected tenants and ambiguous application paths never become a direct destination',()=>{
  for(const url of [
    'https://jobs.smartrecruiters.com/tenant/user',
    'https://jobs.smartrecruiters.com/account/1234',
    'https://jobs.smartrecruiters.com/tenant/1234-%2Fredirect',
    'https://jobs.smartrecruiters.com/tenant/1234-qa/login',
    'https://jobs.smartrecruiters.com/tenant/0000-qa',
    'https://careers-tenant.icims.com/jobs/1234/qa/login',
    'https://signin.icims.com/jobs/1234/qa/job',
    'https://careers-tenant.icims.com/jobs/1234/qa%0Aredirect/job',
    'https://tenant.wd2.myworkdayjobs.com/candidate/job/QA_1234',
    'https://tenant.wd2.myworkdayjobs.com/en-US/jobs/job/Toronto/register_user',
    'https://jobs.ashbyhq.com/tenant..test/'+uuid,
    'https://jobs.lever.co/tenant/'+uuid+'/application',
    'https://jobs.lever.co/tenant/'+uuid+'//apply',
    'https://boards.greenhouse.io/tenant/jobs/3456/apply',
    'https://himalayas.app/jobs/123','https://remoteok.com/jobs/123',
    null,undefined,'','data:text/html,content',
  ]) assert.equal(directDestination(url),null,String(url));
  for(const url of ['https://jobs.lever.co/tenant/login/apply',
    'https://jobs.ashbyhq.com/tenant/sign-in/application',
    'https://boards.greenhouse.io/tenant/jobs/3456?gh_jid=3457'])
    assert.equal(permitsScan(url,[new URL(url).origin]),false);
});
test('manual verification guidance does not echo URLs or trust unrelated sign-in domains',()=>{
  const login='https://tenant.wd3.myworkdayjobs.com/login?email=example';
  assert.match(portalGuidance(login,'login'),/password manager/i);
  assert.match(portalGuidance(login,'mfa'),/directly on Workday/);
  assert.match(portalGuidance(login,'captcha'),/human check/);
  assert.doesNotMatch(portalGuidance(login,'mfa'),/example/);
  assert.equal(directDestination(login),null);
  assert.equal(portalGuidance('https://tenant.wd3.myworkdayjobs.com.invalid.test/login','login'),'');
});

test('Pinpoint forms allow only manual help, even with a saved origin or an imported packet',()=>{
  for (const origin of ['https://www.lifeatvena.com','https://fixture.pinpointhq.com']) {
    const posting=origin+'/en/postings/'+uuid;
    const form=posting+'/applications/new';
    assert.deepEqual(pinpointLink(posting),{id:uuid,form:false});
    assert.deepEqual(pinpointLink(form),{id:uuid,form:true});
    for (const url of [posting,form,form+'#next',form+'?redirect=elsewhere',form.replace(origin,origin+':8443'),
      origin+'/login',origin+'/postings/'+uuid+'/applications/edit']) {
      assert.deepEqual(portalFor(url),{unsupported:true});
      assert.equal(permitsScan(url,[new URL(url).origin]),false);
      assert.equal(publicPosting(url),null);
      assert.equal(directDestination(url),null);
      assert.equal(queueAllowed(url),false);
      assert.equal(packAllowed(url,{source:origin},posting),false);
      assert.equal(postingAllowsForm('https://careers.example.test/apply',{source:origin},url),false);
      if (url!==form && url!==posting) assert.equal(pinpointLink(url),null);
    }
  }
  for (const host of ['login.pinpointhq.com','auth.pinpointhq.com','fixture.example.pinpointhq.com','bad.lifeatvena.com']) {
    const target='https://'+host+'/en/postings/'+uuid+'/applications/new';
    assert.equal(pinpointLink(target),null);
    assert.equal(permitsScan(target,[new URL(target).origin]),false);
  }
});
