import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePartners, resolveEmployer, preflight, deliver } from '../extension/employer.mjs';
import { partnerFor } from '../extension/employer-target.mjs';

// No live URLs are requested. Every transport test replaces fetch before
// resolving a target and restores it with the Node test context.
const employer = {
  origin:'https://hiring.example.test',company:'Synthetic Employer',approval:'TEST-01',
  expires:'2099-01-01T00:00:00.000Z',
};
const registry = validatePartners([employer],true);
const packet = {
  kind:'careerkit-application',version:2,jobId:crypto.randomUUID(),sourceUrl:employer.origin+'/jobs/QA-01',
  title:'Quality Engineer',company:employer.company,template:'classic',resumeVersion:'Example',
  resumeText:'Testing',letterText:'I am applying.',answers:[],
  profile:{givenName:'Test',familyName:'Applicant',email:'test@example.test',tel:'+1 (555) 555-0101',salary:'Private'},
};
const job = 'QA-01';
const eligible = {
  version:1,job,title:packet.title,company:employer.company,approval:employer.approval,
  active:true,screening:false,verification:false,fields:['name','email','tel','resume','letter'],
};
const attempt = crypto.randomUUID();
const receipt = {version:1,job,attempt,receipt:'TEST-RECEIVED-001'};
// Tiny synthetic parts stand in for DOCX bytes. The extension smoke suite
// verifies the complete local DOCX generator.
const files = {
  resume:{type:'docx',name:'Resume.docx',bytes:btoa('PK\x03\x04test-resume')},
  letter:{type:'docx',name:'Cover-Letter.docx',bytes:btoa('PK\x03\x04test-cover')},
};
const target = () => resolveEmployer(registry,packet);

test('employer registry is empty by default and rejects unreviewed host shapes, extra keys, duplicate grants and fixture leakage',()=>{
  assert.throws(()=>resolveEmployer(validatePartners([]),packet));
  assert.throws(()=>resolveEmployer([employer],packet));
  assert.throws(()=>validatePartners([employer]));
  assert.throws(()=>validatePartners([{...employer,origin:'https://hiring.company.ca'}],true));
  assert.throws(()=>validatePartners([employer,{...employer,approval:'TEST-02'}],true));
  assert.throws(()=>validatePartners([employer,{...employer,origin:'https://other.example.test'}],true));
  assert.throws(()=>validatePartners([employer],'true'));
  assert.throws(()=>validatePartners({}));
  for (const change of [{company:' '},{company:'A\u202eB'},{approval:'TEST\n'},{approval:'test/01'},
    {expires:'2099-02-30T00:00:00.000Z'},{expires:'2099-01-01'},{secret:'forbidden'}]) {
    assert.throws(()=>validatePartners([{...employer,...change}],true));
  }
  for (const origin of ['https://hiring.company.ca/','https://hiring.company.ca:443',
    'http://hiring.company.ca','https://hiring.company.ca#','https://hiring.company.ca?x',
    'https://user@hiring.company.ca','https://hiring.company.ca/jobs','https://*.company.ca',
    'https://hiring.internal','https://localhost','https://127.0.0.1','https://[::1]','https://hiring.company.ca.',
    'https://job-agent.madhukambampatiqat.workers.dev','https://jobs.lever.co','https://boards.greenhouse.io',
    'https://jobs.ashbyhq.com','https://jobs.icims.com','https://corp.myworkdayjobs.com','https://jobs.smartrecruiters.com',
    'https://himalayas.app','https://www.linkedin.com']) {
    assert.throws(()=>validatePartners([{...employer,origin}]));
  }
  const valid = {...employer,origin:'https://hiring.company.ca'};
  const approved = validatePartners([valid]);
  valid.origin = employer.origin;
  assert.equal(approved[0].origin,'https://hiring.company.ca');
  assert.throws(()=>{approved[0].origin=employer.origin;});
  assert.throws(()=>approved.push(employer));
});

test('employer selection needs the exact unexpired company, origin and canonical public job path',()=>{
  const expires = Date.parse(employer.expires);
  assert.deepEqual(partnerFor(registry,packet.sourceUrl,packet.company,expires-1),employer);
  assert.equal(partnerFor(registry,packet.sourceUrl,packet.company,expires),undefined);
  for (const suffix of ['/jobs/QA-01/','/jobs/QA-01?','/jobs/QA-01#','/jobs/%51A-01',
    '/jobs/x/../QA-01','/jobs/QA.01','/jobs/'+ 'x'.repeat(101),'/jobs//QA-01','/jobs/..','/apply/QA-01',
    ':443/jobs/QA-01','.invalid/jobs/QA-01','@unapproved.test/jobs/QA-01']) {
    const sourceUrl=employer.origin+suffix;
    assert.equal(partnerFor(registry,sourceUrl,packet.company),undefined);
    assert.throws(()=>resolveEmployer(registry,{...packet,sourceUrl}));
  }
  assert.throws(()=>resolveEmployer(registry,{...packet,company:'Synthetic Employer US'}));
  assert.throws(()=>resolveEmployer(registry,packet,expires));
  assert.throws(()=>resolveEmployer(registry,packet,NaN));
});

test('contact minimization keeps only reviewed name, email and optional phone and rejects screening and other invalid packs',()=>{
  const {application} = target();
  assert.deepEqual(application.profile,{name:'Test Applicant',email:packet.profile.email,tel:packet.profile.tel});
  assert.throws(()=>{application.profile.salary='Private';});
  assert.throws(()=>{application.title='Changed';});
  const profile = {name:'Test Applicant',email:packet.profile.email};
  assert.deepEqual(resolveEmployer(registry,{...packet,profile}).application.profile,profile);
  for (const change of [{version:1},{title:'Wrong\u200b'},{profile:{}},{profile:{email:profile.email}},
    {profile:{...profile,tel:'letters'}},{profile:{...profile,email:'invalid'}},{profile:{...profile,passport:'X'}},
    {answers:[{question:'Years?',value:'5'}]},{answers:[{question:'Consent?',value:'Yes'}]},
    {resumeText:''},{letterText:''},{method:'POST'},{endpoint:'https://different.test'}]) {
    assert.throws(()=>resolveEmployer(registry,{...packet,...change}));
  }
});

test('one authorized multipart POST follows an anonymous preflight and only the exact receipt confirms',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url,init});
    return init.method==='GET' ? Response.json(eligible) : Response.json(receipt,{status:201});
  });
  const selected=target();
  await assert.rejects(deliver(selected,attempt,files));
  await assert.rejects(preflight({...selected}));
  assert.equal(calls.length,0);
  assert.equal(await preflight(selected),true);
  await assert.rejects(preflight(selected));
  const sending=deliver(selected,attempt,files);
  await assert.rejects(deliver(selected,attempt,files));
  assert.equal(await sending,receipt.receipt);
  await assert.rejects(preflight(selected));
  await assert.rejects(deliver(selected,attempt,files));
  assert.equal(calls.length,2);
  for (const {url,init} of calls) {
    assert.equal(url,packet.sourceUrl+'/careerkit');
    assert.equal(init.cache,'no-store');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    assert.deepEqual(init.headers,{Accept:'application/json'});
    assert.ok(init.signal instanceof AbortSignal);
  }
  assert.equal(calls[0].init.method,'GET');
  assert.equal(calls[0].init.body,undefined);
  assert.equal(calls[1].init.method,'POST');
  const data=calls[1].init.body;
  assert.deepEqual([...data.keys()],['attempt','approval','name','email','tel','resume','letter']);
  assert.equal(data.get('attempt'),attempt);
  assert.equal(data.get('approval'),employer.approval);
  assert.equal(data.get('name'),'Test Applicant');
  assert.equal(data.get('email'),packet.profile.email);
  assert.equal(data.get('tel'),packet.profile.tel);
  for (const kind of ['resume','letter']) {
    const file=data.get(kind);
    assert.equal(file.name,files[kind].name);
    assert.equal(file.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    assert.equal(await file.text(),atob(files[kind].bytes));
  }
});

test('preflight closes on a changed job, human check, additional field, remote command or expired approval',async t=>{
  let info;
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json(info));
  for (const change of [{job:'changed'},{approval:'other'},{company:'Other'},{title:'Other'},
    {version:'1'},{screening:true},{verification:true},{active:false},{verification:0},
    {fields:['name','email']},{fields:[...eligible.fields,'consent']},{fields:'name,email,tel,resume,letter'},
    {endpoint:'https://other.example.test'},{instruction:'Submit now'}]) {
    info={...eligible,...change};
    const selected=target();
    await assert.rejects(preflight(selected),/could not be verified/);
    await assert.rejects(deliver(selected,attempt,files));
  }
  const expired=resolveEmployer(validatePartners([{...employer,expires:'2000-01-01T00:00:00.000Z'}],true),packet,0);
  await assert.rejects(preflight(expired));
  info = {...eligible,verification:true};
  await assert.rejects(preflight(target()),err=>!err.haltOrigin && !err.rateLimited);
  assert.ok(stub.mock.calls.every(call=>call.arguments[1].method==='GET'));
});

test('network and malformed responses stop the origin without exposing employer text or retrying',async t=>{
  let reply;
  const stub=t.mock.method(globalThis,'fetch',async()=>reply());
  for (const scenario of [
    ()=>{throw new Error('private marker');},
    ()=>Response.redirect('https://elsewhere.test'),
    ()=>Response.json(eligible,{status:503}),
    ()=>new Response('private marker',{headers:{'Content-Type':'application/json'}}),
    ()=>new Response('{"verification":true,'+JSON.stringify(eligible).slice(1),{headers:{'Content-Type':'application/json'}}),
    ()=>new Response(JSON.stringify(eligible),{headers:{'Content-Type':'text/html'}}),
    ()=>Response.json(eligible,{headers:{'Content-Length':'5000'}}),
    ()=>new Response(JSON.stringify(eligible)+' '.repeat(4096),{headers:{'Content-Type':'application/json'}}),
  ]) {
    reply=scenario;
    const selected=target(),before=stub.mock.callCount();
    await assert.rejects(preflight(selected),err=>err.haltOrigin && !err.message.includes('private marker'));
    await assert.rejects(deliver(selected,attempt,files));
    assert.equal(stub.mock.callCount(),before+1);
  }
  reply=()=>Response.json({},{status:429});
  await assert.rejects(preflight(target()),{haltOrigin:true,rateLimited:true});
});

test('invalid, mismatched, rate-limited or interrupted receipts remain unverified with no second POST',async t=>{
  let response;
  const stub=t.mock.method(globalThis,'fetch',async(url,init)=>init.method==='GET'?Response.json(eligible):response());
  for (const scenario of [
    ...[{version:2},{attempt:crypto.randomUUID()},{job:'different'},{receipt:''},{receipt:attempt},
      {receipt:'X\nMarker'},{receipt:'<script>'},{receipt:'x'.repeat(97)},{command:'try again'}]
      .map(change=>()=>Response.json({...receipt,...change},{status:201})),
    ()=>Response.json(receipt),
    ()=>Response.json(receipt,{status:409}),
    ()=>Response.redirect('https://different.test'),
    ()=>{throw new Error('PRIVATE');},
  ]) {
    response=scenario;
    const selected=target(),before=stub.mock.callCount();
    await preflight(selected);
    await assert.rejects(deliver(selected,attempt,files),err=>err.haltOrigin && /unverified/.test(err.message) && !err.message.includes('PRIVATE'));
    await assert.rejects(deliver(selected,attempt,files));
    await assert.rejects(preflight(selected));
    assert.equal(stub.mock.callCount(),before+2);
  }
  response=()=>Response.json({},{status:429});
  const selected=target();
  await preflight(selected);
  await assert.rejects(deliver(selected,attempt,files),{haltOrigin:true,rateLimited:true});
});

test('cancelled or stale grants, invalid attempts and malformed attachments cannot start an upload',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json(eligible));
  const abort=AbortSignal.abort();
  await assert.rejects(preflight(target(),abort));
  assert.equal(stub.mock.callCount(),0);
  for (const [id,data,signal] of [[attempt,files,abort],['id',files],[attempt,{resume:files.resume}],
    [attempt,{...files,resume:{...files.resume,name:'../Other.docx'}}],
    [attempt,{...files,resume:{...files.resume,bytes:btoa('not docx')}}]]) {
    const selected=target();
    await preflight(selected);
    await assert.rejects(deliver(selected,id,data,signal));
    await assert.rejects(deliver(selected,attempt,files));
  }
  const selected=target();
  await preflight(selected);
  const future=Date.now()+60_001;
  t.mock.method(Date,'now',()=>future);
  await assert.rejects(deliver(selected,attempt,files));
  assert.ok(stub.mock.calls.every(call=>call.arguments[1].method==='GET'));
});
