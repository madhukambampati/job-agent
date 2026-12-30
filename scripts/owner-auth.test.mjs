import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker,{ApplyQueue} from '../cloud/worker.mjs';

const origin='https://owner-site.example';
const start='/cloud/owner/start', callback='/cloud/owner/callback', finish='/cloud/owner/finish';
const cookie=response=>response.headers.get('set-cookie')?.split(';')[0];
const hash=text=>createHash('sha256').update(text).digest('base64url');
const random=()=>crypto.randomUUID();

// All provider traffic is intercepted. Every credential is randomly generated for this run.
function fixture(t) {
  const env={OWNER_ORIGIN:origin,OWNER_GITHUB_ID:'12345678',OWNER_GITHUB_CLIENT_ID:random(),OWNER_GITHUB_CLIENT_SECRET:random()};
  const data=new Map();
  let lock=Promise.resolve();
  const storage={
    async get(key){return structuredClone(data.get(key));},
    async put(key,value){data.set(key,structuredClone(value));},
    async list({prefix}){return new Map([...data].filter(([key])=>key.startsWith(prefix)));},
    transaction(fn){return lock=lock.then(()=>fn(storage));}
  };
  const queue=new ApplyQueue({storage},env);
  env.QUEUE={get:()=>queue,idFromName:name=>name};
  const provider={id:Number(env.OWNER_GITHUB_ID),scope:'',token:random(),calls:[]};
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    provider.calls.push({url,options});
    if (provider.error) throw new Error(provider.token);
    if (url==='https://github.com/login/oauth/access_token')
      return Response.json({access_token:provider.token,token_type:'bearer',scope:provider.scope});
    if (url==='https://api.github.com/user') return Response.json({id:provider.id});
    throw new Error('Unexpected fetch');
  });
  const post=(path,cookie='',overrides={},body='{}')=>worker.fetch(new Request(origin+path,{
    method:'POST',body,headers:{origin,cookie,'content-type':'application/json','content-length':String(body.length),...overrides}
  }),env);
  const callbackFor=(query,contents)=>worker.fetch(new Request(origin+callback+'?'+query,{headers:{cookie:contents}}),env);
  async function begin(){
    const response=await post(start);
    assert.equal(response.status,200);
    const url=new URL((await response.json()).url);
    return {response,url,contents:cookie(response),state:url.searchParams.get('state'),code:random()};
  }
  const complete=flow=>callbackFor(new URLSearchParams({state:flow.state,code:flow.code}),flow.contents);
  return {env,data,provider,post,begin,complete,callbackFor,workerFetch:request=>worker.fetch(request,env)};
}

test('owner sign-in is off without all configuration, exact HTTPS host and deliberate empty same-origin request',async t=>{
  const {env,data,provider,post,workerFetch}=fixture(t);
  for (const key of ['OWNER_ORIGIN','OWNER_GITHUB_ID','OWNER_GITHUB_CLIENT_ID','OWNER_GITHUB_CLIENT_SECRET']) {
    const value=env[key];
    delete env[key];
    assert.equal((await post(start)).status,404);
    env[key]=value;
  }
  for(const path of [start,finish]){
    for(const headers of [{origin:'null'},{origin:'https://elsewhere.example'},{origin:''},{'content-type':'text/plain'}])
      assert.equal((await post(path,'',headers)).status,403);
    assert.equal((await post(path,'',{},'{"other":true}')).status,403);
    assert.equal((await post(path+'?next=/')).status,403);
    assert.equal((await workerFetch(new Request(origin+path))).status,403);
  }
  assert.equal((await workerFetch(new Request('https://preview.example'+callback))).status,404);
  env.OWNER_ORIGIN='http://owner-site.example';
  assert.equal((await workerFetch(new Request(env.OWNER_ORIGIN+callback))).status,404);
  assert.equal(data.size,0);
  assert.equal(provider.calls.length,0);
});

test('PKCE, owner ID and a one-use browser grant create only a normal paired device, with no application',async t=>{
  const {env,data,provider,begin,complete,post,workerFetch}=fixture(t);
  const flow=await begin(), params=flow.url.searchParams;
  assert.equal(flow.url.origin+flow.url.pathname,'https://github.com/login/oauth/authorize');
  assert.equal(params.get('scope'),'');
  assert.equal(params.get('client_id'),env.OWNER_GITHUB_CLIENT_ID);
  assert.equal(params.get('redirect_uri'),origin+callback);
  assert.equal(params.get('code_challenge_method'),'S256');
  assert.match(flow.response.headers.get('set-cookie'),/^__Host-[^=]+=[\w-]{43}; Secure; HttpOnly; Path=\/; SameSite=Lax; Max-Age=300$/);
  assert.equal(params.get('code_challenge'),hash(flow.contents.split('=')[1]));
  assert.equal(provider.calls.length,0);
  assert.equal((await post(finish,flow.contents)).status,403);
  const responses=await Promise.all([complete(flow),complete(flow)]);
  assert.equal(responses.filter(r=>r.headers.get('location')===origin+'/profile/#owner-failed').length,1);
  const success=responses.find(r=>r.headers.get('location')===origin+'/profile/#owner-verified');
  assert.equal(success.status,303);
  assert.match(success.headers.get('set-cookie'),/Secure; HttpOnly; Path=\/; SameSite=Strict; Max-Age=60$/);
  assert.equal(success.headers.get('referrer-policy'),'no-referrer');
  assert.equal(success.headers.get('cache-control'),'no-store');
  assert.equal(provider.calls.length,2);
  const [exchange,account]=provider.calls;
  for (const {options} of provider.calls) assert.equal(options.redirect,'error');
  assert.equal(exchange.options.method,'POST');
  assert.equal(exchange.options.body.get('client_secret'),env.OWNER_GITHUB_CLIENT_SECRET);
  assert.equal(exchange.options.body.get('code_verifier'),flow.contents.split('=')[1]);
  assert.equal(exchange.options.body.get('code'),flow.code);
  assert.equal(account.options.headers.authorization,'Bearer '+provider.token);
  assert.equal([...data.keys()].some(key=>key.startsWith('device:')),false);
  assert.equal((await post(finish,'')).status,403);
  const grant=cookie(success);
  assert.equal((await post(finish,grant,{origin:'https://elsewhere.example'})).status,403);
  const results=await Promise.all([post(finish,grant),post(finish,grant)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,403]);
  const issued=results.find(r=>r.ok);
  assert.match(issued.headers.get('set-cookie'),/Max-Age=0/);
  const {key}=await issued.json();
  assert.match(key,/^[\w-]{43}$/);
  const jobs=await workerFetch(new Request(origin+'/cloud/jobs',{headers:{authorization:'Bearer '+key}}));
  assert.equal(jobs.status,200);
  assert.deepEqual((await jobs.json()).jobs,[]);
  assert.equal([...data.keys()].filter(key=>key.startsWith('device:')).length,1);
  const saved=JSON.stringify([...data.entries()]);
  for(const raw of [flow.state,flow.code,flow.contents.split('=')[1],provider.token,grant.split('=')[1],env.OWNER_GITHUB_CLIENT_SECRET,key])
    assert.equal(saved.includes(raw),false);
});

test('callback rejects state swaps, wrong browser, duplicate and expired proofs before provider requests',async t=>{
  const {data,provider,begin,complete,callbackFor}=fixture(t);
  const first=await begin(), second=await begin();
  for(const contents of ['',second.contents,first.contents+'; '+second.contents]){
    const rejected=await complete({...first,contents});
    assert.equal(rejected.headers.get('location'),origin+'/profile/#owner-failed');
    assert.equal(cookie(rejected),undefined);
  }
  const duplicate=new URLSearchParams({state:first.state,code:first.code});
  duplicate.append('state',second.state);
  assert.equal((await callbackFor(duplicate,first.contents)).headers.get('location'),origin+'/profile/#owner-failed');
  data.get('owner:sign-in').pending[0].until=Date.now()-1;
  assert.equal((await complete(first)).headers.get('location'),origin+'/profile/#owner-failed');
  const denied=new URLSearchParams({state:second.state,error:'access_denied'});
  assert.equal((await callbackFor(denied,second.contents)).headers.get('location'),origin+'/profile/#owner-failed');
  assert.equal((await complete(second)).headers.get('location'),origin+'/profile/#owner-failed');
  assert.equal(provider.calls.length,0);
});

test('wrong account, unexpected scopes and provider failures never expose details or issue a grant',async t=>{
  const {provider,begin,complete,data}=fixture(t);
  for(const changes of [{id:provider.id+1},{id:String(provider.id)},{scope:'user:email'},{error:true}]){
    Object.assign(provider,{id:12345678,scope:'',...changes});
    const result=await complete(await begin());
    assert.equal(result.headers.get('location'),origin+'/profile/#owner-failed');
    assert.equal(cookie(result),undefined);
    assert.equal(await result.text(),'');
    assert.equal(data.get('owner:sign-in').grants.length,0);
  }
});

test('verified grants expire, respect owner and device limits, and sign-in starts are bounded',async t=>{
  const {env,post,begin,complete,data}=fixture(t);
  const expired=cookie(await complete(await begin()));
  data.get('owner:sign-in').grants[0].until=Date.now()-1;
  assert.equal((await post(finish,expired)).status,403);
  const rotated=cookie(await complete(await begin()));
  env.OWNER_GITHUB_ID='87654321';
  assert.equal((await post(finish,rotated)).status,403);
  env.OWNER_GITHUB_ID='12345678';
  for(let i=0;i<5;i++) data.set('device:'+random(),Date.now());
  const full=cookie(await complete(await begin()));
  assert.equal((await post(finish,full)).status,409);
  assert.equal((await post(finish,full)).status,403);
  for(let i=3;i<20;i++) assert.equal((await post(start)).status,200);
  assert.equal((await post(start)).status,429);
});
