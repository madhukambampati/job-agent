import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { alertsEnabled, disableAlerts, enableAlerts, notifyCount } from '../extension/alerts.mjs';

function fixture() {
  const storage = () => {
    const state = {};
    return {
      async get(key) { return {[key]:state[key]}; },
      async set(data) { Object.assign(state,data); },
      async remove(key) { delete state[key]; },
    };
  };
  const api = {
    allowed:false, requests:[], calls:[], removed:[], clears:[],
    storage:{local:storage(),session:storage()},
    permissions:{
      async contains() { return api.allowed; },
      async request(value) { api.requests.push(value); return api.allowed = true; },
      async remove(value) { api.removed.push(value); api.allowed=false; },
    },
    runtime:{getURL:file=>'chrome-extension://mock/'+file},
    notifications:{
      async create(id,details) { api.calls.push({id,details}); },
      async clear(id) { api.clears.push(id); },
    },
  };
  return api;
}

test('notification permission is optional and no notification asks for access',async()=>{
  const manifest=JSON.parse(await readFile('extension/manifest.json','utf8'));
  assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);
  assert.deepEqual(manifest.optional_permissions,['notifications']);
  assert.equal(manifest.host_permissions,undefined);
  assert.equal(manifest.optional_host_permissions,undefined);
  const api=fixture();
  await notifyCount('verification',3,api);
  api.allowed=true;
  await notifyCount('missing',2,api);
  assert.deepEqual(api.calls,[]);
  assert.deepEqual(api.requests,[]);
  assert.equal(await alertsEnabled(api),false);
  api.permissions.request=async()=>false;
  assert.equal(await enableAlerts(api),false);
  await notifyCount('confirmed',1,api);
  assert.deepEqual(api.calls,[]);
});

test('desktop notifications accept only fixed categories and bounded counts and stop on disable',async()=>{
  const api=fixture();
  assert.equal(await enableAlerts(api),true);
  assert.deepEqual(api.requests,[{permissions:['notifications']}]);
  await notifyCount('verification',2,api);
  await notifyCount('missing',3,api);
  await notifyCount('confirmed',1,api);
  for (const [kind,count] of [['unknown',1],['constructor',42],['verification',0],['missing','PRIVATE'],['missing',1.5],['confirmed',301]]) {
    await notifyCount(kind,count,api);
  }
  assert.deepEqual(api.calls,['Verification checks waiting · 2','Items needing your review · 3','New confirmations recorded · 1'].map(message=>({
    id:'careerkit-activity',details:{type:'basic',title:'AspirantsForYou',iconUrl:'chrome-extension://mock/notification.png',message},
  })));
  api.allowed=false;
  await notifyCount('confirmed',1,api);
  api.allowed=true;
  await disableAlerts(api);
  assert.deepEqual(api.removed,[{permissions:['notifications']}]);
  assert.deepEqual(api.clears,['careerkit-activity']);
  api.allowed=true;
  await notifyCount('verification',2,api);
  assert.equal(api.calls.length,3);
  assert.equal(api.requests.length,1);
});

test('OS failures are nonfatal and a stale permission prompt cannot undo a reset',async()=>{
  const api=fixture();
  await enableAlerts(api);
  api.notifications.create=async()=>{throw new Error('Unavailable');};
  await notifyCount('verification',1,api);
  await disableAlerts(api);
  const prompt=Promise.withResolvers();
  api.permissions.request=()=>prompt.promise;
  const enabling=enableAlerts(api);
  await disableAlerts(api);
  api.allowed=true;
  prompt.resolve(true);
  assert.equal(await enabling,false);
  assert.equal(await alertsEnabled(api),false);
});
