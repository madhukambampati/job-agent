import assert from 'node:assert/strict';
import test from 'node:test';
import {ApplyQueue} from '../cloud/worker.mjs';
import {applySummary,stateLog} from '../web/lib/apply-summary.mjs';

// One applicant at the daily maximum, with a made-up employer browser and a virtual clock.
const day=86_400_000, job=n=>({url:'https://job-boards.greenhouse.io/fixture'+n+'/jobs/'+(4_000_000+n),title:'QA Engineer '+n,company:'Fixture '+n,canada:true,
  person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100'},facts:{workCanada:'Yes'},answers:[],
  resume:{name:'resume.pdf',type:'application/pdf',bytes:'JVBERi0='}});
function service(outcome=()=>'submitted') {
  const data=new Map(),submits=new Map(),state={alarm:null,open:0,most:0};
  const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
    delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),
    getAlarm:async()=>state.alarm,setAlarm:async at=>{state.alarm=at;}};
  const queue=new ApplyQueue({storage},{BROWSER:{async script(source){
    const url=source.match(/"url":"([^"]+)"/)[1],pressed=source.includes('submitForm');
    if(!pressed){state.open++;state.most=Math.max(state.most,state.open);return answer({state:'ready'});}
    submits.set(url,(submits.get(url)??0)+1);const result=outcome(url);
    return answer({state:result,...(result==='submitted'&&{confirmation:{provider:'greenhouse',url}}),clicked:true});
  },async closeSession(){state.open--;}}});
  const answer=result=>Response.json({success:true,result},{headers:{'cf-browser-session-id':'s','cf-browser-target-id':'t'}});
  return {data,queue,submits,state,jobs:async()=>[...(await storage.list({prefix:'job:'})).values()]};
}

test('fifty approved applications run one at a time, each once, and the next is refused until the day has passed',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2027,0,4,9)});
  const s=service(url=>/fixture7\//.test(url)?'unconfirmed':/fixture9\//.test(url)?'captcha':'submitted');
  for(let n=0;n<50;n++) assert.equal((await s.queue.enqueue(job(n)))[0],202,'job '+n);
  assert.equal((await s.queue.enqueue(job(50)))[0],429);
  assert.equal((await s.queue.enqueue(job(3)))[0],409,'a job in the queue is not added twice');
  const started=Date.now();let steps=0;
  while(s.state.alarm!==null&&(await s.jobs()).some(row=>row.state==='queued')&&steps++<200) {
    t.mock.timers.setTime(Math.max(Date.now(),s.state.alarm));s.state.alarm=null;await s.queue.alarm();
  }
  const rows=await s.jobs();
  assert.equal(rows.length,50);assert.equal(s.submits.size,50);assert.ok([...s.submits.values()].every(count=>count===1),'no application is sent twice');
  assert.equal(s.state.most,1,'one form is open at a time');
  assert.ok(Date.now()-started>=49*20_000,'applications are spaced out');
  assert.ok(![...s.data.keys()].some(key=>key.startsWith('data:')),'resumes and answers are deleted');
  assert.deepEqual(stateLog(rows.find(row=>row.state==='submitted')).map(entry=>entry.state),['queued','running','submitting','submitted']);
  assert.deepEqual(applySummary(rows),[{system:'Greenhouse',total:50,confirmed:48,unconfirmed:2,needs:0,failed:0,open:0}]);
  const list=await(await s.queue.fetch(new Request('https://q.example/cloud/jobs',{headers:{authorization:'Bearer '+await s.queue.addDevice()}}))).json();
  assert.deepEqual(list.usage,{day:50,month:50,dailyLimit:50,monthlyLimit:600});
  const [status,body]=await s.queue.enqueue(job(51));assert.equal(status,429);assert.match(body.error,/daily limit of 50/);
  t.mock.timers.setTime(Date.now()+day+1);
  assert.equal((await s.queue.enqueue(job(51)))[0],202,'the next day has room');
  assert.equal((await s.queue.enqueue(job(7)))[0],409,'an unconfirmed application is still never repeated');
});

test('the 30 day limit and the stop switch hold at full load',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2027,0,4,9)});
  let s=service();
  for(let n=0;n<600;n++) s.data.set('sent:greenhouse:old'+n+':1',Date.now()-2*day);
  assert.match((await s.queue.enqueue(job(1)))[1].error,/600 applications in 30 days/);
  t.mock.timers.setTime(Date.now()+29*day);assert.equal((await s.queue.enqueue(job(1)))[0],202);
  s=service();for(let n=0;n<20;n++) await s.queue.enqueue(job(n));
  for(let n=0;n<5;n++){t.mock.timers.setTime(Date.now()+30_000);await s.queue.alarm();}
  assert.equal(s.submits.size,5);s.data.set('stopped',true);
  for(let n=0;n<5;n++){t.mock.timers.setTime(Date.now()+30_000);await s.queue.alarm();}
  assert.equal(s.submits.size,5,'nothing more is sent');assert.equal((await s.queue.enqueue(job(30)))[0],423);
  s.data.delete('stopped');for(let n=0;n<3;n++){t.mock.timers.setTime(Date.now()+30_000);await s.queue.alarm();}
  assert.equal(s.submits.size,8,'waiting work goes on after it is turned on again');
});

test('the summary separates employer confirmation from every other result',()=>{
  const row=(key,state,extra={})=>({key,url:'https://jobs.ashbyhq.com/x/11111111-2222-4333-8444-555555555555',state,at:1,updated:2,...extra});
  assert.deepEqual(applySummary([row('ashby:x:1','submitted'),row('ashby:x:2','captcha'),row('ashby:x:3','closed'),row('ashby:x:4','queued'),row('lever:x:5','questions'),{state:'submitted'}]),[
    {system:'Ashby',total:4,confirmed:0,unconfirmed:1,needs:1,failed:1,open:1},{system:'Lever',total:1,confirmed:0,unconfirmed:0,needs:1,failed:0,open:0}]);
  assert.deepEqual(stateLog({log:[['queued',5],['<b>',6],['running','x'],null]}),[{state:'queued',at:5}]);
});
