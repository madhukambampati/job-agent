import assert from 'node:assert/strict';
import test from 'node:test';
import {gmailScope,listGmail,readGmailSelection} from '../integrations/gmail-read.mjs';

function stub(t,settings={}){
  const calls=[],time=String(Date.now()-10000);
  const account=['sample','example.invalid'].join('@'),from=['team','employer.invalid'].join('@');
  const auth={scope:gmailScope,token_type:'Bearer',access_token:crypto.randomUUID(),expiresAt:Date.now()+120000};
  const consent={account,days:3,consent:true};
  const subject='Interview invitation',mid='<example@employer.invalid>';
  const captured=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const u=new URL(url);
    calls.push(u);
    captured.push(opts);
    const id=u.pathname.split('/').at(-1);
    const item={id,labelIds:['INBOX'],internalDate:time};
    const raw='From: '+from+'\r\nSubject: '+subject+'\r\nMessage-ID: '+(settings.changed?'<other@employer.invalid>':mid)+'\r\n\r\nCan we schedule an interview?';
    const data=id==='profile'?{emailAddress:account}:id==='messages'?{messages:[{id:settings.id??'abc'}]}:
      u.searchParams.get('format')==='metadata'?{...item,payload:{headers:[
        {name:'From',value:from},{name:'Message-ID',value:mid},{name:'Subject',value:subject}
      ]}}:{...item,raw:Buffer.from(raw).toString('base64url')};
    const response=Response.json(data,{status:settings.status??200});
    Object.defineProperty(response,'url',{value:url});
    return response;
  });
  return {calls,captured,auth,consent};
}
test('isolated Gmail pilot reads headers first, checks selection and never sends, follows redirects or stores grants',async t=>{
  const {calls,captured,auth,consent}=stub(t);
  const list=await listGmail(auth,consent);
  assert.equal(list.previews.length,1);
  assert.equal(calls.length,3);
  assert.equal(calls.at(-1).searchParams.get('format'),'metadata');
  const result=await readGmailSelection(list,[0]);
  assert.equal(result.items[0].category,'Interview');
  assert.equal(result.items[0].applicationId,'');
  assert.equal(JSON.stringify([list,result]).includes(auth.access_token),false);
  await assert.rejects(readGmailSelection(list,[0]),/state/);
  assert.equal(calls.length,4);
  for(const [i,url] of calls.entries()){
    assert.equal(url.origin,'https://gmail.googleapis.com');
    assert.equal(url.href.includes(auth.access_token),false);
    assert.equal(captured[i].method??'GET','GET');
    assert.equal(captured[i].credentials,'omit');
    assert.equal(captured[i].redirect,'error');
    assert.equal(captured[i].referrerPolicy,'no-referrer');
  }
});
test('Gmail pilot rejects missing consent, excess scope, different accounts and unselected or changed messages',async t=>{
  const {calls,auth,consent}=stub(t,{changed:true});
  await assert.rejects(listGmail(auth,{...consent,consent:false}),/consent/);
  await assert.rejects(listGmail({...auth,scope:auth.scope+' extra'},consent),/auth/);
  assert.equal(calls.length,0);
  await assert.rejects(listGmail(auth,{...consent,account:'other'+consent.account}),/account/);
  assert.equal(calls.length,1);
  await assert.rejects(readGmailSelection(await listGmail(auth,consent),[9]),/consent/);
  assert.equal(calls.length,4);
  const result=await readGmailSelection(await listGmail(auth,consent),[0]);
  assert.equal(result.skipped,1);
  assert.equal(result.items.length,0);
});
test('Gmail pilot stops on rate limits and invalid mailbox message IDs',async t=>{
  const settings={status:429};
  const {calls,auth,consent}=stub(t,settings);
  await assert.rejects(listGmail(auth,consent),/limit/);
  assert.equal(calls.length,1);
  settings.status=200;settings.id='../other';
  await assert.rejects(listGmail(auth,consent),/invalid/);
  assert.equal(calls.length,3);
});
