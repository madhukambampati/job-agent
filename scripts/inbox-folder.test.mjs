import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEmail, MAX_MESSAGE_BYTES } from '../web/lib/inbox.mjs';
import { reviewedImport, reviewProviderMessages, scanMessages, suggestLink } from '../web/lib/inbox-folder.mjs';

const raw='From: team@example.test\nSubject: Interview invitation\n\nJoin us to discuss the Testing Intern role at Test Workshop.';
const role=Object.freeze({id:'local-1',company:'Test Workshop',title:'Testing Intern',country:'Canada',receipt:'TEST-123',status:'Interested'});
const file=(name,text,modified=1,read=()=>{})=>({
  name,kind:'file',async getFile(){
    const bytes=new TextEncoder().encode(text);
    return {name,size:bytes.length,lastModified:modified,arrayBuffer(){read();return bytes.buffer;}};
  },
});

test('folder scans are read-only, bounded and top-level only',async()=>{
  const ignored={kind:'directory',name:'subdir.eml',getFile(){assert.fail();}};
  const tooLarge={kind:'file',name:'large.eml',async getFile(){return {size:MAX_MESSAGE_BYTES+1,arrayBuffer(){assert.fail();}};}};
  const directory=async function*(){
    yield ignored; yield {...ignored,kind:'file',name:'mail.eml.bak'};
    yield file('example.EML',raw);yield file('example2.eml',raw.replaceAll('\n','\r\n'));
    yield tooLarge; yield file('malformed.eml','not an email');
  };
  const result=await scanMessages(directory(),[]);
  assert.equal(result.messages.length,1);
  assert.equal(result.messages[0].category,'Interview');
  assert.equal(result.duplicates,1);
  assert.equal(result.skipped,2);
  assert.equal(result.limited,false);
  assert.equal((await scanMessages(Array(501).fill(ignored),[])).limited,true);
  assert.equal((await scanMessages(Array(101).fill(tooLarge),[])).limited,true);
  const abort=new AbortController();
  abort.abort();
  await assert.rejects(scanMessages([file('mail.eml',raw)],[],{signal:abort.signal}),{name:'AbortError'});
});

test('re-scan compares content even when modified time, name and file size are unchanged',async()=>{
  let reads=0;
  const entry=(id,text=raw,modified=1)=>file(id+'.eml',text,modified,()=>reads++);
  const first=await scanMessages([entry('a'),entry('b',raw+' Invite')],[]);
  const reviewed=[first.messages[0]];
  const second=await scanMessages([entry('a'),entry('b',raw+' Invite'),entry('c')],reviewed);
  assert.equal(reads,5);
  assert.deepEqual(second.messages,[first.messages[1]]);
  assert.equal(second.duplicates,2);
  const third=await scanMessages([entry('a',raw.replace('role','post'),1)],reviewed);
  assert.equal(reads,6);
  assert.equal(third.messages.length,1);
  assert.equal((await scanMessages([entry('a')],[])).messages.length,1);
});

test('provider bytes and single mail use one identity without trusting supplied source labels',async()=>{
  const parsed=await parseEmail(raw);
  const result=await scanMessages([{source:'external',raw},{source:'other',raw:new TextEncoder().encode(raw)}],[parsed]);
  assert.equal(result.duplicates,2);
  assert.equal(result.messages.length,0);
  const {messages}=await scanMessages([{source:'untrusted',raw}],[]);
  assert.deepEqual(messages,[parsed]);
});

test('worker previews deduplicate against local mail and cannot preselect a job, bypass review or include raw bytes',async()=>{
  const first=await parseEmail(raw), second=await parseEmail(raw+' Update');
  const result=reviewProviderMessages([first,second,second],[first]);
  assert.deepEqual(result.messages,[second]);
  assert.equal(result.duplicates,2);
  for(const patch of [{applicationId:role.id},{read:true},{raw},{category:'Drafts'},{selected:true}])
    assert.throws(()=>reviewProviderMessages([{...first,...patch}],[]));
  assert.throws(()=>reviewProviderMessages(Array(11).fill(first),[]));
});

test('link suggestions require unique role and company text or a unique reference, never an ambiguous match',async()=>{
  const parsed=await parseEmail(raw);
  const check=(body,roles=[role])=>suggestLink({...parsed,body},roles);
  assert.equal(check(parsed.body)?.id,role.id);
  assert.equal(check('Your receipt was TEST-123.')?.id,role.id);
  assert.equal(check('Recruiting at Test Workshop.'),null);
  assert.equal(check('Testing Intern.'),null);
  assert.equal(check('Testing Internship at Test Workshop.'),null);
  assert.equal(check('Receipt TEST-12345'),null);
  assert.equal(check('See above.\n> '+parsed.body),null);
  assert.equal(check(parsed.body,[role,{...role,id:'local-2'}]),null);
  assert.equal(check(parsed.body+' ABC-001',[role,{...role,title:'Analyst',id:'local-2',receipt:'ABC-001'}]),null);
});

test('review commits only selected mail, preserves roles, rejects stale associations or repeat imports atomically',async()=>{
  const parsed=await parseEmail(raw);
  const selected={...parsed,applicationId:role.id,category:'Other'};
  const saved=Object.freeze([]);
  const roles=Object.freeze([role]);
  const rows=reviewedImport([selected],saved,roles,roles);
  assert.deepEqual(rows,[selected]);
  assert.equal(role.status,'Interested');
  assert.equal(saved.length,0);
  for(const changed of [[],[{...role,title:'Analyst'}],[role,role]])
    assert.throws(()=>reviewedImport([selected],saved,roles,changed),/linked application changed/);
  assert.throws(()=>reviewedImport([],saved,roles,roles),/Select a message/);
  assert.throws(()=>reviewedImport([selected],rows,roles,roles),/already/);
  assert.deepEqual(reviewedImport([parsed],saved,roles,[]),[parsed]);
});

test('a literal receipt can disambiguate repeat postings without equating punctuation or partial IDs',()=>{
  const first={...role,receipt:'REF:ENG.501'},second={...role,id:'local-2',receipt:'REF-ENG-501'};
  const check=body=>suggestLink({body,subject:'',sender:''},[first,second]);
  assert.equal(check('Testing Intern at Test Workshop.'),null);
  assert.equal(check('Testing Intern at Test Workshop. REF:ENG.501.')?.id,first.id);
  assert.equal(check('Testing Intern at Test Workshop. REF-ENG-501.')?.id,second.id);
  for(const text of ['REF ENG 501','ref-eng-501','REF-ENG-501-333','REF:ENG.501.11','REF-ENG-501 REF:ENG.501'])
    assert.equal(check(text),null);
});

test('quoted replies and forwarded mail do not suggest a prior application or a new receipt',async()=>{
  const receipt='Application received for Testing Intern at Test Workshop. TEST-123';
  for (const quoted of ['> '+receipt,'Hello.\n   > '+receipt,'On Monday someone wrote:\n'+receipt,
    'Hello.\n---------- Forwarded message ---------\n'+receipt,
    'Hello.\nFrom: Company <team@example.test>\nSent: Monday\n'+receipt]) {
    const message=await parseEmail('From: team@example.test\nSubject: Update\n\n'+quoted);
    assert.equal(message.category,'Other');
    assert.equal(suggestLink(message,[role]),null);
  }
});
