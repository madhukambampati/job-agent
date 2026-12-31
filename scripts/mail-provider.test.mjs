import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {mailConfig,beginMail,collectMail,collectSelected,authorizeEndpoint,tokenEndpoint,graphMe,errorCode} from '../web/lib/mail-provider.mjs';
import {mailAssets,mailDefines,mailPolicies} from './mail-provider-assets.mjs';
import {parseEmail} from '../web/lib/inbox.mjs';

const client='11111111-1111-4111-8111-111111111111',site='https://careers.example.test';
const config=mailConfig(client,site,site);
const choice={email:'Applicant@example.test',folder:'inbox',days:1,consent:true};
const token={scope:'User.Read Mail.Read',token_type:'Bearer',expires_in:3600,access_token:'fixture-only'};
const me={id:'test-identity',mail:'applicant@example.test'};
const item={id:'fixture+1',receivedDateTime:new Date().toISOString(),isDraft:false,
  subject:'Interview invitation',from:{emailAddress:{address:'employer@example.test'}},internetMessageId:'<fixture-1@example.test>'};
const raw='Message-ID: '+item.internetMessageId+'\nFrom: Example <employer@example.test>\nSubject: Interview invitation\n\nYour next interview is in the office.';
const state=login=>new URL(login.url).searchParams.get('state');
const reply=login=>'#code=synthetic&state='+state(login);

function stub(t,handlers) {
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const callback=handlers[calls.length];
    calls.push({url,options});
    if (!callback) throw new Error('Unexpected stub request.');
    const {status=200,data,redirect=false,headers={}}=await callback(url,options);
    const mime=typeof data==='string';
    const response=new Response(mime?data:JSON.stringify(data),
      {status,headers:{'Content-Type':mime?'text/plain':'application/json',...headers}});
    Object.defineProperties(response,{url:{value:url},redirected:{value:redirect}});
    return response;
  });
  return calls;
}
const session=()=>({data:token});
const identity=()=>({data:me});
const index=()=>({data:{value:[item]}});

test('Outlook build overrides Vite-only values for both page and worker, without changing owner sign-in',async()=>{
  const key='import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID';
  const owner='import.meta.env.VITE_OWNER_SIGN_IN';
  const viteOnly={[key]:JSON.stringify(client),[owner]:JSON.stringify('true')};
  for (const env of [{},{VITE_CAREERKIT_OUTLOOK_CLIENT_ID:''}]) {
    const defines={...viteOnly,...mailDefines(env,site)};
    assert.equal(defines[key],'""');
    assert.equal(defines[owner],viteOnly[owner]);
    assert.equal(mailConfig(JSON.parse(defines[key]),site,site),undefined);
    assert.equal(await mailAssets('unused','unchanged',env,site),'unchanged');
  }
  const configured={VITE_CAREERKIT_OUTLOOK_CLIENT_ID:client};
  assert.equal(mailDefines(configured,site)[key],JSON.stringify(client));
  for (const [env,origin] of [[configured,'http://localhost'],[{VITE_CAREERKIT_OUTLOOK_CLIENT_ID:'bad'},site]]) {
    assert.throws(()=>mailDefines(env,origin),/public SPA/);
    await assert.rejects(mailAssets('unused','unchanged',env,origin),/public SPA/);
  }
});

test('mail disabled by default, only exact worker gets Microsoft CSP when configured',async()=>{
  const original=await readFile('public/_headers','utf8');
  assert.equal(await mailAssets('unused',original,{}),original);
  assert.equal(mailConfig('',site,site),undefined);
  assert.equal(mailConfig(client,site,'https://other.example.test'),undefined);
  assert.equal(mailConfig(client,site+'/extra',site+'/extra'),undefined);
  assert.equal(mailConfig(client,'http://localhost','http://localhost'),undefined);
  await assert.rejects(mailAssets('unused',original,{VITE_CAREERKIT_OUTLOOK_CLIENT_ID:'bad'},site));
  const policy=mailPolicies(original,'mail-provider-worker-fixture.js');
  assert.ok(policy.startsWith(original.trimEnd()+'\n'));
  const [,extra]=policy.split('/assets/mail-provider-worker-fixture.js\n');
  assert.match(extra,/^  ! Content-Security-Policy\n  Content-Security-Policy: .*connect-src https:\/\/login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/token https:\/\/graph\.microsoft\.com\/v1\.0\/me https:\/\/graph\.microsoft\.com\/v1\.0\/me\/mailFolders\/;/);
  assert.match(extra,/\/mail-provider-return\/\*\n  ! Content-Security-Policy\n  Content-Security-Policy: .*connect-src 'none'/);
  assert.throws(()=>mailPolicies(original,'mail-provider-worker-*.js'));
});

test('configured production assets bind exactly one worker and emit a dedicated callback',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'outlook-fixture-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const headers=await readFile('public/_headers','utf8'),env={VITE_CAREERKIT_OUTLOOK_CLIENT_ID:client};
  await mkdir(join(folder,'assets'));
  await assert.rejects(mailAssets(folder,headers,env,site),/isolate/);
  const worker='mail-provider-worker-abcdef.js';
  await writeFile(join(folder,'assets',worker),'');
  const policy=await mailAssets(folder,headers,env,site);
  assert.equal(policy,mailPolicies(headers,worker));
  const html=await readFile(join(folder,'mail-provider-return/index.html'),'utf8');
  assert.match(html,/<script src="\.\/return\.js"><\/script>/);
  assert.doesNotMatch(html,/https:|msal|import|tracker|owner/i);
  assert.equal(await readFile(join(folder,'mail-provider-return/return.js'),'utf8'),
    await readFile('scripts/mail-provider-return.js','utf8'));
  await writeFile(join(folder,'assets','mail-provider-worker-stale.js'),'');
  await assert.rejects(mailAssets(folder,headers,env,site),/isolate/);
});

test('callback clears fragment immediately and can be consumed once by its expected state',async()=>{
  const code=await readFile('scripts/mail-provider-return.js','utf8');
  for (const valid of [false,true]) {
    const window={opener:null};window.self=window.top=window;
    const hash='#state=fixture&code=synthetic';
    let url;
    runInNewContext(code,{window,location:{hash,pathname:'/mail-provider-return/',search:''},URLSearchParams,
      history:{replaceState:(_,__,path)=>{url=path;}},setTimeout:()=>{}});
    assert.equal(url,'/mail-provider-return/');
    assert.equal(window.takeMailResponse(valid?'fixture':'other'),valid?hash:'');
    assert.equal(window.takeMailResponse('fixture'),'');
  }
});

test('a deliberate, scoped, time-limited PKCE sign-in rejects unexpected responses before exchange',async t=>{
  const calls=stub(t,[]);
  for(const patch of [{email:''},{folder:'inbox/../../sendMail'},{days:60},{count:40},{consent:false}])
    await assert.rejects(beginMail(config,{...choice,...patch}),/consent/);
  await assert.rejects(beginMail(undefined,choice),/consent/);
  const login=await beginMail(config,choice);
  const url=new URL(login.url);
  assert.equal(url.origin+url.pathname,authorizeEndpoint);
  assert.equal(url.searchParams.get('response_mode'),'fragment');
  assert.equal(url.searchParams.get('code_challenge_method'),'S256');
  assert.equal(url.searchParams.get('redirect_uri'),site+'/mail-provider-return/');
  assert.doesNotMatch(login.url,/applicant|example%40|offline_access|code_verifier|secret|mail.send/i);
  assert.notEqual(state(login),state(await beginMail(config,choice)));
  for(const wrong of [
    value=>'#code=test&state=other',
    value=>reply(value)+'&state='+state(value),
    value=>reply(value)+'&access_token=unexpected',
    value=>'#state='+state(value)+'&error=denied',
  ]) {
    const current=await beginMail(config,choice);
    await assert.rejects(collectMail(current,wrong(current)),/state|denied/);
    await assert.rejects(collectMail(current,reply(current)),/state/);
  }
  const expired=Date.now()+200000;
  t.mock.method(Date,'now',()=>expired);
  await assert.rejects(collectMail(login,reply(login)),/state/);
  assert.deepEqual(calls,[]);
});

test('read only the selected folder and recent range, ignore next links and attachments, pass bytes to the local parser',async t=>{
  const calls=stub(t,[session,identity,()=>({data:{value:[item],'@odata.nextLink':'https://other.example.test/'}}),()=>({data:raw})]);
  const login=await beginMail(config,{...choice,folder:'archive',days:3,count:20});
  const listPreview=await collectMail(login,reply(login));
  assert.equal(calls.length,3);
  assert.equal(listPreview.previews.length,1);
  assert.doesNotMatch(JSON.stringify(listPreview),/fixture|test-identity|@odata|nextLink/);
  const result=await collectSelected(listPreview,[0]);
  await assert.rejects(collectSelected(listPreview,[0]),/state/);
  assert.equal(result.items.length,1);
  assert.equal(result.more,true);
  assert.deepEqual(result.items[0],await parseEmail(raw));
  assert.equal(result.items[0].category,'Interview');
  assert.equal(calls.length,4);
  const [exchange,user,list,body]=calls;
  assert.equal(exchange.url,tokenEndpoint);
  assert.equal(exchange.options.method,'POST');
  assert.equal(exchange.options.body.has('client_secret'),false);
  const verifier=exchange.options.body.get('code_verifier');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  assert.equal(Buffer.from(digest).toString('base64url'),new URL(login.url).searchParams.get('code_challenge'));
  assert.equal(user.url,graphMe+'?$select=id,mail,userPrincipalName');
  const query=new URL(list.url);
  assert.equal(query.pathname,'/v1.0/me/mailFolders/archive/messages');
  assert.equal(query.searchParams.get('$top'),'10');
  assert.equal(query.searchParams.get('$select'),'id,receivedDateTime,isDraft,subject,from,internetMessageId');
  assert.match(query.searchParams.get('$filter'),/^receivedDateTime ge /);
  assert.equal(body.url,graphMe+'/mailFolders/archive/messages/fixture%2B1/$value');
  for(const call of calls){
    assert.equal(call.options.redirect,'error');
    assert.equal(call.options.credentials,'omit');
    assert.equal(call.options.cache,'no-store');
    assert.equal(call.options.referrerPolicy,'no-referrer');
    assert.doesNotMatch(call.url,/applicant|test-identity|synthetic|fixture-only/i);
    if(call!==exchange) {
      assert.equal(call.options.method??'GET','GET');
      assert.equal(call.options.headers.Authorization,'Bearer '+token.access_token);
    }
  }
  assert.doesNotMatch(JSON.stringify(result),/fixture-only|synthetic|test-identity/);
  await assert.rejects(collectMail(login,reply(login)),/state/);
  assert.equal(calls.length,4);
});

for(const [label,handlers,expected] of [
  ['wrong account',[session,()=>({data:{...me,mail:'other@example.test'}})],'account'],
  ['extra permissions',[()=>({data:{...token,scope:'User.Read Mail.Read Mail.Send'}})],'auth'],
  ['refresh token',[()=>({data:{...token,refresh_token:'unexpected'}})],'auth'],
  ['redirect',[()=>({data:token,redirect:true})],'invalid'],
  ['rate limit',[session,identity,()=>({status:429,data:{}})],'limit'],
  ['temporary outage',[session,identity,()=>({status:503,data:{}})],'unavailable'],
  ['blocked mailbox read',[session,identity,()=>({status:403,data:{}})],'permission'],
  ['revoked account access',[session,identity,index,()=>({status:401,data:{}})],'expired'],
  ['out of range',[session,identity,()=>({data:{value:[{...item,receivedDateTime:'2000-01-01T00:00:00Z'}]}})],'invalid'],
  ['path injection',[session,identity,()=>({data:{value:[{...item,id:'../../sendMail'}]}})],'invalid'],
  ['duplicate IDs',[session,identity,()=>({data:{value:[item,item]}})],'invalid'],
  ['oversized list',[session,identity,()=>({data:{value:Array(11).fill(item)}})],'invalid'],
  ['provider error',[session,identity,index,()=>{throw new Error('secret provider response');}],'network'],
]) test('Outlook read stops safely on '+label,async t=>{
  const calls=stub(t,handlers), login=await beginMail(config,choice);
  await assert.rejects(async()=>collectSelected(await collectMail(login,reply(login)),[0]),err=>errorCode(err)===expected && err.message===expected);
  assert.equal(calls.length,handlers.length);
});
test('skip overlarge message without persisting bytes',async t=>{
  stub(t,[session,identity,index,()=>({data:raw,headers:{'content-length':'1048577'}})]);
  const login=await beginMail(config,choice);
  assert.deepEqual(await collectSelected(await collectMail(login,reply(login)),[0]),{items:[],more:false,skipped:1});
});

const listHeaders=async(count=10)=>{
  const login=await beginMail(config,{...choice,count});
  return collectMail(login,reply(login));
};
const paged=(items,link)=>url=>({data:{value:items,'@odata.nextLink':link(url)}});
const previous={...item,id:'older',internetMessageId:'<fixture-2@example.test>',subject:'Verification code 123456',from:{emailAddress:{name:'Team',address:'hr@example.test'}}};

const older='Message-ID: '+previous.internetMessageId+'\nFrom: Team <hr@example.test>\nSubject: Verification code 123456\n\nCheck your account.';
test('only chosen message bodies are downloaded across strictly scoped Graph pages',async t=>{
  const calls=stub(t,[session,identity,paged([item],url=>url+'&$skip=1'),()=>({data:{value:[previous]}}),()=>({data:older})]);
  const result=await listHeaders(20);
  assert.equal(result.more,false);
  assert.equal(result.previews.length,2);
  assert.equal(result.previews[1].subject,'Verification code [code removed]');
  assert.equal(result.previews[1].sender,'Team <hr@example.test>');
  assert.doesNotMatch(JSON.stringify(result),/123456|fixture|older|applicant/);
  assert.equal(calls.length,4);
  assert.equal(calls[3].url,calls[2].url+'&$skip=1');
  const chosen=await collectSelected(result,[1]);
  assert.equal(chosen.items.length,1);
  assert.equal(calls.length,5);
  assert.equal(calls[4].url,graphMe+'/mailFolders/inbox/messages/older/$value');
});

test('ignore cursors changing origin, folder, selection, order, filter or adding options',async t=>{
  const attacks=[
    url=>url.replace('graph.microsoft.com','other.example.test')+'&$skip=1',
    url=>url.replace('/inbox/','/archive/')+'&$skip=1',
    url=>url.replace('subject','body')+'&$skip=1',
    url=>url.replace('desc','asc')+'&$skip=1',
    url=>url.replace('ge+','le+')+'&$skip=1',
    url=>url+'&$skip=1&$select=body',
    url=>url+'&$skip=1&$expand=body',
    url=>url+'&$skip=1&$skip=2',
    url=>url+'#fragment',
  ];
  const calls=stub(t,attacks.flatMap(link=>[session,identity,paged([item],link)]));
  for(const _ of attacks){
    const result=await listHeaders(30);
    assert.equal(result.more,true);
    assert.equal(result.previews.length,1);
  }
  assert.equal(calls.length,attacks.length*3);
});

test('bounded pages never exceed consent or the three-request limit',async t=>{
  const first=paged([item],url=>url+'&$skiptoken=abc');
  const second=paged([previous],url=>url.replace('abc','def'));
  const third=paged([{...item,id:'last'}],url=>url.replace('def','ghi'));
  const calls=stub(t,[session,identity,first,session,identity,first,second,third]);
  assert.equal((await listHeaders()).previews.length,1);
  assert.equal(calls.length,3);
  assert.equal((await listHeaders(30)).previews.length,3);
  assert.equal(calls.length,8);
});

test('empty, duplicate, stale or invalid selections never cause message reads',async t=>{
  const attempts=[[],[-1],[1],['0'],[0,0],[0.1],['path'],new Array(1),Array.from({length:11},(_,i)=>i)];
  const calls=stub(t,Array.from({length:attempts.length+1},()=>[session,identity,index]).flat());
  for(const indexes of attempts){
    const result=await listHeaders();
    await assert.rejects(collectSelected(result,indexes),/consent/);
    await assert.rejects(collectSelected(result,[0]),/state/);
  }
  const list=await listHeaders();
  const then=Date.now()+200000;
  t.mock.method(Date,'now',()=>then);
  await assert.rejects(collectSelected(list,[0]),/state/);
  assert.equal(calls.length,(attempts.length+1)*3);
});

test('a message moved before selection is skipped without widening the folder or losing other choices',async t=>{
  const calls=stub(t,[session,identity,()=>({data:{value:[item,previous]}}),()=>({status:404,data:{}}),()=>({data:older})]);
  const result=await collectSelected(await listHeaders(),[0,1]);
  assert.equal(result.skipped,1);
  assert.equal(result.items.length,1);
  assert.equal(calls.length,5);
});

test('the worker exposes only a local text preview and discards attachments, transport headers, links and codes',async t=>{
  const mixed=[
    'Message-ID: '+previous.internetMessageId,'From: Team <hr@example.test>','Subject: Verification code 123456','X-Private: header-marker',
    'Content-Type: multipart/mixed; boundary="test-boundary"','','--test-boundary','Content-Type: text/html','',
    '<p>Verification code 123456</p><img src="https://images.example.test/track">https://verify.example.test/code',
    '--test-boundary','Content-Type: text/plain','Content-Disposition: attachment; filename=attachment.txt','',
    'private attachment marker','--test-boundary--','',
  ].join('\r\n');
  stub(t,[session,identity,()=>({data:{value:[previous]}}),()=>({data:mixed})]);
  const result=await collectSelected(await listHeaders(),[0]);
  assert.deepEqual(result.items,[await parseEmail(mixed)]);
  assert.equal(result.items[0].category,'Verification');
  assert.equal(result.items[0].applicationId,'');
  assert.match(result.items[0].body,/\[code removed\]/);
  assert.doesNotMatch(JSON.stringify(result),/123456|https:|marker|attachment|<img|fixture|raw|test-boundary/i);
});

test('skip unreadable messages or draft conflicts without losing reviewed messages',async t=>{
  const values=[item,previous,{...item,id:'third'}];
  const calls=stub(t,[session,identity,()=>({data:{value:values}}),()=>({data:'broken'}),()=>({data:'X-Unsent: 1\n'+older}),()=>({data:raw})]);
  const result=await collectSelected(await listHeaders(),[0,1,2]);
  assert.equal(result.skipped,2);
  assert.deepEqual(result.items,[await parseEmail(raw)]);
  assert.equal(calls.length,6);
});

test('expired access never starts the next read and cannot be reused',async t=>{
  const calls=stub(t,[()=>({data:{...token,expires_in:10}}),identity,index]);
  const selection=await listHeaders();
  const later=Date.now()+11000;
  t.mock.method(Date,'now',()=>later);
  await assert.rejects(collectSelected(selection,[0]),/expired/);
  await assert.rejects(collectSelected(selection,[0]),/state/);
  assert.equal(calls.length,3);
});

test('mid-read provider failure discards earlier previews and never retries',async t=>{
  const calls=stub(t,[session,identity,()=>({data:{value:[item,previous]}}),()=>({data:raw}),
    ()=>({status:429,data:{error:'untrusted response'}})]);
  const selected=await listHeaders();
  await assert.rejects(collectSelected(selected,[0,1]),err=>err.message==='limit');
  await assert.rejects(collectSelected(selected,[1]),/state/);
  assert.equal(calls.length,5);
});

test('skip stale or substituted MIME identities without exposing them or losing valid selections',async t=>{
  const changed=[
    raw.replace('fixture-1','wrong-item'),
    raw.replace('employer@','other@'),
    raw.replace('Interview invitation','Unrelated'),
    raw.replace('Message-ID: '+item.internetMessageId+'\n',''),
    'Message-ID: <duplicate@example.test>\n'+raw,
    raw.replace('Example <','Other <different@example.test>, Example <'),
  ];
  const values=changed.map((_,i)=>({...item,id:'item-'+i}));
  const calls=stub(t,[session,identity,()=>({data:{value:[...values,previous]}}),
    ...changed.map(value=>()=>({data:value+' Private mismatch marker.'})),()=>({data:older})]);
  const result=await collectSelected(await listHeaders(),[...changed.keys(),changed.length]);
  assert.equal(result.skipped,changed.length);
  assert.deepEqual(result.items,[await parseEmail(older)]);
  assert.doesNotMatch(JSON.stringify(result),/mismatch|fixture-|123456/);
  assert.equal(calls.length,4+changed.length);
});

test('unverifiable header rows never trigger body reads or shift the approved selection',async t=>{
  const values=[{...item,id:'missing',internetMessageId:null},{...item,id:'invalid',from:null},item];
  const encoded=raw.replace('Interview invitation','=?utf-8?Q?Interview_invitation?=').replace('employer@','EMPLOYER@');
  const calls=stub(t,[session,identity,()=>({data:{value:values}}),()=>({data:encoded})]);
  const headers=await listHeaders();
  assert.equal(headers.skipped,2);
  assert.equal(headers.previews.length,1);
  assert.doesNotMatch(JSON.stringify(headers),/fixture-/);
  const result=await collectSelected(headers,[0]);
  assert.deepEqual(result.items,[await parseEmail(encoded)]);
  assert.equal(calls.length,4);
  assert.equal(calls[3].url,graphMe+'/mailFolders/inbox/messages/fixture%2B1/$value');
});

test('verify the original subject before masking codes for review',async t=>{
  stub(t,[session,identity,()=>({data:{value:[previous]}}),()=>({data:older.replace('123456','654321')})]);
  assert.deepEqual(await collectSelected(await listHeaders(),[0]),{items:[],skipped:1,more:false});
});

test('Outlook ignores a late header page and never follows its cursor after the listing deadline',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const calls=stub(t,[session,identity,url=>{
    now+=90_000;
    return paged([item],value=>value+'&$skip=1')(url);
  },index]);
  await assert.rejects(listHeaders(20),/timeout/);
  assert.equal(calls.length,3);
});

test('Outlook discards a late body and stops before the next request even when the page timer is suspended',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const calls=stub(t,[session,identity,()=>({data:{value:[item,previous]}}),()=>{
    now+=90_000;
    return {data:raw};
  },()=>({data:older})]);
  const selected=await listHeaders();
  await assert.rejects(collectSelected(selected,[0,1]),/timeout/);
  await assert.rejects(collectSelected(selected,[0]),/state/);
  assert.equal(calls.length,4);
});

test('expired queued Outlook actions cannot exchange a code or start a body read',async t=>{
  const calls=stub(t,[session,identity,index]);
  const login=await beginMail(config,choice);
  await assert.rejects(collectMail(login,reply(login),Date.now()-90_000),/timeout/);
  await assert.rejects(collectMail(login,reply(login)),/state/);
  assert.equal(calls.length,0);
  const selected=await listHeaders();
  await assert.rejects(collectSelected(selected,[0],Date.now()-90_000),/timeout/);
  await assert.rejects(collectSelected(selected,[0]),/state/);
  assert.equal(calls.length,3);
});

for (const [delay,expect] of [[90_000,'timeout'],[1_000,'expired']]) {
  test('Outlook discards previews after '+expect+' during final MIME parsing',async t=>{
    let now=Date.now();
    t.mock.method(Date,'now',()=>now);
    const auth=expect==='expired' ? ()=>({data:{...token,expires_in:1}}) : session;
    const calls=stub(t,[auth,identity,index,()=>({data:raw})]);
    const selected=await listHeaders();
    const digest=crypto.subtle.digest.bind(crypto.subtle);
    t.mock.method(crypto.subtle,'digest',async(...args)=>{
      const bytes=await digest(...args);
      now+=delay;
      return bytes;
    });
    await assert.rejects(collectSelected(selected,[0]),err=>err.message===expect);
    assert.equal(calls.length,4);
  });
}

test('Outlook stops before the identity request if a delayed exchange outruns its 12-second deadline',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const calls=stub(t,[()=>{now+=12_000;return session();},identity,index]);
  await assert.rejects(listHeaders(),/timeout/);
  assert.equal(calls.length,1);
});

test('Outlook abandons a batch if a body comes back late but the overall read window is still open',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const calls=stub(t,[session,identity,()=>({data:{value:[item,previous,{...item,id:'third'}]}}),
    ()=>({data:raw}),()=>{now+=12_001;return {data:older};},()=>({data:raw})]);
  const list=await listHeaders();
  await assert.rejects(collectSelected(list,[0,1,2]),/timeout/);
  assert.equal(calls.length,5);
  await assert.rejects(collectSelected(list,[1]),/state/);
});

test('Outlook rejects a sign-in or a selected list from a later clock without consuming provider access',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const calls=stub(t,[session,identity,index,()=>({data:raw})]);
  const login=await beginMail(config,choice);
  const list=await listHeaders();
  now-=5000;
  await assert.rejects(collectSelected(list,[0]),/state/);
  await assert.rejects(collectMail(login,reply(login)),/state/);
  assert.equal(calls.length,3);
  now+=5000;
  await assert.rejects(collectSelected(list,[0]),/state/);
  await assert.rejects(collectMail(login,reply(login)),/state/);
});

test('Outlook freezes the approved message positions before awaiting the first read',async t=>{
  const positions=[0];
  const calls=stub(t,[session,identity,()=>({data:{value:[item,previous]}}),
    ()=>{positions.push(1);return {data:raw};},()=>({data:older})]);
  const selected=await collectSelected(await listHeaders(),positions);
  assert.equal(calls.length,4);
  assert.deepEqual(selected,{items:[await parseEmail(raw)],more:false,skipped:0});
});

test('the callback cannot release an expired or replayed fragment when popup timers are suspended',async()=>{
  const code=await readFile('scripts/mail-provider-return.js','utf8');
  for(const elapsed of [30000,90000,-1,29999]){
    const window={opener:null};
    window.self=window.top=window;
    let now=100000;
    const hash='#state=fixture&code=synthetic';
    runInNewContext(code,{window,Date:{now:()=>now},location:{hash,pathname:'/mail-provider-return/',search:''},
      history:{replaceState(){}},URLSearchParams,setTimeout(){}});
    now+=elapsed;
    assert.equal(window.takeMailResponse('fixture'),elapsed===29999?hash:'');
    now=100000;
    assert.equal(window.takeMailResponse('fixture'),'');
  }
});
