import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {unzipSync,zipSync} from 'fflate';
import {createLeverIntake} from '../integrations/lever-intake.mjs';
import {createLeverPilot} from '../integrations/lever-pilot.mjs';
import {openLeverStore} from '../integrations/lever-store.mjs';
import {renderApplicationDocx} from '../web/lib/document-layout.mjs';

const grant={company:'Test Workshop',origin:'https://hiring.example.test',approval:'WEB-SINGLE-3',expires:'2099-01-01T00:00:00.000Z'};
const job='qa-123',title='Testing Intern',postingId='11111111-2222-4333-8444-555555555555';
const website='http://127.0.0.1:4173', destination=grant.origin+'/jobs/'+job+'/careerkit/single';
const fields=['name','email','tel'];
const note='Dear Test Workshop,\n\nI used SQL & Python to test <data>. The literal &amp; stays.\n\nRegards,\nCasey Example';
const resume=await renderApplicationDocx('Casey Example\nExperience\n- Tested SQL queries.','resume');
const letter=await renderApplicationDocx(note,'letter');
function packet(attempt=crypto.randomUUID()) {
  const body=new FormData();
  for(const [key,value] of Object.entries({name:'Casey Example',email:'Casey@example.test',tel:'+1 555 010 0100',attempt,approval:grant.approval})) body.set(key,value);
  body.set('processing','lever-comments-v1');
  body.set('resume',resume,'Resume.docx');
  body.set('letter',letter,'Cover-Letter.docx');
  return body;
}
function request(body,headers={},url=destination) {
  return new Request(url,{method:body?'POST':'GET',headers:{Origin:website,...headers},body});
}
function posting(region='global') {
  const hostedUrl='https://jobs.'+(region==='eu'?'eu.':'')+'lever.co/workshop/'+postingId;
  return {id:postingId,text:title,hostedUrl,applyUrl:hostedUrl+'/apply'};
}
function stub(overrides={},readPosting) {
  const calls=[], records=[], attempts=new Set(), candidates=new Set();
  const options={
    grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
    lookup:async()=>({postingId,title,step:'ready',fields}),allow:async()=>true,
    reserve:async({postingId,email,attempt})=>{
      const candidate=postingId+'/'+email;
      if (attempts.has(attempt)||candidates.has(candidate)) return false;
      attempts.add(attempt);candidates.add(candidate);return true;
    },
    record:async data=>{records.push(data);return true;},
    getKey:async()=>crypto.randomUUID(),
    transport:async(url,init)=>{
      const u=new URL(url);
      calls.push({endpoint:u.origin+u.pathname,init});
      return Response.json({ok:true,applicationId:'LEVER-123'});
    },
    ...overrides,
  };
  const provider=options.transport;
  if (provider) options.transport=(url,init)=>init.method==='GET'
    ? (readPosting?readPosting(url,init):Response.json(posting(options.region))) : provider(url,init);
  return {handler:createLeverIntake(options),calls,records,attempts};
}

test('Lever adapter requires exact origin, posting and explicit production controls',async()=>{
  for(const options of [{fixture:false},{transport:undefined},{site:'foo/..'},{postingId:'wrong'},
    {website:'*'},{region:'unknown'},{lookup:undefined},{reserve:undefined},{record:undefined},{allow:undefined},{getKey:undefined}])
    assert.throws(()=>stub(options));
  const {handler,calls}=stub();
  const check=await handler(request());
  assert.equal(check.status,200);
  assert.equal(check.headers.get('access-control-allow-origin'),website);
  assert.deepEqual(await check.json(),{version:2,job,title,company:grant.company,approval:grant.approval,fields,step:'ready',processing:'lever-comments-v1'});
  const preflight=new Request(destination,{method:'OPTIONS',headers:{Origin:website,'Access-Control-Request-Method':'POST'}});
  assert.equal((await handler(preflight)).status,204);
  for(const req of [request(null,{Origin:'https://other.example.test'}),request(null,{Cookie:'blocked'}),
    request(null,{Authorization:'blocked'}),request(null,{},destination+'?next=1'),request(null,{},destination+'/')]){
    const res=await handler(req);
    assert.equal(res.status,403);
    assert.equal(res.headers.has('access-control-allow-origin'),false);
  }
  assert.equal((await stub({grant:{...grant,expires:'2000-01-01T00:00:00.000Z'}}).handler(request())).status,403);
  assert.equal(calls.length,0);
});

test('Lever adapter maps all three reviewed letter templates, preserves resume bytes and waits for matching application ID',async()=>{
  for(const layout of ['classic','modern','compact']){
    const {handler,calls,records}=stub({region:'eu'});
    const body=packet();
    body.set('letter',await renderApplicationDocx(note,'letter',layout),'Cover-Letter.docx');
    const res=await handler(request(body));
    assert.equal(res.status,201);
    const attempt=body.get('attempt');
    assert.deepEqual(await res.json(),{version:2,job,attempt,receipt:'LEVER-123'});
    assert.deepEqual(records,[{job,postingId,attempt,status:'submitted',receipt:'LEVER-123'}]);
    assert.equal(calls.length,1);
    const {endpoint,init}=calls[0];
    assert.equal(endpoint,'https://api.eu.lever.co/v0/postings/workshop/'+postingId);
    assert.equal(init.method,'POST');assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');assert.equal(init.referrerPolicy,'no-referrer');
    assert.deepEqual([...init.body.keys()].sort(),['comments','email','name','phone','resume','silent']);
    assert.equal(init.body.get('comments'),note);
    assert.equal(init.body.get('silent'),'true');
    assert.equal(init.body.get('phone'),body.get('tel'));
    assert.deepEqual(await init.body.get('resume').arrayBuffer(),await resume.arrayBuffer());
  }
});

test('Lever adapter stops at custom questions, consent, closure, changed job, disallowed traffic or malformed input',async()=>{
  for(const [extra,step] of [[{fields:[...fields,'consent']},'questions'],[{step:'declaration'},'declaration'],
    [{step:'verification'},'verification'],[{step:'closed'},'closed'],[{step:'login'},'login']]){
    const {handler,calls,attempts}=stub({lookup:async()=>({postingId,title,step:'ready',fields,...extra})});
    assert.equal((await (await handler(request())).json()).step,step);
    assert.equal((await handler(request(packet()))).status,409);
    assert.equal(calls.length,0);assert.equal(attempts.size,0);
  }
  for(const config of [{allow:async()=>false},{lookup:async()=>({postingId,title:'Changed',step:'ready',fields})},{reserve:async()=>false}]){
    const {handler,calls}=stub(config);
    assert.ok((await handler(request(packet()))).status>=400);
    assert.equal(calls.length,0);
  }
  const {handler,calls,attempts}=stub();
  for(const mutate of [p=>p.set('approval','wrong'),p=>p.append('email','another@example.test'),p=>p.set('consent','yes'),
    p=>p.set('attempt','invalid'),p=>p.set('tel',''),p=>p.set('letter',resume,'Cover-Letter.docx'),
    p=>p.set('resume',new Blob([new Uint8Array(1_000_001)],{type:resume.type}),'Resume.docx')]){
    const p=packet();mutate(p);
    assert.equal((await handler(request(p))).status,400);
  }
  assert.equal(calls.length,0);assert.equal(attempts.size,0);
});

test('Lever adapter rejects hidden text, external relationships, unknown parts and ambiguous paragraphs before reservation',async()=>{
  const {handler,calls,attempts}=stub();
  const hidden=unzipSync(new Uint8Array(await resume.arrayBuffer()));
  const replace=(archive,key,from,to)=>archive[key]=new TextEncoder().encode(new TextDecoder().decode(archive[key]).replace(from,to));
  replace(hidden,'word/document.xml','<w:rPr>','<w:rPr><w:vanish/>');
  const submission=packet();
  submission.set('resume',new Blob([zipSync(hidden)],{type:resume.type}),'Resume.docx');
  assert.equal((await handler(request(submission))).status,400);
  for(const mutate of [
    a=>replace(a,'word/document.xml','<w:rPr>','<w:rPr><w:vanish/>'),
    a=>replace(a,'word/document.xml','</w:t>','</w:t><w:t>Extra words</w:t>'),
    a=>replace(a,'word/_rels/document.xml.rels','Target="styles.xml"','TargetMode="External" Target="https://example.test/"'),
    a=>{a['word/unexpected.bin']=new Uint8Array([0]);},
  ]){
    const a=unzipSync(new Uint8Array(await letter.arrayBuffer()));
    mutate(a);
    const p=packet();p.set('letter',new Blob([zipSync(a)],{type:letter.type}),'Cover-Letter.docx');
    assert.equal((await handler(request(p))).status,400);
  }
  assert.equal(attempts.size,0);assert.equal(calls.length,0);
});

test('Lever adapter prevents duplicate attempts and concurrent normalized candidates, with phone omitted when unrequested',async()=>{
  const {handler,calls}=stub({lookup:async()=>({postingId,title,step:'ready',fields:['name','email']})});
  const first=packet(),second=packet();
  first.delete('tel');second.delete('tel');second.set('email','casey@EXAMPLE.test');
  const results=await Promise.all([handler(request(first)),handler(request(second))]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  const accepted=results[0].status===201?first:second;
  accepted.set('email','different@example.test');
  assert.equal((await handler(request(accepted))).status,409);
  assert.equal(calls.length,1);assert.equal(calls[0].init.body.has('phone'),false);
});

test('Lever 429, failed provider, uncertain acknowledgment and record failure never unlock a retry or expose upstream details',async()=>{
  for(const reply of [
    ()=>new Response(null,{status:429}),
    ()=>Object.defineProperty(Response.json({ok:true,applicationId:'FAKE'}),'url',{value:'https://wrong.example.test/'}),
    url=>Response.json({ok:true,applicationId:new URL(url).searchParams.get('key').toUpperCase()}),
    ()=>Response.json({ok:false,applicationId:'INVALID'}),
    url=>Response.json({ok:true,applicationId:new URL(url).searchParams.get('key')}),
    ...[postingId,job,grant.approval,'null','unknown','0','0000-0000','Pending','failed','ACCEPTED','queued','rate-limited'].map(applicationId=>()=>Response.json({ok:true,applicationId})),
    ()=>Response.json({ok:true,applicationId:'candidate',extra:'unknown'}),
    ()=>Response.json({ok:true,applicationId:'x'.repeat(5000)}),
    ()=>Response.json({ok:true,applicationId:'X'},{status:201}),
    ()=>new Response('{"ok":false,"ok":true,"applicationId":"X"}',{headers:{'Content-Type':'application/json'}}),
    url=>{throw new Error('sensitive '+url);},
  ]){
    let count=0;
    const {handler,records}=stub({transport:async url=>{count++;return reply(url);}});
    const result=await handler(request(packet()));
    assert.ok([429,502].includes(result.status));
    const outcome=await result.json();
    assert.equal(Object.hasOwn(outcome,'receipt'),false);
    assert.doesNotMatch(JSON.stringify(outcome),/sensitive|key=|example.test/);
    if(result.status===429)assert.equal(outcome.manual,'https://jobs.lever.co/workshop/'+postingId+'/apply');
    assert.equal(records[0].status,result.status===429?'rate-limited':'unverified');
    assert.equal((await handler(request(packet()))).status,409);
    assert.equal(count,1);
  }
  const {handler,calls}=stub({record:async()=>false});
  assert.equal((await handler(request(packet()))).status,503);
  assert.equal((await handler(request(packet()))).status,409);
  assert.equal(calls.length,1);
});

const statusUrl=destination+'/receipt';
const query=()=>({version:2,job,approval:grant.approval,attempt:crypto.randomUUID(),proof:crypto.randomUUID()});
function receiptRequest(info,headers={},url=statusUrl,signal) {
  return new Request(url,{method:'POST',headers:{origin:website,'content-type':'application/json',...headers},
    body:typeof info==='string'?info:JSON.stringify(info),signal});
}
const preflight=(method='POST',headers='content-type')=>new Request(statusUrl,{method:'OPTIONS',
  headers:{origin:website,'access-control-request-method':method,'access-control-request-headers':headers}});

test('Receipt check is optional and requires explicit POST CORS, disjoint authorization and a bounded exact request',async()=>{
  const info=query();
  assert.throws(()=>stub({getReceipt:true}));
  assert.equal((await stub().handler(receiptRequest(info))).status,403);
  const closed=stub({getReceipt:()=>null,lookup:()=>({postingId,title,step:'closed',fields:[]})});
  assert.equal(Object.hasOwn(await (await closed.handler(request())).json(),'receiptCheck'),false);
  let lookups=0;
  const {handler,calls,records}=stub({getReceipt:()=>{lookups++;return null;}});
  const check=await handler(request());
  assert.equal((await check.json()).receiptCheck,true);
  const allowed=await handler(preflight());
  assert.equal(allowed.status,204);
  assert.equal(allowed.headers.get('access-control-allow-origin'),website);
  assert.equal(allowed.headers.get('access-control-allow-methods'),'POST');
  assert.equal(allowed.headers.get('access-control-allow-headers'),'Content-Type');
  assert.equal(allowed.headers.has('access-control-allow-credentials'),false);
  for(const req of [preflight('GET'),preflight('POST','content-type, x-test'),preflight('POST','X-Any'),
    receiptRequest(info,{Origin:'https://other.example.test'}),receiptRequest(info,{Authorization:'blocked'}),
    receiptRequest(info,{Cookie:'blocked'}),receiptRequest(info,{'content-encoding':'gzip'}),
    receiptRequest(info,{},statusUrl+'?foo=1'),receiptRequest(info,{},statusUrl+'/')]){
    assert.equal((await handler(req)).status,403);
  }
  assert.equal((await handler(request(null,{},statusUrl))).status,405);
  const raw=JSON.stringify(info);
  for(const input of [{...info,job:'unknown'},{...info,approval:'other'},{...info,version:1},{...info,proof:undefined},
    {...info,attempt:'bad'},{...info,proof:info.attempt},{...info,proof:['text']},{...info,extra:'anything'},
    raw.replace('{','{"job":"other",'),raw+' '.repeat(1024),'bad json']) {
    const response=await handler(receiptRequest(input));
    assert.equal(response.status,400);
    assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
  }
  assert.equal((await handler(receiptRequest(info,{'content-type':'text/plain'}))).status,400);
  assert.equal((await handler(request(packet()))).status,400);
  for(const proof of [info.attempt,'invalid']){
    const body=packet(info.attempt);
    body.set('proof',proof);
    assert.equal((await handler(request(body))).status,400);
  }
  assert.equal(lookups,0);
  assert.deepEqual(calls,[]);
  assert.deepEqual(records,[]);
});

test('Lever receipt checks read previously committed evidence only, never contact Lever, and hide proofs',async()=>{
  const info=query();
  let authorized=true, eligibility=0, keyRequests=0, reads=0, reserved, committed;
  const {handler,calls}=stub({
    allow:({operation})=>operation!=='receipt'||authorized,
    lookup:()=>{eligibility++;return {postingId,title,step:'ready',fields};},
    getKey:()=>{keyRequests++;return crypto.randomUUID();},
    reserve:data=>{reserved=data;return true;},
    record:data=>{committed=data;return true;},
    getReceipt:({job,postingId,attempt,proof,approval})=>{
      reads++;
      return committed?.status==='submitted' && committed.job===job && committed.postingId===postingId &&
        committed.attempt===attempt && reserved.proof===proof && reserved.approval===approval?committed.receipt:null;
    },
  });
  const denied=await handler(receiptRequest(info));
  assert.equal(denied.status,404);
  assert.equal(eligibility,0);
  assert.equal(keyRequests,0);
  assert.equal(reads,1);
  const body=packet(info.attempt);
  body.set('proof',info.proof);
  const result=await handler(request(body));
  assert.equal(result.status,201);
  assert.equal(calls[0].init.body.has('proof'),false);
  assert.equal(Object.hasOwn(committed,'proof'),false);
  const accepted={version:2,job,attempt:info.attempt,receipt:'LEVER-123'};
  assert.deepEqual(await result.json(),accepted);
  authorized=false;
  assert.equal((await handler(receiptRequest(info))).status,429);
  assert.equal(reads,1);
  authorized=true;
  for(const key of ['proof','attempt']){
    const wrong=await handler(receiptRequest({...info,[key]:crypto.randomUUID()}));
    assert.equal(wrong.status,404);
    assert.deepEqual(await wrong.json(),{error:'Unable to verify this application.'});
  }
  const status=await handler(receiptRequest(info));
  assert.equal(status.status,200);
  assert.equal(status.headers.get('cache-control'),'no-store');
  assert.deepEqual(await status.json(),accepted);
  assert.equal(keyRequests,1);
  assert.equal(eligibility,1);
  assert.equal(calls.length,1);
});

test('Lever receipt checks stop on cancellation, revoked grants, ambiguous receipts and callback failures',async()=>{
  const info=query();
  for (const value of [null,{},info.proof,'PREFIX-'+info.proof,info.attempt,job,postingId,grant.approval,'pending']) {
    const {handler,calls}=stub({getReceipt:()=>value});
    const result=await handler(receiptRequest(info));
    assert.equal(result.status,404);
    assert.deepEqual(await result.json(),{error:'Unable to verify this application.'});
    assert.deepEqual(calls,[]);
  }
  const expired=stub({getReceipt:()=>{throw Error('unexpected');},grant:{...grant,expires:'2000-01-01T00:00:00.000Z'}});
  assert.equal((await expired.handler(receiptRequest(info))).status,403);
  const abort=new AbortController();
  let reads=0;
  const {handler}=stub({getReceipt:()=>{reads++;abort.abort();return 'SAMPLE-123';}});
  assert.equal((await handler(receiptRequest(info,{},statusUrl,abort.signal))).status,404);
  assert.equal((await handler(receiptRequest(info,{},statusUrl,abort.signal))).status,503);
  assert.equal(reads,1);
  const unavailable=stub({getReceipt:()=>{throw new Error('sensitive detail '+info.proof);}});
  const response=await unavailable.handler(receiptRequest(info));
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
  const broken=stub({getReceipt:()=>null,transport:()=>Response.json({ok:true,applicationId:info.proof})});
  const body=packet(info.attempt);
  body.set('proof',info.proof);
  assert.equal((await broken.handler(request(body))).status,502);
  assert.equal(broken.records[0].status,'unverified');
});

test('verify the live Lever ID, site, title and published apply path before sharing any files',async()=>{
  for (const region of ['eu','global']) {
    let checks=0;
    const {handler,calls,attempts}=stub({region},(url,init)=>{
      checks++;
      assert.equal(url,'https://api.'+(region==='eu'?'eu.':'')+'lever.co/v0/postings/workshop/'+postingId+'?mode=json');
      assert.deepEqual(init.headers,{Accept:'application/json'});
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      assert.equal(init.body,undefined);
      return checks===1 ? Response.json(posting(region)) : new Response(null,{status:404});
    });
    assert.equal((await handler(request())).status,200);
    assert.equal((await handler(request(packet()))).status,409);
    assert.equal(checks,2);
    assert.equal(calls.length,0);
    assert.equal(attempts.size,0);
  }
  for (const reply of [
    ()=>new Response(JSON.stringify(posting()).replace('{','{"i\\u0064":"wrong",'),{headers:{'content-type':'application/json'}}),
    ...[{id:crypto.randomUUID()},{text:'Changed title'},{applyUrl:'https://elsewhere.test'},{hostedUrl:'https://elsewhere.test'},
      {description:'x'.repeat(262145)}].map(patch=>()=>Response.json({...posting(),...patch})),
    ()=>new Response('Bad JSON'),()=>new Response(null,{status:429}),()=>Response.redirect('https://other.test'),
    ()=>{throw Error('Simulated outage');},
  ]) {
    const {handler,calls,attempts}=stub({getKey:()=>assert.fail()},reply);
    assert.ok((await handler(request(packet()))).status>=400);
    assert.equal(calls.length,0);
    assert.equal(attempts.size,0);
  }
});

test('Lever requires scans and a final dispatch gate to return true, without opening a retry after reservation',async()=>{
  for (const override of [{scan:true},{beforeDispatch:false},{claimDispatch:true}]) assert.throws(()=>stub(override));
  let scans=0;
  const malformed=stub({scan:()=>{scans++;return true;}});
  const form=packet();
  form.set('resume',resume,'unexpected.docx');
  assert.equal((await malformed.handler(request(form))).status,400);
  assert.equal(scans,0);
  for (const denial of [()=>false,()=>1,()=>{throw Error('sensitive');}]) {
    const rejected=stub({scan:denial});
    assert.equal((await rejected.handler(request(packet()))).status,400);
    assert.equal(rejected.attempts.size,0);
    assert.equal(rejected.calls.length,0);
    const revoked=stub({scan:()=>true,beforeDispatch:denial});
    const response=await revoked.handler(request(packet()));
    assert.equal(response.status,502);
    assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
    assert.equal(revoked.records[0].status,'unverified');
    assert.equal((await revoked.handler(request(packet()))).status,409);
    assert.equal(revoked.calls.length,0);
  }
});

test('The final dispatch claim must be synchronous, exclusive and inside the deadline',async t=>{
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  for (const claimDispatch of [()=>false,()=>1,async()=>true,async()=>{throw Error('fixture failure');},
    ()=>{clock+=10_001;return true;}]) {
    const {handler,calls,records}=stub({beforeDispatch:async()=>true,claimDispatch});
    const application=packet();
    assert.ok([502,503].includes((await handler(request(application))).status));
    assert.equal(records[0].status,'unverified');
    assert.equal((await handler(request(application))).status,409);
    assert.equal(calls.length,0);
  }
});

test('A cancelled request before Lever dispatch never forwards the application',async()=>{
  const interruption=new AbortController();
  const {handler,calls,records}=stub({
    scan:async()=>true,
    beforeDispatch:()=>{interruption.abort();return true;},
  });
  const result=await handler(new Request(request(packet()),{signal:interruption.signal}));
  assert.equal(result.status,503);
  assert.equal(calls.length,0);
  assert.equal(records[0].status,'unverified');
});

test('Client disconnect during the authorized Lever POST preserves only a committed receipt after restart',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'synthetic-intake-'));
  const ledger={path:join(dir,'attempts.sqlite'),identityKey:crypto.getRandomValues(new Uint8Array(32))};
  let store=openLeverStore({...ledger,create:true});
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const interruption=new AbortController(),events=[];
  const info=query(),body=packet(info.attempt);
  body.set('proof',info.proof);
  let seen;
  const {handler}=stub({
    allow:({operation})=>operation==='receipt'||!store.paused(),
    scan:async data=>{
      assert.deepEqual(Object.keys(data).sort(),['letter','resume','signal']);
      assert.deepEqual(await data.resume.arrayBuffer(),await resume.arrayBuffer());
      assert.deepEqual(await data.letter.arrayBuffer(),await letter.arrayBuffer());
      events.push('scan');
      return true;
    },
    reserve:data=>{events.push('reserve');return store.reserve(data);},
    beforeDispatch:()=>true,
    claimDispatch:data=>{
      assert.deepEqual(data.fields,fields);
      assert.equal(data.approval,grant.approval);
      assert.equal(data.attempt,info.attempt);
      events.push('gate');
      return store.claimDispatch(data);
    },
    record:data=>{events.push(data.status);return store.record(data);},
    getReceipt:data=>store.getReceipt(data),
    transport:async(url,init)=>{
      events.push('forward');
      interruption.abort();
      seen=init.signal.aborted;
      return Object.defineProperty(Response.json({ok:true,applicationId:'APP-123'}),'url',{value:url});
    },
  });
  assert.equal((await handler(request())).status,429);
  assert.equal(store.setPaused(false),true);
  const response=await handler(new Request(request(body),{signal:interruption.signal}));
  assert.equal(response.status,503);
  assert.equal(seen,false);
  assert.deepEqual(events,['scan','reserve','gate','forward','submitted']);
  store.close();
  store=openLeverStore(ledger);
  assert.equal((await handler(request(body))).status,409);
  store.setPaused(true);
  assert.equal((await handler(receiptRequest({...info,proof:crypto.randomUUID()}))).status,404);
  assert.deepEqual(await (await handler(receiptRequest(info))).json(),{version:2,job,attempt:info.attempt,receipt:'APP-123'});
  assert.equal(events.filter(item=>item==='forward').length,1);
});

function pilotSandbox(t) {
  const dir=mkdtempSync(join(tmpdir(),'synthetic-pilot-'));
  const options={path:join(dir,'applications.sqlite'),identityKey:crypto.getRandomValues(new Uint8Array(32))};
  const store=openLeverStore({...options,create:true}),operator=openLeverStore(options);
  t.after(()=>{store.close();operator.close();rmSync(dir,{recursive:true,force:true});});
  return {store,operator};
}

test('A host callback overrunning the intake deadline cannot dispatch before Node runs the abort timer',async t=>{
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const {handler,calls,records}=stub({beforeDispatch:()=>{clock+=10_001;return true;}});
  const attempt=crypto.randomUUID();
  assert.equal((await handler(request(packet(attempt)))).status,503);
  assert.equal(calls.length,0);
  assert.deepEqual(records,[{job,postingId,attempt,status:'unverified'}]);
  assert.equal((await handler(request(packet(attempt)))).status,409);
});

test('Pilot cancels work interrupted by a brief pause before scan, reservation or dispatch',async t=>{
  const {store,operator}=pilotSandbox(t);
  const toggle=()=>operator.setPaused(true) && operator.setPaused(false);
  let stage='metadata',sends=0,scans=0;
  const handler=createLeverPilot({
    store,grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
    lookup:()=>({postingId,title,step:'ready',fields}),allow:()=>true,scan:()=>{scans++;return true;},
    getKey:()=>crypto.randomUUID(),
    checkCandidate:()=>stage!=='eligibility' || toggle(),
    authorizeDispatch:()=>stage!=='authorization' || toggle(),
    transport:async(url,init)=>{
      if(init.method==='GET') {
        if(stage==='metadata') toggle();
        return Response.json(posting());
      }
      sends++;
      return Response.json({ok:true,applicationId:'TEST-PAUSE'});
    },
  });
  assert.equal(operator.setPaused(false),true);
  assert.equal((await handler(request(packet()))).status,403);
  assert.equal(scans,0);
  stage='eligibility';
  assert.equal((await handler(request(packet()))).status,409);
  assert.equal(store.health().pending,0);
  stage='authorization';
  assert.equal((await handler(request(packet()))).status,502);
  assert.equal(store.health().unverified,1);
  stage='new';
  assert.equal((await handler(request(packet()))).status,409);
  assert.equal(sends,0);
  const fresh=packet();
  fresh.set('email','fresh@example.test');
  assert.equal((await handler(request(fresh))).status,201);
  assert.equal(sends,1);
});

test('Pinned metadata throttling pauses the entire pilot before documents or claims',async t=>{
  const {store,operator}=pilotSandbox(t);
  let reads=0,scanned=0;
  const handler=createLeverPilot({
    store,grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
    lookup:()=>({postingId,title,step:'ready',fields}),allow:()=>true,
    scan:()=>{scanned++;return true;}, getKey:()=>crypto.randomUUID(),
    checkCandidate:()=>true,authorizeDispatch:()=>true,
    transport:async(url,init)=>{
      reads++;
      assert.equal(init.method,'GET');
      return Object.defineProperty(new Response(null,{status:429}),'url',{value:reads===1?url+'/unexpected':url});
    },
  });
  assert.equal(operator.setPaused(false),true);
  assert.equal((await handler(request())).status,409);
  assert.equal(operator.paused(),false);
  assert.equal((await handler(request(packet()))).status,409);
  assert.equal(operator.paused(),true);
  assert.equal((await handler(request())).status,429);
  assert.equal((await handler(request(packet()))).status,429);
  assert.equal(reads,2);
  assert.equal(scanned,0);
  assert.equal(operator.health().pending,0);
});

test('Withhold requirements when general access is revoked during the metadata check',async()=>{
  let allowed=true;
  const phases=[];
  const {handler,calls}=stub({
    allow:({operation,phase})=>{phases.push([operation,phase]);return allowed;},
  },async()=>{allowed=false;return Response.json(posting());});
  const response=await handler(request());
  assert.equal(response.status,403);
  assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
  assert.deepEqual(phases,[['requirements','admission'],['requirements','release']]);
  assert.equal(calls.length,0);
});

test('Pilot rechecks general submit permission at upload, reservation, dispatch and receipt release',async t=>{
  const order=['admission','read','reserve','dispatch','release'];
  for (const [revokeAt,expectedStatus,lastPhase] of [
    ['body',403,'read'],['scanner',403,'reserve'],['key',403,'reserve'],
    ['dispatch',502,'dispatch'],['provider',403,'release'],['none',201,'release'],
  ]) {
    const {store,operator}=pilotSandbox(t);
    assert.equal(operator.setPaused(false),true);
    let allowed=true,scans=0,candidates=0,claims=0,sends=0;
    const phases=[],keys=[],info=query(),form=packet(info.attempt);
    form.set('proof',info.proof);
    const handler=createLeverPilot({
      store:{...store,claimDispatch:attempt=>{claims++;return store.claimDispatch(attempt);}},
      grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
      lookup:()=>({postingId,title,step:'ready',fields}),
      allow:async request=>{
        if(request.operation==='submit'){
          phases.push(request.phase);
          keys.push(Object.keys(request).sort());
        }
        return allowed;
      },
      scan:async()=>{scans++;if(revokeAt==='scanner') allowed=false;return true;},
      checkCandidate:()=>{candidates++;return true;},
      authorizeDispatch:async()=>{if(revokeAt==='dispatch') allowed=false;return true;},
      authorizeReceipt:()=>true,
      getKey:async()=>{if(revokeAt==='key') allowed=false;return crypto.randomUUID();},
      transport:async(url,init)=>{
        if(init.method==='GET') return Response.json(posting());
        sends++;
        if(revokeAt==='provider') allowed=false;
        return Response.json({ok:true,applicationId:'TEST-ACCEPT-01'});
      },
    });
    // Simulate a slow upload completing after host permission changes.
    const source=request(form), bytes=new Uint8Array(await source.arrayBuffer());
    const body=new ReadableStream({pull(controller){
      if(revokeAt==='body') allowed=false;
      controller.enqueue(bytes);
      controller.close();
    }},{highWaterMark:0});
    const response=await handler(new Request(destination,{method:'POST',headers:source.headers,duplex:'half',body}));
    const committed=revokeAt==='provider' || revokeAt==='none';
    assert.equal(response.status,expectedStatus,revokeAt);
    if(revokeAt==='none') assert.equal((await response.json()).receipt,'TEST-ACCEPT-01');
    else assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
    assert.deepEqual(phases,order.slice(0,order.indexOf(lastPhase)+1));
    for(const names of keys) assert.deepEqual(names,['headers','job','method','operation','phase','postingId','signal']);
    assert.equal(scans,Number(revokeAt!=='body'));
    assert.equal(candidates,Number(!['body','scanner','key'].includes(revokeAt)));
    assert.equal(claims,Number(committed));
    assert.equal(sends,Number(committed));
    assert.equal(store.health().submitted,Number(committed));
    assert.equal(store.health().unverified,Number(revokeAt==='dispatch'));
    if(revokeAt==='provider'){
      assert.equal((await handler(receiptRequest(info))).status,429);
      allowed=true;
      assert.equal((await (await handler(receiptRequest(info))).json()).receipt,'TEST-ACCEPT-01');
      assert.equal((await handler(request(form))).status,409);
      assert.equal(sends,1);
    }
  }
});

test('A receipt needs current host and read consent before lookup and before release, even while dispatch is paused',async t=>{
  const {store}=pilotSandbox(t);
  for(const revoked of ['general','read','none']) for(const during of ['body','lookup']) {
    const info=query(),checks=[];
    let reads=0,changed=false,unexpected=0;
    function consent(kind,request) {
      checks.push([kind,request.phase]);
      assert.equal(request.operation,'receipt');
      assert.equal(Object.hasOwn(request,'proof'),false);
      assert.equal(Object.hasOwn(request,'attempt'),false);
      return !changed || revoked!==kind;
    }
    const forbidden=()=>{unexpected++;throw new Error('Read only');};
    const handler=createLeverPilot({
      store:{...store,getReceipt:async()=>{
        reads++;changed=true;
        const start=Date.now();
        return {receipt:'TEST-RECEIPT-01',start,end:start+86_400_000};
      }},
      grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
      allow:r=>consent('general',r),authorizeReceipt:r=>consent('read',r),
      lookup:forbidden,scan:forbidden,checkCandidate:forbidden,authorizeDispatch:forbidden,
      getKey:forbidden,transport:forbidden,
    });
    const body=new ReadableStream({pull(controller) {
      if(during==='body') changed=true;
      controller.enqueue(new TextEncoder().encode(JSON.stringify(info)));
      controller.close();
    }},{highWaterMark:0});
    const response=await handler(new Request(statusUrl,{method:'POST',duplex:'half',
      headers:{origin:website,'content-type':'application/json'},body}));
    assert.equal(unexpected,0);
    if(revoked==='none') {
      assert.equal(response.status,200);
      assert.equal((await response.json()).receipt,'TEST-RECEIPT-01');
      assert.deepEqual(checks,['admission','read','release'].flatMap(phase=>[['general',phase],['read',phase]]));
    } else {
      assert.equal(response.status,403,revoked+' revoked during '+during);
      assert.deepEqual(await response.json(),{error:'Unable to verify this application.'});
    }
    assert.equal(reads,revoked!=='none' && during==='body'?0:1);
  }
});

test('employer pilot binds independent candidate, dispatch and read permissions with a paused SQLite ledger',async t=>{
  const {store}=pilotSandbox(t);
  let allowed=true,eligible=false,readable=false,dispatch=true,providerCalls=0,sends=0,inspected=0;
  let form=true;
  const route={
    store,grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
    lookup:async()=>({postingId,title,step:form?'ready':'declaration',fields}),
    allow:()=>allowed,
    checkCandidate:data=>{
      assert.deepEqual(Object.keys(data).sort(),['email','job','postingId','signal']);
      return eligible;
    },
    authorizeDispatch:()=>dispatch,
    authorizeReceipt:()=>readable,
    scan:()=>{inspected++;return true;},
    getKey:async()=>crypto.randomUUID(),
    transport:async(url,init)=>{
      providerCalls++;
      if(init.method==='GET')return Response.json(posting());
      sends++;
      return Response.json({ok:true,applicationId:'TEST-PILOT-001'});
    },
  };
  for(const field of ['allow','checkCandidate','authorizeDispatch','scan','lookup','store'])
    assert.throws(()=>createLeverPilot({...route,[field]:undefined}));
  for(const field of ['beforeDispatch','claimDispatch','record','reserve','getReceipt'])
    assert.throws(()=>createLeverPilot({...route,[field]:()=>true}));
  const handler=createLeverPilot(route);
  const info=query();
  const body=()=>{
    const application=packet(info.attempt);
    application.set('proof',info.proof);
    return application;
  };
  assert.equal((await handler(request())).status,429);
  assert.equal(providerCalls,0);
  assert.equal(store.setPaused(false),true);
  assert.equal((await handler(request(body()))).status,409);
  assert.equal(store.health().pending,0);
  eligible=true;
  assert.equal((await handler(request(body()))).status,201);
  assert.equal(inspected,2);
  assert.equal((await handler(request(body()))).status,409);
  assert.equal(sends,1);
  assert.equal(store.health().submitted,1);
  assert.equal(store.setPaused(true),true);
  const calls=providerCalls;
  assert.equal((await handler(receiptRequest(info))).status,429);
  readable=true;
  const result=await handler(receiptRequest(info));
  assert.equal(result.status,200);
  assert.equal((await result.json()).receipt,'TEST-PILOT-001');
  allowed=false;
  assert.equal((await handler(receiptRequest(info))).status,429);
  assert.equal(providerCalls,calls);
  // Even after reservation, changes to human checks, host capacity and
  // the operator stop switch cannot result in a provider POST.
  allowed=true;
  for(const stop of ['changed','revoked','paused']) {
    store.setPaused(false);
    form=true;
    dispatch=true;
    const pilot=createLeverPilot({...route,authorizeReceipt:undefined,checkCandidate:()=>{
      if(stop==='changed') form=false;
      if(stop==='revoked') dispatch=false;
      return true;
    },authorizeDispatch:()=>{
      if(stop==='paused') store.setPaused(true);
      return dispatch;
    }});
    const next=packet();next.set('email',stop+'@example.test');
    assert.equal((await pilot(request(next))).status,502);
    assert.equal((await pilot(receiptRequest(info))).status,403);
    assert.equal(sends,1);
  }
  assert.equal(store.health().unverified,3);
});

test('Lever discloses letter conversion and refuses missing, different or repeated processing before scanning',async()=>{
  let scans=0;
  const {handler,calls,attempts}=stub({scan:async()=>{scans++;return true;}});
  const fields=await (await handler(request())).json();
  assert.equal(fields.processing,'lever-comments-v1');
  for (const variant of ['absent','different','duplicate']) {
    const body=packet();
    if(variant==='absent')body.delete('processing');
    if(variant==='different')body.set('processing','employer-docx-v1');
    if(variant==='duplicate')body.append('processing',fields.processing);
    assert.equal((await handler(request(body))).status,400);
  }
  assert.equal(scans,0);
  assert.equal(attempts.size,0);
  assert.equal(calls.length,0);
  assert.equal((await handler(request(packet()))).status,201);
  assert.equal(calls.length,1);
  assert.equal(calls[0].init.body.has('processing'),false);
});

test('a pilot refuses unbounded, malformed and overlong custom receipt windows and respects shorter retention',async t=>{
  const {store}=pilotSandbox(t);
  const now=Date.now(), receipt='SAMPLE-BOUNDED-43';
  const unexpected=()=>assert.fail('Receipt checks cannot call an employer or provider');
  for (const [result,expected] of [
    [receipt,404],
    [{receipt,start:now-1000,end:now+86_400_000},404],
    [{receipt,start:now,end:now},404],
    [{receipt,start:now-2000,end:now-1000},403],
    [{receipt,start:now-1000,end:now+60_000},200],
  ]) {
    let bounded=false;
    const handler=createLeverPilot({
      store:{...store,getReceipt:q=>{bounded=q.withWindow;return result;}},
      grant,website,job,title,site:'workshop',postingId,region:'global',fixture:true,
      allow:()=>true,authorizeReceipt:()=>true,lookup:unexpected,scan:unexpected,checkCandidate:unexpected,
      authorizeDispatch:unexpected,getKey:unexpected,transport:unexpected,
    });
    const response=await handler(receiptRequest(query()));
    assert.equal(bounded,true);
    assert.equal(response.status,expected);
    assert.equal((await response.json()).receipt,expected===200?receipt:undefined);
  }
});

test('Bound Lever intake checks the same canonical employer vacancy during review and submission',async()=>{
  const {handler,calls}=stub({bindPosting:true});
  assert.equal((await (await handler(request())).json()).posting,posting().hostedUrl);
  for(const url of ['',posting('eu').hostedUrl,posting().applyUrl]) {
    const body=packet();
    if(url) body.set('posting',url);
    assert.equal((await handler(request(body))).status,400);
    assert.equal(calls.length,0);
  }
  const body=packet();
  body.set('posting',posting().hostedUrl);
  assert.equal((await handler(request(body))).status,201);
  assert.equal(calls.length,1);
  assert.equal(calls[0].init.body.has('posting'),false);
});
