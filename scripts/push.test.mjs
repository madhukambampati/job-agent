import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {afterEach,test} from 'node:test';
import {ApplyQueue} from '../cloud/worker.mjs';
import {pushAddress,pushKeys,wakeDevice} from '../cloud/push.mjs';

const network=globalThis.fetch;afterEach(()=>{globalThis.fetch=network;});
const site='https://site.example',address='https://fcm.googleapis.com/fcm/send/example';
const decode=value=>Buffer.from(value,'base64url');
function memory() {
  const data=new Map();
  return {data,get:async key=>structuredClone(data.get(key)),put:async(key,value)=>{for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
    delete:async keys=>{for(const key of [keys].flat())data.delete(key);},list:async({prefix})=>new Map([...data].filter(([key])=>key.startsWith(prefix))),getAlarm:async()=>null,setAlarm:async()=>{}};
}

test('an alert can go only to a known browser push service',()=>{
  for(const url of [address,'https://web.push.apple.com/abc','https://updates.push.services.mozilla.com/wpush/v2/abc','https://wns2-by3p.notify.windows.com/w/?token=abc']) assert.equal(pushAddress(url),url);
  for(const url of ['http://fcm.googleapis.com/x','https://fcm.googleapis.com.evil.test/x','https://evil.test/fcm.googleapis.com','https://user@fcm.googleapis.com/x','https://fcm.googleapis.com:8443/x','https://a.b.push.apple.com/x','https://127.0.0.1/x','https://fcm.googleapis.com/'+'a'.repeat(1000),'x',null,{}])
    assert.equal(pushAddress(url),'',String(url));
});
test('an alert is signed for its push service and carries no content',async()=>{
  const storage=memory(),keys=await pushKeys(storage);assert.deepEqual(await pushKeys(storage),keys,'the key pair is made once');
  assert.equal(decode(keys.open).length,65);
  let sent;globalThis.fetch=async(url,options)=>{sent={url,options};return new Response(null,{status:201});};
  const now=Date.now();assert.equal(await wakeDevice({address,site},keys,now),false);
  assert.equal(sent.url,address);assert.equal(sent.options.body,undefined);assert.equal(sent.options.redirect,'manual');
  const [,token,key]=sent.options.headers.authorization.match(/^vapid t=([\w.-]+), k=([\w-]+)$/);assert.equal(key,keys.open);
  const [head,body,signature]=token.split('.');
  assert.deepEqual(JSON.parse(decode(head)),{typ:'JWT',alg:'ES256'});
  assert.deepEqual(JSON.parse(decode(body)),{aud:'https://fcm.googleapis.com',exp:Math.floor(now/1000)+43200,sub:site});
  const open=await crypto.subtle.importKey('raw',decode(key),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},open,decode(signature),Buffer.from(head+'.'+body)),true);
  for(const status of [404,410]){globalThis.fetch=async()=>new Response(null,{status});assert.equal(await wakeDevice({address,site},keys),true);}
});
test('a connected device turns alerts on and off, and an alert problem never changes an application',async()=>{
  const storage=memory(),results=[{state:'ready',answers:[{question:'Email',answer:'alex@example.com'}]}];
  const queue=new ApplyQueue({storage},{BROWSER:{async script(){return Response.json({success:true,result:results.shift()??{state:'captcha'}},{headers:{'cf-browser-session-id':'s','cf-browser-target-id':'t'}});},async closeSession(){}}});
  const device=await queue.addDevice(),other=await queue.addDevice();
  const call=async(method,path,body,key=device)=>{const response=await queue.fetch(new Request(site+'/cloud/'+path,{method,headers:{authorization:'Bearer '+key},...(body&&{body:JSON.stringify(body)})}));return {status:response.status,...await response.json()};};
  assert.equal((await call('GET','alerts',undefined,'x'.repeat(43))).status,401);
  const before=await call('GET','alerts');assert.equal(before.on,false);assert.ok(before.key);assert.equal(JSON.stringify(before).includes('"d"'),false,'the private key never leaves');
  assert.equal((await call('POST','alerts',{address:'https://evil.test/x'})).status,400);
  await call('POST','alerts',{address});await call('POST','alerts',{address:address+'2'},other);assert.equal((await call('GET','alerts')).on,true);
  const woken=[];globalThis.fetch=async url=>{woken.push(url);if(url===address)throw Error('offline');return new Response(null,{status:410});};
  const job=id=>({url:'https://job-boards.greenhouse.io/example/jobs/'+id,title:'QA '+id,company:'Example',canada:true,showForm:true,facts:{},answers:[],person:{givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100'},resume:{name:'r.pdf',type:'application/pdf',bytes:'JVBERi0='}});
  assert.equal((await call('POST','jobs',job(1))).status,202);await queue.alarm();
  assert.equal((await queue.list())[0].state,'review');assert.deepEqual(woken.sort(),[address,address+'2']);
  assert.equal((await call('GET','alerts',undefined,other)).on,false,'an address that is gone is forgotten');assert.equal((await call('GET','alerts')).on,true,'a short failure is not');
  await call('POST','jobs',job(2));await queue.alarm();assert.equal(woken.length,3,'a human check alerts too');
  await call('DELETE','alerts');assert.equal((await call('GET','alerts')).on,false);
  await call('POST','alerts',{address});await call('DELETE','device');assert.equal([...storage.data.keys()].some(key=>key.startsWith('alert:')),false,'disconnecting the device ends its alerts');
});
test('the alert script shows one fixed sentence and never handles page requests',async()=>{
  const source=await readFile('public/alerts.js','utf8');
  assert.doesNotMatch(source,/'fetch'|event\.data|caches|importScripts/);
  const manifest=JSON.parse(await readFile('public/app.webmanifest','utf8'));
  for(const icon of manifest.icons) assert.ok((await readFile('public'+icon.src)).length>1000);
});
