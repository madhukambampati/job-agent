import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,defaults,validate,nextSlot,start,jobFor,limit,maxRuns,preview,stats,step,matchesReceipt,inbox,daily} from '../simulation/engine.mjs';
import {draftFor} from '../simulation/fixtures.mjs';
const act=(s,type,data={})=>step(s,{type,session:s.session,...data});
const begin=(overrides={},s=initial())=>act(act(s,'review',{settings:{...defaults,...overrides}}),'enable',{consent:true,automaticConsent:true});
const row=(s,id,action,options={})=>act(s,'row',{run:1,id,action,...options});
const find=(s,id)=>s.rows.find(r=>r.id===id);
const candidate=(s,id,options={})=>preview(s,{...defaults,...options}).find(i=>i.job.id===id);

test('simulation stays off until a reviewed plan has matching consent and separate automatic approval',()=>{
  const s=initial();
  for(const action of ['now','next','enable','resume']) assert.equal(act(s,action),s);
  const settings={...defaults,review:false};
  const first=act(s,'review',{settings});
  settings.review=true;
  assert.equal(first.settings.review,false);
  assert.equal(act(first,'enable',{consent:true}),first);
  assert.equal(act(first,'enable',{consent:1,automaticConsent:true}),first);
  const second=act(act(first,'stop'),'review',{settings});
  assert.equal(act(second,'enable',{consent:true,session:first.session}),second);
  const on=act(second,'enable',{consent:true});
  assert.equal(on.phase,'on');
  assert.equal(on.runs.length,0);
  assert.equal(act(on,'review',{settings}),on);
  assert.equal(act(on,'next',{session:first.session}),on);
});
test('plans reject unsafe thresholds, unknown fields, invalid schedules and unsupported inputs',()=>{
  for(const bad of [{cap:0},{cap:51},{cap:2.5},{companyCap:11},{minimum:101},{minimum:-1},{minimum:NaN},
    {times:'09:34, 09:34'},{times:'12:60'},{times:'9:05'},{times:'23:00,'},{zone:'unknown'},
    {review:'true'},{offers:1},{resume:'upload'},{tailoring:'invent'},{include:'x'.repeat(161)},{endpoint:'fixture'}]){
    const settings={...defaults,...bad};
    assert.ok(validate(settings));
    assert.equal(begin(bad).phase,'off');
    assert.deepEqual(preview(initial(),settings),[]);
  }
});
test('local saved searches are snapshots, deduplicated and bounded, with no attempt or history side effect',()=>{
  const settings={...defaults};
  let s=act(initial(),'save',{settings});
  settings.cap=2;
  assert.equal(s.searches[0].cap,5);
  for(let i=0;i<12;i++)s=act(s,'save',{settings:{...settings,minimum:i}});
  s=act(s,'save',{settings:{...settings,minimum:11}});
  assert.equal(s.searches.length,8);
  assert.deepEqual(s.searches.map(p=>p.minimum),[11,10,9,8,7,6,5,4]);
  assert.equal(s.runs.length+s.rows.length,0);
});
test('preview includes week-old candidates, separates exclusions and never admits duplicate posting aliases',()=>{
  const s=initial(),items=preview(s);
  assert.equal(items.length,15);
  assert.equal(items.filter(x=>!x.blocked).length,8);
  assert.equal(candidate(s,'qa-week').blocked,'Older than 48 hours');
  assert.equal(candidate(s,'qa-copy').blocked,'Duplicate listing');
  assert.equal(candidate(s,'qa-us').blocked,'Country filter');
  assert.equal(candidate(s,'qa-interview').blocked,'Interview hold');
  assert.equal(candidate(s,'qa-offer').blocked,'Offer hold');
  assert.equal(candidate(s,'qa-8',{minimum:100}).blocked,'Below match threshold');
  assert.equal(candidate(s,'qa-5',{workplace:'Remote'}).blocked,'Workplace filter');
  assert.equal(candidate(s,'qa-1',{include:'sql, PLAYWRIGHT',companies:'maple example'}).blocked,'');
  assert.equal(candidate(s,'qa-1',{include:'SQL, Docker'}).blocked,'Required term absent');
  assert.equal(candidate(s,'qa-1',{exclude:'typescript'}).blocked,'Excluded term');
  assert.equal(candidate(s,'qa-1',{avoid:'MAPLE example'}).blocked,'Excluded company');
  assert.equal(candidate(s,'qa-1',{companies:'River Example'}).blocked,'Outside selected companies');
  assert.equal(candidate(s,'qa-1',{employment:'Contract'}).blocked,'Employment filter');
  const state=act(begin(),'now');
  assert.equal(state.rows.length,8);
  assert.equal(state.runs[0].decisions.length,14);
  assert.equal(stats(state).attempts,0);
  assert.equal(find(state,'qa-week'),undefined);
  assert.equal(find(state,'qa-1').documents,draftFor(jobFor('qa-1'),'qa','honest'));
  assert.equal(act(state,'now').rows.length,8);
  assert.deepEqual(s,initial());
});
test('automatic rehearsal respects holds, missing facts, verification, unsupported routes and duplicate protection',()=>{
  let state=act(begin({review:false,cap:20}),'now');
  assert.equal(stats(state).attempts,5);
  assert.equal(find(state,'qa-2').status,'unknown');
  assert.equal(find(state,'qa-6').status,'failed');
  assert.equal(find(state,'qa-7').status,'manual');
  for(const id of ['qa-copy','qa-interview','qa-offer','qa-week','qa-us'])assert.equal(find(state,id),undefined);
  for(const id of ['qa-3','qa-5','qa-6','qa-7','qa-1'])assert.equal(row(state,id,'approve'),state);
  assert.equal(row(state,'qa-3','answer',{answer:'guess'}),state);
  state=row(state,'qa-3','answer',{answer:'Two weeks'});
  state=row(state,'qa-5','verify');
  assert.equal(stats(state).attempts,5);
  for(const id of ['qa-3','qa-5'])state=row(state,id,'approve');
  assert.equal(stats(state,1).attempts,7);
  assert.equal(stats(state).receipts,4);
  assert.equal(stats(act(state,'now')).attempts,7);
  assert.equal(stats(act(begin({review:false,cap:20},act(state,'stop')),'now')).attempts,7);
  const open=act(begin({interviews:false,offers:false}),'now');
  assert.ok(find(open,'qa-interview')&&find(open,'qa-offer'));
});
test('receipt lookup binds posting and attempt, inbox classification never settles a lost response',()=>{
  const s=act(begin(),'now');
  const sent=row(row(s,'qa-2','approve'),'qa-4','approve');
  const lost=find(sent,'qa-2');
  assert.equal(lost.status,'unknown');
  assert.equal(inbox(sent).find(m=>m.row===lost).category,'Applied');
  assert.equal(stats(sent).receipts,0);
  for(const key of ['key','attempt','reference']){
    assert.equal(matchesReceipt(lost,{attempt:lost.attempt,reference:'DEMO-'+lost.attempt,key:lost.key,[key]:'wrong'}),false);
  }
  const checked=row(row(act(sent,'stop'),'qa-2','lookup'),'qa-4','lookup');
  assert.equal(stats(checked).attempts,2);
  assert.equal(stats(checked).checks,2);
  assert.equal(find(checked,'qa-2').status,'receipt');
  assert.equal(find(checked,'qa-4').status,'unknown');
  assert.equal(row(checked,'qa-4','lookup'),checked);
  assert.equal(row(checked,'qa-2','approve'),checked);
  assert.equal(find(sent,'qa-2').reference,undefined);
});
test('daily and company limits count failed and uncertain attempts, with fresh counts after manual review',()=>{
  let s=act(begin({cap:2,companyCap:1}),'now');
  s=row(s,'qa-1','approve');
  assert.equal(limit(s,jobFor('qa-8')),'Company limit reached');
  assert.equal(stats(row(s,'qa-8','approve')).attempts,1);
  s=row(s,'qa-2','approve');
  assert.equal(stats(s,1).attempts,2);
  assert.equal(limit(s,jobFor('qa-6')),'Daily limit reached');
  assert.equal(stats(row(s,'qa-6','approve')).attempts,2);
  const automatic=act(begin({review:false,cap:2}),'now');
  assert.equal(stats(automatic).attempts,2);
  assert.equal(stats(act(automatic,'now')).attempts,2);
  const failed=row(act(begin({cap:1}),'now'),'qa-6','approve');
  assert.equal(stats(failed).failed,1);
  assert.equal(daily(failed).length,1);
  assert.equal(limit(failed,jobFor('qa-1')),'Daily limit reached');
});
test('clock advances only on command, resets daily capacity and expires stale pending jobs',()=>{
  let s=row(act(begin({cap:1}),'now'),'qa-1','approve');
  for(let i=0;i<3;i++)s=act(s,'next');
  assert.equal(daily(s).length,0);
  assert.equal(limit(s,jobFor('qa-2')),'');
  assert.equal(find(s,'qa-2').status,'review');
  for(let i=0;i<2;i++)s=act(s,'next');
  assert.equal(find(s,'qa-2').status,'expired');
  assert.equal(row(s,'qa-2','approve'),s);
  const noMatches=act(begin({include:'impossible-sample'}),'next');
  assert.equal(noMatches.rows.length,0);
  assert.equal(noMatches.runs.length,1);
  const full={...s,runs:Array(maxRuns).fill(s.runs[0])};
  assert.equal(act(full,'now'),full);
});
test('pause blocks new actions, stop cancels pending only, and a stale button cannot target a later run',()=>{
  const first=act(begin(),'now');
  const pause=act(first,'pause');
  assert.equal(act(pause,'next'),pause);
  assert.equal(row(pause,'qa-1','approve'),pause);
  const resumed=act(pause,'resume');
  const saved=row(row(resumed,'qa-1','approve'),'qa-2','skip');
  const stopped=act(saved,'stop');
  assert.equal(find(stopped,'qa-3').status,'cancelled');
  const later=act(begin({},stopped),'now');
  assert.equal(row(later,'qa-3','approve'),later);
  assert.equal(later.rows.filter(r=>r.id==='qa-3').length,2);
  assert.equal(later.rows.filter(r=>r.id==='qa-1'||r.id==='qa-2').length,2);
});
test('scheduling skips missing and repeated clock times and namespaces slots by zone',()=>{
  assert.equal(nextSlot(defaults,start).stamp,'2026-12-30 09:00');
  const sameTime=nextSlot({...defaults,zone:'America/Vancouver'},Date.parse('2026-12-30T14:00Z'),['America/Toronto|2026-12-30 09:00']);
  assert.equal(sameTime.stamp,'2026-12-30 09:00');
  const gap=nextSlot({...defaults,times:'02:30'},Date.parse('2026-03-08T05:00Z'));
  assert.equal(gap.stamp,'2026-03-09 02:30');
  const fold=nextSlot({...defaults,times:'01:30'},Date.parse('2026-11-01T05:31Z'),['America/Toronto|2026-11-01 01:30']);
  assert.equal(fold.stamp,'2026-11-02 01:30');
  assert.equal(nextSlot({...defaults,times:'07:27',zone:'Asia/Kolkata'},Date.parse('2026-12-30T00:00Z')).at,Date.parse('2026-12-30T01:57Z'));
});
test('empty restrictive terms fail closed and skill boundaries separate Java from JavaScript',()=>{
  for(const key of ['include','exclude','companies','avoid']){
    for(const invalid of [',,',' , ','Git,',',SQL','API testing, ,Git']){
      const settings={...defaults,[key]:invalid,review:false};
      assert.ok(validate(settings));
      assert.equal(act(begin(settings),'now').rows.length,0);
    }
  }
  const s=initial(),options={role:'Development',resume:'dev'};
  assert.equal(candidate(s,'dev-1',{...options,include:'Java'}).blocked,'Required term absent');
  assert.equal(candidate(s,'dev-1',{...options,include:'Node.js, JavaScript',exclude:'Java'}).blocked,'');
  assert.equal(candidate(s,'qa-2',{include:'CI/CD, api testing'}).blocked,'');
});
test('outdated plan controls cannot start, stop or approve a replacement plan',()=>{
  const s=act(begin({},act(begin(),'stop')),'now');
  for(const type of ['stop','pause','now','next','row'])
    assert.equal(step(s,{type,session:s.session-1,action:'approve',id:'qa-1',run:1}),s);
  assert.equal(stats(s).attempts,0);
});
test('changing the plan cannot silently use another base resume for the same employer',()=>{
  const first=row(act(begin(),'now'),'qa-1','approve');
  const stopped=act(first,'stop');
  const next=begin({resume:'dev',minimum:0,companies:'Maple Example',review:false},stopped);
  assert.equal(preview(next).find(i=>i.job.id==='qa-8').blocked,'Use the previous resume for this company');
  assert.equal(stats(act(next,'now')).attempts,1);
  const original=begin({companies:'Maple Example',review:false},stopped);
  assert.equal(stats(act(original,'now')).attempts,2);
  const noAttempt=act(act(begin(),'now'),'stop');
  const changed=begin({resume:'dev',minimum:0,companies:'Maple Example',review:false},noAttempt);
  assert.equal(stats(act(changed,'now')).attempts,2);
});
