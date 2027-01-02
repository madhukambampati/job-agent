import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {afterEach,test} from 'node:test';
import {ApplyQueue} from '../cloud/worker.mjs';
import worker from '../cloud/worker.mjs';
import {appliedCompanies,manifest,replyScript} from '../web/lib/replies.mjs';

const source=await readFile(new URL('../web/assets/gmail/replies.gs.txt',import.meta.url),'utf8');
const site='https://site.example';
const mail=(id,from,subject,text,type='text/plain')=>({id,threadId:'t'+id,internalDate:String(Date.now()-3600_000),
  payload:{headers:[{name:'From',value:from},{name:'Subject',value:subject}],mimeType:'multipart/alternative',parts:[{mimeType:type,body:{data:text}}]}});

function service() {
  const data=new Map();
  const storage={get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
    delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix))),getAlarm:async()=>null,setAlarm:async()=>{}};
  const queue=new ApplyQueue({storage},{}),env={QUEUE:{idFromName:name=>name,get:()=>queue}};
  const call=async(method,path,{key='',body,origin=site}={})=>{
    const text=body===undefined?undefined:JSON.stringify(body);
    const response=await worker.fetch(new Request(site+'/cloud/'+path,{method,headers:{...(key&&{authorization:'Bearer '+key}),...(origin&&{origin}),...(text&&{'content-length':String(text.length)})},body:text}),env);
    return {status:response.status,...await response.json()};
  };
  return {data,queue,call};
}
// Runs the exact script an applicant pastes, with a synthetic mailbox.
function gmail(messages,settings,server) {
  const sent=[],calls=[],props=new Map(),triggers=[];
  const context=vm.createContext({JSON,Number,String,Error,console,
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key)??null,setProperty:(key,value)=>props.set(key,value)})},
    Gmail:{Users:{getProfile:()=>({emailAddress:'alex@example.com'}),Messages:{list:(user,options)=>{calls.push(options);return {messages:messages.map(({id})=>({id}))};},get:(user,id)=>messages.find(item=>item.id===id)}}},
    MailApp:{sendEmail:value=>sent.push(value)},
    UrlFetchApp:{fetch:(url,options)=>{calls.push({url,...options});return server(url,options);}},
    Utilities:{newBlob:value=>({getDataAsString:()=>value}),DigestAlgorithm:{SHA_256:1},computeDigest:(kind,value)=>[...createHash('sha256').update(value).digest()].map(byte=>byte>127?byte-256:byte)},
    ScriptApp:{getProjectTriggers:()=>[...triggers],deleteTrigger:item=>triggers.splice(triggers.indexOf(item),1),
      newTrigger:name=>({timeBased:()=>({everyMinutes:minutes=>({create:()=>triggers.push({getHandlerFunction:()=>name,minutes})})})})},
  });
  vm.runInContext(replyScript(source,{site,...settings}),context);
  return {sent,calls,props,triggers,run:name=>vm.runInContext(name+'()',context),kind:(...args)=>{context.input=args;return vm.runInContext('kindOf(...input)',context);}};
}
const network=globalThis.fetch;afterEach(()=>{globalThis.fetch=network;});

test('reply alerts tell real replies from receipts, codes and unrelated mail',()=>{
  const {kind}=gmail([],{companies:[]});
  for(const [expected,subject,body] of [
    ['Interview','Next steps','Thanks for applying. We would like to schedule a phone interview this week.'],
    ['Interview','Interview with Maple','Please share your availability.'],
    ['Assessment','Next step','Please complete the online assessment by Friday.'],
    ['Offer','Great news','We are pleased to extend you an offer of employment.'],
    ['Rejection','Your application','Thank you for your interest. We regret to inform you that we chose other candidates.'],
    ['Rejection','Update','We have decided to move forward with other candidates. We may schedule an interview for another role.'],
    ['Recruiter','Hello','I am a recruiter and would like to talk about your background.'],
    ['Reply','Re: QA role','Could you tell me more about your Playwright work?'],
    ['Applied','Thank you for applying','We received your application. If you are selected, we will schedule an interview with the team.'],
    ['Applied','Application received','Thanks for applying. Should your profile fit, a recruiter will contact you to arrange an interview.'],
    ['Verification','Your code','Your verification code is 123456 for the interview portal.'],
    ['','New jobs for you','12 new jobs match your search. Interview tips inside.'],
    ['Reply','Re: QA role','Thanks for the note.\n\nOn Mon, Dec 1 Alex wrote:\nCan we schedule an interview?'],
  ]) assert.equal(kind(subject,body,'Sam <sam@maple.example>'),expected,subject+' · '+body);
});

test('the Gmail script reports only the company, kind and time and never repeats an alert',async()=>{
  const {call,data,queue}=service();
  assert.equal((await call('POST','replies/key',{body:{}})).status,401,'only a paired device can create the key');
  queue.authorized=async()=>true;
  data.set('past',[{company:'Maple Soft Inc.',title:'QA',key:'',date:'',source:'Import'},{company:'Unknown company',title:'x',key:'',date:'',source:'x'}]);
  const {key}=await call('POST','replies/key',{body:{}});assert.match(key,/^[\w-]{43}$/);
  assert.ok(![...data.values()].includes(key),'only a digest of the key is stored');
  const queued=[];
  const server=(url,options)=>{queued.push({url,...options});return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({companies:['Maple Soft Inc.']})};};
  const inbox=[
    mail('1','Sam Lee <sam@maplesoft.example>','Next steps','We would like to schedule an interview. PRIVATE BODY'),
    mail('2','Bank <alerts@bank.example>','Statement','Your statement is ready.'),
    mail('3','Cedar Hiring <no-reply@us.greenhouse-mail.io>','Update on your application','<p>We regret to inform you.</p>','text/html'),
    mail('4','Maple Soft <no-reply@greenhouse-mail.io>','Thank you for applying to Maple Soft','We received your application.'),
    mail('5','Friend <pal@example.org>','Interview tips','Let us schedule a call about the interview.'),
  ];
  const script=gmail(inbox,{key,companies:[]},server);
  script.run('start');
  assert.deepEqual(script.triggers.map(item=>[item.getHandlerFunction(),item.minutes]),[['checkReplies',15]]);
  assert.equal(script.sent.length,1);assert.equal(script.sent[0].to,'alex@example.com');assert.equal(script.sent[0].subject,'2 employer replies');
  assert.match(script.sent[0].body,/Interview · Maple Soft Inc\./);assert.match(script.sent[0].body,/Rejection · Cedar Hiring/);
  assert.equal(queued[1].url,site+'/cloud/replies/report');assert.doesNotMatch(queued[1].payload,/PRIVATE|Next steps|sam@/);
  const body=JSON.parse(queued[1].payload);assert.deepEqual(Object.keys(body.replies[0]).sort(),['at','company','id','kind']);
  script.run('checkReplies');assert.equal(script.sent.length,1,'the same mail alerts once');
  script.run('start');assert.equal(script.triggers.length,1,'starting again keeps one timer');
  script.run('stop');assert.equal(script.triggers.length,0);

  // The real service accepts exactly that report, with the script's own key only.
  assert.deepEqual((await call('GET','replies/report',{key,origin:''})).companies,['Maple Soft Inc.']);
  assert.equal((await call('POST','replies/report',{key,origin:'',body})).status,200);
  assert.equal((await call('POST','replies/report',{key,origin:'',body})).status,200);
  let state=await call('GET','replies');
  assert.deepEqual(state.replies.map(row=>[row.kind,row.company]).sort(),[['Interview','Maple Soft Inc.'],['Rejection','Cedar Hiring']]);assert.ok(state.on&&state.checked);
  await call('POST','replies/done',{body:{id:state.replies[0].id}});await call('POST','replies/report',{key,origin:'',body});
  assert.equal((await call('GET','replies')).replies.length,1,'a finished reply does not come back');
  for(const replies of [[{...body.replies[0],kind:'Hired'}],[{...body.replies[0],id:'1'}],[{...body.replies[0],at:1}],[{...body.replies[0],company:'a\nb'}],Array(41).fill(body.replies[0]),'x'])
    assert.equal((await call('POST','replies/report',{key,origin:'',body:{replies}})).status,400);
  assert.equal((await call('POST','replies/report',{key:'x'.repeat(43),origin:'',body})).status,401);
  assert.equal((await call('POST','replies/report',{key,origin:'https://other.example',body})).status,403);
  assert.equal((await call('POST','jobs',{key,origin:'',body:{}})).status,403,'the script key opens no other path');
  const next=await call('POST','replies/key',{body:{}});assert.equal((await call('GET','replies/report',{key,origin:''})).status,401,'a new key ends the old one');
  assert.equal((await call('DELETE','replies/key')).status,200);assert.deepEqual((await call('GET','replies')).replies,[]);
  assert.equal((await call('GET','replies/report',{key:next.key,origin:''})).status,401);
  delete queue.authorized;assert.equal((await call('GET','jobs',{key})).status,401,'the script key is not a device');
});

test('a failed report is tried again and a disconnected script still alerts',()=>{
  const inbox=[mail('1','Sam <sam@maplesoft.example>','Interview','Please confirm the interview.')];
  let status=500;
  const script=gmail(inbox,{key:'k'.repeat(43),companies:['Maple Soft']},()=>({getResponseCode:()=>status,getContentText:()=>'{"companies":[]}'}));
  assert.throws(()=>script.run('checkReplies'),/did not answer/);assert.equal(script.sent.length,0);assert.equal(script.props.size,0);
  status=401;script.run('checkReplies');assert.equal(script.sent.length,1);
  const alone=gmail(inbox,{companies:['Maple Soft']},()=>{throw Error('no request without a key');});
  alone.run('checkReplies');assert.equal(alone.sent.length,1);
});

test('the script asks for reading and alerts only, and company names cannot change its code',()=>{
  const scopes=JSON.parse(manifest).oauthScopes.map(scope=>scope.split('/auth/')[1]);
  assert.deepEqual(scopes.sort(),['gmail.readonly','script.external_request','script.scriptapp','script.send_mail']);
  assert.doesNotMatch(source,/GmailApp|\.(?:trash|remove|modify|batchDelete|insert)\(/);
  const companies=appliedCompanies([{company:'$& "); stop(); ("',status:'Applied'},{company:'Maple Inc.',status:'Applied'},{company:'maple',status:'Applied'},{company:'Saved Co',status:'Saved'},{company:'',status:'Applied'}]);
  assert.equal(companies.length,2);
  const script=gmail([],{companies},()=>{});script.run('checkReplies');assert.equal(script.sent.length,0);
});

test('a receipt email flags one uncertain application for manual checking and a code is reported without its digits',async()=>{
  const {call,data,queue}=service();queue.authorized=async()=>true;
  const {key}=await call('POST','replies/key',{body:{}}),at=Date.now()-2*3600_000;
  const job=(id,company,state,more={})=>data.set('job:'+id,{id,key:'greenhouse:'+id+':1',url:'https://job-boards.greenhouse.io/x/jobs/1',title:'QA',company,state,at,updated:at,...more});
  job('a','Maple Soft Inc.','unconfirmed');job('b','Cedar','unconfirmed');job('c','Cedar','captcha');job('d','Birch','submitted');
  const server=(url,options)=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify({companies:['Maple Soft Inc.','Cedar','Birch']}),options});
  const reports=[],script=gmail([
    mail('1','Maple Soft <no-reply@greenhouse-mail.io>','Thank you for applying to Maple Soft','We received your application.'),
    mail('2','Cedar <no-reply@greenhouse-mail.io>','Thank you for applying to Cedar','We received your application.'),
    mail('3','Birch <no-reply@greenhouse-mail.io>','Security code for your application to Birch','Your security code is 48213377.'),
    mail('4','Unknown <no-reply@greenhouse-mail.io>','Thank you for applying','We received your application.'),
  ],{key,companies:[]},(url,options)=>{if(options.payload)reports.push(options.payload);return server(url,options);});
  script.run('checkReplies');
  assert.equal(script.sent.length,0,'no second email for a receipt or a code');
  assert.doesNotMatch(reports[0],/48213377|Security code/);
  const replies=JSON.parse(reports[0]).replies;assert.deepEqual(replies.map(row=>row.kind+' '+row.company).sort(),['Applied Cedar','Applied Maple Soft Inc.','Verification Birch']);
  let pushed=0;queue.alert=async()=>{pushed++;};
  assert.equal((await call('POST','replies/report',{key,origin:'',body:{replies}})).status,200);assert.equal(pushed,1);
  assert.ok(data.get('job:a').mailed>0);assert.equal(data.get('job:a').state,'unconfirmed','the record still says how the attempt ended');
  assert.equal(data.get('job:b').mailed,undefined,'two possible applications stay as they are');assert.equal(data.get('job:d').mailed,undefined);
  assert.deepEqual((await call('GET','replies')).replies.map(row=>row.kind),['Verification']);
});
