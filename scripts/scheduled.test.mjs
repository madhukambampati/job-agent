import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refresh } from './refresh.mjs';
import { sources } from './sources.mjs';
import { prepareWorkerFeed, restoreDeployed } from './deployed-feed.mjs';
import worker from '../cloud/worker.mjs';
import { workerOrigin } from './origin.mjs';
import { spawnSync } from 'node:child_process';

const iso = hours => new Date(Date.UTC(2026, 11, 13, hours)).toISOString();
const fixture = async t => {
  const folder = await mkdtemp(join(tmpdir(), 'ck-scheduled-'));
  t.after(() => rm(folder, { recursive:true, force:true }));
  await writeFile(join(folder, 'index.json'), '{"segments":{}}');
  return folder;
};
const read = async folder => JSON.parse(await readFile(join(folder, 'index.json')));
const sourceSet = sources.slice(0,2);
const data = (url, hour = 0) => url === sources[0].endpoint ? Response.json({ jobs:[{
  id:1, title:'Engineer', company_name:'Example', url:'https://remotive.com/jobs/1',
  publication_date:iso(0), candidate_required_location:'Canada', description:'Test description',
}] }) : Response.json([
  { legal:'link back and mention Remote OK as a source' },
  { id:2, position:'QA', company:'Example', url:'https://remoteok.com/jobs/2', date:iso(hour), description:'Test description' },
  { id:3, position:'Future', company:'Example', url:'https://remoteok.com/jobs/3', date:iso(23) },
]);

test('scheduled checks reuse slower providers and preserve real verification, posting and discovery times', async t => {
  const folder = await fixture(t);
  const options = { folder, scheduled:true, sourceSet };
  const initial = await refresh({ ...options, now:iso(1), fetcher:url => data(url) });
  assert.equal(initial.jobs.length,2);
  const unchanged = await refresh({ ...options, now:iso(2), fetcher:async () => assert.fail() });
  assert.equal(unchanged.unchanged,true);
  const calls = [];
  const { jobs } = await refresh({ ...options, now:iso(3), fetcher:async url => { calls.push(url); return data(url,2); } });
  assert.deepEqual(calls,[sources[1].endpoint]);
  assert.equal(jobs[0].firstDiscovered, iso(1));
  assert.equal(jobs[0].verified,iso(3));
  assert.equal(jobs[1].verified,iso(1));
  const feed = await read(folder);
  assert.equal(feed.newestPosted,iso(2));
  assert.deepEqual(feed.sourceChecks,{ 'Remote OK':iso(3), Remotive:iso(1) });
});

test('partial and complete outages preserve successful rows, old timestamps and Retry-After', async t => {
  const folder = await fixture(t);
  const options = { folder, scheduled:true, sourceSet };
  await refresh({ ...options, now:iso(1), fetcher:url => data(url) });
  const blocked = () => new Response(null,{ status:429, headers:{ 'Retry-After':'21600' } });
  await refresh({ ...options, now:iso(8), fetcher:async url => url === sources[0].endpoint ? data(url) : blocked() });
  const prior = await read(folder);
  assert.deepEqual(prior.failedSources,['Remote OK']);
  assert.equal(prior.sourceChecks['Remote OK'],iso(1));
  assert.equal(prior.retryAfter['Remote OK'],iso(14));
  const calls = [];
  for (const h of [10,14,16]) await refresh({ ...options, now:iso(h), fetcher:async url => { calls.push(url); return blocked(); } });
  assert.deepEqual(calls,[sources[1].endpoint,sources[0].endpoint]);
  const after = await read(folder);
  assert.equal(after.release,prior.release);
  assert.equal(after.refreshed,iso(8));
  assert.equal(after.retryAfter['Remote OK'],iso(20));
  assert.deepEqual(after.segments,prior.segments);
});

test('clean builds restore only complete public pages, ignore unsolicited URLs, and skip replayed requests', async t => {
  const folder = await fixture(t);
  const remote = await fixture(t);
  const { release } = await refresh({ folder:remote, now:iso(3), sourceSet, fetcher:url => data(url) });
  const manifest = await read(remote);
  let corrupt = true;
  const fetcher = async (url, options) => {
    assert.equal(options.redirect,'error');
    if (url === workerOrigin+'/feed/index.json') return Response.json(manifest);
    assert.equal(url,workerOrigin+'/feed/'+release+'/worldwide-1.json');
    const rows = JSON.parse(await readFile(join(remote,release,'worldwide-1.json')));
    if (corrupt) rows[0].title = 'Unexpected mutation';
    return Response.json(rows);
  };
  const config = { folder, fetcher, now:Date.parse(iso(4)) };
  await assert.rejects(restoreDeployed(config),/inconsistent/);
  assert.deepEqual(await read(folder),{segments:{}});
  manifest.segments.worldwide.unshift('../../outside');
  await assert.rejects(restoreDeployed(config),/Invalid worldwide page/);
  manifest.segments.worldwide.shift();
  corrupt = false;
  const requestFile = join(folder,'request.json');
  const calls = [];
  const build = (now, clean = folder) => prepareWorkerFeed({ ...config, folder:clean, now, requestFile, fetcher:async (url, init) => {
    if (url.startsWith(workerOrigin+'/feed/')) return fetcher(url,init);
    calls.push(url);
    return new Response(null,{ status:503 });
  }});
  await build(config.now); // no marker
  assert.deepEqual(calls,[]);
  assert.equal(JSON.parse(await readFile(join(folder,manifest.indexes.canada))).length,1);
  for (const [reason,requestedAt,now] of [
    ['replayed within the hour',iso(3),config.now-1000],
    ['future',new Date(config.now+1).toISOString(),config.now],
    ['exactly one hour old',new Date(Date.parse(iso(3))+1000).toISOString(),config.now+1000],
    ['expired with a list under 100 minutes old',new Date(Date.parse(iso(3))+1000).toISOString(),Date.parse(iso(3))+100*60_000-1],
  ]) {
    await writeFile(requestFile,JSON.stringify({requestedAt,failures:0}));
    await build(now);
    assert.deepEqual(calls,[],reason);
    assert.equal((await read(folder)).release,release);
  }
  // One millisecond newer than the snapshot and just within the hour.
  await writeFile(requestFile,JSON.stringify({requestedAt:new Date(Date.parse(iso(3))+1).toISOString(),failures:0}));
  await build(config.now);
  assert.deepEqual(calls,sources.slice(2).map(source => source.endpoint));
  assert.equal((await read(folder)).refreshed,iso(3));
  // Cloudflare's own schedule leaves no marker. The age of the list is enough.
  calls.length=0;
  await writeFile(requestFile,'{}');
  await build(Date.parse(iso(3))+100*60_000,await fixture(t));
  assert.deepEqual(calls,sources.slice(2).map(source => source.endpoint));
});

test('the Worker schedule starts a build only for an old list and a valid private address', async t => {
  const hook='https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/00000000-synthetic';
  const at=Date.parse('2026-12-31T04:17:00Z'),calls=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{calls.push([url,init.method]);return new Response(null,{status:url===hook?200:500});});
  const run=async (minutes,secret=hook,time=at)=>{
    calls.length=0;
    await worker.scheduled({scheduledTime:time},{FEED_BUILD_HOOK:secret,ASSETS:{fetch:async()=>Response.json({refreshed:minutes===null?null:new Date(time-minutes*60_000).toISOString()})}});
    return calls.length;
  };
  assert.equal(await run(100),1);assert.deepEqual(calls,[[hook,'POST']]);
  for(const minutes of [0,99,-60,null]) assert.equal(await run(minutes),0,String(minutes));
  for(const secret of [null,'','https://unrelated.example/deploy_hooks/00000000-synthetic',hook+'?x=1']) assert.equal(await run(300,secret),0);
  await assert.rejects(run(300,hook.slice(0,-1)),/did not start: 500/);
  // Repeated failures fall back to one attempt a day.
  assert.equal(await run(13*60),0);assert.equal(await run(13*60,hook,Date.parse('2026-12-31T00:17:00Z')),1);
});

test('default branch schedule skips recent snapshots, limits failed builds and writes only the request marker', async t => {
  const cwd = await fixture(t);
  const workflow = await readFile('.github/workflows/job-refresh.yml','utf8');
  const script = workflow.split("node <<'NODE'\n")[1].split('\n          NODE')[0];
  const run = async (minutes, failures=0, event='schedule') => {
    const ago = n => new Date(Date.now()-n*60000).toISOString();
    const marker = { requestedAt:ago(120), failures };
    const file = { sha:'example', content:Buffer.from(JSON.stringify(marker)).toString('base64') };
    await writeFile(join(cwd,'live.json'),JSON.stringify({ refreshed:ago(minutes), release:'a'.repeat(24) }));
    await writeFile(join(cwd,'file.json'),JSON.stringify(file));
    return spawnSync(process.execPath,['-e',script],{ cwd, env:{ GITHUB_EVENT_NAME:event } });
  };
  assert.equal((await run(50)).status,0);
  await assert.rejects(readFile(join(cwd,'request.json')), { code:'ENOENT' });
  assert.equal((await run(360,1)).status,1);
  assert.equal((await run(360,1,'workflow_dispatch')).status,0);
  const request = JSON.parse(await readFile(join(cwd,'request.json')));
  assert.equal(request.branch,'careerkit/migration');
  assert.equal(request.sha,'example');
  assert.equal(JSON.parse(Buffer.from(request.content,'base64')).failures,0);
  assert.equal((await run(100)).status,0);
});
