import assert from 'node:assert/strict';
import test from 'node:test';
import {installEmployerPrefill} from '../integrations/employer-prefill.mjs';
import {beginPrefill,formHeaders,formTarget} from '../web/lib/employer-prefill.mjs';
import {employerForms} from '../web/lib/employer-forms.mjs';

test('shipping website has no employer frame grants, destinations or CSP exceptions',()=>{
  assert.deepEqual(employerForms,[]);
  assert.equal(formHeaders("default-src 'none'; object-src 'none'"),"default-src 'none'; object-src 'none'");
  assert.equal(formTarget({applyUrl:'https://jobs.lever.co/demo/1/apply'}),undefined);
});

test('wrong job and cancelled authorizations cannot get the private packet', async()=>{
  const target={...job,origin,url:origin+'/jobs/QA-123/careerkit/review',expires:'2099-01-01T00:00:00.000Z'};
  for(const changed of [true,false]) {
    let writes=0,checks=0;
    const status=await new Promise(resolve=>{
      const frame={isConnected:true,src:target.url,contentWindow:{postMessage(payload,host,[port]){
        assert.deepEqual(payload,{kind:'careerkit:connect-v1',...job});
        assert.equal(host,origin);
        port.onmessage=()=>writes++;
        port.postMessage({kind:'careerkit:ready-v1',...job,job:changed?'OTHER':job.job});
      }}};
      beginPrefill(frame,target,{attempt:'private'},()=>{checks++;return false;},resolve);
    });
    assert.equal(status,'blocked');
    assert.equal(checks,changed?0:1);
    assert.equal(writes,0);
  }
});

const site = 'http://127.0.0.1:4173';
const origin = 'https://dedicated.example.test';
const job = {company:'Example',title:'QA Engineer',job:'qa-123',approval:'TEST-01'};
const blocked = {kind:'careerkit:blocked-v1'};
const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const doc = name => new File([new Uint8Array([80,75,3,4,0])],name,{type});
const packet = () => ({kind:'careerkit:fill-v1',attempt:crypto.randomUUID(),
  profile:{name:'Test Applicant',email:'test@example.test',tel:'1234567890'},
  resume:doc('Resume.docx'),letter:doc('Cover-Letter.docx')});

class Input {
  constructor(name,type) { Object.assign(this,{name,type,value:'',files:[],validity:{valid:true}}); }
  set value(text) {
    if (this.type==='file' && !text) this.files=[];
    this.text=text;
  }
  get value() { return this.text; }
  checkVisibility() { return true; }
  matches() { return false; }
  closest() { return null; }
  getClientRects() { return [{}]; }
}
class Transfer {
  files = [];
  items = {add:value => this.files.push(value)};
}
class Form {
  action = origin+'/apply';
  method = 'post';
  enctype = 'multipart/form-data';
  elements = ['name','email','tel','resume','letter'].map((name,i) => new Input(name,['text','email','tel','file','file'][i]));
}

function fixture() {
  const form = new Form();
  const handlers = {}, responses = [], parent = {};
  const view = {
    HTMLInputElement:Input, HTMLFormElement:Form, DataTransfer:Transfer, parent,top:parent,origin,
    location:new URL(origin+'/jobs/qa-123/careerkit/review'),
    document:{forms:[form],querySelector:()=>null,body:{innerText:''}},
    setTimeout:(fn,ms) => { assert.equal(ms,60_000); handlers.timeout=fn; },
    clearTimeout:()=>{ delete handlers.timeout; },
    addEventListener:(name,fn)=>{handlers[name]=fn;},
    removeEventListener:name=>{delete handlers[name];},
  };
  form.ownerDocument={defaultView:view};
  const port = {postMessage:data=>responses.push(data),close(){this.onmessage=null;}};
  const handshake = {kind:'careerkit:connect-v1',...job};
  return {form,view,responses,handlers,handshake,
    install:(config={})=>installEmployerPrefill({site,form,...job,...config}),
    connect:(overrides={})=>handlers.message?.({isTrusted:true,origin:site,source:parent,ports:[port],data:handshake,...overrides}),
    send:(data=packet())=>port.onmessage?.({isTrusted:true,ports:[],data})};
}

test('authorized employer review fills exactly once, verifies attachments and requires no telephone value',async()=>{
  for (const phone of [true,false]) {
    const f=fixture(), data=packet();
    if (!phone) delete data.profile.tel;
    f.install();
    assert.throws(()=>f.install());
    f.connect();
    assert.deepEqual(f.responses,[{kind:'careerkit:ready-v1',...job}]);
    await Promise.all([f.send(data),f.send()]);
    const [name,email,tel,resume,letter]=f.form.elements;
    assert.deepEqual([name.value,email.value,tel.value],[data.profile.name,data.profile.email,data.profile.tel ?? '']);
    assert.equal(resume.files[0],data.resume);
    assert.equal(letter.files[0],data.letter);
    assert.deepEqual(f.responses.slice(1),[{kind:'careerkit:filled-v1',attempt:data.attempt}]);
    assert.deepEqual(f.handlers,{});
  }
});

test('prefill refuses mismatched parent, untrusted messages, extra keys and invalid origins or paths',()=>{
  const f=fixture();
  f.install();
  for (const invalid of [{origin:site+'.other'},{source:{}},{ports:[]},{isTrusted:false},
    {data:{...f.handshake,title:'Other'}},{data:{...f.handshake,submit:true}}]) f.connect(invalid);
  assert.deepEqual(f.responses,[]);
  f.connect();
  assert.equal(f.responses.length,1);
  assert.throws(()=>fixture().install({site:'https://example.test/other'}));
  assert.throws(()=>fixture().install({site:'http://127.0.0.1:4174'}));
  const wrong=fixture();
  wrong.view.location.search='?job=other';
  assert.throws(()=>wrong.install());
  const live=fixture();
  live.view.location.hostname='dedicated.example.org';
  live.view.origin=live.view.location.origin;
  assert.throws(()=>live.install());
  live.install({site:'https://career.example.org'});
});

test('prefill blocks unsafe forms and respects manual edits and interrupted channels',async()=>{
  for (const edit of [
    f=>{f.form.elements[0].value='Manual';},
    f=>{f.form.elements[1].readOnly=true;},
    f=>{f.form.elements[2].type='password';},
    f=>{f.form.elements[3].accept='.pdf';},
    f=>{f.form.elements[4].validity.valid=false;},
    f=>{f.form.elements[2]=new Input('tel','tel');},
    f=>{f.form.elements.push(new Input('consent','checkbox'));},
    f=>{f.form.action='https://other.example.test/';},
    f=>{f.form.method='get';},
    f=>{f.view.document.body.innerText='Sign in to apply';},
    f=>{f.view.document.querySelector=()=>({});},
    f=>{f.view.location.hash='#another-job';},
    f=>f.handlers.timeout(), f=>f.handlers.pagehide(),
  ]) {
    const f=fixture();
    f.install();
    f.connect();
    edit(f);
    const original=f.form.elements.map(input=>input.value);
    await f.send();
    assert.deepEqual(f.responses.at(-1),blocked);
    assert.deepEqual(f.form.elements.map(input=>input.value),original);
    assert.ok(f.form.elements.every(input=>!input.files.length));
  }
});

test('prefill rejects malformed profile, unsupported fields, invalid attempts and bad documents',async()=>{
  for (const invalid of [
    {attempt:'bad'}, {profile:{...packet().profile,consent:true}}, {profile:{name:'Name',email:'broken'}},
    {submit:true}, {resume:doc('Unknown.docx')}, {letter:new File(['text'],'Cover-Letter.docx',{type})},
    {resume:new File([new Uint8Array(1_000_001)],'Resume.docx',{type})},
  ]) {
    const f=fixture();
    f.install();
    f.connect();
    await f.send({...packet(),...invalid});
    await f.send();
    assert.deepEqual(f.responses.slice(1),[blocked]);
    assert.ok(f.form.elements.every(input=>!input.value && !input.files.length));
  }
});
