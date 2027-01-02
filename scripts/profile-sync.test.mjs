import test from 'node:test';
import assert from 'node:assert/strict';
import {profileSync} from '../integrations/profile-sync.mjs';
import {newProfile} from '../web/lib/profiles.mjs';
import {sealProfiles,unlockProfiles} from '../web/lib/profile-vault.mjs';

test('opt-in profile sync isolates verified accounts, rejects plaintext and requires atomic version checks',async()=>{
  const site='https://unit.invalid',audience='synthetic',entries=new Map();
  const claims={iss:'https://accounts.google.com',aud:audience,sub:'first',exp:Math.floor(Date.now()/1000)+900};
  assert.throws(()=>profileSync(),/not configured/);
  let checks=0,revokeAfterFirst=false;
  const handle=profileSync({site,audience,verifySession:async()=>{
    if(revokeAfterFirst && ++checks>1)return null;
    return claims;
  },store:{
    read:key=>entries.get(key),
    compareExchange:(key,expected,next)=>{
      if((entries.get(key)?.etag??null)!==expected)return false;
      if(next)entries.set(key,next);else entries.delete(key);
      return true;
    }
  }});
  const call=(method,body,extra={})=>handle(new Request(site+'/profile-vault',{method,body,headers:{
    Origin:site,'Sec-Fetch-Site':'same-origin','X-Profile-Action':method,'Content-Type':'application/octet-stream',...extra}}));
  assert.equal((await call('GET')).status,403);
  claims.profileSyncConsent=true;
  claims.aud='wrong';
  assert.equal((await call('GET')).status,401);
  claims.aud=audience;
  const profile=newProfile('Synthetic profile'),directory={version:1,activeId:profile.id,items:[profile]};
  const phrase=crypto.randomUUID(),bytes=await sealProfiles(directory,phrase),fresh={'If-None-Match':'*'};
  assert.equal((await call('PUT',bytes,{...fresh,Origin:'https://unrelated.invalid'})).status,403);
  assert.equal((await call('PUT',JSON.stringify(directory),fresh)).status,400);
  assert.equal((await call('PUT',bytes)).status,428);
  revokeAfterFirst=true;
  assert.equal((await call('PUT',bytes,fresh)).status,403);
  assert.equal(entries.size,0);
  revokeAfterFirst=false;
  const initial=await call('PUT',bytes,fresh);
  assert.equal(initial.status,204);
  assert.equal((await call('PUT',bytes,fresh)).status,412);
  const match={'If-Match':initial.headers.get('etag')};
  claims.sub='second';
  assert.equal((await call('GET')).status,404);
  assert.equal((await call('DELETE',undefined,match)).status,412);
  claims.sub='first';
  const read=await call('GET');
  assert.equal(read.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(await unlockProfiles(new Uint8Array(await read.arrayBuffer()),phrase),directory);
  const changed=await call('PUT',bytes,match);
  assert.equal(changed.status,204);
  assert.equal((await call('DELETE',undefined,match)).status,412);
  claims.profileSyncConsent=false;
  assert.equal((await call('GET')).status,403);
  assert.equal((await call('DELETE',undefined,{'If-Match':changed.headers.get('etag')})).status,204);
  assert.equal(entries.size,0);
});
