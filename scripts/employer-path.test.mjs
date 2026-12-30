import test from 'node:test';
import assert from 'node:assert/strict';
import { employerOpenings, employerPath, listingPath } from '../web/lib/employer-path.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { cloudTarget } from '../cloud/request.mjs';

const uuid='11111111-2222-4333-8444-555555555555';
const posting='https://sample.pinpointhq.com/en/postings/'+uuid;
const form=posting+'/applications/new';
const sourceId='https://himalayas.app/companies/sample/jobs/sample-qa';
const board={company:'Sample',title:'QA',source:'Himalayas',sourceId,applyUrl:sourceId+'?utm_source=api'};
const stamp='2026-12-30T04:10:00.000Z', now=Date.parse(stamp);

test('Pinpoint only opens the supplied public posting or form with no automatic submission rights',()=>{
  for(const origin of ['https://www.lifeatvena.com','https://sample.pinpointhq.com']) {
    for(const prefix of ['/en','/fr-CA','']) {
      const url=origin+prefix+'/postings/'+uuid;
      assert.deepEqual(employerPath({url}),{url,portal:'Pinpoint',kind:'posting',label:'Open employer listing'});
      const target=url+'/applications/new';
      assert.deepEqual(employerPath({source:'Pinpoint',url:target}),{url:target,portal:'Pinpoint',kind:'form',label:'Open form'});
      assert.equal(cloudTarget(target),null);
      assert.equal(resolveAtsUrl({applyUrl:target,directEmployer:true,source:'Pinpoint'}),'');
    }
  }
});

test('Pinpoint rejects untrusted redirects, account hosts, source conflicts and stale records',()=>{
  for (const url of [
    form+'?redirect=elsewhere',form+'#next',form+'?',form+'/verify',form.replace('/en/', '/%2e/en/'),
    posting.replace('/postings/','/postings%2f'),form.replace('sample.','app.'),form.replace('sample.','login.'),
    form.replace('sample.','user@sample.'),form.replace('sample.','sample.extra.'),form.replace('.com/','.com.evil/'),
    form.replace('.com/','.com:443/'),form.replace('https:','http:'),posting.replace(uuid,'not-an-id'),
    form.replace('sample.pinpointhq.com','fake.lifeatvena.com'),form.replace('/applications/new','/applications/111'),
    1,{},false,'',undefined,
  ]) assert.equal(employerPath({url}),null,String(url));
  for (const change of [
    {url:form,applyUrl:posting}, {pack:{sourceUrl:posting}},{source:'Remote OK'},{source:'Himalayas'},
    {availability:'closed'}, {availability:'expired'}, {expiresAt:stamp}, {expiresAt:'bad date'},
    {verified:'2026-12-27T12:00:00.000Z'}, {sourceId:'other'}, {atsUrl:form},
  ]) assert.equal(employerPath({url:form,...change},now),null);
});

test('Himalayas links preserve the original source in Jobs and Tracker and cannot become employer forms',()=>{
  for(const applyUrl of [sourceId,board.applyUrl]) {
    for(const item of [{...board,applyUrl},{source:board.source,url:applyUrl}]) {
      const expected={kind:'listing',url:applyUrl,label:'View on Himalayas',portal:'Himalayas'};
      assert.deepEqual(listingPath(item),expected);
      assert.equal(employerPath(item),null);
      assert.equal(employerPath({...item,directEmployer:true,atsUrl:form}),null);
      assert.equal(listingPath({...item,expiresAt:stamp},now),null);
    }
  }
  for (const change of [
    {source:'Jobicy'}, {sourceId:sourceId+'2'}, {applyUrl:sourceId+'?redirect=other'}, {applyUrl:form},
    {applyUrl:sourceId.replace('app/','app.evil/')}, {url:form}, {availability:'closed'},
  ]) assert.equal(listingPath({...board,...change}),null);
  for(const suffix of ['%2F','%252f','%0a','%3f','#redirect','?utm_source=api&url=elsewhere']) {
    assert.equal(listingPath({source:board.source,url:sourceId+suffix}),null);
  }
});

test('approved board links never change domain or grant an employer route',()=>{
  for (const [source,url] of [
    ['Remote OK','https://remoteok.com/remote-jobs/sample-qa-123'],
    ['Remotive','https://remotive.com/remote-jobs/software-dev/sample-qa-123'],
    ['Jobicy','https://jobicy.com/jobs/123-sample'],
    ['Remote First Jobs','https://remotefirstjobs.com/jobs/qa-123'],
    ['We Work Remotely','https://weworkremotely.com/remote-jobs/sample-qa'],
  ]) {
    const job={source,applyUrl:url,sourceId:source==='Remote First Jobs'?'qa-123':'123'};
    assert.equal(listingPath(job)?.url,url);
    assert.equal(listingPath({source,url})?.url,url);
    assert.equal(employerPath(job),null);
    assert.equal(listingPath({...job,applyUrl:url+'?redirect=other'}),null);
    assert.equal(listingPath({source,url:url+'?redirect=other'}),null);
  }
});

test('publisher validation controls public ATS links while Tracker reopens an exact saved destination',()=>{
  const candidate={
    id:'e'.repeat(24),source:'StoreSignal fresh jobs sample',title:'SDET',company:'Sample',
    metadataOnly:true,directEmployer:true,verified:stamp,sourceSnapshot:stamp,location:'Canada',
    availability:'active',expiresAt:new Date(now+2*86_400_000).toISOString(),description:'',
  };
  for(const [portal,id,url,suffix] of [
    ['Lever',uuid,'https://jobs.lever.co/sample/'+uuid,'/apply'],
    ['Ashby',uuid,'https://jobs.ashbyhq.com/sample/'+uuid,'/application'],
    ['Greenhouse','123','https://job-boards.greenhouse.io/sample/jobs/123',''],
  ]) {
    const job={...candidate,sourceId:portal.toLowerCase()+':sample:'+id,applyUrl:url};
    const expected={kind:'form',label:'Open form',url:url+suffix,portal};
    assert.deepEqual(employerPath(job,now),expected);
    assert.deepEqual(employerPath({source:job.source,url},now),expected);
    for(const change of [{sourceId:'other'},{atsUrl:form},{directEmployer:false},{source:'Himalayas'}])
      assert.equal(employerPath({...job,...change},now),null);
  }
  const workday='https://sample.wd5.myworkdayjobs.com/en-CA/Public/job/Toronto/Engineer_R-123';
  assert.deepEqual(employerPath({url:workday}),{kind:'posting',url:workday,portal:'Workday',label:'Open form'});
});

test('curated outbound bookmarks are independent of job boards, bounded in time and checked again in Tracker',()=>{
  // Validate the static registry locally. Never request a posting or use applicant data.
  const [row]=employerOpenings('canada',now);
  assert.ok(row);
  assert.ok(employerOpenings('worldwide',now).some(job=>job.id===row.id));
  assert.ok(!employerOpenings('germany',now).some(job=>job.id===row.id));
  const start=Date.parse(row.verified), end=Date.parse(row.expiresAt);
  const tracker={title:row.title,company:row.company,source:row.source,url:row.applyUrl};
  assert.equal(end-start,48*60*60_000);
  assert.equal(row.sourceSnapshot,row.verified,'do not show the bookmark cutoff as an employer expiry');
  for (const time of [start-1,end]) {
    assert.ok(!employerOpenings('canada',time).some(job=>job.id===row.id));
    assert.equal(employerPath(tracker,time),null);
    assert.equal(employerPath({...row,verified:new Date(time).toISOString(),expiresAt:undefined},time),null);
  }
  assert.equal(employerPath(row,start)?.url,row.applyUrl+'/applications/new');
  assert.deepEqual(employerPath(tracker,now),employerPath(row,now));
  assert.equal(resolveAtsUrl(row),'');
  assert.equal(listingPath(row,now),null);
  for(const changed of [{company:'Other'},{title:'Other'},{sourceId:'other'},{applyUrl:posting},{source:'Himalayas'}])
    assert.equal(employerPath({...row,...changed},now),null);
  assert.equal(employerPath({...board,title:row.title,company:row.company},now),null);
});
