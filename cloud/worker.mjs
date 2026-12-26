import {fetchBoard,validBoard} from './boards.mjs';
import {browserScript} from './form.mjs';
import {active,linkTitle,states,validateRequest} from './request.mjs';

// Private one-tap service. Everything else on this host stays a static file.
const day = 86_400_000, spacing = 21_000, grace = 10_000, dailyLimit = 25, queueLimit = 25, deviceLimit = 5;
const reply = (status,body) => Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(byte => byte.toString(16).padStart(2,'0')).join('');
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/cloud/')) return env.ASSETS.fetch(request);
    // Same-origin pages only. No CORS headers are ever returned.
    const origin = request.headers.get('origin');
    if ((origin && origin !== url.origin) || (!origin && request.method !== 'GET')) return reply(403,{error:'Not allowed.'});
    const size = Number(request.headers.get('content-length') ?? (request.method === 'POST' ? Infinity : 0));
    if (size > (url.pathname === '/cloud/pair' ? 1000 : 2_000_000)) return reply(413,{error:'The request is too large.'});
    return env.QUEUE.get(env.QUEUE.idFromName('owner')).fetch(request);
  },
};

export class ApplyQueue {
  constructor(state,env) { this.storage = state.storage; this.env = env; }

  async list() { return [...(await this.storage.list({prefix:'job:'})).values()].sort((a,b) => b.at - a.at); }

  async authorized(request) {
    const key = request.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1];
    return Boolean(key && await this.storage.get('device:' + await digest(key)));
  }

  async addDevice() {
    if ((await this.storage.list({prefix:'device:'})).size >= deviceLimit) return null;
    const key = secret();
    await this.storage.put('device:' + await digest(key),Date.now());
    return key;
  }

  async pair(code) {
    if (typeof code !== 'string' || !/^[\w-]{16,64}$/.test(code)) return null;
    const hash = await digest(code), link = await this.storage.get('link');
    if (link?.hash === hash && link.until > Date.now()) { await this.storage.delete('link'); return this.addDevice(); }
    // The owner's first code works once. Only its hash is in the configuration.
    if (hash !== this.env.PAIR_HASH || await this.storage.get('paired:' + hash)) return null;
    await this.storage.put('paired:' + hash,Date.now());
    return this.addDevice();
  }

  async fetch(request) {
    const {pathname} = new URL(request.url), {method} = request;
    try {
      if (method === 'POST' && pathname === '/cloud/pair') {
        const now = Date.now(), tries = (await this.storage.get('tries') ?? []).filter(at => at > now - 3_600_000);
        if (tries.length >= 20) return reply(429,{error:'Too many attempts. Try again in an hour.'});
        await this.storage.put('tries',[...tries,now]);
        const key = await this.pair((await request.json()).code);
        return key ? reply(200,{key}) : reply(403,{error:'This code is wrong or already used.'});
      }
      if (!await this.authorized(request)) return reply(401,{error:'Connect this device again.'});
      if (method === 'GET' && pathname === '/cloud/jobs') return reply(200,{jobs:await this.list()});
      if (method === 'POST' && pathname === '/cloud/board') {
        const input = await request.json();
        return validBoard(input) ? reply(200,{jobs:await fetchBoard(input)}) : reply(400,{error:'Invalid company page.'});
      }
      if (method === 'POST' && pathname === '/cloud/link') {
        const code = secret().slice(0,20);
        await this.storage.put('link',{hash:await digest(code),until:Date.now() + 600_000});
        return reply(200,{code});
      }
      if (method === 'POST' && pathname === '/cloud/jobs') return await this.add(await request.json());
      const id = pathname.match(/^\/cloud\/jobs\/([a-f\d-]{36})$/)?.[1];
      if (method === 'DELETE' && id) {
        const job = await this.storage.get('job:' + id);
        if (['running','submitting'].includes(job?.state)) return reply(409,{error:'This application is in progress.'});
        await this.storage.delete(['job:' + id,'data:' + id]);
        return reply(200,{});
      }
      return reply(404,{error:'Not found.'});
    } catch (error) { return reply(400,{error:error instanceof SyntaxError ? 'Invalid request.' : String(error.message).slice(0,200)}); }
  }

  async add(input) {
    const {target,job,data} = validateRequest(input), jobs = await this.list(), now = Date.now();
    if (await this.storage.get('sent:' + target.key) || jobs.some(item => item.key === target.key && active(item.state)))
      return reply(409,{error:'You already applied to this job, or it is in progress.'});
    if (jobs.filter(item => item.state === 'queued').length >= queueLimit) return reply(429,{error:'The queue is full. Try again later.'});
    const today = (await this.storage.list({prefix:'sent:'}));
    if ([...today.values()].filter(at => at > now - day).length + jobs.filter(item => active(item.state)).length >= dailyLimit)
      return reply(429,{error:'The daily limit of ' + dailyLimit + ' applications is reached.'});
    const old = jobs.filter(item => item.key === target.key), id = crypto.randomUUID();
    if (old.length) await this.storage.delete(old.flatMap(item => ['job:' + item.id,'data:' + item.id]));
    const record = {id,key:target.key,...job,state:'queued',at:now,updated:now};
    await this.storage.put({['data:' + id]:data,['job:' + id]:record});
    if (await this.storage.getAlarm() === null) await this.storage.setAlarm(Math.max(now + grace,(await this.storage.get('last') ?? 0) + spacing));
    return reply(202,{job:record});
  }

  // The resume and answers leave storage with the first outcome, whatever it is.
  async finish(job,state,extra = {}) {
    await this.storage.put('job:' + job.id,{...job,...extra,state:Object.hasOwn(states,state) ? state : 'unavailable',updated:Date.now()});
    await this.storage.delete('data:' + job.id);
  }

  async run(step,data,options) {
    const response = await this.env.BROWSER.script(browserScript(step,data),{library:'playwright',...options});
    const session = response.headers.get('cf-browser-session-id') ?? options.sessionId, target = response.headers.get('cf-browser-target-id') ?? options.targetId;
    if (response.status === 429 || response.status === 503) return {busy:Number(response.headers.get('retry-after')) || 600,session};
    const body = response.ok ? await response.json() : null;
    return {result:body?.success ? body.result : null,session,target};
  }

  async alarm() {
    const now = Date.now(), jobs = await this.list();
    for (const job of jobs) {
      // An interrupted attempt may have reached the employer. Never repeat it.
      if (job.state === 'submitting') await this.finish(job,'unconfirmed');
      else if (job.state === 'running') await this.finish(job,'unavailable');
      else if (job.state === 'queued' && job.at < now - 2 * day) await this.finish(job,'expired');
      else if (!active(job.state) && job.updated < now - 30 * day) await this.storage.delete('job:' + job.id);
    }
    const job = (await this.list()).filter(item => item.state === 'queued').at(-1);
    if (job) {
      const wait = await this.apply(job);
      if (wait) { await this.storage.setAlarm(Date.now() + wait); return; }
    }
    const left = await this.list();
    if (left.some(item => item.state === 'queued')) await this.storage.setAlarm(Date.now() + spacing);
    else if (left.length) await this.storage.setAlarm(Date.now() + day);
  }

  async apply(job) {
    const data = await this.storage.get('data:' + job.id);
    if (!data) { await this.finish(job,'unavailable'); return 0; }
    await this.storage.put('job:' + job.id,{...job,state:'running',updated:Date.now()});
    await this.storage.put('last',Date.now());
    let session, state = 'unavailable', extra = {}, pressed = false;
    try {
      const first = await this.run('prepare',data,{timeout:110_000,keepAlive:60_000});
      session = first.session;
      if (first.busy) {
        await this.storage.put('job:' + job.id,{...job,state:'queued',updated:Date.now()});
        return Math.min(Math.max(first.busy,21) * 1000,6 * 3_600_000);
      }
      state = first.result?.state ?? 'unavailable';
      const name = first.result?.name;
      if (job.title === linkTitle && typeof name === 'string' && name) job.title = name;
      if (state === 'questions') extra = {questions:first.result.questions};
      if (state === 'ready') {
        // Record the attempt before Submit is pressed, so a crash cannot repeat it.
        pressed = true; state = 'unconfirmed';
        await this.storage.put({['sent:' + job.key]:Date.now(),['job:' + job.id]:{...job,state:'submitting',updated:Date.now()}});
        const second = await this.run('submit',{provider:data.provider},{timeout:60_000,sessionId:session,targetId:first.target});
        state = second.result?.state ?? 'unconfirmed';
        // The button never became available, or the page itself rejected a value.
        if (['changed','invalid','captcha','code'].includes(state)) await this.storage.delete('sent:' + job.key);
      }
    } catch { state = pressed ? 'unconfirmed' : 'unavailable'; }
    finally {
      if (session) try { await this.env.BROWSER.closeSession(session); } catch { /* It closes itself when idle. */ }
    }
    await this.finish(job,state,extra);
    return 0;
  }
}
