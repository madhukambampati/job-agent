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

import {canStart} from '../web/lib/single-delivery.mjs';
import {canonicalJobUrl} from '../web/lib/track-job.mjs';

test('Cross-board sends and uncertain attempts block both approval paths, even after reservation',()=>{
  for (const status of ['Applied','Submission unverified']) {
    const sent={title:job.title,company:'Example Inc.',country:'Toronto',url:'https://example.org/123',status};
    const posting={...job,location:'Toronto, ON'};
    assert.equal(canStart(posting,[sent]),false);
    assert.throws(()=>checkHandoff([sent],posting,{},baseId,null,now),/already have been sent/);
    assert.throws(()=>check([row,sent]),/already have been sent/);
    assert.equal(canStart({...posting,location:'Ottawa'},[sent]),true);
  }
});

test('Campaign parameters cannot hide an attempt on a Lever or Ashby application route',()=>{
  const id='12345678-9000-4000-8000-000000000000';
  for(const [origin,suffix] of [['https://jobs.lever.co','/apply?lever-source=feed'],['https://jobs.ashbyhq.com','/application?ashby_jid=sample']]){
    const url=origin+'/demo/'+id;
    assert.equal(canonicalJobUrl(url+suffix),url);
    assert.notEqual(canonicalJobUrl(url.replace('/demo/','/other/')+suffix),url);
    assert.equal(canStart(job,[{status:'Applied',title:'Different',company:'Unknown',url}]),true);
    assert.equal(canStart({...job,applyUrl:url+suffix},[{status:'Applied',title:'Different',company:'Unknown',url}]),false);
  }
});

test('A reserved review cannot mask a prior uncertain attempt in restored history',()=>{
  const edited={...row,timeline:[{kind:'edited',status:'Submission unverified',at},...row.timeline]};
  assert.throws(()=>check([edited]),/already have been sent/);
  const url='https://jobs.lever.co/demo/a2345678-9000-4000-8000-00000000000a';
  assert.equal(canonicalJobUrl(url.replace('a234','A234')+'/apply?source_id=5'),url);
  assert.equal(canonicalJobUrl(job.applyUrl+'?campaign=feed'),canonicalJobUrl(job.applyUrl));
  assert.notEqual(canonicalJobUrl(job.applyUrl+'?gh_jid=146'),canonicalJobUrl(job.applyUrl));
});
