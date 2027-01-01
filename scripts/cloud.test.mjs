import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import worker,{ApplyQueue} from '../cloud/worker.mjs';
import {applyTarget,cloudTarget,laptopReport,laptopTarget,validateRequest} from '../cloud/request.mjs';
import {browserScript,decideAnswers,postingPage} from '../cloud/form.mjs';

const site='https://site.example', job='https://job-boards.greenhouse.io/example/jobs/123';
const input=(url=job)=>({url,title:'QA Engineer',company:'Example',canada:true,
  person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100'},
  facts:{workCanada:'Yes',sponsorship:'No',consent:true},answers:[{question:'Why us?',answer:'Example answer.'}],
  resume:{name:'resume.pdf',type:'application/pdf',bytes:'JVBERi0='}});
class Storage {
  data=new Map(); alarmAt=null;
  async get(key){return structuredClone(this.data.get(key));}
  async put(key,value){for(const [k,v] of typeof key==='string' ? [[key,value]] : Object.entries(key))this.data.set(k,structuredClone(v));}
  async delete(keys){for(const key of [keys].flat())this.data.delete(key);}
  async list({prefix}){return new Map([...this.data].filter(([key])=>key.startsWith(prefix)).sort().map(([k,v])=>[k,structuredClone(v)]));}
  async getAlarm(){return this.alarmAt;}
  async setAlarm(at){this.alarmAt=at;}
}
function service(steps=[]) {
  const storage=new Storage(),calls=[],closed=[],code='pairing-code-for-tests';
  const env={PAIR_HASH:createHash('sha256').update(code).digest('hex'),ASSETS:{fetch:()=>new Response('static')},
    BROWSER:{async script(source,options){
      calls.push({source,options});const step=steps.shift();
      if(step instanceof Error)throw step;
      if(step?.status)return new Response('{}',{status:step.status,headers:step.headers});
      return Response.json({success:true,result:step},{headers:{'cf-browser-session-id':'session','cf-browser-target-id':'target'}});
    },async closeSession(id){closed.push(id);}}};
  const queue=new ApplyQueue({storage},env);
  env.QUEUE={idFromName:name=>name,get:()=>queue};
  const call=async(method,path,body,key,headers={})=>{
    const text=body===undefined?undefined:JSON.stringify(body);
    return worker.fetch(new Request(site+path,{method,body:text,headers:{...(method==='GET'?{}:{origin:site}),...(text?{'content-length':String(text.length)}:{}),...(key?{authorization:'Bearer '+key}:{}),...headers}}),env);
  };
  const alarm=async()=>{storage.alarmAt=null;await queue.alarm();};
  return {storage,calls,closed,call,alarm,code,pair:async()=>(await(await call('POST','/cloud/pair',{code})).json()).key};
}
const jobs=async(s,key)=>(await(await s.call('GET','/cloud/jobs',undefined,key)).json()).jobs;

test('one-tap targets are limited to public Greenhouse and Ashby forms',()=>{
  const id='11111111-2222-4333-8444-555555555555';
  assert.equal(cloudTarget('https://jobs.lever.co/example/'+id),null,'Lever refuses cloud browsers');
  assert.equal(cloudTarget('https://jobs.ashbyhq.com/example/'+id).url,'https://jobs.ashbyhq.com/example/'+id+'/application');
  assert.equal(cloudTarget(job+'?gh_src=x').key,'greenhouse:example:123');
  const embed='https://job-boards.greenhouse.io/embed/job_app?for=Example&token=123';
  assert.deepEqual(cloudTarget(embed+'&utm_source=x'),{provider:'greenhouse',url:embed,key:'greenhouse:example:123'},'the same job has one key on either address');
  for(const query of ['','?for=example','?token=1','?for=../x&token=1','?for=example&token=1a']) assert.equal(cloudTarget('https://job-boards.greenhouse.io/embed/job_app'+query),null,query);
  for(const url of ['http://jobs.ashbyhq.com/example/'+id,'https://jobs.ashbyhq.com.evil.test/example/'+id,'https://user@jobs.ashbyhq.com/example/'+id,
    'https://greenhouse.careerkit.test/fixture/jobs/1','https://site.example/cloud/jobs','file:///etc/passwd','https://jobs.ashbyhq.com/login/'+id+'/x',null])
    assert.equal(cloudTarget(url),null,String(url));
});

test('receipt routes belong to the selected employer and posting, including embedded Greenhouse forms',()=>{
  const embed='https://job-boards.greenhouse.io/embed/job_app?for=example&token=123';
  const direct=cloudTarget(job), custom=cloudTarget(embed);
  assert.equal(postingPage(job+'/?gh_src=test',direct),'form');
  assert.equal(postingPage(embed,custom),'form');
  assert.equal(postingPage(embed.replace('job_app','job_app/confirmation'),custom),'receipt');
  assert.equal(postingPage(job+'/confirmation',custom),'receipt');
  assert.equal(postingPage(job+'/confirmation/',direct),'receipt');
  for(const url of [embed+'&token=456',embed.replace('example','other'),embed.replace('123','456'),
    job.replace('example','other')+'/confirmation',job+'4/confirmation',job.replace('greenhouse.io','example.org')+'/confirmation']) {
    assert.equal(postingPage(url,custom),'',url);
  }
  const ashby=cloudTarget('https://jobs.ashbyhq.com/example/11111111-2222-4333-8444-555555555555');
  assert.equal(postingPage(ashby.url,ashby),'form');
  assert.equal(postingPage(ashby.url+'/success',ashby),'receipt');
  assert.equal(postingPage(ashby.url.replace('example','other'),ashby),'');
  assert.equal(postingPage(ashby.url.replace('11111111','99999999'),ashby),'');
});

test('one-tap requests reject unexpected data',()=>{
  assert.equal(validateRequest(input()).data.provider,'greenhouse');
  for(const change of [{extra:1},{person:{}},{facts:{workCanada:'No'}},{facts:{gender:'x'}},{resume:{name:'a.exe',type:'application/pdf',bytes:'AA=='}},
    {resume:{name:'../a.pdf',type:'application/pdf',bytes:'AA=='}},{resume:{name:'a.pdf',type:'application/pdf',bytes:'<x>'}},{answers:[{question:'',answer:'x'}]}])
    assert.throws(()=>validateRequest({...input(),...change}));
});

test('only a paired device can use the service',async()=>{
  const s=service();
  assert.equal((await s.call('GET','/jobs/')).status,200);
  assert.equal((await s.call('GET','/cloud/jobs')).status,401);
  assert.equal((await s.call('POST','/cloud/jobs',input(),'x'.repeat(43))).status,401);
  assert.equal((await s.call('POST','/cloud/pair',{code:'wrong-code-for-tests'})).status,403);
  const key=await s.pair();
  assert.match(key,/^[\w-]{43}$/);
  assert.equal((await s.call('POST','/cloud/pair',{code:s.code})).status,403,'the first code works once');
  assert.equal((await s.call('POST','/cloud/jobs',input(),key,{origin:'https://other.example'})).status,403);
  assert.ok(![...s.storage.data.keys()].some(item=>item.includes(key)),'only a hash is stored');
  const {code}=await(await s.call('POST','/cloud/link',{},key)).json();
  const second=await(await s.call('POST','/cloud/pair',{code})).json();
  assert.deepEqual(await jobs(s,second.key),[]);
  assert.equal((await s.call('POST','/cloud/pair',{code})).status,403);
});

test('a job is submitted once and its personal data is deleted',async()=>{
  const s=service([{state:'ready'},{state:'submitted',confirmation:{provider:'greenhouse',url:job}}]),key=await s.pair();
  assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,202);
  assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,409);
  assert.ok([...s.storage.data.keys()].some(item=>item.startsWith('data:')));
  await s.alarm();
  const [done]=await jobs(s,key);
  assert.equal(done.state,'submitted');assert.equal(done.evidence,'greenhouse-receipt');
  assert.doesNotMatch(JSON.stringify([...s.storage.data]),/alex@example|JVBER|Example answer/);
  assert.deepEqual(s.closed,['session']);
  assert.equal(s.calls[1].options.sessionId,'session');
  assert.ok(s.calls[1].source.includes(JSON.stringify(job)));
  assert.doesNotMatch(s.calls[1].source,/alex@example|JVBER/);
  assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,409);
  await s.call('DELETE','/cloud/jobs/'+done.id,undefined,key,{'content-length':'0'});
  assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,409,'removing the record cannot allow a second application');
  assert.equal(s.calls.length,2);
});

test('unknown answers stop before Submit and allow another try',async()=>{
  const s=service([{state:'questions',questions:[{question:'Why us?',type:'long'}]},{state:'ready'},{state:'submitted',confirmation:{provider:'greenhouse',url:job}}]),key=await s.pair();
  await s.call('POST','/cloud/jobs',input(),key);await s.alarm();
  assert.equal(s.calls.length,1);
  let [item]=await jobs(s,key);
  assert.equal(item.state,'questions');assert.equal(item.questions[0].question,'Why us?');
  assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,202);await s.alarm();
  const all=await jobs(s,key);assert.equal(all.length,1);assert.equal(all[0].state,'submitted');
});

test('a challenge after clicking Submit keeps the posting blocked, including its old Greenhouse address',async()=>{
  const s=service([{state:'ready'},{state:'code',clicked:true}]),key=await s.pair();
  await s.call('POST','/cloud/jobs',input(),key);await s.alarm();
  assert.equal((await jobs(s,key))[0].state,'code');
  assert.equal((await jobs(s,key))[0].attempted,true);
  assert.equal((await s.call('POST','/cloud/jobs',input('https://boards.greenhouse.io/example/jobs/123?gh_jid=123'),key)).status,409);
  assert.equal(s.calls.length,2);
});

test('an interrupted submit is never repeated',async()=>{
  for(const outcome of [new Error('lost'),{status:500},{status:408},{state:'submitted'},
      {state:'submitted',confirmation:{provider:'ashby',url:job}},
      {state:'submitted',confirmation:{provider:'greenhouse',url:job+'4'}}]) {
    const s=service([{state:'ready'},outcome]),key=await s.pair();
    await s.call('POST','/cloud/jobs',input(),key);await s.alarm();await s.alarm();
    assert.equal((await jobs(s,key))[0].state,'unconfirmed');
    assert.equal((await s.storage.get('past'))[0].source,'Submission unverified');
    assert.equal(s.calls.length,2);
    assert.equal((await s.call('POST','/cloud/jobs',input(),key)).status,409);
  }
  const s=service(),key=await s.pair();await s.call('POST','/cloud/jobs',input(),key);
  const [item]=await jobs(s,key);await s.storage.put('job:'+item.id,{...item,state:'submitting'});await s.alarm();
  assert.equal((await jobs(s,key))[0].state,'unconfirmed');assert.equal(s.calls.length,0);
});

test('the queue waits when free browser time is not available',async()=>{
  const s=service([{status:429,headers:{'retry-after':'20'}},{state:'ready'},{state:'submitted',confirmation:{provider:'greenhouse',url:job}}]),key=await s.pair();
  await s.call('POST','/cloud/jobs',input(),key);await s.alarm();
  assert.equal((await jobs(s,key))[0].state,'queued');assert.ok(s.storage.alarmAt>Date.now()+15000);
  await s.alarm();assert.equal((await jobs(s,key))[0].state,'submitted');
});

test('a completed form waits for the owner and is submitted only if it is filled the same way again',async()=>{
  const answers=[{question:'Email',answer:'alex@example.com'},{question:'Pronouns',answer:''}],receipt={state:'submitted',confirmation:{provider:'greenhouse',url:job}};
  const ready=(rows=answers)=>({state:'ready',answers:rows}),shown={...input(),showForm:true};
  const s=service([ready(),ready([{question:'Email',answer:'other@example.com'}]),ready(),ready(),receipt]),key=await s.pair();
  const only=async()=>(await jobs(s,key))[0],approve=(id,form)=>s.call('POST','/cloud/jobs/'+id+'/approve',{form},key);
  assert.equal((await s.call('POST','/cloud/jobs',shown,key)).status,202);await s.alarm();
  let item=await only();
  assert.equal(item.state,'review');assert.deepEqual(item.answers,answers);assert.equal(s.calls.length,1,'nothing was submitted');assert.deepEqual(s.closed,['session'],'no browser stays open while it waits');
  await s.alarm();assert.equal((await only()).state,'review');assert.equal(s.calls.length,1);
  assert.equal((await approve(item.id,'0'.repeat(64))).status,409);
  assert.equal((await s.call('POST','/cloud/jobs/'+item.id+'/approve',{form:item.form},'x'.repeat(43))).status,401);
  assert.equal((await approve(item.id,item.form)).status,202);assert.equal((await approve(item.id,item.form)).status,409,'one approval, one attempt');
  await s.alarm();
  const first=item.form;item=await only();
  assert.equal(item.state,'review','a different result goes back to the owner');assert.equal(item.revised,true);assert.equal(s.calls.length,2);
  assert.equal((await approve(item.id,first)).status,409,'an old approval does not cover new answers');
  await approve(item.id,item.form);await s.alarm();item=await only();
  assert.equal(item.form,first);await approve(item.id,item.form);await s.alarm();
  item=await only();assert.equal(item.state,'submitted');assert.equal(s.calls.length,5);
  assert.doesNotMatch(JSON.stringify([...s.storage.data]),/alex@example|JVBER|approved/,'the form and files are deleted');
  assert.equal((await approve(item.id,first)).status,409);
});
test('missing answers wait with the reviewed files for a day, and only the questions asked can be answered',async()=>{
  const questions=[{question:'Which testing tool do you prefer?',type:'short'},{question:'Any non-compete?',type:'choice',options:['Yes','No']}];
  const waiting={state:'questions',questions},shown={...input(),showForm:true};
  const s=service([waiting,{state:'ready',answers:[{question:'Email',answer:'alex@example.com'}]}]),key=await s.pair();
  const only=async()=>(await jobs(s,key))[0],answer=(id,answers,k=key)=>s.call('POST','/cloud/jobs/'+id+'/answer',{answers},k);
  await s.call('POST','/cloud/jobs',shown,key);await s.alarm();
  let item=await only();assert.equal(item.state,'questions');assert.equal(item.held,true);assert.ok(s.storage.alarmAt<=Date.now()+86_400_000);
  const good=[{question:questions[0].question,answer:'Playwright'},{question:questions[1].question,answer:'No'}];
  assert.equal((await answer(item.id,good,'x'.repeat(43))).status,401);
  for(const bad of [undefined,[],[good[0]],[good[0],good[0]],[good[0],{question:'Salary?',answer:'1'}],[...good,{question:'Salary?',answer:'1'}],[good[0],{...good[1],answer:' '}],[good[0],{...good[1],answer:[]}],[good[0],{...good[1],extra:1}]])
    assert.equal((await answer(item.id,bad)).status,400,JSON.stringify(bad));
  assert.equal((await answer(item.id,good)).status,202);assert.equal((await answer(item.id,good)).status,409,'answered once');
  item=await only();assert.equal(item.state,'queued');assert.equal(item.held,undefined);assert.equal(item.questions,undefined);
  const stored=(await s.storage.get('data:'+item.id));
  assert.deepEqual(stored.answers,[...good,...input().answers]);assert.equal(stored.resume.bytes,input().resume.bytes,'the reviewed file is unchanged');
  await s.alarm();assert.equal((await only()).state,'review');assert.equal(s.calls.length,2,'nothing was submitted');
  // A day without an answer, a cancelled form, and the shorter flow keep no personal data.
  const late=service([waiting]),k=await late.pair();
  await late.call('POST','/cloud/jobs',shown,k);await late.alarm();
  const [old]=await jobs(late,k);await late.storage.put('job:'+old.id,{...old,updated:Date.now()-86_400_001});await late.alarm();
  assert.equal((await jobs(late,k))[0].state,'expired');assert.doesNotMatch(JSON.stringify([...late.storage.data]),/alex@example|JVBER/);
  for(const [body,questions] of [[input(),waiting.questions],[shown,[{question:'Portfolio',type:'file'}]]]) {
    const b=service([{state:'questions',questions}]),own=await b.pair();
    await b.call('POST','/cloud/jobs',body,own);await b.alarm();
    const [row]=await jobs(b,own);assert.equal(row.state,'questions');assert.equal(row.held,undefined);
    assert.doesNotMatch(JSON.stringify([...b.storage.data]),/alex@example|JVBER/);
    assert.equal((await b.call('POST','/cloud/jobs/'+row.id+'/answer',{answers:questions.map(q=>({question:q.question,answer:'x'}))},own)).status,409);
  }
});
test('an unapproved form is deleted after a day or when cancelled, and a malformed one is never shown',async()=>{
  const s=service([{state:'ready',answers:[{question:'Email',answer:'alex@example.com'}]}]),key=await s.pair();
  await s.call('POST','/cloud/jobs',{...input(),showForm:true},key);await s.alarm();
  const [item]=await jobs(s,key);assert.ok(s.storage.alarmAt<=Date.now()+86_400_000);
  await s.storage.put('job:'+item.id,{...item,updated:Date.now()-86_400_001});
  assert.equal((await s.call('POST','/cloud/jobs/'+item.id+'/approve',{form:item.form},key)).status,409);
  assert.equal((await jobs(s,key))[0].state,'expired');assert.doesNotMatch(JSON.stringify([...s.storage.data]),/alex@example|JVBER/);
  const c=service([{state:'ready',answers:[{question:'Email',answer:'alex@example.com'}]}]),other=await c.pair();
  await c.call('POST','/cloud/jobs',{...input(),showForm:true},other);await c.alarm();
  assert.equal((await c.call('DELETE','/cloud/jobs/'+(await jobs(c,other))[0].id,undefined,other,{'content-length':'0'})).status,200);
  assert.doesNotMatch(JSON.stringify([...c.storage.data]),/alex@example|JVBER/);
  for(const answers of [undefined,[],'x',Array(400).fill({question:'a',answer:'b'})]){
    const b=service([{state:'ready',answers}]),k=await b.pair();
    await b.call('POST','/cloud/jobs',{...input(),showForm:true},k);await b.alarm();
    assert.equal((await jobs(b,k))[0].state,'changed');assert.equal(b.calls.length,1);
  }
  assert.throws(()=>validateRequest({...input('https://jobs.lever.co/example/11111111-2222-4333-8444-555555555555'),showForm:true}));
});

const field=(label,extra={})=>({n:1,label,name:'',required:true,kind:'radio',options:['Yes','No'],...extra});
const facts={workCanada:'Yes',sponsorship:'No',workedBefore:'No',adult:'Yes',consent:true,source:'Job board'};
const decide=(item,data={})=>decideAnswers([item],{facts,person:{},answers:[],...data});
test('saved facts answer only the question they cover',()=>{
  const pick=(label,data)=>{const {actions}=decide(field(label),data);return actions[0]?.picks[0];};
  assert.equal(pick('Are you legally authorized to work in Canada?'),0);
  assert.equal(pick('Are you 18 or older?'),0);
  assert.equal(pick('Are you 18 years old?'),undefined,'a minimum age is not an exact age');
  assert.equal(pick('Are you legally authorized to work in Canada for any employer (on a full-time basis)?'),undefined);
  assert.equal(pick('Do you require work permit sponsorship in Canada?'),1);
  assert.equal(pick('Will you require sponsorship to work in the country you are applying in?',{canada:true}),1);
  assert.equal(pick('Have you previously worked at Example?'),1);
  for(const label of ['Will you require sponsorship to work in the country you are applying in?','Are you authorized to work in the United States?',
    'Do you require sponsorship to work in the US or Canada?','Are you a citizen eligible to work in Canada?',
    'Are you authorized to work in the US without sponsorship?','Are you a citizen authorized to work in Canada without sponsorship?','Do you have a disability?','What is your gender?','Have you ever been convicted of an offence?',
    'Have you previously worked in a technology or SaaS company?','Are you not authorized to work in Canada?']) {
    const {actions,missing}=decide(field(label));assert.equal(actions.length,0,label);assert.equal(missing.length,1,label);
  }
});
test('a question about work without sponsorship needs both saved facts',()=>{
  for(const label of ['Are you legally authorized to work in Canada without sponsorship?','Are you eligible to work in Canada now and in the future without sponsorship?',
    'Are you legally authorized to work in Canada without requiring employer sponsorship now or in the future?']) {
    assert.equal(decide(field(label)).actions[0]?.picks[0],0,label);
    for(const saved of [{workCanada:'Yes'},{sponsorship:'No'},{}]) assert.equal(decide(field(label),{facts:saved}).missing.length,1,label);
  }
});
test('consent covers required accuracy and privacy statements only',()=>{
  const box=label=>field(label,{kind:'checkbox',options:[label]});
  assert.equal(decide(box('I acknowledge the privacy policy')).actions.length,1);
  assert.equal(decide(box('I acknowledge the privacy policy'),{facts:{}}).missing.length,1);
  assert.equal(decide(box('I agree to a background check')).missing.length,1);
  assert.equal(decide(box('I consent to marketing newsletters')).missing.length,1);
  assert.equal(decide({...box('I consent to marketing newsletters'),required:false,checked:true}).missing.length,1);
  assert.deepEqual(decide({...box('I acknowledge the privacy policy'),required:false}),{actions:[],missing:[],manual:false});
});
test('data consent is a separate choice for the current application only',()=>{
  const box=label=>field(label,{kind:'checkbox',options:[label]});
  const real='By checking this box, I agree to allow Fixture Co to store and process my data for the purpose of considering my eligibility regarding my current application for employment.';
  assert.equal(decide(box(real)).missing.length,1,'the older privacy tick does not cover it');
  assert.equal(decide(box(real),{facts:{dataConsent:true}}).actions.length,1);
  for(const label of [real.replace('Fixture Co','Fixture Co and its partners'),real.replace('my current application for employment','future openings'),
    'By checking this box, I agree to allow Fixture Co to retain my data for future opportunities for up to 730 days.','I consent to marketing newsletters'])
    assert.equal(decide(box(label),{facts:{dataConsent:true}}).missing.length,1,label);
});
test('one-tap batches personal declarations without inferring them from contact details, work rights or consent',()=>{
  const labels=['Are you authorized to work in Canada and fluent in French?',
    'Have you or a relative ever worked for Example?', 'Do you hold a valid licence?',
    'Are you bilingual?', 'I agree that I have no non-compete obligation',
    'I certify I have no criminal record', 'I consent to disclosing my citizenship'];
  const fields=labels.map((label,n)=>field(label,{n,kind:'checkbox',options:['I agree']}));
  const {actions,missing}=decideAnswers(fields,{facts});
  assert.deepEqual(actions,[]);
  assert.deepEqual(missing.map(row=>row.question),labels);
  assert.equal(decide(field('Are you legally authorized to work in Canada?',{options:['Yes, I am a citizen','No']})).missing.length,1);
});
test('pay and notice keep the exact approved value. Range conflicts are returned for review',()=>{
  const data={facts:{salary:'95000',start:'Two weeks'}};
  const pay=field('Expected salary',{kind:'number',options:undefined,minimum:'50000',maximum:'100000'});
  assert.equal(decide(pay,data).actions[0].value,'95000');
  assert.equal(decide(field('Notice period',{kind:'text',options:undefined}),data).actions[0].value,'Two weeks');
  for (const item of [{...pay,maximum:'80000'}, {...pay,minimum:'99000'},
    {...pay,label:'Expected salary (range 60,000-75,000)'}, field('Salary expectation',{kind:'select',options:['Below 60k','60k to 75k']})]) {
    const {actions,missing}=decide(item,data);
    assert.deepEqual(actions,[]);assert.equal(missing.length,1);
  }
  assert.equal(data.facts.salary,'95000');
});
test('compound declarations and incompatible pay or notice units pause as one batch',()=>{
  const data={facts:{...facts,salary:'95000',start:'2 weeks'}};
  const questions=['Do you currently or have you previously worked for Example and hold a work permit?',
    'Have you previously worked for Example under a non‑compete?', 'What is your notice period and do you have a work permit?',
    'What is your expected hourly pay in USD?', 'Salary expectation in CAD', 'Notice period (days)', 'Expected salary and visa status'];
  const items=questions.map((label,n)=>field(label,{n,...(n>1&&{kind:'text',options:undefined})}));
  const result=decideAnswers(items,data);
  assert.deepEqual(result.actions,[]);
  assert.deepEqual(result.missing.map(item=>item.question),questions);
  for(const [label,value] of [['Salary expectation in CAD','95000 CAD'],['When can you start?','2 weeks'],['Notice period (weeks)','2 weeks']]){
    assert.equal(decide(field(label,{kind:'text',options:undefined}),{facts:{...data.facts,salary:'95000 CAD'}}).actions[0]?.value,value,label);
  }
});
test('an exact saved answer is reused and an automation question stops the form',()=>{
  const answers=[{question:'Do you have any impediments to travelling internationally?',answer:'No'}];
  assert.equal(decide(field('Do you have any impediments to travelling internationally? *'),{answers}).actions[0].picks[0],1);
  assert.equal(decide(field('Do you have any impediments to travelling?'),{answers}).missing.length,1);
  assert.equal(decide(field('Are you applying via an automated script or spoofing?')).manual,true);
});
test('browser scripts are valid and carry only their own data',()=>{
  for(const step of ['prepare','submit']) assert.equal(typeof (0,eval)('('+browserScript(step,{text:'`${x}` </script> \u2028'})+')'),'function');
});

const lever='https://jobs.lever.co/example/11111111-2222-4333-8444-555555555555';
test('laptop targets are exact Lever and Workday jobs',()=>{
  assert.deepEqual(laptopTarget(lever+'?utm_source=x'),{provider:'lever',url:lever+'/apply',key:'lever:example:11111111-2222-4333-8444-555555555555'});
  const work='https://example.wd3.myworkdayjobs.com/en-US/Careers/job/Toronto-ON/QA-Engineer_R-1001';
  assert.deepEqual(laptopTarget(work+'/apply/applyManually?source=x'),{provider:'workday',url:work,key:'workday:example:r-1001'});
  assert.equal(laptopTarget('https://example.wd3.myworkdayjobs.com/Careers/job/QA-Engineer_R-1001').key,'workday:example:r-1001','the same job has one key');
  for(const url of [lever.replace('https','http'),lever.replace('lever.co','lever.co.evil.test'),'https://jobs.lever.co/example','https://example.wd3.myworkdayjobs.com/en-US/Careers/login',
    'https://example.wd3.myworkdayjobs.com.evil.test/Careers/job/x/QA_R-1','https://example.myworkdayjobs.com/Careers/job/x/QA_R-1',work.replace('https://','https://user@'),job,null]) assert.equal(laptopTarget(url),null,String(url));
  assert.equal(applyTarget(job).provider,'greenhouse');
});
test('laptop jobs wait for the laptop and never reach the cloud browser',async()=>{
  const s=service(),key=await s.pair(),post=(path,body={})=>s.call('POST',path,body,key),row=async id=>(await jobs(s,key)).find(item=>item.id===id);
  assert.equal((await s.call('POST','/cloud/laptop/next',{},'x'.repeat(43))).status,401);
  const {job:{id}}=await(await post('/cloud/jobs',input(lever))).json();
  assert.ok(s.storage.alarmAt>Date.now()+3600_000,'a waiting laptop job does not keep the service awake');
  assert.equal((await(await post('/cloud/laptop/next')).json()).job,null,'there is time to undo');
  s.storage.data.get('job:'+id).at-=11_000;
  await s.alarm();assert.equal(s.calls.length,0);assert.equal((await row(id)).state,'queued');
  const next=await(await post('/cloud/laptop/next')).json();
  assert.equal(next.job.id,id);assert.equal(next.data.url,lever+'/apply');assert.equal(next.data.person.email,'alex@example.com');
  assert.equal((await(await post('/cloud/laptop/next')).json()).job,null,'one job at a time');
  await s.alarm();assert.equal((await row(id)).state,'running','a working laptop keeps its turn');
  assert.equal((await post('/cloud/laptop/'+id,{state:'submitted'})).status,409,'a submit is always announced first');
  assert.equal((await post('/cloud/laptop/'+id,{state:'submitting'})).status,200);
  assert.ok(s.storage.data.has('sent:lever:example:11111111-2222-4333-8444-555555555555'));
  s.storage.data.get('job:'+id).updated-=21*60_000;await s.alarm();
  assert.equal((await row(id)).state,'unconfirmed','a laptop that went silent after Submit is never repeated');
  assert.equal(s.storage.data.has('data:'+id),false);assert.equal((await post('/cloud/jobs',input(lever))).status,409);
  assert.equal((await post('/cloud/laptop/'+id,{state:'submitted'})).status,200);assert.equal((await row(id)).state,'submitted');
  assert.equal((await post('/cloud/laptop/'+id,{state:'submitted'})).status,409);
});
test('a laptop job ends safely when the laptop stops early or never comes',async()=>{
  const s=service(),key=await s.pair(),post=(path,body={})=>s.call('POST',path,body,key);
  const add=async()=>{const {job:{id}}=await(await post('/cloud/jobs',input(lever))).json();s.storage.data.get('job:'+id).at-=11_000;return id;};
  const first=await add();await post('/cloud/laptop/next');s.storage.data.get('job:'+first).updated-=21*60_000;await s.alarm();
  assert.equal(s.storage.data.get('job:'+first).state,'unavailable');assert.equal(s.storage.data.has('data:'+first),false);
  const second=await add();await post('/cloud/laptop/next');
  assert.equal((await post('/cloud/laptop/'+second,{state:'submitting'})).status,200);
  assert.equal((await post('/cloud/laptop/'+second,{state:'captcha'})).status,200);
  assert.equal(s.storage.data.has('sent:lever:example:11111111-2222-4333-8444-555555555555'),false,'a stopped check was not a submission');
  const third=await add();s.storage.data.get('job:'+third).at-=15*86_400_000;await s.alarm();
  assert.equal(s.storage.data.get('job:'+third).state,'expired');assert.equal(s.storage.data.has('data:'+third),false);
  assert.equal((await s.call('DELETE','/cloud/device',undefined,key)).status,200);assert.equal((await s.call('GET','/cloud/jobs',undefined,key)).status,401);
});
test('only the extension calls accept an extension origin, and reports are checked',async()=>{
  const s=service(),key=await s.pair(),origin='chrome-extension://'+'a'.repeat(32);
  assert.equal((await s.call('POST','/cloud/laptop/next',{},key,{origin})).status,200);
  assert.equal((await s.call('POST','/cloud/jobs',input(),key,{origin})).status,403);
  assert.equal((await s.call('POST','/cloud/laptop/next',{},key,{origin:'https://evil.example'})).status,403);
  assert.equal(laptopReport({state:'questions',questions:[{question:'Q?',type:'one',options:['A']}]},'running').state,'questions');
  for(const report of [{state:'submitted'},{state:'questions'},{state:'questions',questions:[]},{state:'questions',questions:[{question:'Q?',type:'one'}]},{state:'opened',extra:1},{state:'queued'}]) assert.equal(laptopReport(report,'running'),null,JSON.stringify(report));
  assert.equal(laptopReport({state:'submitted'},'queued'),null);
});

test('one stop ends every route, keeps waiting work and never reaches an employer until it is turned on again',async()=>{
  const receipt={state:'submitted',confirmation:{provider:'greenhouse',url:job}};
  const s=service([{state:'ready',answers:[{question:'Email',answer:'a'}]},{state:'ready',answers:[{question:'Email',answer:'a'}]},receipt]),key=await s.pair();
  const post=(path,body)=>s.call('POST',path,body,key),stop=stopped=>post('/cloud/stop',{stopped});
  assert.equal((await s.call('POST','/cloud/stop',{stopped:true},'x'.repeat(43))).status,401);
  assert.equal((await stop('yes')).status,400);
  await post('/cloud/jobs',{...input(),showForm:true});await s.alarm();
  const [item]=await jobs(s,key);assert.equal(item.state,'review');
  assert.equal((await post('/cloud/jobs',input(lever))).status,202);
  assert.equal((await stop(true)).status,200);
  assert.equal((await(await s.call('GET','/cloud/jobs',undefined,key)).json()).stopped,true);
  assert.equal((await post('/cloud/jobs/'+item.id+'/approve',{form:item.form})).status,423);
  assert.equal((await post('/cloud/jobs',input(job.replace('123','456')))).status,423);
  assert.deepEqual(await(await post('/cloud/laptop/next',{})).json(),{job:null});
  await s.alarm();assert.equal(s.calls.length,1,'no browser starts');
  assert.deepEqual((await jobs(s,key)).map(row=>row.state).sort(),['queued','review']);
  assert.equal((await stop(false)).status,200);assert.ok(s.storage.alarmAt);
  assert.equal((await post('/cloud/jobs/'+item.id+'/approve',{form:item.form})).status,202);
  await s.alarm();assert.equal((await jobs(s,key)).find(row=>row.id===item.id).state,'submitted');
});

test('a stop while the form is being filled prevents Submit',async()=>{
  const s=service([{state:'ready'},{state:'submitted'}]),key=await s.pair();
  await s.call('POST','/cloud/jobs',input(),key);
  const get=s.storage.get.bind(s.storage);
  s.storage.get=async name=>name==='stopped'&&s.calls.length?Date.now():get(name);
  await s.alarm();
  const [item]=await jobs(s,key);
  assert.deepEqual([item.state,item.stopped,s.calls.length],['manual',true,1]);
  assert.equal([...s.storage.data.keys()].some(name=>name.startsWith('sent:')),false);
});

test('a connected device can remove every other device and its alerts',async()=>{
  const s=service(),phone=await s.pair(),link=(await(await s.call('POST','/cloud/link',{},phone)).json()).code,laptop=(await(await s.call('POST','/cloud/pair',{code:link})).json()).key;
  const hash=key=>createHash('sha256').update(key).digest('hex');
  for(const key of [phone,laptop]){assert.ok(s.storage.data.has('device:'+hash(key)));s.storage.data.set('alert:'+hash(key),{address:'x'});}
  assert.equal((await s.call('DELETE','/cloud/devices',undefined,'wrong')).status,401);
  assert.deepEqual(await(await s.call('DELETE','/cloud/devices',undefined,laptop)).json(),{removed:1});
  assert.equal((await s.call('GET','/cloud/jobs',undefined,phone)).status,401);assert.equal((await s.call('GET','/cloud/jobs',undefined,laptop)).status,200);
  assert.deepEqual([...s.storage.data.keys()].filter(key=>key.startsWith('alert:')),['alert:'+hash(laptop)]);
  assert.deepEqual(await(await s.call('DELETE','/cloud/devices',undefined,laptop)).json(),{removed:0});
});
