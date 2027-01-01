import assert from 'node:assert/strict';
import {afterEach,test} from 'node:test';
import {ApplyQueue} from '../cloud/worker.mjs';
import {checkJob,defaultSkips,matchJob,validateRules} from '../cloud/match.mjs';

const network=globalThis.fetch;afterEach(()=>{globalThis.fetch=network;});
const now=Date.now(),hour=3_600_000,companies=['a','b'].map(board=>({provider:'greenhouse',board,name:board.toUpperCase()}));
const rules={companies,places:[],skip:defaultSkips,perDay:3,ask:false};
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
  return {data,state,forms,reads,call,run,boards,queue};
}

test('auto-apply matches software testing jobs in Canada only',()=>{
  const job=(title,place='Toronto, Ontario, Canada',more={})=>Boolean(matchJob({title,location:place,url:'https://job-boards.greenhouse.io/x/jobs/1',posted:'',...more},{name:'X'},{places:[],skip:defaultSkips},now));
  for(const title of ['Senior SDET','Senior Software Engineer in Test, UI Platform','QA Lead - Insurance Technology','Senior QA Automation Developer','Senior Quality Engineer','Quality Assurance Analyst','Software Tester']) assert.equal(job(title),true,title);
  for(const title of ['Software Engineer','QA Specialist - Batch Record Review','QA Intern (Summer 2027)','QA Internship','QA Manager','Hardware Field Quality Engineer','Contest Winner']) assert.equal(job(title),false,title);
  assert.equal(job('QA Engineer','Austin, Texas'),false);assert.equal(job('QA Engineer',''),false);
  assert.equal(job('QA Engineer','Toronto, Canada',{posted:new Date(now-200*24*hour).toISOString()}),false);
  assert.equal(job('QA Engineer','Toronto, Canada',{url:'https://careers.example.com/1'}),false);
  assert.equal(matchJob({title:'QA Engineer',location:'Vancouver, Canada',url:'https://job-boards.greenhouse.io/x/jobs/1',posted:''},{name:'X'},{places:['Toronto','Remote'],skip:[]},now),null);
  for(const change of [{companies:[]},{perDay:51},{skip:[1]},{places:['a'.repeat(99)]},{companies:[{provider:'lever',board:'a',name:'A'}]}]) assert.throws(()=>validateRules({...rules,...change}));
});

test('a preview changes nothing and auto-apply then works without another tap',async()=>{
  const three={...rules,companies:[...companies,{provider:'greenhouse',board:'c',name:'C'},{provider:'greenhouse',board:'d',name:'D'}]};
  const s=service({a:[posting(1),posting(2,'SDET','Toronto, Canada',2)],c:[posting(3,'QA Lead','Toronto, Canada',3)],d:[],b:[posting(4,'QA Analyst','Toronto, Canada',4),posting(5,'Accountant')]},source=>source.includes('submitForm')
    ? {state:'submitted',confirmation:{provider:'greenhouse',url:source.match(/"url":"([^"]+)"/)?.[1]}}
    : {state:'ready'});
  const preview=await s.call('auto/preview',three);
  assert.deepEqual(preview.jobs.map(job=>job.key.split(':')[2]),['1','2','3','4']);assert.equal(s.data.has('auto'),false);assert.equal(s.state.alarm,null);
  assert.equal((await s.call('auto',{on:true,update:true,...three,...person})).status,409,'an update cannot turn it on');
  assert.equal((await s.call('auto/skip',{key:'greenhouse:x:2'})).status,200);
  assert.equal((await s.call('auto',{on:true,...three,...person})).on,true);assert.ok(s.state.alarm<=Date.now()+10_000);
  await s.run(1);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>[job.key.split(':')[2],job.auto]).sort(),[['1',true],['3',true],['4',true]],'the skipped job stays out');
  await s.run(3);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.state),['submitted','submitted','submitted']);
  assert.ok(![...s.data.keys()].some(key=>key.startsWith('data:')));
  assert.ok(s.state.alarm>Date.now()+2*hour&&s.state.alarm<=Date.now()+3*hour,'the next check is planned');
  s.boards.d.push(posting(6,'QA Developer'));await s.run(1);
  assert.equal((await s.call('jobs')).jobs.length,3,'the daily limit holds');
  assert.deepEqual((await s.call('auto')).next.map(job=>job.key),['greenhouse:x:6']);
  s.boards.b.push(posting(7,'QA Tester'));await s.run(1);
  const shown=await s.call('auto');assert.deepEqual(shown.next.map(job=>job.key),['greenhouse:x:6']);assert.deepEqual(shown.waiting,['B'],'a company with a recent application waits');
});

test('auto-apply never repeats a job and limits each company',async()=>{
  let closed=true;
  const s=service({a:[1,2,3,4].map(id=>posting(id,'QA Engineer '+id)),b:[]},source=>source.includes('submitForm')?{state:'unconfirmed'}:{state:closed?'closed':'ready'});
  await s.call('auto',{on:true,...rules,perDay:8,...person});await s.run(2);closed=false;await s.run(4);
  let jobs=(await s.call('jobs')).jobs;assert.deepEqual(jobs.map(job=>job.state).sort(),['closed','unconfirmed'],'one a month for each company, and a closed job does not use it up');
  assert.equal((await s.call('auto')).runs[0].company,2);
  for(const job of jobs) for(const key of ['job:','data:']) s.data.delete(key+job.id);
  await s.run(3);assert.equal((await s.call('jobs')).jobs.length,0,'removing a record cannot restart it');assert.equal(s.forms.length,3);
});

test('an application made elsewhere holds the company until the chosen days have passed',async()=>{
  const s=service({a:[posting(1)],b:[posting(2,'SDET')]});
  const date=new Date(now-20*24*hour).toISOString().slice(0,10);
  s.data.set('past',[{company:'A Inc.',title:'Release Tester',key:'',date,source:'Import'}]);
  await s.call('auto',{on:true,...rules,...person});await s.run(1);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.company),['B']);
  await s.call('auto',{on:true,update:true,...rules,companyDays:14,...person});await s.run(1);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.company).sort(),['A','B']);
  assert.equal((await s.call('auto',{on:true,...rules,companyDays:1,...person})).status,400);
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

// Only in-memory storage, a stubbed board, and a stubbed prepare/submit
// boundary. Nothing below can open an employer page or schedule a real job.
async function autoFixture() {
  const s=service({a:[posting(1)],b:[]});
  await s.call('auto',{on:true,...rules,...person});
  await s.run(1);
  const [job]=await s.queue.list();
  assert.equal(job.state,'queued');
  const calls=[];
  s.queue.run=async phase=>{calls.push(phase);return {result:{state:'ready'}};};
  return {...s,job,calls};
}
const controls={
  pause:s=>s.call('auto/pause',{paused:true}),
  stop:s=>s.call('auto',{on:false}),
  update:s=>s.call('auto',{on:true,update:true,...rules,...person,places:['Vancouver']}),
  async resume(s){await controls.pause(s);return s.call('auto/pause',{paused:false});},
  async restart(s){await controls.stop(s);return s.call('auto',{on:true,...rules,...person});},
};
for(const [name,control] of Object.entries(controls)){
  test('an owner '+name+' during automatic preparation invalidates that job before dispatch',async()=>{
    const s=await autoFixture();
    const run=s.queue.run;
    s.queue.run=async phase=>{
      if(phase==='prepare')await control(s);
      return run(phase);
    };
    await s.queue.apply(s.job);
    assert.deepEqual(s.calls,['prepare']);
    assert.equal(s.data.has('sent:'+s.job.key),false);
    assert.equal(s.data.has('data:'+s.job.id),false);
    assert.notEqual(s.data.get('job:'+s.job.id)?.state,'queued');
  });
}
test('obsolete queued work cannot start browser preparation, including unversioned jobs',async()=>{
  for(const legacy of [true,false]){
    const s=await autoFixture();
    if(legacy)delete s.job.autoRevision;
    else await controls.update(s);
    await s.queue.apply(s.job);
    assert.deepEqual(s.calls,[]);
    assert.equal(s.data.has('sent:'+s.job.key),false);
    assert.equal(s.data.has('data:'+s.job.id),false);
  }
});
test('a busy result after a stop cannot put the job back in the queue',async()=>{
  const s=await autoFixture();
  s.queue.run=async()=>{await controls.stop(s);return {busy:31};};
  assert.equal(await s.queue.apply(s.job),0);
  assert.equal(s.data.has('data:'+s.job.id),false);
  assert.notEqual(s.data.get('job:'+s.job.id)?.state,'queued');
});
test('stopping during the pre-dispatch reservation blocks submit and clears only the unused reservation',async()=>{
  const s=await autoFixture();
  const storage=s.queue.storage,put=storage.put;
  storage.put=async(k,v)=>{
    await put(k,v);
    if(typeof k==='object' && k['sent:'+s.job.key])await controls.stop(s);
  };
  await s.queue.apply(s.job);
  assert.deepEqual(s.calls,['prepare']);
  assert.equal(s.data.has('sent:'+s.job.key),false);
  assert.equal(s.data.get('job:'+s.job.id).stopped,true,'the record says why, instead of blaming the form');
  assert.equal(s.data.has('data:'+s.job.id),false);
});
test('once dispatch starts, stopping preserves a matching receipt or an uncertain attempt without replay',async()=>{
  for(const confirmed of [true,false]){
    const s=await autoFixture();
    const run=s.queue.run;
    s.queue.run=async(phase,data)=>{
      await run(phase);
      if(phase==='prepare')return {result:{state:'ready'}};
      await controls.stop(s);
      if(!confirmed)throw Error('Synthetic lost response');
      return {result:{state:'submitted',confirmation:{provider:data.provider,url:data.url}}};
    };
    await s.queue.apply(s.job);
    assert.deepEqual(s.calls,['prepare','submit']);
    assert.equal(s.data.get('job:'+s.job.id).state,confirmed?'submitted':'unconfirmed');
    assert.equal(s.data.has('sent:'+s.job.key),true);
    assert.equal(s.data.has('data:'+s.job.id),false);
    assert.equal((await s.call('jobs',{...person,url:s.job.url,title:s.job.title,company:s.job.company,canada:true})).status,409);
  }
});
test('a plan from before revision binding stays paused until an explicit owner resume',async()=>{
  const s=service({a:[posting(1)],b:[]});
  await s.call('auto',{on:true,...rules,...person});
  delete s.data.get('auto').revision;
  assert.equal((await s.call('auto')).paused,true);
  await s.run(1);
  assert.equal(s.reads.length,0);
  const update=await controls.update(s);
  assert.equal(update.paused,true);
  await s.run(1);
  assert.equal(s.reads.length,0);
  assert.equal((await s.call('auto/pause',{paused:false})).paused,false);
  await s.run(1);
  assert.equal(s.reads.length,2);
});
test('a completed board scan cannot overwrite a replacement plan even when due times collide',async()=>{
  const s=service({a:[posting(1)],b:[]});
  await s.call('auto',{on:true,...rules,...person});
  const check=s.queue.check.bind(s.queue);
  s.queue.check=async(...args)=>{
    const previous=s.data.get('auto').due;
    const result=await check(...args);
    await controls.update(s);
    s.data.get('auto').due=previous;
    return result;
  };
  await s.run(1);
  assert.deepEqual(s.data.get('auto').places,['Vancouver']);
  assert.equal((await s.queue.list()).length,0);
  assert.deepEqual(s.data.get('auto:found'),[]);
});

test('saving changed settings releases waiting jobs to the new plan instead of losing them',async()=>{
  const s=service({a:[posting(1)],b:[posting(2,'SDET')]},source=>source.includes('submitForm')
    ? {state:'submitted',confirmation:{provider:'greenhouse',url:source.match(/"url":"([^"]+)"/)?.[1]}} : {state:'ready'});
  await s.call('auto',{on:true,...rules,...person});await s.run(1);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.state),['queued','queued']);
  const old=s.data.get('auto').revision;
  await s.call('auto',{on:true,update:true,...rules,perDay:2,...person,person:{...person.person,email:'new@example.com'}});
  assert.notEqual(s.data.get('auto').revision,old);assert.equal(s.forms.length,0);
  assert.equal((await s.call('jobs')).jobs.length,0,'nothing prepared under the old settings stays in line');
  assert.ok(![...s.data.keys()].some(key=>/^(?:data|tried|sent):/.test(key)),'old details and unused slots are gone');
  await s.run(1);
  assert.equal([...s.data].filter(([key,value])=>key.startsWith('data:')&&value.person.email==='new@example.com').length,2);
  await s.run(2);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.state),['submitted','submitted']);
  assert.equal(s.forms.length,4,'one preparation and one submit for each job');
});

// The safer choice and the default. Auto-apply prepares, the owner decides.
const shown=[{question:'Email',answer:'alex@example.com'}];
const asking=answers=>source=>source.includes('submitForm')?{state:'submitted',confirmation:{provider:'greenhouse',url:source.match(/"url":"([^"]+)"/)?.[1]}}:answers.shift()??{state:'ready',answers:shown};
const {ask:_,...unset}=rules;
test('asking first is the default and nothing is submitted without an approval',async()=>{
  assert.equal(validateRules(unset).ask,true);assert.throws(()=>validateRules({...rules,ask:'no'}));
  const s=service({a:[posting(1)],b:[posting(2,'SDET')]},asking([]));
  assert.equal((await s.call('auto',{on:true,...unset,...person})).ask,true);await s.run(5);
  let jobs=(await s.call('jobs')).jobs;
  assert.deepEqual(jobs.map(job=>job.state),['review','review']);assert.ok(jobs.every(job=>job.ask&&job.auto));
  assert.equal([...s.data.keys()].some(key=>key.startsWith('sent:')),false);assert.equal(s.forms.length,2,'each form was filled once and none was submitted');
  // A later change of settings keeps the forms that already wait.
  await s.call('auto',{on:true,update:true,...unset,...person,places:['Toronto']});
  assert.equal((await s.call('jobs')).jobs.length,2);
  const [first,second]=jobs;
  assert.equal((await s.call('jobs/'+first.id+'/approve',{form:first.form})).status,202);
  // Turning it off deletes the other form. The approved one is the owner's own decision.
  assert.equal((await s.call('auto',{on:false})).on,false);
  jobs=(await s.call('jobs')).jobs;assert.deepEqual(jobs.map(job=>job.id),[first.id]);assert.equal(s.data.has('data:'+second.id),false);
  await s.run(1);
  assert.equal((await s.call('jobs')).jobs[0].state,'submitted');assert.equal([...s.data.keys()].filter(key=>key.startsWith('sent:')).length,1);
  assert.doesNotMatch(JSON.stringify([...s.data]),/alex@example|JVBER/);
});
test('a question on a form found by auto-apply waits for the owner, and a settings change does not lose the answer',async()=>{
  const question='Which testing tool do you prefer?';
  const s=service({a:[posting(1)],b:[]},asking([{state:'questions',questions:[{question,type:'short'}]}]));
  await s.call('auto',{on:true,...unset,...person});await s.run(2);
  let [job]=(await s.call('jobs')).jobs;assert.equal(job.held,true);
  assert.equal((await s.call('jobs/'+job.id+'/answer',{answers:[{question,answer:'Playwright'}]})).status,202);
  await s.call('auto',{on:true,update:true,...unset,...person,answers:[{question,answer:'Playwright'}]});
  await s.run(2);[job]=(await s.call('jobs')).jobs;
  assert.equal(job.state,'review');assert.equal([...s.data.keys()].some(key=>key.startsWith('sent:')),false);
  await s.call('auto',{on:false});assert.equal((await s.call('jobs')).jobs.length,0);assert.doesNotMatch(JSON.stringify([...s.data]),/alex@example|JVBER|Playwright/);
});

test('optional limits leave out only jobs with a known mismatch',()=>{
  const check=(job,more)=>checkJob({title:'QA Engineer',location:'Toronto, Canada',url:'https://job-boards.greenhouse.io/x/jobs/1',posted:'',...job},{name:'X'},{places:[],skip:[],...more},now).why??'match';
  const pay=(max,interval='year',currency='CAD')=>({salary:{currency,interval,min:1,max}});
  assert.equal(check({title:'Software Developer'},{titles:['developer']}),'match');assert.equal(check({},{titles:['developer']}),'role','chosen titles replace the QA default');
  assert.equal(check({workplace:'onsite'},{modes:['remote','hybrid']}),'mode');assert.equal(check({location:'Hybrid, Toronto, Canada'},{modes:['hybrid']}),'match');assert.equal(check({},{modes:['remote']}),'match','unknown stays');
  assert.equal(check({type:'Contract'},{types:['full-time']}),'type');assert.equal(check({type:'FullTime'},{types:['full-time']}),'match');assert.equal(check({},{types:['full-time']}),'match');
  assert.equal(check(pay(80000),{minPay:90000}),'pay');assert.equal(check(pay(95000),{minPay:90000}),'match');assert.equal(check(pay(7000,'month'),{minPay:90000}),'pay');
  for(const unknown of [pay(40,'hour'),pay(80000,'year','USD'),{}]) assert.equal(check(unknown,{minPay:90000}),'match','pay that cannot be compared stays');
  for(const change of [{modes:['office']},{types:['x']},{minPay:-1},{minPay:'1'},{minMatch:55},{titles:['']},{hold:['']},{modes:['remote','remote']}]) assert.throws(()=>validateRules({...rules,...change}),undefined,JSON.stringify(change));
});
const resumeWords='Alex Example\nSKILLS\nPlaywright, TypeScript, SQL, Jenkins, Selenium, API testing\nEXPERIENCE\nQA Engineer, Example Co, 2018 - 2026\nBuilt Playwright and TypeScript test automation, SQL checks and Jenkins pipelines.';
const good='<p>Requirements</p><ul><li>Playwright</li><li>TypeScript</li><li>SQL</li><li>Jenkins</li><li>Selenium</li></ul>',bad='<p>Requirements</p><ul><li>Kubernetes</li><li>Rust</li><li>Terraform</li><li>Golang</li><li>Kafka</li></ul>';
test('a lowest match compares the approved resume with each description',async()=>{
  const s=service({a:[posting(1),posting(2,'QA Analyst'),posting(3,'QA Lead')],b:[]},asking([])),boards=globalThis.fetch,reads=[];
  globalThis.fetch=async(url,options)=>{const id=String(url).match(/\/a?x?\w*\/jobs\/(\d+)$/)?.[1];if(!id) return boards(url,options);reads.push(id);
    return id==='3'?new Response('x',{status:500}):Response.json({id:Number(id),title:'QA',content:id==='1'?good:bad});};
  const limits={...rules,ask:true,minMatch:50};
  assert.equal((await s.call('auto',{on:true,...limits,...person})).status,400,'a lowest match needs the resume text');
  const preview=await s.call('auto/preview',{...limits,text:resumeWords});
  assert.deepEqual(preview.jobs.map(job=>job.key.at(-1)),['1','3'],'an unread description is shown without a score');assert.ok(preview.jobs[0].match>=50);assert.equal(preview.jobs[1].match,undefined);assert.equal(preview.low,1);
  await s.call('auto',{on:true,...limits,...person,text:resumeWords});reads.length=0;await s.run(2);
  const jobs=(await s.call('jobs')).jobs;assert.deepEqual(jobs.map(job=>job.key.at(-1)),['1'],'a job without a score is not started');assert.equal(jobs[0].match,preview.jobs[0].match);
  const status=await s.call('auto');assert.equal(status.runs.at(-1).low,1);assert.equal(status.runs.at(-1).queued,1);assert.equal(status.week.started,1);assert.equal(status.week.confirmed,0);
  assert.equal(reads.filter(id=>id==='2').length,1,'a known score is not read again');assert.ok(reads.filter(id=>id==='3').length>1,'a failed read is tried again');
  assert.doesNotMatch(JSON.stringify(status),/Playwright|alex@example/);
  await s.call('auto',{on:false});assert.doesNotMatch(JSON.stringify([...s.data]),/Playwright|alex@example/);assert.equal(s.data.has('auto:runs'),false);
});
test('auto-apply leaves out a company while the owner is talking to it',async()=>{
  const s=service({a:[posting(1)],b:[posting(2)]},asking([]));
  s.data.set('replies',[{id:'x',company:'A Inc.',kind:'Interview',at:now-5*24*hour,done:true},{id:'y',company:'B',kind:'Rejection',at:now}]);
  assert.deepEqual((await s.call('auto/preview',rules)).held,['A']);
  await s.call('auto',{on:true,...rules,ask:true,...person});await s.run(2);
  assert.deepEqual((await s.call('jobs')).jobs.map(job=>job.company),['B']);assert.deepEqual((await s.call('auto')).held,['A']);
  s.data.set('replies',[{id:'x',company:'A Inc.',kind:'Interview',at:now-40*24*hour}]);await s.run(1);
  assert.equal((await s.call('jobs')).jobs.length,2,'it continues after 30 days');
  const tracker=service({a:[posting(1)],b:[]},asking([]));await tracker.call('auto',{on:true,...rules,...person,hold:['A Limited']});await tracker.run(2);
  assert.equal((await tracker.call('jobs')).jobs.length,0,'the Tracker counts too');
});
