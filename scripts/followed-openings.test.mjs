import test from 'node:test';
import assert from 'node:assert/strict';
import {boardListing} from '../web/lib/one-tap-boards.mjs';
import {boardLifetime,currentOpenings,enrichOpening,followedOpenings,isFollowedOpening,mergeOpenings,refreshBookmark,stillCurrent} from '../web/lib/followed-openings.mjs';
import {matchesListing} from '../web/lib/jobs.mjs';
import {resolveAtsUrl} from './ats-url.mjs';
import {greenhouse,ashby} from './cloud-fixtures.mjs';

const now=Date.parse('2026-12-30T10:00:00Z'), stamp=new Date(now).toISOString();
const gh={name:'FixtureCo',provider:'greenhouse',board:'fixtureco'}, ash={...gh,provider:'ashby'};
const day=86400000;
const row=(company=gh,fields={})=>boardListing(company,{url:company===gh?greenhouse.url:ashby.url,
  title:'Software Engineer in Test',location:'Toronto, Canada',workplace:'hybrid',posted:stamp,type:'full-time',...fields},stamp);
const open=(company=gh,fields={})=>followedOpenings(company,[row(company,fields)],now)[0];

test('only a current same-tenant employer board row can provide a private route',()=>{
  for (const company of [gh,ash]) {
    const job=open(company);
    assert.ok(isFollowedOpening(job));
    assert.equal(resolveAtsUrl(job),'');
    assert.equal(isFollowedOpening({...job}),false);
    assert.equal(isFollowedOpening(JSON.parse(JSON.stringify(job))),false);
    assert.equal(followedOpenings({...company,board:'elsewhere'},[row(company)],now).length,0);
    assert.equal(open(company,{url:job.applyUrl.replace('fixtureco','other')}),undefined);
    assert.equal(open(company,{url:'https://example.org/redirect'}),undefined);
    assert.equal(open(company,{url:'javascript:alert(0)',form:job.applyUrl}),undefined);
    assert.equal(open(company,{posted:new Date(now+day).toISOString()}),undefined);
  }
});

test('country, role, employment type and unknown origin remain strict after combining lists',()=>{
  const local=open(), abroad=open(gh,{url:greenhouse.url.replace('4000001','4000002'),location:'Austin, TX, United States'});
  const unknown=open(ash,{location:'Remote',workplace:'remote',posted:''});
  const rows=[local,abroad,unknown,local];
  assert.equal(currentOpenings(rows,'worldwide',now).size,3);
  assert.deepEqual(mergeOpenings([],currentOpenings(rows,'canada',now)),[local]);
  const f={role:'qa',query:'SDET QA Automation',type:'full-time',workplace:'flexible',days:'1'};
  assert.equal(matchesListing(local,f,now),true);
  assert.equal(matchesListing(unknown,f,now),false);
  assert.equal(matchesListing(open(gh,{type:'contract'}),f,now),false);
  assert.equal(matchesListing(open(gh,{type:''}),f,now),false);
  assert.equal(open(gh,{posted:new Date(now-91*day).toISOString()}),undefined);
});

test('only an exact current posting restores a saved route and no stale in-memory bookmark stays eligible',()=>{
  const live=open(), saved=structuredClone(live);
  const current=currentOpenings([live],'canada',now);
  assert.equal(refreshBookmark(saved,current),live);
  assert.equal(stillCurrent(live,now+boardLifetime),false);
  const expired=currentOpenings([live],'canada',now+boardLifetime);
  assert.equal(expired.size,0);
  for(const snapshot of [live,saved]) assert.equal(isFollowedOpening(refreshBookmark(snapshot,expired)),false);
  assert.equal(isFollowedOpening(refreshBookmark({...saved,applyUrl:ashby.url},current)),false);
});

test('same posting in both lists retains valid public identity, details and conservative hours, without combining titles',()=>{
  const first=open(), second=open(gh,{url:greenhouse.url.replace('4000001','4000002')});
  const current=currentOpenings([first,second],'canada',now);
  const publicRow={...first,id:'public',type:'',workplace:'',source:'StoreSignal fresh jobs sample',
    sourceSnapshot:stamp,expiresAt:new Date(now+2*day).toISOString()};
  const merged=mergeOpenings([publicRow],current);
  assert.deepEqual(merged.map(job=>job.id),['public',second.id]);
  assert.ok(resolveAtsUrl(merged[0]));
  assert.equal(merged[0].workplace,'hybrid');
  assert.equal(merged[0].type,'full-time');
  assert.equal(enrichOpening({...publicRow,type:'contract'},current).type,'contract');
  const conflicting=currentOpenings([open(gh,{type:'contract'})],'canada',now);
  assert.equal(enrichOpening({...publicRow,type:'full-time'},conflicting).type,'contract');
  assert.equal(mergeOpenings([{...publicRow,source:'Unknown'}],current).length,3);
});
