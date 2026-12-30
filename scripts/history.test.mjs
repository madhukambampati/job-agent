import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {entryId,historyEntry,historyKey,matcher,mergeHistory,readHistoryFile} from '../cloud/history.mjs';
import {ApplyQueue} from '../cloud/worker.mjs';

const form='https://job-boards.greenhouse.io/example/jobs/';
class Storage {
  data=new Map(); alarmAt=null;
  async get(key){return structuredClone(this.data.get(key));}
  async put(key,value){for(const [k,v] of typeof key==='string' ? [[key,value]] : Object.entries(key))this.data.set(k,structuredClone(v));}
  async delete(keys){for(const key of [keys].flat())this.data.delete(key);}
  async list({prefix}){return new Map([...this.data].filter(([key])=>key.startsWith(prefix)).sort().map(([k,v])=>[k,structuredClone(v)]));}
  async getAlarm(){return this.alarmAt;}
  async setAlarm(at){this.alarmAt=at;}
}
const personal={person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100'},facts:{},answers:[],resume:{name:'resume.pdf',type:'application/pdf',bytes:'JVBERi0='}};
const input=(id,extra={})=>({url:form+id,title:'QA Engineer',company:'Example',canada:true,...personal,...extra});
async function service(steps=[]) {
  const storage=new Storage(),scripts=[],code='pairing-code-for-tests';
  const queue=new ApplyQueue({storage},{PAIR_HASH:createHash('sha256').update(code).digest('hex'),BROWSER:{closeSession:async()=>{},
    script:async source=>{scripts.push(source);return Response.json({success:true,result:steps.shift()},{headers:{'cf-browser-session-id':'s','cf-browser-target-id':'t'}});}}});
  let key='';
  const call=async(method,path,body)=>{const response=await queue.fetch(new Request('https://site.example/cloud/'+path,{method,headers:key?{authorization:'Bearer '+key}:{},...(body&&{body:JSON.stringify(body)})}));return {status:response.status,body:await response.json()};};
  ({body:{key}}=await call('POST','pair',{code}));
  const run=async()=>{storage.alarmAt=null;await queue.alarm();};
  return {storage,scripts,queue,call,run};
}

test('one posting has one key at every address',()=>{
  const green='greenhouse:acme:1234567';
  for(const url of ['https://job-boards.greenhouse.io/acme/jobs/1234567','https://boards.greenhouse.io/Acme/jobs/1234567?gh_src=x','https://job-boards.eu.greenhouse.io/acme/jobs/1234567','https://boards.greenhouse.io/embed/job_app?for=acme&token=1234567']) assert.equal(historyKey(url),green,url);
  const seen=matcher([historyEntry({company:'Acme',title:'QA Lead',url:'https://www.acme.test/careers?gh_jid=1234567'})]);
  assert.equal(seen({key:green}).kind,'same');assert.equal(seen({key:'greenhouse:acme:7654321',company:'Acme',title:'SDET'}),null);
  assert.equal(historyKey('https://acme.wd3.myworkdayjobs.com/careers/job/toronto-on/sdet_r_12345/apply'),'workday:acme:12345');
  const work=matcher([historyEntry({url:'https://acme.wd3.myworkdayjobs.com/en-US/careers/job/Toronto/SDET_JR12345-1'})]);
  assert.equal(work({key:'workday:acme:jr12345'}).kind,'same');assert.equal(work({key:'workday:acme:jr12346'}),null);assert.equal(work({key:'workday:other:jr12345'}),null);
  for(const url of ['','x','javascript:alert(1)','https://example.com/jobs/1','https://job-boards.greenhouse.io/acme']) assert.equal(historyKey(url),'',url);
});
test('the same title at the same company is found under other spellings',()=>{
  const seen=matcher(['Acmegroup|Sr. QA Engineer (Remote)','Zed|Software Development Engineer in Test','acorn.com|QA Lead','Unknown Company|Tester'].map(row=>{const [company,title]=row.split('|');return {company,title,key:'',date:'2026-10-01',source:'Import'};}));
  assert.equal(seen({key:'greenhouse:acmegroup:1',company:'Acme',title:'Senior Quality Assurance Engineer - Canada'}).kind,'similar');
  assert.equal(seen({key:'workday:zed:1',company:'Zed Bank',title:'SDET'}).kind,'similar');assert.equal(seen({company:'Acorn',title:'QA Lead'}).kind,'similar');
  for(const [company,title] of [['Acmegroup','QA Engineer'],['Acmegroup','Senior QA Engineer, Mobile'],['Other','Senior QA Engineer'],['Unknown Company','Tester']]) assert.equal(seen({company,title}),null,title);
});
test('a CSV list is read and limited to job fields',()=>{
  const {rows,skipped}=readHistoryFile('\uFEFFCompany,Title,URL,Date,Source,Email\r\n"Acme, Inc.","QA ""Lead""",,2026-10-02T10:00:00Z,Tool,a@b.test\r\n,,,,,\r\nOnly company,,,,,\r\n,,'+form+'9,2026-10-01,Tool,\r\n');
  assert.equal(skipped,1);assert.equal(rows.length,2);
  const {list,added}=mergeHistory([],[...rows,...rows]);assert.equal(added,2);
  assert.deepEqual(list[0],{company:'Acme, Inc.',title:'QA "Lead"',key:'',date:'2026-10-02',source:'Tool'});assert.equal(list[1].key,'greenhouse:example:9');
  assert.equal(mergeHistory(list,rows).added,0);assert.doesNotMatch(JSON.stringify(list),/@/);
  for(const text of ['','name,phone\na,b','company,title,url\n']) assert.throws(()=>readHistoryFile(text));
});
test('imported jobs are not applied to again',async()=>{
  const {call,storage}=await service();
  assert.equal((await call('POST','history',{rows:'x'})).status,400);
  const rows=[{company:'Example',title:'QA Lead',url:form+'1',date:'2026-10-01',source:'Tool'},{company:'Example Inc.',title:'QA Engineer',date:'2026-10-02',source:'Tool'}];
  assert.deepEqual((await call('POST','history',{rows})).body,{added:2,total:2});assert.equal((await call('POST','history',{rows})).body.added,0);
  const same=await call('POST','jobs',{...input(1),title:'Other',again:true});
  assert.equal(same.status,409);assert.equal(same.body.past.kind,'same');assert.match(same.body.error,/2026-10-01 \(Tool\)/);
  const similar=await call('POST','jobs',input(2));assert.equal(similar.status,409);assert.equal(similar.body.past.kind,'similar');
  assert.equal((await storage.list({prefix:'data:'})).size,0,'a refused job stores nothing');
  assert.equal((await call('POST','jobs',{...input(2),again:'yes'})).status,400);const second=await call('POST','jobs',{...input(2),again:true});assert.equal(second.status,202);assert.equal(second.body.job.again,true,'a later answer keeps this choice');
  const {past,turn}=(await call('GET','history')).body;assert.equal(past.length,2);assert.equal((await call('GET','jobs')).body.past,turn);
  await call('POST','history/remove',{id:entryId(past[0])});assert.equal((await call('GET','history')).body.past.length,1);
  assert.equal((await call('POST','jobs',{...input(1),title:'QA Lead'})).status,202);
  await call('DELETE','history');assert.deepEqual((await call('GET','history')).body.past,[]);
});
test('a sent application joins the list and a failed one does not',async()=>{
  const {call,run}=await service([{state:'ready'},{state:'submitted',confirmation:{provider:'greenhouse',url:form+1}},{state:'closed'}]);
  await call('POST','jobs',input(1));
  assert.equal((await call('POST','jobs',input(2))).status,409,'the same title is already in progress');
  await run();
  const {past}=(await call('GET','history')).body;assert.deepEqual(past.map(({date,...row})=>row),[{company:'Example',title:'QA Engineer',key:'greenhouse:example:1',source:'1-tap Apply'}]);
  assert.equal((await call('POST','jobs',input(2))).body.past.kind,'similar');
  await call('POST','jobs',{...input(3),title:'SDET'});await run();
  assert.equal((await call('GET','history')).body.past.length,1);assert.equal((await call('POST','jobs',{...input(3),title:'SDET'})).status,202);
});
test('a pasted link stops before Submit when its form shows a known title',async()=>{
  const {call,run,scripts,storage}=await service([{state:'ready',name:'Senior QA Engineer'},{state:'ready',name:'Senior QA Engineer'},{state:'submitted',confirmation:{provider:'greenhouse',url:form+5}}]);
  await call('POST','history',{rows:[{company:'Example',title:'Sr QA Engineer',source:'Tool'}]});
  const link={...input(5),title:'Job from a link',company:'example'};
  await call('POST','jobs',link);await run();
  const [job]=(await call('GET','jobs')).body.jobs;assert.equal(job.state,'repeat');assert.equal(scripts.length,1);assert.equal((await storage.list({prefix:'sent:'})).size,0);
  await call('POST','jobs',{...link,title:job.title,again:true});await run();
  assert.equal((await call('GET','jobs')).body.jobs[0].state,'submitted');assert.equal(scripts.length,3);
});
test('auto-apply skips known jobs, pauses and resumes',async()=>{
  const network=globalThis.fetch;let reads=0;
  const posted=new Date().toISOString(),row=(id,title)=>({id,title,location:{name:'Toronto, Canada'},absolute_url:form+id,first_published:posted});
  globalThis.fetch=async()=>{reads++;return Response.json({jobs:[row(1,'Senior SDET'),row(2,'QA Lead'),row(3,'QA Analyst')]});};
  try{
    const {call,run,storage}=await service(Array(9).fill({state:'closed'}));
    await call('POST','history',{rows:[{url:form+1,source:'Tool',date:'2026-10-01'},{company:'EXAMPLE',title:'QA lead',source:'Tool'}]});
    const rules={companies:[{provider:'greenhouse',board:'example',name:'Example'}],places:[],skip:[],perDay:3};
    const preview=(await call('POST','auto/preview',rules)).body;
    assert.deepEqual(preview.jobs.map(job=>job.title),['QA Analyst']);assert.deepEqual(preview.repeats.map(job=>job.title).sort(),['QA Lead','Senior SDET']);
    assert.equal((await call('POST','auto/pause',{paused:true})).status,409);
    await call('POST','auto',{on:true,...rules,...personal});
    const due=async()=>storage.put('auto',{...await storage.get('auto'),due:Date.now()});
    await due();await run();
    assert.deepEqual((await call('GET','jobs')).body.jobs.map(job=>job.title),['QA Analyst']);
    const paused=(await call('POST','auto/pause',{paused:true})).body;assert.equal(paused.paused,true);assert.deepEqual(paused.next.map(job=>job.title),['QA Analyst']);
    assert.deepEqual((await call('GET','jobs')).body.jobs,[]);assert.ok(await storage.get('auto:data'));
    const before=reads;await due();await run();assert.equal(reads,before,'a pause makes no requests');
    // A saved setup change keeps the pause.
    assert.equal((await call('POST','auto',{on:true,update:true,...rules,...personal})).body.paused,true);await due();await run();assert.equal(reads,before);
    assert.equal((await call('POST','auto/pause',{paused:'no'})).status,400);assert.equal((await call('POST','auto/pause',{paused:false})).body.paused,false);
    await due();await run();assert.deepEqual((await call('GET','jobs')).body.jobs.map(job=>job.title),['QA Analyst']);
  }finally{globalThis.fetch=network;}
});
