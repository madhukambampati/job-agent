// The fixtures model feed shapes only. No live posting or employer is contacted.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { cleanfeedsSource as source, collectCleanfeeds, validCleanfeeds } from './cleanfeeds.mjs';
import { normalizeRemotive } from './refresh.mjs';
import { isExpired, matchesJob } from '../web/lib/jobs.mjs';

const now = '2026-12-15T10:00:00.000Z';
const snapshot = '2026-12-15T05:01:00.000Z';
const older = '2026-12-10T09:45:00.000Z';
const aged = '2024-01-23T10:00:00.000Z';
const meta = {
  id:'cleanfeeds/tech-jobs-daily', sha:'a'.repeat(40), cardData:{license:'cc-by-4.0'},
  private:false, gated:false, disabled:false, lastModified:snapshot,
  siblings:[{rfilename:'data/jobs-2026-12-15.json'}],
};
const dataUrl=source.rights+'/raw/'+meta.sha+'/data/jobs-2026-12-15.json';
const identifier='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const lever = {
  id:identifier, title:'Test fixture • SDET', company:'veeva', source:'lever',
  location:'Canada - Toronto', url:'https://jobs.lever.co/veeva/'+identifier,
  posted_at:aged, updated_at:null, description:'This field must not enter the feed.',
};
const ashby = {
  ...lever, company:'perplexity', source:'ashby', title:'Fixture Engineer',
  location:'Remote - Canada', url:'https://jobs.ashbyhq.com/Perplexity/'+identifier,
  posted_at:older,
};
function greenhouse(id,fields={}) {
  return {
    id:String(id), title:'Fixture developer '+id, company:'reddit', source:'greenhouse',
    location:'Germany', url:'https://job-boards.greenhouse.io/reddit/jobs/'+id,
    posted_at:snapshot, updated_at:snapshot, ...fields,
  };
}
const catalog = Array.from({length:5000},(_,i)=>greenhouse(i+10));
catalog.push(
  greenhouse(1,{location:'Vancouver, WA',title:'QA Engineer fixture',posted_at:older}),
  greenhouse(2,{location:'Toronto, ON',posted_at:older}),
  greenhouse(3,{location:'Hybrid - Toronto',posted_at:null}),
  greenhouse(4,{location:'Remote-Friendly, Canada',posted_at:older}),
  greenhouse(5,{location:'Canada',company:'stripe',url:'https://stripe.com/jobs/search?gh_jid=5'}),
  greenhouse(6,{location:'Canada',title:'QA Engineer',posted_at:aged}),
  greenhouse(7,{title:'Factory System Test Lead',posted_at:older}),
  greenhouse(8,{title:'Software Development Engineer in Test',posted_at:older}),
  lever, ashby,
);
async function collect({metadata=meta, rows=catalog, calls=[], previous=new Map(), ...changes}={}) {
  return collectCleanfeeds({
    source, now, previous, normalize:normalizeRemotive,
    read:async url=>{ calls.push(url); return url===source.endpoint ? metadata : rows; }, ...changes,
  });
}

test('CleanFeeds pins the licensed snapshot, preserves direct URLs and caps the Canada and QA priority sample',async()=>{
  const calls=[];
  const records=await collect({calls});
  assert.deepEqual(calls,[source.endpoint,dataUrl]);
  assert.equal(records.length,1550);
  assert.ok(records.every(r=>validCleanfeeds(r) && r.description==='' && r.directEmployer &&
    r.sourceSnapshot===snapshot && r.verified===snapshot && r.firstDiscovered===now));
  const canada=records.filter(r=>r.countries.includes('canada'));
  assert.equal(canada.length,5);
  const sdet = canada.find(r=>matchesJob(r,{query:'SDET'}));
  const {description,...entry}=sdet;
  const path='1'.repeat(24)+'/canada-1.json';
  assert.ok(validCleanfeeds({...entry,detailPath:path}));
  assert.ok(!validCleanfeeds({...entry,detailPath:'../'+path}));
  assert.ok(!validCleanfeeds({...entry,detailPath:path,description:'Injected description'}));
  assert.ok(!validCleanfeeds({...entry,detailPath:path,metadataOnly:false}));
  assert.equal(sdet.applyUrl,lever.url);
  assert.equal(sdet.sourceId,'lever:veeva:'+identifier);
  assert.equal(sdet.posted,undefined);
  assert.equal(sdet.workplace,'');
  assert.ok(!matchesJob(sdet,{query:'SDET',days:'1'},Date.parse(now)));
  assert.ok(!isExpired(sdet,Date.parse(snapshot)+48*3600000-1));
  assert.ok(isExpired(sdet,Date.parse(snapshot)+48*3600000));
  assert.equal(records.find(r=>r.applyUrl===ashby.url).workplace,'remote');
  assert.equal(records.find(r=>r.applyUrl===ashby.url).posted,older);
  const byId = id=>records.find(r=>r.sourceId==='greenhouse:reddit:'+id);
  assert.equal(byId(1).countries.includes('canada'),false);
  assert.equal(byId(2).posted,older);
  assert.equal(byId(3).posted,undefined);
  assert.equal(byId(3).workplace,'hybrid');
  assert.equal(byId(4).workplace,'');
  assert.equal(byId(6),undefined,'prune a dated old link before the 1550-row cap');
  assert.equal(byId(7),undefined,'factory testing must not displace a current software vacancy');
  assert.equal(byId(8).title,'Software Development Engineer in Test');
  assert.ok(!records.some(r=>r.company==='Stripe'));
  for (const change of [{sourceSnapshot:now},{verified:now},{expiresAt:now},{posted:snapshot},{description:'Employer text'}]) {
    assert.ok(!validCleanfeeds({...sdet,...change}));
  }
});

test('CleanFeeds validates the employer, tenant, canonical path and posting ID on restore',()=>{
  const row={sourceId:'lever:veeva:'+identifier,company:'Veeva',applyUrl:lever.url};
  assert.ok(validCleanfeeds(row));
  assert.ok(validCleanfeeds({sourceId:'greenhouse:figma:122',company:'Figma',
    applyUrl:'https://boards.greenhouse.io/figma/jobs/122?gh_jid=122'}));
  for (const change of [
    {company:'Impostor'}, {sourceId:'ashby:veeva:'+identifier},
    {sourceId:'lever:veeva:'+identifier+':extra'},
    {applyUrl:lever.url.replace('veeva','palantir')},
    {applyUrl:lever.url.replace('https:','http:')},
    {applyUrl:lever.url.replace('lever.co','lever.co.invalid')},
    {applyUrl:lever.url+'?url=https://example.org'}, {applyUrl:lever.url+'#new'},
    {applyUrl:lever.url.replace(identifier, 'b'.repeat(36))},
  ]) assert.ok(!validCleanfeeds({...row,...change}));
});

test('Veeva SDET combined filters require evidence for each attribute on the same posting',async()=>{
  const sample = ['Software Engineer in Test', 'Software Engineer in Test (Remote)',
    'Software Engineer in Test (Full-time)', 'Software Engineer in Test (Remote, Full-time)',
    'Software Engineer in Test (Remote, Full-time, Contract)'].map((title,i)=>{
      const id=String(i)+identifier.slice(1);
      return {...lever,title,id,url:lever.url.replace(identifier,id)};
    });
  const jobs=(await collect({rows:[...catalog.filter(row=>row!==lever), ...sample]}))
    .filter(job=>job.company==='Veeva' && job.countries.includes('canada'));
  const results=filter=>jobs.filter(job=>matchesJob(job,{query:'SDET', ...filter},Date.parse(now)))
    .map(job=>job.title).sort();
  assert.deepEqual(results({}),sample.map(job=>job.title).sort());
  assert.deepEqual(results({workplace:'remote',type:'full-time'}),[sample[3].title]);
  assert.deepEqual(results({workplace:'remote',type:'contract'}),[sample[4].title]);
  assert.deepEqual(results({days:'30'}),[]);
  assert.deepEqual(results({currency:'CAD'}),[]);
});

test('CleanFeeds rejects license drift, private feeds, unsafe revisions, incomplete releases and incorrect dates',async()=>{
  for (const change of [
    {id:'other/dataset'},{cardData:{license:'cc-by-nc-4.0'}},{private:true},{gated:'auto'},
    {disabled:true},{sha:'../../outside'},{siblings:[]},{lastModified:'not a time'},
    {lastModified:'2026-12-15T11:00:00.000Z'},
  ]) {
    const calls=[];
    await assert.rejects(collect({metadata:{...meta,...change},calls}),/CleanFeeds/);
    assert.deepEqual(calls,[source.endpoint]);
  }
  await assert.rejects(collect({now:'2026-12-17T05:01:00.000Z'}),/CleanFeeds/);
  await assert.rejects(collect({previous:new Map([['x',{source:'CleanFeeds',sourceSnapshot:now}]])}),/CleanFeeds/);
  for (const rows of [
    catalog.slice(0,4999),catalog.slice(0,5000),[lever,...catalog],
    [{...lever,url:'https://example.org/'},...catalog],
    [{...ashby,posted_at:'invalid'},...catalog],[{...ashby,posted_at:now},...catalog],
    [{...ashby,location:'<b>Canada</b>'},...catalog],
    [{...ashby,title:'&lt;script&gt;'},...catalog],
    [{...ashby,location:'fixture@example.test'},...catalog],
  ]) await assert.rejects(collect({rows}),/CleanFeeds/);
});
