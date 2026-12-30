import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {mailConfig,beginMail,collectMail,authorizeEndpoint,tokenEndpoint,graphMe,errorCode} from '../web/lib/mail-provider.mjs';
import {mailAssets,mailPolicies} from './mail-provider-assets.mjs';
import {parseEmail} from '../web/lib/inbox.mjs';

const client='11111111-1111-4111-8111-111111111111',site='https://careers.example.test';
const config=mailConfig(client,site,site);
const choice={email:'Applicant@example.test',folder:'inbox',days:1,consent:true};
const token={scope:'User.Read Mail.Read',token_type:'Bearer',expires_in:3600,access_token:'fixture-only'};
const me={id:'test-identity',mail:'applicant@example.test'};
const item={id:'fixture+1',receivedDateTime:new Date().toISOString(),isDraft:false};
const raw='From: Example <employer@example.test>\nSubject: Interview invitation\n\nYour next interview is in the office.';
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
  for(const patch of [{email:''},{folder:'inbox/../../sendMail'},{days:60},{consent:false}])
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
  const login=await beginMail(config,{...choice,folder:'archive',days:3});
  const result=await collectMail(login,reply(login));
  assert.equal(result.items.length,1);
  assert.equal(result.more,true);
  assert.equal((await parseEmail(result.items[0].raw)).category,'Interview');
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
  assert.equal(query.searchParams.get('$select'),'id,receivedDateTime,isDraft');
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
  ['out of range',[session,identity,()=>({data:{value:[{...item,receivedDateTime:'2000-01-01T00:00:00Z'}]}})],'invalid'],
  ['path injection',[session,identity,()=>({data:{value:[{...item,id:'../../sendMail'}]}})],'invalid'],
  ['duplicate IDs',[session,identity,()=>({data:{value:[item,item]}})],'invalid'],
  ['oversized list',[session,identity,()=>({data:{value:Array(11).fill(item)}})],'invalid'],
  ['provider error',[session,identity,index,()=>{throw new Error('secret provider response');}],'network'],
]) test('Outlook read stops safely on '+label,async t=>{
  const calls=stub(t,handlers), login=await beginMail(config,choice);
  await assert.rejects(collectMail(login,reply(login)),err=>errorCode(err)===expected && err.message===expected);
  assert.equal(calls.length,handlers.length);
});
test('skip overlarge message without persisting bytes',async t=>{
  stub(t,[session,identity,index,()=>({data:raw,headers:{'content-length':'1048577'}})]);
  const login=await beginMail(config,choice);
  assert.deepEqual(await collectMail(login,reply(login)),{items:[],more:false,skipped:1});
});
