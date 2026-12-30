import assert from 'node:assert/strict';
import {afterEach,test} from 'node:test';
import {ApplyQueue} from '../cloud/worker.mjs';
import {defaultSkips,matchJob,validateRules} from '../cloud/match.mjs';

const network=globalThis.fetch;afterEach(()=>{globalThis.fetch=network;});
const now=Date.now(),hour=3_600_000,companies=['a','b'].map(board=>({provider:'greenhouse',board,name:board.toUpperCase()}));
const rules={companies,places:[],skip:defaultSkips,perDay:3};
const person={person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100'},facts:{workCanada:'Yes'},answers:[],
  resume:{name:'resume.pdf',type:'application/pdf',bytes:'JVBERi0='}};
const posting=(id,title='QA Engineer',place='Toronto, Canada',age=1)=>({id,title,location:{name:place},absolute_url:'https://job-boards.greenhouse.io/x/jobs/'+id,first_published:new Date(now-age*24*hour).toISOString()});

function service(boards,step=()=>({state:'unavailable'})) {
  const data=new Map(),state={alarm:null},forms=[],reads=[];
  const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
    delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),
    getAlarm:async()=>state.alarm,setAlarm:async at=>{state.alarm=at;}};
  globalThis.fetch=async url=>{reads.push(url);const board=String(url).split('/').at(-2),jobs=boards[board];return jobs?Response.json({jobs}):new Response('x',{status:500});};
  const queue=new ApplyQueue({storage},{BROWSER:{async script(source){forms.push(source.match(/"url":"([^"]+)"/)?.[1]??'submit');
    return Response.json({success:true,result:step(source)},{headers:{'cf-browser-session-id':'s','cf-browser-target-id':'t'}});},async closeSession(){}}});
  data.set('device:x',1);queue.authorized=async()=>true;
  const call=async(path,body)=>{const reply=await queue.fetch(new Request('https://site.example/cloud/'+path,body===undefined?{}:{method:'POST',body:JSON.stringify(body)}));return {status:reply.status,...await reply.json()};};
  // Brings the planned times forward instead of waiting for them.
  const run=async times=>{for(let i=0;i<times;i++){const auto=data.get('auto');if(auto)data.set('auto',{...auto,due:Date.now()});state.alarm=null;await queue.alarm();}};
  return {data,state,forms,reads,call,run,boards};
}

test('auto-apply matches software testing jobs in Canada only',()=>{
  const job=(title,place='Toronto, Ontario, Canada',more={})=>Boolean(matchJob({title,location:place,url:'https://job-boards.greenhouse.io/x/jobs/1',posted:'',...more},{name:'X'},{places:[],skip:defaultSkips},now));
  for(const title of ['Senior SDET','Senior Software Engineer in Test, UI Platform','QA Lead - Insurance Technology','Senior QA Automation Developer','Senior Quality Engineer','Quality Assurance Analyst','Software Tester']) assert.equal(job(title),true,title);
  for(const title of ['Software Engineer','QA Specialist - Batch Record Review','QA Intern (Summer 2027)','QA Internship','QA Manager','Hardware Field Quality Engineer','Contest Winner']) assert.equal(job(title),false,title);
  assert.equal(job('QA Engineer','Austin, Texas'),false);assert.equal(job('QA Engineer',''),false);
  assert.equal(job('QA Engineer','Toronto, Canada',{posted:new Date(now-200*24*hour).toISOString()}),false);
  assert.equal(job('QA Engineer','Toronto, Canada',{url:'https://careers.example.com/1'}),false);
  assert.equal(matchJob({title:'QA Engineer',location:'Vancouver, Canada',url:'https://job-boards.greenhouse.io/x/jobs/1',posted:''},{name:'X'},{places:['Toronto','Remote'],skip:[]},now),null);
  for(const change of [{companies:[]},{perDay:50},{skip:[1]},{places:['a'.repeat(99)]},{companies:[{provider:'lever',board:'a',name:'A'}]}]) assert.throws(()=>validateRules({...rules,...change}));
});

test('a preview changes nothing and auto-apply then works without another tap',async()=>{
  const s=service({a:[posting(1),posting(2,'SDET','Toronto, Canada',2),posting(3,'QA Lead','Toronto, Canada',3)],b:[posting(4,'QA Analyst','Toronto, Canada',4),posting(5,'Accountant')]},source=>source.includes('submitForm')
    ? {state:'submitted',confirmation:{provider:'greenhouse',url:source.match(/"url":"([^"]+)"/)?.[1]}}
    : {state:'ready'});
  const preview=await s.call('auto/preview',rules);
  assert.deepEqual(preview.jobs.map(job=>job.key.split(':')[2]),['1','2','3','4']);assert.equal(s.data.has('auto'),false);assert.equal(s.state.alarm,null);
  assert.equal((await s.call('auto',{on:true,update:true,...rules,...person})).status,409,'an update cannot turn it on');
  assert.equal((await s.call('auto/skip',{key:'greenhouse:x:2'})).status,200);
  assert.equal((await s.call('auto',{on:true,...rules,...person})).on,true);assert.ok(s.state.alarm<=Date.now()+10_000);
  await s.run(1);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>[job.key.split(':')[2],job.auto]).sort(),[['1',true],['3',true],['4',true]],'the skipped job stays out');
  await s.run(3);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.state),['submitted','submitted','submitted']);
  assert.ok(![...s.data.keys()].some(key=>key.startsWith('data:')));
  assert.ok(s.state.alarm>Date.now()+2*hour&&s.state.alarm<=Date.now()+3*hour,'the next check is planned');
  s.boards.b.push(posting(6,'QA Developer'));await s.run(1);
  assert.equal((await s.call('jobs')).jobs.length,3,'the daily limit holds');
  assert.deepEqual((await s.call('auto')).next.map(job=>job.key),['greenhouse:x:6']);
});

test('auto-apply never repeats a job and limits each company',async()=>{
  const s=service({a:[1,2,3,4].map(id=>posting(id,'QA Engineer '+id)),b:[]});
  await s.call('auto',{on:true,...rules,perDay:8,...person});await s.run(4);
  let jobs=(await s.call('jobs')).jobs;assert.equal(jobs.length,2,'two a week for each company');
  for(const job of jobs) for(const key of ['job:','data:']) s.data.delete(key+job.id);
  await s.run(3);assert.equal((await s.call('jobs')).jobs.length,0,'removing a record cannot restart it');assert.equal(s.forms.length,2);
});
test('auto-apply sends one of two postings with the same title at a time',async()=>{
  const s=service({a:[posting(1),posting(2)],b:[]});
  await s.call('auto',{on:true,...rules,...person});await s.run(1);
  assert.equal((await s.call('jobs')).jobs.length,1);assert.equal([...s.data.keys()].filter(key=>key.startsWith('tried:')).length,1);
});

test('turning auto-apply off removes the stored resume and waiting jobs',async()=>{
  const s=service({a:[posting(1)],b:[posting(2)]});
  await s.call('auto',{on:true,...rules,...person});await s.run(1);
  assert.equal((await s.call('auto')).on,true);assert.match(JSON.stringify([...s.data]),/alex@example/);
  assert.equal((await s.call('auto',{on:false})).on,false);
  assert.doesNotMatch(JSON.stringify([...s.data]),/alex@example|JVBER/);assert.equal((await s.call('jobs')).jobs.length,0);
  await s.run(2);assert.equal(s.forms.length,0);
});

test('a manual tap brings a distant check forward and failed lists are reported',async()=>{
  const s=service({a:[]});
  await s.call('auto',{on:true,...rules,...person});await s.run(1);
  assert.deepEqual((await s.call('auto')).failed,['B']);assert.ok(s.state.alarm>Date.now()+2*hour);
  assert.equal((await s.call('jobs',{url:'https://job-boards.greenhouse.io/x/jobs/9',title:'QA',company:'X',canada:true,...person})).status,202);
  assert.ok(s.state.alarm<Date.now()+60_000);
});

test('many companies are checked in short steps',async()=>{
  const many=Array.from({length:9},(_,i)=>({provider:'greenhouse',board:'c'+i,name:'C'+i})),s=service(Object.fromEntries(many.map((item,i)=>[item.board,[posting(i+1,'QA Engineer '+(i+1))]])));
  await s.call('auto',{on:true,...rules,companies:many,perDay:1,...person});
  await s.run(1);assert.equal(s.reads.length,4);assert.equal((await s.call('jobs')).jobs.length,0);
  await s.run(2);assert.equal(s.reads.length,9);assert.equal((await s.call('jobs')).jobs.length,1);assert.equal((await s.call('auto')).next.length,8);
});
