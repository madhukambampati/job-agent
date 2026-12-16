import test from 'node:test';
import assert from 'node:assert/strict';
import {progressReceipt} from '../extension/attempts.mjs';
import {guard,isLocalPreparation,progressDetails} from '../web/lib/records.mjs';
import {localDateKey} from '../web/lib/calendar.mjs';
import {
  canReceiveOutcome, clearProgressFields, isTracked, progressUpdate, recordReportedOutcome, validateTimeline,
} from '../web/lib/track-job.mjs';

// Synthetic public paths, used only for local URL parsing. No network requests.
const jobId='12345678-0000-4000-8000-010203040506';
const vacancy='99999999-aaaa-4bbb-8ccc-999999999999';
const portals={
  greenhouse:'https://job-boards.greenhouse.io/sample/jobs/4401',
  lever:'https://jobs.lever.co/sample/'+vacancy,
  ashby:'https://jobs.ashbyhq.com/sample/'+vacancy,
  workday:'https://sample.wd1.myworkdayjobs.com/en-US/External/job/City/Test_R2401',
  smartrecruiters:'https://jobs.smartrecruiters.com/Sample/2401-Test',
  icims:'https://careers-sample.icims.com/jobs/2401/test/job',
};
const base=Date.UTC(2026,0,1);
const iso=seconds=>new Date(base+seconds*1000).toISOString();
const now=base+60_000;
const role={title:'Synthetic test role',company:'Sample'};
function row(url=portals.lever) {
  const pack={...role,jobId,sourceUrl:url,template:'modern',resumeVersion:'Reviewed',baseId:'fixture',
    resumeText:'Test resume',letterText:'Test letter',profile:{},answers:[],at:iso(0)};
  return {...role,id:'fixture-row',url,pack,status:'Ready for review',date:'',failureReason:'',nextAction:'',notes:'Local note'};
}
function report(status='filled',reason='review',seconds=1,portal='lever') {
  return JSON.parse(progressReceipt({...role,jobId,url:portals[portal],progress:{status,reason,portal,at:iso(seconds)},
    resumeText:'Excluded',answers:'Excluded',tabId:41}));
}

test('a sparse extension report binds to one exact reviewed job, across all six direct URL shapes',()=>{
  for (const [portal,url] of Object.entries(portals)) {
    const original=row(url);
    const notice=report('verification','mfa',1,portal);
    const {next:[changed],summary}=progressUpdate([original],notice,now);
    assert.match(summary,/Verification code needed/);
    assert.equal(changed.status,'Human verification required');
    assert.equal(changed.pack,original.pack);
    assert.equal(changed.pack.confirmation,undefined);
    assert.equal(changed.date,'');
    assert.equal(original.timeline,undefined);
    assert.deepEqual(changed.timeline,[{kind:'progress',status:changed.status,portal,reason:'mfa',at:iso(1)}]);
    assert.deepEqual(validateTimeline(changed.timeline),changed.timeline);
    assert.equal(progressUpdate([changed],notice,now),null);
    assert.equal(progressUpdate([changed],report('filled','review',0,portal),now),null);
    assert.equal(canReceiveOutcome(changed,iso(0)),false);
    assert.equal(canReceiveOutcome(changed,iso(2)),true);
  }
});

test('unknown messages, free-form employer data, changed packets and stale receipts cannot update Tracker',()=>{
  const original=row(), message=report();
  const rejected=(records,notice)=>assert.equal(progressUpdate(records,notice,now),null);
  for (const change of [
    {kind:'careerkit-extension-outcomes'},{version:2},{status:'confirmed'},{reason:'login'},
    {reason:'__proto__'},{portal:'constructor'},{portal:'ashby'},{portal:['lever']},{reason:['review']},
    {answers:[]},{resumeText:'Private'},{confirmation:{kind:'observed'}},{at:iso(-1)},{at:iso(90)},
    {at:'2026-01-01'},{jobId:vacancy},{company:'Other'},{title:'Other'},{url:portals.lever+'/apply'},
  ]) rejected([original],{...message,...change});
  for (const url of ['https://remoteok.com/test','https://jobs.lever.co.example.test/sample/'+vacancy,
    portals.lever+'?redirect=https://example.test',portals.lever+'#page']) {
    rejected([row(url)],{...message,url});
  }
  rejected([original,row()],message);
  rejected([original,row(portals.greenhouse)],message);
  rejected([{...original,pack:undefined}],message);
  for (const change of [{title:'Other'},{company:'Other'},{sourceUrl:portals.lever+'/apply'},
    {resumeText:''},{confirmation:{kind:'observed',at:iso(1)}}]) {
    rejected([{...original,pack:{...original.pack,...change}}],message);
  }
  for (const status of ['Applied','Failed','Human verification required','Submission unverified',
    'Interview scheduled','Withdrawn','Rejected','Offer received','Closed']) {
    rejected([{...original,status}],message);
  }
  for (const key of ['date','interview','offer','receipt']) rejected([{...original,[key]:'Recorded'}],message);
});

test('progress stores only known reasons and never publishes employer text or counts as submission',()=>{
  const codes={
    failed:['changed','unsupported','attachment','incomplete','interrupted','stopped'],
    verification:['login','mfa','captcha'],filled:['manual','review'],
  };
  let current=row(),index=0;
  for (const [status,reasons] of Object.entries(codes)) for (const reason of reasons) {
    const change=progressUpdate([current],report(status,reason,++index),now);
    [current]=change.next;
    assert.equal(current.timeline.length,index);
    assert.equal(current.date,'');
    assert.equal(current.nextAction,progressDetails(current.timeline.at(-1)).nextAction);
    assert.equal(current.failureReason,status==='failed' ? change.summary : '');
    assert.equal(current.notes,'Local note');
    assert.equal(current.pack.confirmation,undefined);
    assert.equal(canReceiveOutcome(current,iso(index+1)),true);
    assert.equal(clearProgressFields(current).nextAction,'');
  }
  assert.equal(current.status,'Ready for review');
  const event=current.timeline.at(-1);
  assert.throws(()=>validateTimeline([{...event,status:'Applied'}]));
  assert.throws(()=>validateTimeline([{...event,reason:'raw error'}]));
  assert.throws(()=>validateTimeline([{...event,portal:'unknown'}]));
  assert.deepEqual(validateTimeline([{...event,text:'excluded'}]),[event]);
  const custom={...current,nextAction:'Check later',failureReason:'Applicant note'};
  const [retry]=progressUpdate([custom],report('failed','attachment',20),now).next;
  assert.equal(clearProgressFields(retry).nextAction,custom.nextAction);
  assert.equal(clearProgressFields(retry).failureReason,custom.failureReason);
});

test('a separate applicant report can resolve a paused review without losing the history',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let value=JSON.stringify(progressUpdate([row()],report('verification','captcha'),now).next);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>value,setItem:(_,data)=>{value=data;},
  }});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  assert.equal(recordReportedOutcome(portals.lever,'reviewing',jobId),false);
  assert.equal(recordReportedOutcome(portals.lever,'confirmed',vacancy),false);
  assert.equal(recordReportedOutcome(portals.lever,'confirmed',jobId),true);
  const [item]=JSON.parse(value);
  assert.equal(item.status,'Applied');
  assert.equal(item.pack.confirmation.kind,'applicant');
  assert.equal(item.nextAction,'');
  assert.deepEqual(item.timeline.map(event=>event.kind),['progress','applicant']);
  assert.equal(recordReportedOutcome(portals.lever,'confirmed',jobId),false);
  assert.equal(progressUpdate([item],report('failed','changed',3),now),null);
});

test('posting aliases and form URL variants deduplicate without merging distinct vacancies or employers',()=>{
  for (const [url,alias] of [
    [portals.lever,portals.lever+'/apply/?utm_source=demo'],
    [portals.ashby,portals.ashby+'/application'],
    [portals.greenhouse,'https://boards.greenhouse.io/sample/jobs/4401?gh_jid=4401'],
  ]) {
    const job={title:'Updated title',company:'Sample',applyUrl:alias};
    assert.ok(isTracked(job,[row(url)]));
    assert.ok(isTracked({...job,applyUrl:url},[row(alias)]));
    assert.equal(isTracked({...job,applyUrl:url.replace('sample','other')},[row(alias)]),false);
    assert.equal(isTracked({...job,applyUrl:url.replace(/.$/,'7')},[row(alias)]),false);
  }
});

test('local-only documents consume no application or company allowance, including five board reviews',()=>{
  const time=new Date(now);
  const drafts=['https://himalayas.app/jobs/sample','https://remoteok.com/jobs/sample','https://jobicy.com/jobs/1',
    'https://example.test/listing',''].map(url=>({...row(url),timeline:[{kind:'review',status:'Ready for review',at:iso(0)}]}));
  const state=guard(drafts,{},time,role.company);
  assert.equal(state.used,0);
  assert.equal(state.perCompany.size,0);
  assert.equal(state.reason,'');
  assert.match(guard([...drafts,{status:'Interview scheduled'}],{},time).reason,/Interview/);
  const opened=[...drafts,row(),row(portals.ashby)];
  assert.equal(guard(opened,{},time).used,2);
  assert.match(guard(opened,{},time,role.company).reason,/Company limit/);
  for (const url of Object.values(portals)) assert.equal(isLocalPreparation(row(url)),false);
});

test('applicant and extension activity still counts, even if a status is edited back to a draft',()=>{
  const time=new Date(now),today=localDateKey(time);
  const draft=row('https://himalayas.app/jobs/sample');
  for (const change of [
    {status:'Applied'},{status:'Submission unverified'},{status:'Failed'},{date:today},
    {pack:{...draft.pack,confirmation:{kind:'applicant',at:iso(1)}}},
    {method:'Manual'},{receipt:'reference'},{failureReason:'interrupted'},
    ...['applicant','extension','progress'].map(kind=>({timeline:[{kind,status:draft.status,at:iso(1)}]})),
    {timeline:[{kind:'edited',at:iso(1),status:'Applied'},{kind:'edited',at:iso(2),status:draft.status}]},
  ]) assert.equal(guard([{...draft,...change}],{},time).used,1);
  assert.equal(guard([{company:role.company,status:'Applied',date:today}],{},time).used,1);
  assert.equal(guard([{...row(),status:'Applied',date:today}],{},time).used,1);
  assert.equal(guard([{pack:{at:iso(0)}}],{},time).used,1);
});
