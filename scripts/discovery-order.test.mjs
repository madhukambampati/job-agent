import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesDiscovery, rankListings} from '../web/lib/discovery.mjs';

const pay=(min,max,currency='CAD',interval='year')=>({min,max,currency,interval});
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
