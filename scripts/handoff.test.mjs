import assert from 'node:assert/strict';
import test from 'node:test';
import {checkHandoff} from '../web/lib/handoff.mjs';
import {validatePack} from '../web/lib/records.mjs';
import {localDateKey} from '../web/lib/calendar.mjs';

const now=new Date(2026,10,3,12), at=now.toISOString();
const job={title:'QA Engineer',company:'Example',applyUrl:'https://job-boards.greenhouse.io/sample/jobs/145'};
const baseId='a'.repeat(64);
const pack=validatePack({at,baseId,jobId:'12345678-9000-4000-8000-000000000000',title:job.title,
  company:job.company,sourceUrl:job.applyUrl,template:'modern',resumeVersion:'Base',
  letterText:'Sample cover letter',resumeText:'Sample resume',profile:{},answers:[]});
const row={id:'a',title:job.title,company:job.company,url:job.applyUrl,pack,status:'Ready for review',
  timeline:[{kind:'review',status:'Ready for review',at}]};
const other={id:'b',title:'Other opening',company:'Example LLC',status:'Applied',date:localDateKey(now)};
const check=(records,settings={})=>checkHandoff(records,job,settings,baseId,pack,now);

test('Sharing an unchanged review reuses its daily slot and still respects limits',()=>{
  const onlyOne={dailyCap:'1',companyCap:'1'};
  assert.doesNotThrow(()=>check([row],onlyOne));
  assert.throws(()=>check([row,other],onlyOne),/Daily limit/);
  assert.throws(()=>check([row,other],{companyCap:'1'}),/Company limit/);
  assert.throws(()=>check([row,{...other,status:'Interview scheduled'}]),/Interview scheduled/);
  assert.throws(()=>check([row,{...other,pack:{...pack,sourceUrl:'https://job-boards.greenhouse.io/sample/jobs/146',jobId:'different',baseId:'different'}}]),/different base resume/);
});

test('Opening a job again points to its draft instead of using up the company limit',()=>{
  const again=records=>checkHandoff(records,job,{companyCap:'2'},baseId,undefined,now);
  const second={...row,id:'c',title:'Test Lead',url:'https://job-boards.greenhouse.io/sample/jobs/146',
    pack:{...pack,title:'Test Lead',sourceUrl:'https://job-boards.greenhouse.io/sample/jobs/146',jobId:'22345678-9000-4000-8000-000000000000'}};
  assert.throws(()=>again([row,second]),/already have a draft of this job in Tracker/);
  assert.throws(()=>again([second,{...second,id:'d',title:'QA Lead',url:'https://job-boards.greenhouse.io/sample/jobs/147'}]),/Company limit/);
  assert.doesNotThrow(()=>again([second]));
});

test('A stale, modified, duplicated or used extension review cannot be handed off a second time',()=>{
  for (const items of [
    [], [row,{...row,id:'duplicate'}], [{...row,date:localDateKey(now)}],
    [{...row,status:'Submission unverified'}], [{...row,status:'Applied'}],
    [{...row,pack:{...pack,jobId:'changed'}}], [{...row,pack:{...pack,letterText:'changed'}}],
    [{...row,pack:{...pack,confirmation:{kind:'observed',at}}}],
    [{...row,pack:{...pack,profile:{email:'other@example.test'}}}],
    [{...row,timeline:[...row.timeline,{at,kind:'progress',status:'Ready for review',reason:'review',portal:'greenhouse'}]}],
  ]) assert.throws(()=>check(items),/handoff has changed/);
  assert.throws(()=>checkHandoff([row],job,{},baseId,pack,new Date(2026,10,4,12)),/handoff has changed/);
});
