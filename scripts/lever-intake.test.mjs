import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,zipSync} from 'fflate';
import {createLeverIntake} from '../integrations/lever-intake.mjs';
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
  body.set('resume',resume,'Resume.docx');
  body.set('letter',letter,'Cover-Letter.docx');
  return body;
}
function request(body,headers={},url=destination) {
  return new Request(url,{method:body?'POST':'GET',headers:{Origin:website,...headers},body});
}
function stub(overrides={}) {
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
  assert.deepEqual(await check.json(),{version:2,job,title,company:grant.company,approval:grant.approval,fields,step:'ready'});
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
    ()=>Response.json({ok:false,applicationId:'INVALID'}),
    url=>Response.json({ok:true,applicationId:new URL(url).searchParams.get('key')}),
    ...[postingId,job,grant.approval,'null','unknown','0','0000-0000','Pending'].map(applicationId=>()=>Response.json({ok:true,applicationId})),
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
