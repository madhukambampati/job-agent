import test from 'node:test';
import assert from 'node:assert/strict';
import {activity,opportunities,upcomingEvents,readPresets,strongThreshold} from '../web/lib/insights.mjs';

const now=new Date(2026,11,15,12);
test('submission metrics exclude prepared, verification and inconclusive outcomes',()=>{
  const records=['Applied','Ready for review','Submission unverified','Failed','Human verification required','Interview scheduled'].map(status=>({status,date:'2026-12-15'}));
  const report=activity(records,now);
  assert.deepEqual([report.sent,report.prepared,report.review,report.unverified,report.failed,report.verification,report.interviews],[2,1,1,1,1,1,1]);
  assert.equal(report.days[6].total,2);
  assert.equal(report.interviewRate,50);
  assert.equal(activity([],now).interviewRate,null);
});
test('fresh matches need dated evidence, comparable skills and a current listing',()=>{
  const job={skills:['SQL','Python','SQL'],description:'Required: SQL and Python.',posted:now.toISOString(),verified:now.toISOString()};
  const jobs=[job,{...job,posted:''},{...job,metadataOnly:true},{...job,expiresAt:new Date(+now-100).toISOString()}];
  const report=opportunities(jobs,'Skills\nSQL',50,now);
  assert.deepEqual([report.total,report.rated,report.fresh,report.strong],[3,2,1,2]);
  assert.deepEqual(report.gaps,[['Python',2]]);
  assert.equal(strongThreshold(-1),80);
});
test('saved searches validate country, allowlisted filter keys and bounded strings',()=>{
  const filter={query:'SDET',secret:'never'};
  assert.deepEqual(readPresets([{country:'CA',name:'My jobs',filter},null],{query:''},new Map([['CA','Canada']]))[0].filter,{query:'SDET'});
  assert.deepEqual(readPresets([{country:'evil',name:'one',filter}],{},new Map()),[]);
});

import {reminderCounts,reminderSummary} from '../web/lib/reminders.mjs';
test('count-only reminders never send company names or turn unverified outcomes into confirmations',()=>{
  const entries=[{company:'PRIVATE',status:'Interview scheduled',interview:'2026-12-15'},
    {status:'Applied',date:'2026-12-15'},{status:'Submission unverified',date:'2026-12-15'},
    {status:'Closed',followup:'2026-12-15'},{status:'Ready for review'}];
  const counts=reminderCounts(entries,{dailyCap:'2'},now);
  assert.deepEqual([counts.interviews,counts.followups,counts.confirmed,counts.unverified,counts.limit],[1,0,0,1,1]);
  const body=reminderSummary(counts);
  assert.doesNotMatch(body,/PRIVATE|Confirmed/);
  assert.match(body,/Daily limit reached/);
  assert.equal(reminderSummary(counts,counts),'');
});

import {preferenceReview} from '../web/lib/insights.mjs';
test('preference checks compare only stated periods and currencies and avoid eligibility claims',()=>{
  const job={title:'Senior Developer',location:'Toronto',salary:{currency:'CAD',min:50000,max:70000,interval:'year'}};
  const data={titles:'Developer, Analyst',locations:'Calgary'};
  const rows=preferenceReview(job,data,{salary:'CAD 82,000/year',authorization:'PRIVATE',sponsorship:'PRIVATE'});
  assert.match(rows[0][1],/appears/);
  assert.match(rows[1][1],/No exact/);
  assert.match(rows[2][1],/below/);
  assert.doesNotMatch(JSON.stringify(rows),/PRIVATE/);
  assert.match(preferenceReview(job,{},{salary:'USD 70000/year'})[0][1],/Check amount/);
});

test('dashboard previews the three highest qualifying matches in Jobs order',()=>{
  const jobs=['older','expired','newest','middle','oldest','no match'].map((title,index)=>({
    title,description:title==='no match'?'Required: Python.':'Required: SQL.',
    posted:new Date(+now-[2,0,0,1,3,1][index]*3600_000).toISOString(),verified:now.toISOString(),
    ...(title==='expired' && {expiresAt:new Date(+now-1).toISOString()}),
  }));
  const report=opportunities(jobs,'Skills\nSQL',50,now,true);
  assert.equal(report.strong,4);
  assert.deepEqual(report.top.map(({job})=>job.title),['newest','middle','older']);
  assert.ok(report.top.every(row=>row.score>=50));
});

test('up next shows only upcoming scheduled interviews and open follow-ups on valid local dates',()=>{
  const rows=[
    {status:'Interview scheduled',interview:'2027-01-01',followup:'2026-12-15'},
    {status:'Closed',followup:'2026-12-16'},
    {status:'Applied',followup:'2026-12-14'},
    {status:'Interview completed',interview:'2026-12-16',followup:'2027-02-30'},
  ];
  assert.deepEqual(upcomingEvents(rows,now).map(event=>[event.date,event.kind]),[
    ['2026-12-15','Follow-up'],['2027-01-01','Interview'],
  ]);
});

test('with nothing at the target, the closest jobs are kept and not counted as strong',()=>{
  const job={id:'a',title:'Analyst',skills:['SQL','Python'],description:'Required: SQL and Python.',posted:now.toISOString(),verified:now.toISOString()};
  const report=opportunities([job],'Skills\nSQL',100,now,true);
  assert.equal(report.strong,0);
  assert.equal(report.top.length,1);
  assert.ok(report.top[0].score<100);
});
