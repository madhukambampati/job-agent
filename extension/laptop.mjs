// The owner's laptop queue. Off until the owner connects it in the options page.
// It then asks the owner's private service for one waiting job a minute, opens it
// in this Chrome and fills it from the answers sent with that job.
import {siteOrigin} from './generated/site.js';
import {scanForm,decideAnswers,interruption} from './form-reader.mjs';
import {fillForm,pressSubmit,workdayStep,watchWorkday} from './laptop-form.mjs';
import {employerSites,laptopTarget} from './laptop-target.mjs';

const alarm = 'laptop-queue', local = chrome.storage.local, session = chrome.storage.session;
export const laptopSites = () => { const {protocol,hostname} = new URL(siteOrigin); return [...employerSites,protocol + '//' + hostname + '/*']; };
const pause = ms => new Promise(done => setTimeout(done,ms));

async function call(method,path,body,key) {
  const response = await fetch(siteOrigin + '/cloud/' + path,{method,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    headers:{...(key && {authorization:'Bearer ' + key}),...(body && {'content-type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(typeof data.error === 'string' ? data.error : 'The private service is unavailable.'),{status:response.status});
  return data;
}
const settings = async () => (await local.get('laptop')).laptop ?? {};
const schedule = () => chrome.alarms.create(alarm,{delayInMinutes:0.5,periodInMinutes:1});

// A pasted device link, or its code.
export async function connect(link) {
  const value = link.trim(), url = URL.canParse(value) ? new URL(value) : null;
  if (url && (url.origin !== siteOrigin || url.pathname !== '/one-tap/')) throw new Error('Paste the link you created on your Apply page.');
  const code = url ? url.hash.slice(1) : value;
  if (!/^[\w-]{16,64}$/.test(code)) throw new Error('Paste the link you created on your Apply page.');
  const {key} = await call('POST','pair',{code});
  if (!/^[\w-]{43}$/.test(key ?? '')) throw new Error('The private service is unavailable.');
  await local.set({laptop:{on:true,key}});
  await schedule();
}
export async function disconnect() {
  const {key} = await settings();
  await local.remove('laptop');
  await session.remove('laptopTabs');
  await chrome.alarms.clear(alarm);
  await chrome.permissions.remove({origins:employerSites}).catch(() => {});
  if (key) await call('DELETE','device',undefined,key).catch(() => {});
}

// Jobs that still have a tab open. Kept in memory storage, never on disk.
const openTabs = async () => (await session.get('laptopTabs')).laptopTabs ?? {};
const changeTabs = change => navigator.locks.request('laptop-tabs',async () => {
  const tabs = await openTabs(); change(tabs); await session.set({laptopTabs:tabs});
});
const inject = async (tabId,func,...args) => (await chrome.scripting.executeScript({target:{tabId},func,args}))[0]?.result;
const same = (value,want) => { try { const now = new URL(value), url = new URL(want);
  return now.origin === url.origin && now.pathname.replace(/\/$/,'') === url.pathname.replace(/\/$/,''); } catch { return false; } };
const thanked = (value,want) => same(value,want.replace(/\/apply$/,'/thanks'));

async function loaded(tabId) {
  for (let i = 0; i < 60; i++) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete' && tab.url && tab.url !== 'about:blank') return tab;
    await pause(400);
  }
  return null;
}

export async function lever(tabId,data,report) {
  const read = async () => { const scan = await inject(tabId,scanForm,'lever'); return scan && !scan.error ? scan.fields : null; };
  const reason = await inject(tabId,interruption);
  if (['login','code'].includes(reason)) return {state:reason};
  let fields = await read();
  if (!fields) return {state:'closed'};
  const plan = decideAnswers(fields,data), upload = plan.actions.filter(action => action.kind === 'file');
  if (plan.manual) return {state:'manual'};
  if (plan.missing.length) return {state:'questions',questions:plan.missing.map(({question,type,options}) => ({question,type,...(options && {options})}))};
  if (upload.length !== 1) return {state:'unavailable'};
  const attached = await inject(tabId,fillForm,upload,data.resume,'lever');
  if (attached?.state !== 'ready') return {state:attached?.state ?? 'attachment'};
  fields = await read();
  if (!fields) return {state:'changed'};
  // An answer can reveal another question. Read again and fill only what is new.
  const filled = new Set(), key = action => JSON.stringify([fields.find(field => field.n === action.n)?.name,action.label,action.kind,action.value,action.picks]);
  for (let pass = 0;; pass++) {
    if (pass === 4) return {state:'manual'};
    const next = decideAnswers(fields,data);
    if (next.manual) return {state:'manual'};
    if (next.missing.length) return {state:'questions',questions:next.missing.map(({question,type,options}) => ({question,type,...(options && {options})}))};
    const todo = next.actions.filter(action => action.kind !== 'file' && !filled.has(key(action)));
    if (pass && !todo.length) break;
    const done = await inject(tabId,fillForm,todo,null,'lever');
    if (done?.state !== 'ready') return done?.questions ? {state:'questions',questions:done.questions} : {state:done?.state ?? 'changed'};
    for (const action of todo) filled.add(key(action));
    await pause(400);
    fields = await read();
    if (!fields) return {state:'changed'};
  }
  // The filled form stays open when a person has to finish it.
  const stopped = await inject(tabId,interruption);
  if (stopped) return {state:stopped};
  if (!same((await chrome.tabs.get(tabId)).url,data.url)) return {state:'changed'};
  await report('submitting');
  const pressed = await inject(tabId,pressSubmit);
  if (pressed !== 'pressed') return {state:pressed ?? 'unconfirmed'};
  for (const until = Date.now() + 45_000; Date.now() < until; await pause(700)) {
    const tab = await chrome.tabs.get(tabId);
    if (thanked(tab.url,data.url)) return {state:'submitted'};
    const now = await inject(tabId,interruption).catch(() => '');
    if (now) return {state:now};
  }
  return {state:'unconfirmed'};
}

const keepOpen = ['captcha','code','login','manual','changed','invalid','unconfirmed','opened'];
async function work() {
  const {on,key} = await settings();
  if (!on || !key) { await chrome.alarms.clear(alarm); return; }
  if (!await chrome.permissions.contains({origins:laptopSites()}) || !(await chrome.windows.getAll({windowTypes:['normal']})).some(item => !item.incognito)) return;
  let next;
  try { next = await call('POST','laptop/next',{},key); }
  catch (error) { if (error.status === 401) await local.set({laptop:{on:false,error:'Connect this laptop again.'}}); return; }
  const {job,data} = next;
  if (!job) return;
  const report = (state,extra = {}) => call('POST','laptop/' + job.id,{state,...extra},key);
  const target = laptopTarget(data?.url);
  if (!target || target.url !== data.url || target.provider !== data.provider) { await report('unavailable'); return; }
  let tabId, pressed = false, result = {state:'unavailable'};
  try {
    ({id:tabId} = await chrome.tabs.create({url:'about:blank',active:false}));
    await pause(300);
    await chrome.tabs.update(tabId,{url:target.url});
    const tab = await loaded(tabId);
    if (target.provider === 'workday') {
      if (tab) result = {state:'opened'};
    } else if (tab) {
      // Lever sends a filled vacancy back to its board.
      result = same(tab.url,target.url) ? await lever(tabId,data,async state => { await report(state); pressed = true; }) : {state:'closed'};
    }
  } catch { result = {state:pressed ? 'unconfirmed' : 'unavailable'}; }
  if (keepOpen.includes(result.state)) await changeTabs(tabs => { tabs[tabId] = {id:job.id,provider:target.provider,url:target.url,...(target.provider === 'workday' && {data,done:[]})}; });
  await report(result.state,result.questions && {questions:result.questions}).catch(() => {});
  if (result.state === 'opened') await watch(tabId);
  // The owner may have finished the check while the report was on its way.
  else if (keepOpen.includes(result.state) && target.provider === 'lever') {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab && thanked(tab.url,target.url) && (await openTabs())[tabId]) await submitted(tabId,{id:job.id});
  }
  else if (tabId !== undefined && !keepOpen.includes(result.state)) await chrome.tabs.remove(tabId).catch(() => {});
}
const tick = () => navigator.locks.request('laptop-work',{ifAvailable:true},lock => lock ? work() : undefined).catch(() => {});

const watch = tabId => inject(tabId,watchWorkday).catch(() => {});
async function submitted(tabId,item) {
  const {key} = await settings();
  await changeTabs(tabs => { delete tabs[tabId]; });
  if (key) await call('POST','laptop/' + item.id,{state:'submitted'},key).catch(() => {});
}
// Fills each Workday step once and leaves values that are already there alone.
// The owner checks every page and presses its buttons.
const step = tabId => navigator.locks.request('laptop-step-' + tabId,async () => {
  const item = (await openTabs())[tabId];
  if (item?.provider !== 'workday') return;
  const url = (await chrome.tabs.get(tabId)).url, name = laptopTarget(url)?.key === laptopTarget(item.url).key ? await inject(tabId,workdayStep) : '';
  if (name === 'submitted') return submitted(tabId,item);
  if (!name || item.done.includes(name)) return;
  const scan = await inject(tabId,scanForm,'workday');
  if (!scan?.fields?.length) return;
  const used = new Set(scan.fields.filter(field => field.has || field.checked).map(field => field.n));
  const actions = decideAnswers(scan.fields,item.data).actions.filter(action => !used.has(action.n) && ['text','select','choice','file'].includes(action.kind));
  await changeTabs(tabs => { tabs[tabId]?.done.push(name); });
  // One at a time, so a field this form refuses does not stop the others.
  for (const action of actions) await inject(tabId,fillForm,[action],action.kind === 'file' ? item.data.resume : null,'workday');
}).catch(() => {});

export function startLaptop() {
  if (!siteOrigin) return;
  chrome.alarms.onAlarm.addListener(({name}) => name === alarm ? tick() : undefined);
  const ensure = async () => { if ((await settings()).on && !await chrome.alarms.get(alarm)) await schedule(); };
  chrome.runtime.onStartup.addListener(ensure);
  chrome.runtime.onInstalled.addListener(ensure);
  chrome.tabs.onRemoved.addListener(tabId => changeTabs(tabs => { delete tabs[tabId]; }));
  chrome.tabs.onUpdated.addListener(async (tabId,change,tab) => {
    if (change.status !== 'complete') return;
    const item = (await openTabs())[tabId];
    if (item?.provider === 'lever' && thanked(tab.url,item.url)) await submitted(tabId,item);
    if (item?.provider === 'workday') await watch(tabId);
  });
  chrome.runtime.onMessage.addListener((request,sender) => {
    if (request?.kind === 'laptop-step' && sender.id === chrome.runtime.id && sender.frameId === 0 && sender.tab) void step(sender.tab.id);
  });
}
