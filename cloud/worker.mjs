import {fetchBoard,fetchQuestions,validBoard,validIds} from './boards.mjs';
import {fetchPosting} from './posting.mjs';
import {checkJob,companyDefault,validateRules} from './match.mjs';
import {scoreResume} from '../web/lib/scoring.mjs';
import {pushAddress,pushKeys,wakeDevice} from './push.mjs';
import {ownerSignIn} from './owner-auth.mjs';
import {browserScript} from './form.mjs';
import {companyNames,entryId,historyLimit,matcher,mergeHistory} from './history.mjs';
import {isReceipt,mergeReplies,readReplies,receiptFor} from './replies.mjs';
import {active,answersAll,cloudTarget,laptopReport,linkTitle,maxCoverText,maxRequestBytes,newerAnswers,states,answersAt,validateEmployers,validateRequest} from './request.mjs';

// Private one-tap service. Everything else on this host stays a static file.
const day = 86_400_000, spacing = 21_000, grace = 10_000, dailyLimit = 50, monthlyLimit = 600, queueLimit = 50, deviceLimit = 5;
// Auto-apply checks employer lists a few at a time and spreads its applications.
// Lever and Workday jobs wait for the owner's laptop. A silent laptop loses its turn.
const laptopWait = 14 * day, laptopTurn = 20 * 60_000;
// Descriptions are read a few at a time, within the free plan's 50 requests.
const scoreBatch = 10, maxText = 100_000, runLimit = 30, talkingKinds = ['Interview','Assessment','Offer'];
const checkEvery = 3 * 3_600_000, checkBatch = 4, week = 7 * day;
// Bind automatic work to one owner decision, even across restarts. A
// timestamp can collide on rapid pause/resume or stop/start. Old unbound
// work must never inherit permission from a later plan.
const stoppedReply = [423,{error:'All applying is stopped. Turn it on again in Apply, Settings.'}];
const activeAuto = auto => auto?.on === true && !auto.paused && typeof auto.revision === 'string' && auto.revision.length > 0;
const currentAuto = (auto,revision) => activeAuto(auto) && auto.revision === revision;
const reply = (status,body) => Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(byte => byte.toString(16).padStart(2,'0')).join('');
const reviewedDigest = ({resume,cover,coverText}) => digest(JSON.stringify(
  [resume.name,resume.type,resume.bytes,cover?.name,cover?.type,cover?.bytes,coverText]));
// The completed form as the employer page shows it. Page text is untrusted, so it is bounded here.
function completedForm(list) {
  if (!Array.isArray(list) || !list.length || list.length > 320) return null;
  const rows = list.map(item => ({question:String(item?.question ?? '').slice(0,1000),answer:String(item?.answer ?? '').slice(0,maxCoverText)}));
  return JSON.stringify(rows).length <= 400_000 ? rows : null;
}
// Attempts in the last day and month, with those already on their way.
function usage(sent,jobs,now) {
  const waiting = jobs.filter(item => active(item.state)).length, since = time => [...sent.values()].filter(at => at > now - time).length + waiting;
  return {day:since(day),month:since(30 * day),dailyLimit,monthlyLimit};
}
function limitReached(sent,jobs,now) {
  const used = usage(sent,jobs,now);
  if (used.day >= dailyLimit) return 'The daily limit of ' + dailyLimit + ' applications is reached.';
  return used.month >= monthlyLimit ? 'The limit of ' + monthlyLimit + ' applications in 30 days is reached.' : '';
}
// Each change of state with its time, so the owner can see what happened. The
// list is shared by every copy of one loaded record, so no step is lost.
function logged(job) {
  job.log ??= [];
  if (job.log.at(-1)?.[0] !== job.state) job.log.push([job.state,Date.now()]);
  if (job.log.length > 16) job.log.splice(1,job.log.length - 16);
  return job;
}
// A job record without the answers it showed and without an approval.
const bare = ({answers,form,approved,revised,questions,held,...job}) => job;
// States that wait for the owner, so a connected phone gets an alert.
const waitsForOwner = ['questions','review','captcha','code','login'];
const resumeText = value => {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > maxText) throw new Error('Check the resume text.');
  return value;
};
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/cloud/')) return env.ASSETS.fetch(request);
    // Same-origin pages, and the owner's extension for its own few calls. No CORS
    // headers are ever returned, so another website cannot read an answer.
    const sent = request.headers.get('origin');
    const extension = /^chrome-extension:\/\/[a-p]{32}$/.test(sent ?? '') && /^\/cloud\/(?:pair|device|laptop\/.+)$/.test(url.pathname);
    const origin = extension ? url.origin : sent;
    // The owner's Gmail script is not a web page. Its own key guards this one path.
    const script = url.pathname === '/cloud/replies/report' && !sent;
    if ((origin && origin !== url.origin) || (!origin && !script && request.method !== 'GET')) return reply(403,{error:'Not allowed.'});
    const size = Number(request.headers.get('content-length') ?? (request.method === 'POST' ? Infinity : 0));
    if (!Number.isSafeInteger(size) || size < 0 || size > (url.pathname === '/cloud/pair' ? 1000 : script ? 20_000 : maxRequestBytes)) return reply(413,{error:'The request is too large.'});
    return env.QUEUE.get(env.QUEUE.idFromName('owner')).fetch(request);
  },
  // Rebuilds the public job list when it is old. It reads no applicant data. The
  // build address is a Worker secret, and without it this does nothing. After 12
  // hours without a new list it tries once a day, to protect the free build time.
  async scheduled(event,env) {
    if (!/^https:\/\/api\.cloudflare\.com\/client\/v4\/workers\/builds\/deploy_hooks\/[\w-]{8,100}$/.test(env.FEED_BUILD_HOOK ?? '')) return;
    const response = await env.ASSETS.fetch('https://assets.local/feed/index.json');
    const age = event.scheduledTime - Date.parse((await response.json()).refreshed);
    if (!(age >= 100 * 60_000) || (age > 12 * 3600_000 && new Date(event.scheduledTime).getUTCHours() > 1)) return;
    const started = await fetch(env.FEED_BUILD_HOOK,{method:'POST',redirect:'error'});
    if (!started.ok) throw new Error('The job list build did not start: ' + started.status);
  },
};

export class ApplyQueue {
  constructor(state,env) { this.storage = state.storage; this.env = env; }

  // One switch over every way an application can leave. Waiting work stays as it is.
  async stopped() { return Boolean(await this.storage.get('stopped')); }

  async list() { return [...(await this.storage.list({prefix:'job:'})).values()].sort((a,b) => b.at - a.at); }

  async device(request) {
    const key = request.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1];
    return key ? 'device:' + await digest(key) : '';
  }

  async authorized(request) {
    const device = await this.device(request);
    return Boolean(device && await this.storage.get(device));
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
      if (pathname.startsWith('/cloud/owner/')) {
        return ownerSignIn(request,this.env,this.storage,() => this.addDevice());
      }
      if (method === 'POST' && pathname === '/cloud/pair') {
        const now = Date.now(), tries = (await this.storage.get('tries') ?? []).filter(at => at > now - 3_600_000);
        if (tries.length >= 20) return reply(429,{error:'Too many attempts. Try again in an hour.'});
        await this.storage.put('tries',[...tries,now]);
        const key = await this.pair((await request.json()).code);
        return key ? reply(200,{key}) : reply(403,{error:'This code is wrong or already used.'});
      }
      if (pathname === '/cloud/replies/report') return await this.reportReplies(request);
      if (!await this.authorized(request)) return reply(401,{error:'Connect this device again.'});
      if (method === 'GET' && pathname === '/cloud/jobs') {
        const jobs = await this.list();
        return reply(200,{jobs,usage:usage(await this.storage.list({prefix:'sent:'}),jobs,Date.now()),stopped:await this.stopped(),laptop:await this.storage.get('laptop') ?? 0,past:await this.storage.get('past:turn') ?? 0});
      }
      if (method === 'POST' && pathname === '/cloud/board') {
        const input = await request.json();
        return validBoard(input) ? reply(200,{jobs:await fetchBoard(input)}) : reply(400,{error:'Invalid company page.'});
      }
      if (method === 'POST' && pathname === '/cloud/posting') {
        const {url} = await request.json();
        return cloudTarget(url) ? reply(200,{posting:await fetchPosting(url)}) : reply(400,{error:'Invalid job link.'});
      }
      if (method === 'POST' && pathname === '/cloud/questions') {
        const input = await request.json();
        return validBoard(input) && input.provider === 'greenhouse' && validIds(input.ids) ? reply(200,{forms:await fetchQuestions(input,input.ids)}) : reply(400,{error:'Invalid company page.'});
      }
      if (method === 'POST' && pathname === '/cloud/link') {
        const code = secret().slice(0,20);
        await this.storage.put('link',{hash:await digest(code),until:Date.now() + 600_000});
        return reply(200,{code});
      }
      if (method === 'POST' && pathname === '/cloud/jobs') return await this.add(await request.json());
      if (pathname === '/cloud/history' && method === 'GET') return reply(200,{past:await this.storage.get('past') ?? [],turn:await this.storage.get('past:turn') ?? 0});
      if (pathname === '/cloud/history' && method === 'POST') return await this.addHistory((await request.json()).rows);
      if (pathname === '/cloud/history' && method === 'DELETE') { await this.saveHistory([]); return reply(200,{}); }
      if (pathname === '/cloud/history/remove' && method === 'POST') {
        const {id} = await request.json(), past = await this.storage.get('past') ?? [];
        await this.saveHistory(past.filter(entry => entryId(entry) !== id));
        return reply(200,{});
      }
      if (pathname === '/cloud/replies' && method === 'GET') {
        const [on,checked,rows] = await Promise.all(['replies:key','replies:at','replies'].map(name => this.storage.get(name)));
        return reply(200,{on:Boolean(on),checked:checked ?? 0,replies:(rows ?? []).filter(row => !row.done)});
      }
      if (pathname === '/cloud/replies/key' && method === 'POST') {
        // One script at a time. A new key ends the old one.
        const key = secret();
        await this.storage.put('replies:key',await digest(key));
        await this.storage.delete('replies:at');
        return reply(200,{key});
      }
      if (pathname === '/cloud/replies/key' && method === 'DELETE') { await this.storage.delete(['replies:key','replies:at','replies']); return reply(200,{}); }
      if (pathname === '/cloud/replies/done' && method === 'POST') {
        const {id} = await request.json();
        await this.storage.put('replies',(await this.storage.get('replies') ?? []).map(row => row.id === id ? {...row,done:true} : row));
        return reply(200,{});
      }
      if (pathname === '/cloud/stop' && method === 'POST') {
        const {stopped} = await request.json();
        if (typeof stopped !== 'boolean') return reply(400,{error:'Invalid request.'});
        await (stopped ? this.storage.put('stopped',Date.now()) : this.storage.delete('stopped'));
        if (!stopped) await this.wake(Date.now() + grace);
        return reply(200,{stopped});
      }
      if (pathname === '/cloud/auto/pause' && method === 'POST') return await this.pauseAuto((await request.json()).paused);
      if (pathname === '/cloud/auto' && method === 'GET') return reply(200,await this.autoStatus());
      if (pathname === '/cloud/auto' && method === 'POST') return await this.setAuto(await request.json());
      if (pathname === '/cloud/auto/preview' && method === 'POST') return reply(200,await this.preview(await request.json()));
      if (pathname === '/cloud/auto/skip' && method === 'POST') return await this.skip((await request.json()).key);
      if (pathname === '/cloud/alerts') {
        const own = (await this.device(request)).replace('device:','alert:');
        if (method === 'GET') return reply(200,{key:(await pushKeys(this.storage)).open,on:Boolean(await this.storage.get(own))});
        if (method === 'DELETE') { await this.storage.delete(own); return reply(200,{}); }
        const address = method === 'POST' && pushAddress((await request.json()).address);
        if (!address) return reply(400,{error:'This browser’s alert service is not supported.'});
        await this.storage.put(own,{address,site:new URL(request.url).origin});
        return reply(200,{});
      }
      if (method === 'POST' && pathname === '/cloud/laptop/next') return reply(200,await this.nextForLaptop());
      const reported = method === 'POST' && pathname.match(/^\/cloud\/laptop\/([a-f\d-]{36})$/)?.[1];
      if (reported) return await this.reportFromLaptop(reported,await request.json());
      if (method === 'DELETE' && pathname === '/cloud/device') { const own = await this.device(request); await this.storage.delete([own,own.replace('device:','alert:')]); return reply(200,{}); }
      // A lost phone keeps its key until another connected device removes it.
      if (method === 'DELETE' && pathname === '/cloud/devices') {
        const own = (await this.device(request)).slice('device:'.length), rows = [...await this.storage.list({prefix:'device:'}),...await this.storage.list({prefix:'alert:'})];
        const gone = rows.map(([key]) => key).filter(key => !key.endsWith(':' + own));
        if (gone.length) await this.storage.delete(gone);
        return reply(200,{removed:gone.filter(key => key.startsWith('device:')).length});
      }
      const approved = method === 'POST' && pathname.match(/^\/cloud\/jobs\/([a-f\d-]{36})\/approve$/)?.[1];
      if (approved) return await this.approve(approved,(await request.json()).form);
      const answering = method === 'POST' && pathname.match(/^\/cloud\/jobs\/([a-f\d-]{36})\/answer$/)?.[1];
      if (answering) return await this.answer(answering,(await request.json()).answers);
      const id = pathname.match(/^\/cloud\/jobs\/([a-f\d-]{36})$/)?.[1];
      if (method === 'DELETE' && id) {
        const job = await this.storage.get('job:' + id);
        if (['running','submitting'].includes(job?.state)) return reply(409,{error:'This application is in progress.'});
        await this.storage.delete(['job:' + id,'data:' + id,'review:' + id]);
        return reply(200,{});
      }
      return reply(404,{error:'Not found.'});
    } catch (error) { return reply(400,{error:error instanceof SyntaxError ? 'Invalid request.' : String(error.message).slice(0,200)}); }
  }

  async wake(at) {
    const planned = await this.storage.getAlarm();
    if (planned === null || planned > at) await this.storage.setAlarm(at);
  }

  // An alert must never change or delay the outcome of an application.
  async alert() {
    try {
      const devices = await this.storage.list({prefix:'alert:'});
      if (!devices.size) return;
      const keys = await pushKeys(this.storage);
      await Promise.all([...devices].map(async ([name,device]) => {
        try { if (await wakeDevice(device,keys)) await this.storage.delete(name); } catch { /* Try again with the next alert. */ }
      }));
    } catch { /* The list on the site still shows it. */ }
  }

  async add(input) {
    const [status,body] = await this.enqueue(input);
    return reply(status,body);
  }

  // Jobs the owner applied to before, with this service or another tool.
  async saveHistory(list) { await this.storage.put({past:list,'past:turn':Date.now()}); }
  async addHistory(rows) {
    if (!Array.isArray(rows) || rows.length > historyLimit) return reply(400,{error:'Import up to ' + historyLimit + ' applications.'});
    const {list,added} = mergeHistory(await this.storage.get('past') ?? [],rows);
    if (list.length > historyLimit) return reply(400,{error:'The list can hold ' + historyLimit + ' applications.'});
    if (added) await this.saveHistory(list);
    return reply(200,{added,total:list.length});
  }
  async remember(job,state) {
    const date = new Date().toISOString().slice(0,10), title = job.title === linkTitle ? '' : job.title;
    const {list,added} = mergeHistory(await this.storage.get('past') ?? [],[{company:job.company,title,key:job.key,date,source:state==='unconfirmed'?'Submission unverified':'1-tap Apply'}]);
    if (added) await this.saveHistory(list.slice(0,historyLimit));
  }
  async appliedBefore() {
    const running = (await this.list()).filter(job => active(job.state) && job.title !== linkTitle).map(({company,title,key}) => ({company,title,key,date:'',source:'1-tap Apply'}));
    return matcher([...running,...await this.storage.get('past') ?? []]);
  }

  async reportReplies(request) {
    const key = request.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1], saved = await this.storage.get('replies:key');
    if (!key || !saved || await digest(key) !== saved) return reply(401,{error:'Connect Gmail alerts again.'});
    if (request.method === 'GET') {
      const jobs = (await this.list()).filter(job => ['submitted','unconfirmed'].includes(job.state));
      const names = [...jobs,...await this.storage.get('past') ?? []].map(entry => entry.company).filter(name => name && name !== 'Unknown company');
      return reply(200,{companies:[...new Set(names)].slice(0,1500)});
    }
    if (request.method !== 'POST') return reply(404,{error:'Not found.'});
    const now = Date.now(), all = readReplies((await request.json()).replies,now), rows = all.filter(row => !isReceipt(row));
    const next = {'replies:at':now};
    const jobs = await this.list();
    for (const row of all.filter(isReceipt)) {
      const job = receiptFor(jobs,row,companyNames);
      if (job) { job.mailed = row.at; next['job:' + job.id] = job; }
    }
    const known = await this.storage.get('replies') ?? [];
    if (rows.length) next.replies = mergeReplies(known,rows);
    await this.storage.put(next);
    if (rows.length && next.replies.some(row => !known.some(old => old.id === row.id))) await this.alert();
    return reply(200,{});
  }

  async enqueue(input, extra = {}) {
    const {target,job,data} = validateRequest(input);
    if (await this.stopped()) return stoppedReply;
    const review = data.reviewedDocuments ? await reviewedDigest(data) : null;
    const jobs = await this.list(), now = Date.now();
    if (await this.storage.get('sent:' + target.key) || jobs.some(item => item.key === target.key && active(item.state)))
      return [409,{error:'You already applied to this job, or it is in progress.'}];
    // The same posting is never sent twice. The same title at the same company
    // needs the owner's second look, and auto-apply leaves it alone.
    const before = (await this.appliedBefore())({key:target.key,company:job.company,title:job.title === linkTitle ? '' : job.title});
    if (before && (before.kind === 'same' || !input.again)) return [409,{error:(before.kind === 'same' ? 'You already applied to this job' : 'You already applied to a job with this title at ' + job.company) +
      (before.entry.date ? ' on ' + before.entry.date : '') + ' (' + before.entry.source + ').',past:before}];
    if (jobs.filter(item => item.held || ['queued','review'].includes(item.state)).length >= queueLimit) return [429,{error:'The queue is full. Try again later.'}];
    const full = limitReached(await this.storage.list({prefix:'sent:'}),jobs,now);
    if (full) return [429,{error:full}];
    const old = jobs.filter(item => item.key === target.key), id = crypto.randomUUID();
    // A retry after answering questions must send exactly the reviewed files.
    // The first outcome destroyed all file bytes. Only a private digest remains.
    for (const item of old) if (item.reviewedDocuments && (!review ||
        (['questions','repeat'].includes(item.state) && review !== await this.storage.get('review:' + item.id))))
      return [409,{error:'Use the original reviewed documents or remove this unsent attempt before starting a new review.'}];
    if (extra.auto && !currentAuto(await this.storage.get('auto'),extra.autoRevision))
      return [409,{error:'Auto-apply settings changed.'}];
    if (old.length) await this.storage.delete(old.flatMap(item => ['job:' + item.id,'data:' + item.id,'review:' + item.id]));
    const laptop = ['lever','workday'].includes(target.provider);
    const record = {id,key:target.key,...job,...extra,...(extra.auto && data.showForm && {ask:true}),...(input.again && {again:true}),...(laptop && {laptop}),state:'queued',at:now,updated:now};
    await this.storage.put({['data:' + id]:data,['job:' + id]:logged(record),...(review && {['review:' + id]:review})});
    await this.wake(laptop ? now + day : Math.max(now + grace,(await this.storage.get('last') ?? 0) + spacing));
    return [202,{job:record}];
  }

  // The owner saw the completed form and approved exactly those answers. The form
  // is filled again, and Submit is pressed only if it ends up the same.
  async approve(id,form) {
    const job = await this.storage.get('job:' + id);
    if (job?.state !== 'review') return reply(409,{error:'This application already moved on.'});
    if (typeof form !== 'string' || form !== job.form) return reply(409,{error:'This form changed. Check it again.'});
    return this.requeue(job,{approved:form});
  }

  // Answers for a form that waits with its reviewed files, from any paired device.
  async answer(id,answers) {
    const job = await this.storage.get('job:' + id), data = await this.storage.get('data:' + id);
    if (job?.state !== 'questions' || !job.held || !data) return reply(409,{error:'This application already moved on.'});
    if (!answersAll(answers,job.questions)) return reply(400,{error:'Answer every question.'});
    return this.requeue(job,{},{...data,answers:newerAnswers(answers,data.answers)});
  }

  async requeue(job,extra,data) {
    const now = Date.now();
    if (job.updated < now - day) { await this.finish(job,'expired'); return reply(409,{error:'This form waited more than 24 hours and was deleted. Apply again.'}); }
    if (await this.stopped()) return reply(...stoppedReply);
    const before = (await this.appliedBefore())({key:job.key,company:job.company,title:''}), sent = await this.storage.list({prefix:'sent:'});
    if (sent.has('sent:' + job.key) || before?.kind === 'same') return reply(409,{error:'You already applied to this job.'});
    const full = limitReached(sent,await this.list(),now);
    if (full) return reply(429,{error:full});
    // From here the owner's own decision counts, not the Auto-apply plan that found the job.
    const record = {...bare(job),...extra,owner:true,state:'queued',at:now,updated:now};
    await this.storage.put({['job:' + job.id]:logged(record),...(data && {['data:' + job.id]:data})});
    await this.wake(Math.max(now + 1000,(await this.storage.get('last') ?? 0) + spacing));
    return reply(202,{job:record});
  }

  // The owner's extension asks for one job at a time.
  async nextForLaptop() {
    const now = Date.now();
    await this.storage.put('laptop',now);
    if (await this.stopped()) return {job:null};
    const jobs = (await this.list()).filter(job => job.laptop);
    if (jobs.some(job => ['running','submitting'].includes(job.state) && job.updated > now - laptopTurn)) return {job:null};
    const job = jobs.filter(item => item.state === 'queued' && item.at <= now - grace).at(-1);
    if (!job) return {job:null};
    const data = await this.storage.get('data:' + job.id);
    if (!data) { await this.finish(job,'unavailable'); return {job:null}; }
    await this.storage.put('job:' + job.id,logged({...job,state:'running',updated:now}));
    await this.wake(now + laptopTurn);
    return {job:{id:job.id,url:job.url,title:job.title,company:job.company},data};
  }

  async reportFromLaptop(id,input) {
    const job = await this.storage.get('job:' + id), report = job?.laptop && laptopReport(input,job.state);
    if (!report) return reply(409,{error:'This job already moved on.'});
    if (job.title === linkTitle && report.name?.trim()) job.title = report.name.trim();
    if (report.state === 'submitting') {
      if (await this.stopped()) { await this.finish(job,'manual',{stopped:true}); return reply(409,{error:'This job already moved on.'}); }
      await this.storage.put({['sent:' + job.key]:Date.now(),['job:' + id]:logged({...job,state:'submitting',updated:Date.now()})});
      return reply(200,{});
    }
    if (report.state === 'submitted') await this.storage.put('sent:' + job.key,Date.now());
    if (['changed','invalid','captcha','code'].includes(report.state)) await this.storage.delete('sent:' + job.key);
    await this.finish(job,report.state,report.questions && {questions:report.questions});
    return reply(200,{});
  }

  // Auto-apply. The owner turns it on after seeing which jobs match. Until it is
  // turned off, the resume and answers stay in this private storage.
  async autoStatus() {
    const auto = await this.storage.get('auto');
    if (!auto?.on) return {on:false};
    const {on,revision,todo,due,paused,tally,failed,checked,ask,...rules} = auto, {jobs,repeats} = await this.open(await this.storage.get('auto:found') ?? []);
    const scores = (await this.storage.get('auto:scores'))?.rows ?? {}, held = await this.talking(rules), runs = await this.storage.get('auto:runs') ?? [], recent = await this.recentNames(rules);
    const waits = job => !held(job.company) && [...companyNames(job.company)].some(name => recent.has(name));
    const next = jobs.filter(job => !held(job.company) && !waits(job) && !(rules.minMatch && Object.hasOwn(scores,job.key) && !(scores[job.key] >= rules.minMatch)));
    return {...rules,on:true,paused:!activeAuto(auto),ask:ask !== false,checked:checked ?? 0,failed:failed ?? [],repeats,
      next:next.slice(0,50).map(job => ({...job,...(Number.isFinite(scores[job.key]) && {match:scores[job.key]})})),
      held:[...new Set(jobs.filter(job => held(job.company)).map(job => job.company))],waiting:[...new Set(jobs.filter(waits).map(job => job.company))],runs:runs.slice(0,10),week:await this.autoWeek()};
  }
  // What Auto-apply did in the last 7 days, from the actual records.
  async autoWeek() {
    const rows = (await this.list()).filter(job => job.auto && job.at > Date.now() - week), count = (...names) => rows.filter(job => names.includes(job.state)).length;
    const mailed = rows.filter(job => job.mailed && job.state !== 'submitted').length;
    return {started:rows.length,confirmed:count('submitted') + mailed,unconfirmed:rows.filter(job => !job.mailed && ['unconfirmed','submitting'].includes(job.state)).length,waiting:count('review','questions','queued','running')};
  }
  // Companies with a recent interview, assessment or offer, from reply alerts or the Tracker.
  async talking({hold = []}) {
    const replies = (await this.storage.get('replies') ?? []).filter(row => talkingKinds.includes(row.kind) && row.at > Date.now() - 30 * day).map(row => row.company);
    const names = new Set([...hold,...replies].flatMap(name => [...companyNames(name)]));
    return company => [...companyNames(company)].some(name => names.has(name));
  }
  // Compares the approved resume text with descriptions, newest jobs first. A failed
  // read is not remembered, so the next check tries it again.
  async score(jobs,text,limit = scoreBatch) {
    if (!text) return {};
    const id = await digest(text), saved = await this.storage.get('auto:scores'), rows = saved?.id === id ? {...saved.rows} : {}, bodies = new Map();
    // An Ashby list holds every description, so it is downloaded once.
    const get = async (url,options) => { if (!bodies.has(url)) bodies.set(url,fetch(url,options)); return (await bodies.get(url)).clone(); };
    const fresh = jobs.filter(job => !Object.hasOwn(rows,job.key)).slice(0,limit);
    for (const job of fresh) {
      try {
        const posting = await fetchPosting(job.url,get);
        rows[job.key] = posting?.description ? scoreResume(text,posting.description,job.title).score : null;
      } catch { /* Not scored yet. */ }
    }
    return Object.fromEntries(Object.entries(rows).slice(-400));
  }

  // Leaves out anything already tried, skipped, sent or in the list.
  async open(found) {
    const [tried,sent] = await Promise.all(['tried:','sent:'].map(prefix => this.storage.list({prefix})));
    const listed = new Set((await this.list()).map(job => job.key));
    const check = await this.appliedBefore(), repeats = [];
    const jobs = found.filter(job => {
      if (tried.has('tried:' + job.key) || sent.has('sent:' + job.key) || listed.has(job.key)) return false;
      const before = check(job);
      if (before) repeats.push({key:job.key,title:job.title,company:job.company,read:job.read,date:before.entry.date,source:before.entry.source});
      return !before;
    }).sort((a,b) => b.posted.localeCompare(a.posted));
    return {jobs,repeats:repeats.slice(0,50)};
  }

  async check(companies,rules) {
    const found = [], failed = [], tally = {}, now = Date.now();
    await Promise.all(companies.map(async company => {
      try {
        const jobs = await fetchBoard(company);
        if (!jobs) throw new Error('closed');
        for (const row of jobs) {
          const {job,why} = checkJob(row,company,rules,now);
          if (job) found.push(job);
          else if (why !== 'role') tally[why] = (tally[why] ?? 0) + 1;
        }
      } catch { failed.push(company.name); }
    }));
    return {found,failed,tally};
  }

  async preview(input) {
    const rules = validateRules(input), {found,failed} = await this.check(rules.companies,rules);
    const {jobs,repeats} = await this.open(found), held = await this.talking(rules), recent = await this.recentNames(rules);
    const waits = job => !held(job.company) && [...companyNames(job.company)].some(name => recent.has(name));
    const free = jobs.filter(job => !held(job.company) && !waits(job)), scores = await this.score(free,resumeText(input.text),Math.min(12,48 - rules.companies.length));
    const low = job => rules.minMatch && Object.hasOwn(scores,job.key) && !(scores[job.key] >= rules.minMatch);
    return {jobs:free.filter(job => !low(job)).slice(0,50).map(job => ({...job,...(Number.isFinite(scores[job.key]) && {match:scores[job.key]})})),
      low:free.filter(low).length,held:[...new Set(jobs.filter(job => held(job.company)).map(job => job.company))],waiting:[...new Set(jobs.filter(waits).map(job => job.company))],repeats,failed};
  }

  async setAuto(input) {
    const now = Date.now(), auto = await this.storage.get('auto');
    if (input.on === false) {
      await this.storage.delete(['auto','auto:data','auto:found','auto:scores','auto:runs']);
      await this.dropAuto();
      return reply(200,{on:false});
    }
    // A saved change on one device must not turn a stopped service on again.
    if (input.update && !auto?.on) return reply(409,{error:'Auto-apply is off.'});
    const {person,facts,answers,resume} = input, text = resumeText(input.text), rules = validateRules(input), employers = validateEmployers(input.employers,rules.companies);
    validateRequest({url:'https://job-boards.greenhouse.io/example/jobs/1',title:'x',company:'x',canada:true,person,facts,answers,resume});
    if (rules.minMatch && !text) return reply(400,{error:'Save your resume in Profile to use a lowest match.'});
    await this.storage.put({auto:{on:true,revision:crypto.randomUUID(),...(input.update && !activeAuto(auto) && {paused:true}),...rules,todo:rules.companies,failed:[],checked:auto?.checked ?? 0,due:now + grace},'auto:data':{person,facts,answers,resume,employers,...(text && {text})},'auto:found':[]});
    // Waiting work was prepared from the old settings and can no longer run.
    // Release it, as a pause does, so the new plan can choose those jobs again.
    await this.dropAuto(true);
    await this.wake(now + grace);
    return reply(200,await this.autoStatus());
  }

  // Waiting auto-apply jobs. With "again" they can be chosen later, and forms that
  // already wait for the owner stay. Turning it off also deletes those forms. A job
  // the owner approved is theirs and goes on.
  async dropAuto(again) {
    const waiting = (await this.list()).filter(job => job.auto && !job.approved && (job.state === 'queued' ? !again || !job.owner : !again && (job.state === 'review' || job.held)));
    if (waiting.length) await this.storage.delete(waiting.flatMap(job => ['job:' + job.id,'data:' + job.id,...(again ? ['tried:' + job.key] : [])]));
  }
  // A pause keeps the settings and the stored resume. Nothing is checked or sent.
  async pauseAuto(paused) {
    const auto = await this.storage.get('auto'), now = Date.now();
    if (typeof paused !== 'boolean') return reply(400,{error:'Invalid request.'});
    if (!auto?.on) return reply(409,{error:'Auto-apply is off.'});
    await this.storage.put('auto',{...auto,paused,revision:crypto.randomUUID(),todo:auto.companies,due:now + grace});
    if (paused) await this.dropAuto(true);
    else await this.wake(now + grace);
    return reply(200,await this.autoStatus());
  }

  async skip(key) {
    if (typeof key !== 'string' || key.length > 200 || !/^(?:greenhouse|ashby):[\w.-]+:[\w-]+$/.test(key)) return reply(400,{error:'Invalid job.'});
    if (!await this.storage.get('tried:' + key)) await this.storage.put('tried:' + key,{at:Date.now()});
    return reply(200,{});
  }

  // One short step of a check. Returns when the next step is due.
  async autoStep() {
    const auto = await this.storage.get('auto'), now = Date.now();
    if (!activeAuto(auto)) return 0;
    if (auto.due > now + 500) return auto.due;
    const todo = auto.todo?.length ? auto.todo : auto.companies, batch = todo.slice(0,checkBatch), rest = todo.slice(checkBatch);
    const fresh = !auto.todo?.length || todo.length === auto.companies.length, {found,failed,tally} = await this.check(batch,auto);
    // The owner may have changed or stopped auto-apply during the requests.
    const all = [...(fresh ? [] : await this.storage.get('auto:found') ?? []),...found].slice(0,300);
    const current = await this.storage.get('auto');
    if (!currentAuto(current,auto.revision) || current.due !== auto.due)
      return activeAuto(current) ? current.due : 0;
    const sum = {...(fresh ? {} : auto.tally)};
    for (const [why,count] of Object.entries(tally)) sum[why] = (sum[why] ?? 0) + count;
    const next = {...auto,tally:sum,todo:rest,failed:[...(fresh ? [] : auto.failed ?? []),...failed],due:rest.length ? now + 2000 : now + checkEvery,...(!rest.length && {checked:now})};
    await this.storage.put({auto:next,'auto:found':all});
    if (!rest.length) {
      const run = await this.autoQueue(next,all);
      if (run) await this.storage.put('auto:runs',[{at:now,...run,...sum},...await this.storage.get('auto:runs') ?? []].slice(0,runLimit));
    }
    return next.due;
  }

  // Companies inside the owner's waiting time. Any application counts, also one sent
  // by hand or with another tool. A job that closed or never opened does not.
  async recentNames({companyDays = companyDefault}) {
    const from = Date.now() - companyDays * day;
    return new Set([...(await this.list()).filter(job => job.at > from && !['closed','unavailable','expired'].includes(job.state)),
      ...(await this.storage.get('past') ?? []).filter(entry => entry.date && Date.parse(entry.date) > from)].flatMap(entry => [...companyNames(entry.company)]));
  }

  async autoQueue(auto,found) {
    const saved = await this.storage.get('auto:data'), now = Date.now();
    if (!saved) return;
    const {employers = {},text = '',...data} = saved;
    const past = [...(await this.storage.list({prefix:'tried:'})).values()].filter(item => item.company && item.at > now - day);
    const recent = await this.recentNames(auto);
    let left = auto.perDay - past.length;
    const held = await this.talking(auto), {jobs,repeats = []} = await this.open(found), run = {found:jobs.length,queued:0,repeats:repeats.length,held:0,low:0,company:0};
    const free = jobs.filter(job => !held(job.company) || !++run.held);
    const scores = auto.minMatch ? await this.score(free,text) : {};
    // Auto-apply may have been stopped while descriptions were read.
    if (!currentAuto(await this.storage.get('auto'),auto.revision)) return;
    if (auto.minMatch) await this.storage.put('auto:scores',{id:await digest(text),rows:scores});
    for (const {key,url,title,company,canada} of free) {
      if (auto.minMatch && !Object.hasOwn(scores,key)) continue;
      if (auto.minMatch && !(scores[key] >= auto.minMatch)) { run.low++; continue; }
      if (left <= 0) continue;
      const names = [...companyNames(company)];
      if (names.some(name => recent.has(name))) { run.company++; continue; }
      const mark = {at:now,company};
      // A pause or stop during this loop ends it.
      const current = await this.storage.get('auto');
      if (!currentAuto(current,auto.revision)) break;
      const [status] = await this.enqueue({url,title,company,canada,...data,answers:answersAt(employers,key,data.answers),...(auto.ask !== false && {showForm:true})},{auto:true,autoRevision:auto.revision,...(Number.isFinite(scores[key]) && {match:scores[key]})});
      if (status === 429) break;
      // A refused repeat is not marked. If the first job closes, this one gets its turn.
      if (status === 202) { await this.storage.put('tried:' + key,mark); for (const name of names) recent.add(name); left--; run.queued++; }
    }
    return run;
  }

  // The resume and answers leave storage with the first outcome, whatever it is.
  async finish(job,state,extra = {}) {
    await this.storage.put('job:' + job.id,logged({...bare(job),...extra,state:Object.hasOwn(states,state) ? state : 'unavailable',updated:Date.now()}));
    await this.storage.delete(['data:' + job.id,...(job.reviewedDocuments && !['questions','repeat'].includes(state) ? ['review:' + job.id] : [])]);
    if (['submitted','unconfirmed'].includes(state)) await this.remember(job,state);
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
      if (job.laptop && ['running','submitting'].includes(job.state) && job.updated > now - laptopTurn) continue;
      // An interrupted attempt may have reached the employer. Never repeat it.
      if (job.state === 'submitting') await this.finish(job,'unconfirmed');
      else if (job.state === 'running') await this.finish(job,'unavailable');
      else if (job.state === 'queued' && job.at < now - (job.laptop ? laptopWait : 2 * day)) await this.finish(job,'expired');
      // A form that waits for the owner keeps the resume and answers, so it waits one day only.
      else if (job.state === 'review' || job.held) { if (job.updated <= now - day) await this.finish(job,'expired'); else await this.wake(job.updated + day); }
      else if (!active(job.state) && job.updated < now - 30 * day) await this.storage.delete(['job:' + job.id,'review:' + job.id]);
    }
    // Stopped: only the clean-up above runs. Turning it on again sets a new alarm.
    if (await this.stopped()) { if ((await this.list()).length) await this.wake(now + day); return; }
    const job = (await this.list()).filter(item => item.state === 'queued' && !item.laptop).at(-1);
    if (job) {
      const wait = await this.apply(job);
      if (wait) { await this.storage.setAlarm(Date.now() + wait); return; }
    }
    let due = 0;
    try { due = await this.autoStep(); }
    catch { due = Date.now() + 3_600_000; }
    const left = await this.list();
    if (due) await this.wake(Math.max(due,Date.now() + 1000));
    if (left.some(item => item.laptop && ['running','submitting'].includes(item.state))) await this.wake(Date.now() + laptopTurn);
    if (left.some(item => item.state === 'queued' && !item.laptop)) await this.wake(Date.now() + spacing);
    else if (left.length) await this.wake(Date.now() + day);
  }

  async repeatTitle(job) {
    if (job.title === linkTitle) return false;
    return Boolean(matcher(await this.storage.get('past') ?? [])({company:job.company,title:job.title,key:job.key}));
  }

  async apply(job) {
    const data = await this.storage.get('data:' + job.id);
    if (!data) { await this.finish(job,'unavailable'); return 0; }
    await this.storage.put('job:' + job.id,logged({...job,state:'running',updated:Date.now()}));
    await this.storage.put('last',Date.now());
    let session, state = 'unavailable', extra = {}, pressed = false;
    const planned = job.auto && !job.owner;
    try {
      if (planned && !currentAuto(await this.storage.get('auto'),job.autoRevision)) {
        await this.finish(job,'manual',{stopped:true});
        return 0;
      }
      const first = await this.run('prepare',data,{timeout:110_000,keepAlive:60_000});
      session = first.session;
      if (planned && !currentAuto(await this.storage.get('auto'),job.autoRevision)) {
        await this.finish(job,'manual',{stopped:true});
        return 0;
      }
      if (first.busy) {
        await this.storage.put('job:' + job.id,logged({...job,state:'queued',updated:Date.now()}));
        return Math.min(Math.max(first.busy,21) * 1000,6 * 3_600_000);
      }
      state = first.result?.state ?? 'unavailable';
      // Preparation never clicks Submit. A malformed first result cannot be a receipt.
      if (state === 'submitted' || active(state)) state = 'changed';
      const stamp = data.reviewedDocuments && first.result?.stamp;
      if (data.reviewedDocuments && state === 'ready' && !/^[a-f0-9]{64}$/.test(stamp ?? '')) state = 'changed';
      const name = first.result?.name;
      if (job.title === linkTitle && typeof name === 'string' && name) job.title = name;
      if (state === 'questions') extra = {questions:first.result.questions};
      // A pasted link has no title until its form opens. Stop before Submit.
      else if (state === 'ready' && !job.again && (await this.repeatTitle(job))) state = 'repeat';
      if (state === 'questions' && data.showForm && !extra.questions.some(item => item.type === 'file')) {
        const now = Date.now();
        await this.storage.put('job:' + job.id,logged({...bare(job),...extra,held:true,state,updated:now}));
        await this.wake(now + day);
        await this.alert();
        return 0;
      }
      if (state === 'ready' && data.showForm) {
        const answers = completedForm(first.result.answers), form = answers && await digest(JSON.stringify(answers));
        if (!form) state = 'changed';
        else if (job.approved !== form) {
          const now = Date.now();
          await this.storage.put('job:' + job.id,logged({...bare(job),...(job.approved && {revised:true}),answers,form,state:'review',updated:now}));
          await this.wake(now + day);
          await this.alert();
          return 0;
        }
      }
      if (state === 'ready') {
        // Record the attempt before Submit is pressed, so a crash cannot repeat it.
        if (await this.stopped()) { await this.finish(job,'manual',{stopped:true}); return 0; }
        pressed = true; state = 'unconfirmed';
        await this.storage.put({['sent:' + job.key]:Date.now(),['job:' + job.id]:logged({...job,state:'submitting',updated:Date.now()})});
        // Stop even if permission changed during the durable reservation.
        // Only here do we know dispatch never began. Once run starts, keep
        // its receipt or uncertainty regardless of later owner controls.
        if (await this.stopped() || planned && !currentAuto(await this.storage.get('auto'),job.autoRevision)) {
          await this.storage.delete('sent:' + job.key);
          await this.finish(job,'manual',{stopped:true});
          return 0;
        }
        const second = await this.run('submit',{provider:data.provider,url:data.url,...(stamp && {stamp})},{timeout:60_000,sessionId:session,targetId:first.target});
        state = second.result?.state ?? 'unconfirmed';
        if (state==='submitted') {
          const receipt=second.result.confirmation, target=cloudTarget(job.url);
          if (target && target.key===job.key && receipt?.provider===target.provider && receipt.url===target.url &&
              receipt.provider===data.provider && receipt.url===data.url && Object.keys(receipt).length===2)
            extra={evidence:target.provider+'-receipt'};
          else state='unconfirmed';
        } else if (!['unconfirmed','invalid','captcha','code','login','refused','changed'].includes(state)) state='unconfirmed';
        if(second.result?.clicked && ['invalid','captcha','code','login'].includes(state)) extra={attempted:true};
        // Keep the duplicate guard if a challenge appeared after the click.
        if (!second.result?.clicked && ['changed','invalid','captcha','code','login'].includes(state)) await this.storage.delete('sent:' + job.key);
      }
    } catch { state = pressed ? 'unconfirmed' : 'unavailable'; }
    finally {
      if (session) try { await this.env.BROWSER.closeSession(session); } catch { /* It closes itself when idle. */ }
    }
    await this.finish(job,state,extra);
    if (waitsForOwner.includes(state)) await this.alert();
    return 0;
  }
}
