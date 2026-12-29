import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesDiscovery, postingAge, rankListings} from '../web/lib/discovery.mjs';
import {searchRelevance} from '../web/lib/jobs.mjs';
import {titleHint} from '../web/lib/title-hint.mjs';

const pay=(min,max,currency='CAD',interval='year')=>({min,max,currency,interval});
test('age labels use publisher dates, not recent verification or discovery dates',()=>{
  const now=Date.parse('2026-12-10T00:00:00Z');
  const age=(days,ms=0)=>postingAge({posted:new Date(now-days*86_400_000-ms).toISOString()},now);
  assert.equal(age(30),'fresh');
  assert.equal(age(30,1),'old');
  assert.equal(age(90),'old');
  assert.equal(age(90,1),'older');
  assert.equal(age(-1),'unknown');
  assert.equal(postingAge({postedDay:'2026-11-09'},now),'old');
  const today=new Date(now).toISOString();
  assert.equal(postingAge({verified:today,firstDiscovered:today},now),'unknown');
  assert.equal(postingAge({posted:'yesterday',verified:today},now),'unknown');
});

test('browsing ranks newest first, with title relevance inside freshness tiers',()=>{
  const now=Date.parse('2026-12-10T00:00:00Z');
  const make=(title,days)=>({title,posted:new Date(now-days*86_400_000).toISOString()});
  const month=make('SDET',31), oldest=make('SDET',120), newest=make('QA Engineer',1),
    synonym=make('Software Engineer in Test',4), literal=make('SDET',5), unknown={title:'SDET'};
  const jobs=[oldest,month,synonym,unknown,literal,newest];
  const browse=query=>rankListings(jobs,now,undefined,'recommended',{},undefined,job=>searchRelevance(job,query));
  assert.deepEqual(browse(''),[newest,synonym,literal,unknown,month,oldest]);
  assert.deepEqual(browse('SDET'),[literal,synonym,newest,unknown,month,oldest]);
  assert.deepEqual(jobs,[oldest,month,synonym,unknown,literal,newest]);
});

test('overlap and strict ranges have different lower and upper bound semantics',()=>{
  const within={currency:'CAD',minSalary:90000,maxSalary:110000,payRange:'within'};
  for (const [salary,overlap,entire] of [
    [pay(60000,100000),true,false],[pay(90000,110000),true,true],[pay(95000,110001),true,false],
    [pay(7500,8700,'CAD','month'),true,true],[pay(90000,100000,'USD'),false,false],
    [pay(7400,7499,'CAD','month'),false,false],[pay(90,100,'CAD','hour'),false,false],
    [pay(100000,90000),false,false],[null,false,false],
  ]) {
    assert.equal(matchesDiscovery({salary},{...within,payRange:''}),overlap);
    assert.equal(matchesDiscovery({salary},within),entire);
  }
});

test('salary sorting respects period and currency, company and latest ordering work before upload',()=>{
  const jobs=[
    {company:'Zen',postedDay:'2026-10-14',salary:pay(90000,125000)},
    {company:'alpha',posted:'2026-10-14T08:00:00Z',salary:pay(8000,8400,'CAD','month')},
    {company:'Beta',salary:pay(250000,270000,'USD')},
    {company:'Cloud',postedDay:'2026-10-15',salary:pay(1000,2000,'CAD','hour')},
  ];
  const sorted=(order,pay)=>rankListings(jobs,Date.parse('2026-10-16T00:00:00Z'),undefined,order,pay).map(x=>x.company);
  assert.deepEqual(sorted('company'),['alpha','Beta','Cloud','Zen']);
  assert.deepEqual(sorted('latest'),['Cloud','alpha','Zen','Beta']);
  assert.deepEqual(sorted('salary',{currency:'CAD'}),['alpha','Zen','Cloud','Beta']);
  assert.equal(sorted('salary',{currency:'USD'})[0],'Beta');
  assert.equal(sorted('salary',{currency:'CAD',payPeriod:'hour'})[0],'Cloud');
  assert.equal(jobs[0].company,'Zen');
});

test('unscored direct jobs follow scored ones, closest titles to the resume first',()=>{
  const now=Date.parse('2026-10-16T00:00:00Z');
  const link=(title,posted)=>({id:title,title,company:'Example',metadataOnly:true,hasDescription:false,posted,verified:'2026-10-15T23:00:00Z',directEmployer:true});
  const rows=[link('Engineering Manager, Margin Investing','2026-10-15T20:00:00Z'),link('QA Engineer','2026-10-12T20:00:00Z'),
    {id:'scored',title:'Data Engineer',company:'Example',description:'SQL',posted:'2026-10-10T20:00:00Z',verified:'2026-10-15T23:00:00Z'}];
  const hint=titleHint('QA Automation Engineer\nTested APIs');
  assert.deepEqual(rankListings(rows,now,job=>job.id==='scored'?20:null,'match',{},hint).map(job=>job.id),
    ['scored','QA Engineer','Engineering Manager, Margin Investing']);
  assert.equal(rankListings(rows,now)[1].id,'Engineering Manager, Margin Investing');
  const tester=titleHint('Alex Example\nQA Automation Engineer | Remote\nSkills\nSecurity, senior, engineer');
  assert.ok(tester('Software Engineer in Test')>tester('Senior Security Engineer'));
  assert.equal(titleHint('')('QA Engineer'),0);
  assert.equal(titleHint(undefined)(undefined),0);
});
