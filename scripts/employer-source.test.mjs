import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approvedEmployerBoards, employerSource } from './employer-source.mjs';
import { collectEmployer } from './employer-collector.mjs';
import { normalizeRemotive, refresh } from './refresh.mjs';
import { sources, validPosting } from './sources.mjs';

const now='2026-12-15T03:00:00.000Z', uuid='11111111-1234-1234-1234-123456789abc';
const grant = {platform:'greenhouse',board:'fixture',company:'Sample Employer',enabled:true,
  rights:'https://example.invalid/permission',reviewed:'2026-12-01',commercialReuse:true,staticSnapshots:true,minMinutes:240};
const greenhouse = employerSource(grant);
const lever = employerSource({...grant,platform:'lever'});
const ashby = employerSource({...grant,platform:'ashby'});
const gh = {id:100,title:'Engineer',absolute_url:'https://job-boards.greenhouse.io/fixture/jobs/100',
  location:{name:'Toronto, Canada'},updated_at:now,content:'<p>Software experience required.</p><script>bad()</script>'};
const lv = {id:uuid,text:'Quality Analyst',applyUrl:'https://jobs.lever.co/fixture/'+uuid+'/apply',descriptionPlain:'Role requirements.',
  lists:[{content:'<p>Test with Playwright.</p>'}],createdAt:Date.parse(now),workplaceType:'hybrid',
  categories:{location:'Toronto, Canada',commitment:'Full-time'},salaryRange:{min:90_000,max:100_000,currency:'CAD',interval:'per-year'}};
const ab = {id:uuid,title:'Test Engineer',jobUrl:'https://jobs.ashbyhq.com/fixture/'+uuid,
  descriptionPlain:'Role requirements.',isListed:true,workplaceType:'OnSite',employmentType:'FullTime',
  location:'Toronto, Canada',secondaryLocations:[{location:'New York, United States'}],publishedAt:now};
const run=(source,payload)=>collectEmployer({source,now,normalize:normalizeRemotive,read:async url=>{
  assert.equal(url,source.endpoint);
  return payload;
}});

test('first-party boards are disabled by default and require separate explicit publication grants',async()=>{
  assert.deepEqual(approvedEmployerBoards,[]);
  assert.equal(sources.some(source=>source.platform),false);
  for (const changes of [
    {enabled:false},{commercialReuse:false},{staticSnapshots:false},{board:'../other'}, {board:'name?param'},
    {platform:'workday'},{rights:'http://example.invalid/'},{reviewed:'2026-02-30'},{minMinutes:1},
  ]) assert.throws(()=>employerSource({...grant,...changes}),/approval/);
  await assert.rejects(run({...greenhouse,endpoint:'https://example.invalid/'},{}),/Unapproved/);
  await assert.rejects(run(employerSource({...grant,reviewed:'2027-01-01'}),{}),/Unapproved/);
});

test('fixture feeds retain coverage, attribution, pay and publication dates without assigning an unknown work style',async()=>{
  const [g] = await run(greenhouse,{meta:{total:1},jobs:[gh]});
  assert.equal(g.applyUrl,gh.absolute_url);
  assert.equal(g.company,grant.company);
  assert.equal(g.posted,undefined);
  assert.equal(g.description,'Software experience required.');
  assert.equal(g.workplace,'');
  const [l] = await run(lever,[lv]);
  assert.equal(l.workplace,'hybrid');
  assert.equal(l.type,'full-time');
  assert.ok(l.description.includes('Playwright'));
  assert.equal(l.posted,undefined);
  assert.equal(l.salaryText,'CAD 90,000–100,000 / year');
  const [a] = await run(ashby,{jobs:[ab,{...ab,isListed:false}]});
  assert.equal(a.posted,now);
  assert.equal(a.workplace,'onsite');
  assert.deepEqual(a.countries,['canada','united-states']);
  assert.ok(a.directEmployer);
  assert.ok(new Set([a.id,l.id,g.id]).size===3);
  for (const [source,job] of [[greenhouse,g],[lever,l],[ashby,a]]) {
    assert.ok(source.siteOnly);
    assert.ok(validPosting(source,job));
    for (const applyUrl of [job.applyUrl.replace('fixture','other'),job.applyUrl+'?redirect=example.invalid',job.applyUrl+'/..',job.applyUrl.replace('https:','http:')])
      assert.ok(!validPosting(source,{...job,applyUrl}));
  }
});

test('an incomplete response, unsupported link or mismatched job ID cannot publish a partial employer board',async()=>{
  await assert.rejects(run(greenhouse,{meta:{total:2},jobs:[gh]}),/incomplete/);
  await assert.rejects(run(greenhouse,{meta:{total:1},jobs:[{...gh,id:101}]}),/incomplete/);
  await assert.rejects(run(lever,Array(100).fill(lv)),/incomplete/);
  await assert.rejects(run(lever,[{...lv,applyUrl:'https://evil.invalid'}]),/incomplete/);
  await assert.rejects(run(ashby,{jobs:[ab],nextCursor:'more'}),/incomplete/);
  await assert.rejects(run(ashby,{jobs:[{...ab,jobUrl:ab.jobUrl.replace('fixture','elsewhere')}]}),/incomplete/);
});

test('a complete empty board retires removed positions without requesting an application URL',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'ck-employer-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  await writeFile(join(folder,'index.json'),'{"segments":{}}');
  let rows=[gh];
  const config={folder,now,sourceSet:[greenhouse,ashby],fetcher:async (url,init)=>{
    assert.equal(init.redirect,'error');
    assert.ok([greenhouse.endpoint,ashby.endpoint].includes(url));
    return Response.json(url===greenhouse.endpoint?{jobs:rows,meta:{total:rows.length}}:{jobs:[ab]});
  }};
  assert.equal((await refresh(config)).jobs.length,2);
  rows=[];
  const {jobs}=await refresh({...config,now:'2026-12-15T07:01:00.000Z'});
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].source,ashby.name);
});

test('explicit, time-limited Lever pagination stays bounded and fails closed on overlaps or interruptions',async()=>{
  const permit={...grant,platform:'lever',expires:'2099-01-01T00:00:00.000Z',maxPages:3};
  const src=employerSource(permit);
  for(const changes of [{maxPages:4},{maxPages:2,platform:'greenhouse'},{expires:undefined},{expires:null}])
    assert.throws(()=>employerSource({...permit,...changes}),/approval/);
  const rows=Array.from({length:251},(_,i)=>{
    const id=uuid.slice(0,-4)+String(i).padStart(4,'0');
    return {...lv,id,applyUrl:lv.applyUrl.replace(uuid,id)};
  });
  const load=async(pages,source=src)=>{
    const calls=[];
    const jobs=await collectEmployer({source,now,normalize:normalizeRemotive,read:async url=>{
      calls.push(url);
      if(!pages.length)throw Error('interrupted');
      return pages.shift();
    }});
    return {calls,jobs};
  };
  const first=rows.slice(0,100),second=rows.slice(100,200);
  const {calls,jobs}=await load([first,second,rows.slice(200,250)]);
  assert.equal(jobs.length,250);
  assert.deepEqual(calls,[src.endpoint,src.endpoint+'&skip=100',src.endpoint+'&skip=200']);
  await assert.rejects(load([first]),/interrupted/);
  await assert.rejects(load([first,second],employerSource({...permit,maxPages:2})),/incomplete/);
  await assert.rejects(load([first,second,rows.slice(200)]),/incomplete/);
  await assert.rejects(load([first,[first[0]]]),/incomplete/);
  await assert.rejects(load([first],employerSource({...permit,expires:'2026-12-14T00:00:00.000Z'})),/Unapproved/);
});
