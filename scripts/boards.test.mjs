import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchBoard,readBoard,validBoard} from '../cloud/boards.mjs';
import {boardGuesses,pastBoards,tapReady} from '../web/lib/one-tap-boards.mjs';
import {decideAnswers} from '../cloud/form.mjs';

test('company names give bounded board guesses and links name one board',()=>{
  assert.deepEqual(boardGuesses('Top Hat Inc.').map(item=>item.provider+':'+item.board),['greenhouse:tophat','ashby:tophat','greenhouse:top-hat','ashby:top-hat']);
  assert.deepEqual(boardGuesses('https://jobs.ashbyhq.com/thinkific/abc?x=1'),[{provider:'ashby',board:'thinkific',name:'thinkific'}]);
  for(const value of ['','  !! ','https://example.com/a','https://jobs.lever.co/veeva','https://jobs.ashbyhq.com/','https://jobs.ashbyhq.com.example.test/a']) assert.deepEqual(boardGuesses(value),[],value);
  for(const input of [null,{},{provider:'lever',board:'a'},{provider:'ashby',board:'../x'},{provider:'ashby',board:'a/b'},{provider:'__proto__',board:'a'},{provider:'greenhouse',board:'a?b'}]) assert.equal(validBoard(input),false);
});
test('earlier employers give each public board once and skip internal boards',()=>{
  const rows=[{key:'greenhouse:acorn:1',company:'Acorn'},{key:'greenhouse:acorn:2',company:'Acorn Inc'},{key:'ashby:oak:x',company:'Oak'},{key:'greenhouse::55',company:'Hosted'},
    {key:'greenhouse:acorninternal:3',company:'Acorn'},{key:'workday:elm:r-1',company:'Elm'},{key:'lever:fir:x',company:'Fir'},{key:'',company:'None'},{key:'greenhouse:okta-like:9',company:''}];
  assert.deepEqual(pastBoards(rows).map(item=>item.provider+':'+item.board+':'+item.name),['greenhouse:acorn:Acorn','ashby:oak:Oak','greenhouse:okta-like:okta-like']);
  assert.equal(tapReady({oneTap:true,testing:true,countries:['canada']}),true);assert.equal(tapReady({oneTap:true,testing:true,countries:['united-states']}),false);
});
test('board rows keep only safe public fields',()=>{
  assert.deepEqual(readBoard('greenhouse',{jobs:[{title:'QA\u0000 Engineer',location:{name:'Toronto, ON'},absolute_url:'https://job-boards.greenhouse.io/a/jobs/1',first_published:'2026-12-20T10:00:00-05:00',extra:1},
    {title:'Bad',location:{},absolute_url:'javascript:alert(1)'},{title:'',absolute_url:'https://a.test'}]}),
    [{title:'QA Engineer',location:'Toronto, ON',url:'https://job-boards.greenhouse.io/a/jobs/1',posted:'2026-12-20T15:00:00.000Z'}]);
  assert.deepEqual(readBoard('ashby',{jobs:[{title:'SDET',location:'Remote',secondaryLocations:[{location:'Toronto'}],jobUrl:'https://jobs.ashbyhq.com/a/1',publishedAt:'x',isListed:true},{title:'Hidden',jobUrl:'https://jobs.ashbyhq.com/a/2',isListed:false}]}),
    [{title:'SDET',location:'Remote; Toronto',url:'https://jobs.ashbyhq.com/a/1',posted:''}]);
  assert.throws(()=>readBoard('ashby',{}));
});
test('an employer site posting uses the form that Greenhouse hosts',()=>{
  const row=(id,url)=>readBoard('greenhouse',{jobs:[{id,title:'QA',location:{name:'Toronto'},absolute_url:url}]},'okta')[0].form;
  assert.equal(row(12,'https://www.okta.com/job/?gh_jid=12'),'https://job-boards.greenhouse.io/embed/job_app?for=okta&token=12');
  assert.equal(row(12,'https://job-boards.greenhouse.io/okta/jobs/12'),undefined);assert.equal(row('1&x=2','https://www.okta.com/'),undefined);
});
test('a board request goes to one fixed host and fails closed',async()=>{
  const seen=[],get=status=>async(url,options)=>{seen.push([url,options.redirect]);return new Response(status===200?'{"jobs":[]}':'x',{status});};
  assert.deepEqual(await fetchBoard({provider:'greenhouse',board:'a'},get(200)),[]);
  assert.equal(await fetchBoard({provider:'ashby',board:'a'},get(404)),null);
  for(const status of [302,429,500]) await assert.rejects(fetchBoard({provider:'ashby',board:'a'},get(status)),/unavailable/);
  await assert.rejects(fetchBoard({provider:'ashby',board:'a'},async()=>new Response('<html>')),/unexpected format/);
  await assert.rejects(fetchBoard({provider:'ashby',board:'a'},async()=>{throw Error('x');}),/did not respond/);
  assert.deepEqual(seen.slice(0,2),[['https://boards-api.greenhouse.io/v1/boards/a/jobs','manual'],['https://api.ashbyhq.com/posting-api/job-board/a','manual']]);
});
test('an unreadable required choice stops the application',()=>{
  const plan=required=>decideAnswers([{n:0,kind:'radio',label:'',name:'q',required,options:['Yes','No']}],{person:{},answers:[{question:'Yes',answer:'Yes'}],facts:{}});
  assert.equal(plan(true).manual,true);assert.deepEqual([plan(false).manual,plan(false).actions],[false,[]]);
});
test('a saved choice titled Phone Number never replaces the phone',()=>{
  const plan=decideAnswers([{n:0,kind:'text',label:'Phone Number',name:'p',required:true},{n:1,kind:'radio',label:'Phone Number',name:'c',required:true,options:['Yes - texts','No - texts']}],
    {person:{tel:'4165550100'},answers:[{question:'Phone Number',answer:'No - texts'}],facts:{}});
  assert.equal(plan.actions[0].value,'4165550100');assert.deepEqual(plan.actions[1].picks,[1]);
});
test('home, place and unnamed-country sponsorship answers stay narrow',()=>{
  const facts={workCanada:'Yes',sponsorship:'No',workedBefore:'No',livesCanada:'Yes'},person={location:'Toronto, Ontario, Canada'};
  const run=(label,kind='radio',canada=true)=>{const plan=decideAnswers([{n:0,kind,label,name:'q',required:true,...(kind==='radio'&&{options:['Yes','No']})}],{person,answers:[],facts,canada});
    return plan.missing.length?'ask':plan.actions[0].value??plan.actions[0].picks[0];};
  for(const label of ['Do you currently reside in Canada?','Are you located in Canada or the US?','Do you currently reside in the Canada?']) assert.equal(run(label),0,label);
  for(const label of ['Are you based in Canada or willing to relocate?','Do you currently reside in the US?','Do you currently reside in Canada or the US? Note: We are not able to hire in the province of Quebec.','Are you located in or near Toronto?']) assert.equal(run(label),'ask',label);
  assert.equal(run('Do you now, or will you in the future, require immigration sponsorship to work at Example?'),1);
  assert.equal(run('Do you now, or will you in the future, require immigration sponsorship to work at Example?','radio',false),'ask');
  for(const label of ['Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?','Do you require sponsorship to work in the United States?']) assert.equal(run(label),'ask',label);
  assert.equal(run('Do you currently or have previously worked for Example, or any of our companies?'),1);
  for(const label of ['Where are you currently located?','What city/country are you currently located?']) assert.equal(run(label,'text'),'Toronto, Ontario, Canada');
  assert.equal(run('Where are you currently located?','combo'),'ask');
});
test('a Canadian work right answers a Canada or US question only',()=>{
  const ask=label=>decideAnswers([{n:0,kind:'radio',label,name:'q',required:true,options:['Yes','No']}],{person:{},answers:[],facts:{workCanada:'Yes',sponsorship:'No'},canada:true});
  assert.deepEqual(ask('Are you legally entitled to work in Canada or the US?').actions[0].picks,[0]);
  for(const label of ['Are you legally entitled to work in Canada and the US?','Are you legally entitled to work in the US?','Do you require sponsorship to work in the US or Canada?']) assert.equal(ask(label).missing.length,1,label);
});
