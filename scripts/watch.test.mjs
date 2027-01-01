import { atsFixture } from './queue-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {due,interval,QueueMatcherError,refreshWithRetry} from '../web/lib/watch.mjs';
import {guard,reviewAnswers,validatePack,packetFor} from '../web/lib/records.mjs';
import {validateApplication} from '../extension/validation.mjs';
import {rankJobs} from '../web/lib/autopilot.mjs';
import {isTracked} from '../web/lib/track-job.mjs';
import {localDateKey} from '../web/lib/calendar.mjs';

test('hourly schedule uses local time, has a hard off switch and handles overnight times',()=>{
  const now=new Date(2026,3,2,21,0), last=now.getTime()-interval;
  const config={hourly:true,from:'21:00',until:'06:00'};
  assert.equal(due(config,last,now),true);
  assert.equal(due({...config,hourly:false},last,now),false);
  assert.equal(due(config,last+1,now),false);
  assert.equal(due({...config,from:'21:01'},last,now),false);
  assert.equal(due({...config,from:'08:00',until:'21:00'},last,now),false);
  assert.equal(due({...config,from:'22:99'},last,now),false);
});
test('selected time zones follow daylight saving, invalid zones cannot schedule a check',()=>{
  const check=(time,timeZone)=>{
    const now=new Date(time);
    return due({timeZone,hourly:true,from:'09:00',until:'10:00'},now.getTime()-interval,now);
  };
  assert.ok(check('2026-01-12T14:00:00Z','America/Toronto'));
  assert.ok(check('2026-07-12T13:00:00Z','America/Toronto'));
  assert.equal(check('2026-07-12T14:00:00Z','America/Toronto'),false);
  assert.ok(check('2026-01-12T03:30:00Z','Asia/Kolkata'));
  assert.equal(check('2026-01-12T09:00:00Z','Unknown/Zone'),false);
});
test('three attempts maximum and no retry after cancellation',async()=>{
  const controller=new AbortController(),attempts=[];
  let reads=0;
  const fail=async()=>{reads++; throw new Error('offline');};
  await assert.rejects(refreshWithRetry(fail,controller.signal,n=>attempts.push(n),async()=>{}),/offline/);
  assert.deepEqual(attempts,[2,3]);assert.equal(reads,3);
  await assert.rejects(refreshWithRetry(fail,controller.signal,()=>{},async()=>controller.abort()));
  assert.equal(reads,4);
});
test('interview pause is on by default, a tracked opening and its receipt consume one place',()=>{
  const now=new Date(2026,11,1,1);
  const records=[{status:'Interview scheduled'},...Array(5).fill({date:localDateKey(now),pack:{at:now.toISOString()}})];
  const checks=guard(records,{},now);
  assert.match(checks.reason,/Interview/);assert.equal(checks.used,5);
  assert.match(guard(records,{pauseInterviews:false},now).reason,/Daily/);
  assert.equal(guard(records,{pauseInterviews:false,dailyCap:'50'},now).reason,'');
  assert.equal(guard(records,{dailyCap:'51'},now).cap,5);
  assert.equal(guard(records,{},new Date(2026,11,2)).used,0);
});
test('daily employer budget counts each handoff once and limits draft slots per company',t => {
  const now=new Date(2026,2,18,12);
  const records=[{company:'Test Works, Inc.',date:localDateKey(now),pack:{at:now.toISOString()}},
    {company:'Test Works',date:localDateKey(new Date(2026,2,17))}];
  const settings={companyCap:'1',dailyCap:'3'};
  const {perCompany,reason,used}=guard(records,settings,now,' TEST   Works ');
  assert.equal(used,1);
  assert.match(reason,/Company limit/);
  assert.equal(guard(records,settings,now,'Another Co').reason,'');
  assert.equal(guard(records,settings,new Date(2026,2,19),'Test Works').reason,'');
  assert.equal(guard(records,{companyCap:'99'},now).companyCap,2);
  const make=(id,company)=>({id,title:'QA '+id,company,location:'Canada',description:'Required Python',
    applyUrl:'https://jobicy.com/jobs/'+id+'-fixture',source:'Jobicy'});
  const result=rankJobs([make('1','Test Works'),make('2','Studio'),make('3','Studio Ltd.'),make('4','Other')].map(job=>atsFixture(t,job)),
    {...settings,resume:'Python',perCompany});
  assert.deepEqual(result.matches.map(row=>row.job.id),['2','4']);
  assert.equal(result.reasons.capped,2);
  assert.equal(perCompany.size,1);
});
test('bank has explicit skill years, manual eligibility and no declarations, credentials or unsafe links',()=>{
  const bank=reviewAnswers({givenName:'Test',familyName:'Fixture',years:'Python | 4',authorization:'manual',sponsorship:'manual'});
  assert.equal(bank.profile.name,'Test Fixture');
  assert.equal(bank.manual.length,2);
  assert.deepEqual(bank.answers,[{question:'How many years of experience do you have with Python?',value:'4'}]);
  assert.throws(()=>reviewAnswers({years:'Python | -3'}));
  assert.throws(()=>reviewAnswers({github:'javascript:alert(1)'}));
  assert.throws(()=>reviewAnswers({screening:'Question | test\nQUESTION | duplicate'}));
  for(const q of ['Do you need a permit?', 'Enter password','Are you legally authorized to work?','Select gender','Do you agree?']) assert.throws(()=>reviewAnswers({screening:q+' | value'}));
});
test('review records bind the approved version and never export fingerprint, date or receipt to the form',()=>{
  const pack={title:'Fixture',company:'Company',jobId:'123',template:'modern',resumeVersion:'Standard',
    baseId:'local',at:new Date().toISOString(),resumeText:'Resume',letterText:'Letter',profile:{},answers:[],sourceUrl:'https://example.test/jobs/1'};
  assert.deepEqual(validatePack(pack),pack);
  const offline={...pack,sourceUrl:''};
  assert.deepEqual(validatePack(offline),offline);
  assert.throws(()=>validateApplication(packetFor(offline)));
  const packet=packetFor({...pack,confirmation:{kind:'observed',at:pack.at}});
  for(const key of ['at','baseId','confirmation']) assert.ok(!(key in packet));
  assert.throws(()=>validatePack({...pack,sourceUrl:'http://example.org'}));
  assert.throws(()=>validatePack({...pack,confirmation:{kind:'clicked',at:pack.at}}));
  assert.ok(isTracked({applyUrl:pack.sourceUrl+'?utm_source=test',title:'Another name'},[{url:pack.sourceUrl}]));
});
test('queue applies company and phrase constraints to the full posting',t => {
  const job={id:'1',company:'Test Fixture',title:'QA',location:'Ontario',description:'Python platform, on call',
    applyUrl:'https://jobicy.com/jobs/1-fixture',source:'Jobicy'};
  const count=filters=>rankJobs([atsFixture(t,job)],{resume:'Python',...filters}).total;
  assert.equal(count({included:'test fixture,other',mustInclude:'Python,ON CALL'}),1);
  for (const config of [{mustExclude:'on call'},{included:'Other'},{mustInclude:'Python,Ruby'},{excluded:'Test Fixture'}]) assert.equal(count(config),0);
});

test('local matching failures do not trigger public feed retries',async()=>{
  const signal=new AbortController().signal;
  let reads=0;
  await assert.rejects(refreshWithRetry(async()=>{reads++;throw new QueueMatcherError();},signal,
    ()=>assert.fail('must not retry'),async()=>{}),/matching in this browser/);
  assert.equal(reads,1);
});

test('an answer that cannot be read is named by line with a working example',()=>{
  const fail=data=>{try{reviewAnswers(data);}catch(error){return error.message;}};
  assert.equal(fail({screening:'Notice period | Two weeks\n\nTravel yes'}),'Screening answers, line 3 (“Travel yes”) has no | sign. Example: Notice period | Two weeks');
  assert.match(fail({years:'SQL | 4 | 5'}),/^Years of experience, line 1 .*more than one \| sign/);
  assert.match(fail({years:'SQL |'}),/missing the text before or after/);
});
