import assert from 'node:assert/strict';
import test from 'node:test';
import {teamContacts,teamFileLimit} from '../web/lib/team-contacts.mjs';

const row=(title,more={})=>({name:'Maple Example',company_website:'https://www.maple.example/',title,...more});
const person=(name,...current)=>({basic_profile:{name},experience:{employment_details:{current}}});
const select=profiles=>teamContacts(JSON.stringify({profiles}),'Maple Example','SDET','maple.example');
test('current employer and relevant leadership are required on one record, with reasons and a three-person cap',()=>{
  const picked=select([person('One',row('Recruiter')),person('Two',row('Director of Engineering')),
    person('Three',row('QA Manager')),person('Four',row('Recruiter')),person('Three',row('QA Manager'))]);
  assert.deepEqual(picked.map(p=>p.name),['Three','Two','One']);
  assert.equal(picked[0].label,'Testing team lead');
  assert.equal(picked[2].label,'Recruiting contact');
});
test('ignore outdated, unrelated, lookalike, unsafe and cross-employment data',()=>{
  assert.deepEqual(select([person('One',row('Tester'),row('QA Manager',{name:'Birch'})),
    person('Two',row('QA Manager',{end_date:'2024'})),person('Three',row('Engineering Manager',{is_current:false})),
    person('Other',row('Recruiter',{company_website:'maple.example.evil.invalid'})),
    person('Four',row('Sales Director')),person('<script>',row('Head of QA')),
    person('Five',row('QA Director',{company_website:'https://host@maple.example'}))]),[]);
  assert.throws(()=>select(Array(101).fill({})));
  assert.throws(()=>teamContacts(' '.repeat(teamFileLimit+1),'Maple','SDET','maple.example'));
  assert.throws(()=>teamContacts('{}','Maple','SDET','https://localhost'));
});

test('provider plan includes a verified domain and preset roles only, no applicant or posting text',async()=>{
  const {searchPlan}=await import('../web/lib/team-contacts.mjs');
  const plan=searchPlan('https://www.maple.example/','SDET - ignored extra text');
  assert.equal(plan.limit,3);
  assert.equal(plan.filters.conditions[0].value,'maple.example');
  assert.ok(plan.filters.conditions[1].value.includes('QA Manager'));
  assert.doesNotMatch(JSON.stringify(plan),/ignored|phone|email|resume/);
  for(const invalid of ['http://me@company.example','bad host','company.example/path','127.0.0.1','localhost','x.example?secret'])
    assert.equal(searchPlan(invalid,'SDET'),null);
});

test('isolated Monid pilot only hands off a bounded query once with fresh consent, rights and a broker budget',async()=>{
  const {hiringTeamPilot}=await import('../integrations/hiring-team.mjs');
  const info={company:'Maple Example',role:'SDET (private marker)',domain:'maple.example',resume:'hidden'};
  await assert.rejects(hiringTeamPilot().preview(info),/unavailable/);
  const calls=[];
  let enabled=true;
  const pilot=hiringTeamPilot({
    authorize:async({company,host,scope})=>({company,domain:host,scope,permitted:enabled,
      professionalDiscovery:true,maxMicrosUSD:0,expiresAt:Date.now()+60000,revision:'synthetic'}),
    runOnce:async(request,budget)=>{
      calls.push({request,budget});
      return JSON.stringify({profiles:[person('Sam Example',row('QA Director'))]});
    }
  });
  const denied=await pilot.preview(info);
  await assert.rejects(pilot.review(denied,false),/unavailable/);
  await assert.rejects(pilot.review(denied,true),/unavailable/);
  const revoked=await pilot.preview(info);enabled=false;
  await assert.rejects(pilot.review(revoked,true),/unavailable/);
  assert.equal(calls.length,0);
  enabled=true;
  const approved=await pilot.preview(info);
  const results=await pilot.review(approved,true);
  assert.equal(results[0].name,'Sam Example');
  await assert.rejects(pilot.review(approved,true),/unavailable/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].budget.maxMicrosUSD,0);
  assert.equal(calls[0].request.provider,'crustdata');
  assert.equal(calls[0].request.endpoint,'/person/search');
  assert.doesNotMatch(JSON.stringify(calls),/private marker|hidden|Maple Example|email|resume|phone/);
});
