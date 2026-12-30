import test from 'node:test';
import assert from 'node:assert/strict';
import {forgetTap,pendingTap,rememberTap,selectedJob} from '../web/lib/pending-tap.mjs';
import {greenhouse,ashby} from './cloud-fixtures.mjs';

const now=Date.parse('2026-12-30T10:00:00Z');
function tab(t) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage'), data=new Map();
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null, setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key)
  }});
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'sessionStorage',previous);
    else delete globalThis.sessionStorage;
  });
  return data;
}
function listing(provider,applyUrl,stamp=now) {
  const verified=new Date(stamp).toISOString();
  return {id:'one',title:'Test Engineer',company:'FixtureCo',applyUrl,directEmployer:true,metadataOnly:true,
    source:'StoreSignal fresh jobs sample',sourceId:provider+':fixtureco:'+applyUrl.split('/').at(-1),
    location:'Toronto, Canada',countries:['canada'],description:'',skills:[],verified,sourceSnapshot:verified,
    posted:verified,expiresAt:new Date(stamp+48*3600_000).toISOString()};
}

test('a setup bookmark resolves only the current verified posting, with no URL or application data in tab storage',t=>{
  const data=tab(t);
  const jobs=[listing('greenhouse',greenhouse.url),listing('ashby',ashby.url)];
  for(const job of jobs) {
    rememberTap(job,now);
    const selection=pendingTap(now);
    assert.deepEqual(Object.keys(selection).sort(),['country','key','until']);
    assert.equal(selection.country,'canada');
    assert.equal(data.size,1);
    const current={...job,description:undefined,detailPath:'a'.repeat(24)+'/canada-1.json',title:'Current title'};
    assert.equal(selectedJob(selection,[current],'',now),current);
    for(const row of [jobs.find(item=>item!==job),{...current,availability:'closed'},
      {...current,sourceId:'another posting'},{...current,applyUrl:'https://example.invalid/'},
      listing(job.sourceId.split(':')[0],job.applyUrl,now-49*3600_000)])
      assert.equal(selectedJob(selection,[row],'',now),null);
    assert.equal(selectedJob(selection,[],'',now),null);
    forgetTap();
    assert.equal(data.size,0);
  }
});

test('followed jobs require the same board and the same currently available 1-tap form',t=>{
  tab(t);
  const followedId='greenhouse:fixtureco', row={applyUrl:greenhouse.url,oneTap:true,followedId};
  rememberTap(row,now);
  const selection=pendingTap(now);
  assert.equal(selectedJob(selection,[row],followedId,now),row);
  assert.equal(selectedJob(selection,[row],'greenhouse:other',now),null);
  assert.equal(selectedJob(selection,[{...row,followedId:'greenhouse:other'}],followedId,now),null);
  assert.equal(selectedJob(selection,[row],'',now),null);
  assert.equal(selectedJob(selection,[{...row,oneTap:false}],followedId,now),null);
  assert.equal(selectedJob(selection,[{...row,expiresAt:new Date(now).toISOString()}],followedId,now),null);
  assert.equal(selectedJob(selection,[],followedId,now),null);
  rememberTap({...row,followedId:'greenhouse:other'},now);
  assert.equal(pendingTap(now),null);
});

test('expired, malformed, ineligible and storage-blocked selections are discarded without interrupting setup',t=>{
  const data=tab(t);
  const job=listing('greenhouse',greenhouse.url);
  rememberTap(job,now);
  const selection=pendingTap(now);
  const [key]=data.keys();
  assert.equal(selectedJob(selection,[job],'',selection.until),null);
  assert.equal(pendingTap(selection.until),null);
  for(const bad of ['{',JSON.stringify({...selection,country:'../'}),JSON.stringify({...selection,until:now+86400_000})]) {
    data.set(key,bad);
    assert.equal(pendingTap(now),null);
    assert.equal(data.size,0);
  }
  rememberTap(job,now);
  rememberTap({...job,directEmployer:false},now);
  assert.equal(pendingTap(now),null);
  Object.defineProperty(globalThis,'sessionStorage',{get(){throw Error('Unavailable');}});
  rememberTap(job,now);
  assert.equal(pendingTap(now),null);
});
