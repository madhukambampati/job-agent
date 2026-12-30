import test from 'node:test';
import assert from 'node:assert/strict';
import {jobRoute} from '../web/lib/job-route.mjs';
import {rankListings} from '../web/lib/discovery.mjs';
import {matchesListing} from '../web/lib/jobs.mjs';

const now=Date.UTC(2026,11,30,8);
const stamp=delta=>new Date(now+delta).toISOString();
const common={company:'Sample',title:'SDET',verified:stamp(0),countries:['canada'],location:'Toronto',
  type:'full-time',workplace:'remote',sponsorship:{status:'unknown'},skills:[],availability:'active'};
const publicJob={...common,source:'Himalayas',sourceId:'https://himalayas.app/companies/sample/jobs/sample-qa',
  description:'Test automation',posted:stamp(-30000),applyUrl:'https://himalayas.app/companies/sample/jobs/sample-qa?utm_source=api'};
const green={...common,source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:sample:123',applyUrl:'https://job-boards.greenhouse.io/sample/jobs/123',
  metadataOnly:true,directEmployer:true,sourceSnapshot:stamp(0),expiresAt:stamp(2*86400000),description:'',posted:stamp(-120000)};
const uuid='11111111-2222-4333-8444-555555555555';
const ashby={...green,applyUrl:'https://jobs.ashbyhq.com/sample/'+uuid,sourceId:'ashby:sample:'+uuid};
const lever={...green,applyUrl:'https://jobs.lever.co/sample/'+uuid,sourceId:'lever:sample:'+uuid,posted:stamp(-60000)};

test('open forms without a document wizard, reserve one tap for paired and validated employers',()=>{
  for(const [job,suffix] of [[green,''],[ashby,'/application'],[lever,'/apply']]){
    const route=jobRoute(job,false,now);
    assert.equal(route.mode,'employer');
    assert.equal(route.link.url,job.applyUrl+suffix);
    assert.equal(jobRoute(job,true,now).mode,job===lever?'employer':'tap');
    assert.equal(jobRoute(job,true,now+2*86400000).mode,'closed');
    assert.equal(jobRoute({...job,sourceId:'wrong'},true,now).mode,'external');
  }
  for(const paired of [true,false]) {
    const route=jobRoute(publicJob,paired,now);
    assert.equal(route.mode,'external');
    assert.equal(route.link.url,publicJob.applyUrl);
    assert.equal(route.link.label,'View on Himalayas');
    assert.equal(jobRoute({...publicJob,atsUrl:green.applyUrl,directEmployer:true},paired,now).mode,'external');
  }
});

test('recommend supported jobs without bypassing filters, stale demotion, or explicit sorts',()=>{
  const old={...ashby,posted:stamp(-40*86400000)};
  const jobs=[publicJob,lever,old,green,{...ashby,type:'contract'}];
  const eligible=jobs.filter(job=>matchesListing(job,{type:'full-time',query:'SDET QA Automation'},now));
  const ranked=(paired,sort='recommended')=>rankListings(eligible,now,undefined,sort,{},undefined,()=>1,job=>jobRoute(job,paired,now).priority);
  assert.deepEqual(ranked(true),[green,lever,publicJob,old]);
  assert.deepEqual(ranked(false),[lever,green,publicJob,old]);
  assert.deepEqual(ranked(true,'latest'),[publicJob,lever,green,old]);
});
