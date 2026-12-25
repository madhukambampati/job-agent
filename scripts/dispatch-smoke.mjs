// Exercise the packaged sender against a private, in-memory HTTP fixture.
// Only a temporary copy of the extension trusts this reserved .test origin.
// DNS resolution is disabled and every HTTP request is intercepted.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const partner = {
  origin:'https://hiring.example.test', company:'Example', approval:'TEST-1', expires:'2099-01-01T00:00:00.000Z',
};
// Request manual verification first. An uncertain delivery blocks further
// attempts to that origin, so leave the unmatched receipt for last.
const jobs = ['c','a','b'];
const contact = {name:'Synthetic Applicant',email:'fixture@example.invalid',tel:'+14165550101',city:'PRIVATE_CITY_MARKER'};
const packet = job => ({
  version:2, kind:'careerkit-application', jobId:randomUUID(), title:'QA Example '+job.toUpperCase(),
  company:partner.company, sourceUrl:partner.origin+'/jobs/'+job, template:'classic', resumeVersion:'Classic',
  resumeText:'Synthetic Applicant\nExperience\nResume marker '+job,
  letterText:'Hello testing team,\nLetter marker '+job, profile:contact, answers:[],
});
const inputs = Object.fromEntries([...jobs,'d','e','f'].map(job=>[job,packet(job)]));
const holds = new Map();
const files = selected => selected.map(job=>({
  name:job+'.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(inputs[job])),
}));
const decode = data => new TextDecoder().decode(data);
const attempts = new Set();

async function inspectMultipart(request, job) {
  const body = request.postDataBuffer();
  assert.ok(body && !body.includes(contact.city));
  const fields = await new Response(body,{headers:request.headers()}).formData();
  assert.deepEqual([...fields.keys()].sort(),['approval','attempt','email','letter','name','resume','tel']);
  for (const key of ['name','email','tel']) assert.equal(fields.get(key),contact[key]);
  assert.equal(fields.get('approval'),partner.approval);
  const attempt = fields.get('attempt');
  assert.match(attempt,/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i);
  assert.ok(!attempts.has(attempt));
  attempts.add(attempt);
  for (const [key,fileName] of [['resume','Resume.docx'],['letter','Cover-Letter.docx']]) {
    const doc = fields.get(key);
    assert.equal(doc.name,fileName);
    const xml = decode(unzipSync(new Uint8Array(await doc.arrayBuffer()))['word/document.xml']);
    assert.ok(xml.includes(inputs[job][key+'Text'].split('\n').at(-1)));
    assert.ok(!xml.includes(contact.city));
  }
  return attempt;
}

const errors = [], requests = [];
let authorized = false;
async function respond(route) {
  const request = route.request();
  const url = new URL(request.url());
  const job = url.pathname.match(/^\/jobs\/([a-f])\/careerkit$/)?.[1];
  const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  try {
    assert.ok(authorized && job && url.href===inputs[job].sourceUrl+'/careerkit');
    const sent = await request.allHeaders();
    assert.ok(!sent.authorization && !sent.cookie && !sent.referer);
    assert.ok(!Object.values(contact).some(value=>JSON.stringify(sent).includes(value)));
    if (request.method()==='OPTIONS') return route.fulfill({status:204,headers});
    requests.push(request.method()+' '+job);
    if (request.method()==='GET') {
      assert.equal(request.postDataBuffer(),null);
      const hold = holds.get(job);
      if (hold) await hold.promise;
      return route.fulfill({status:200, headers, json:{
        version:1,job,title:inputs[job].title,company:partner.company,approval:partner.approval,
        active:true,screening:false,verification:job==='c',fields:['name','email','tel','resume','letter'],
      }});
    }
    assert.equal(request.method(),'POST');
    assert.ok(job==='a' || job==='b','Never submit a blocked or interrupted application');
    const attempt = await inspectMultipart(request,job);
    // A crash after dispatch must leave an uncertain record behind. Check it
    // while the endpoint is still waiting to return the simulated receipt.
    const reserved = await request.frame().page().evaluate(async id=>{
      const {queue} = await chrome.storage.local.get('queue');
      return queue?.find(row=>row.delivery && row.id===id)?.status;
    },attempt);
    assert.equal(reserved,'unverified');
    return route.fulfill({status:201, headers, json:{
      version:1,job,attempt:job==='b'?randomUUID():attempt,receipt:job==='a'?'CONF-123':'WRONG-RECEIPT',
    }});
  } catch (error) {
    // Defer the failure until after the batch, without logging any requests.
    errors.push('Unexpected request or payload at '+error.stack.split('\n').find(line=>line.includes('dispatch-smoke.mjs:')));
    return route.abort();
  }
}

const folder = await mkdtemp(join(tmpdir(),'careerkit-dispatch-'));
const directory = join(folder,'extension');
const id = createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,hex=>'abcdefghijklmnop'[parseInt(hex,16)]);
let context;
async function openDispatch(profile) {
  context = await chromium.launchPersistentContext(join(folder,profile),{
    channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  context.setDefaultTimeout(20_000);
  context.on('weberror',()=>errors.push('Unexpected extension error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close();});
  await context.route(/^https?:/,respond);
  const page = await context.newPage();
  await page.goto('chrome-extension://'+id+'/dispatch.html');
  return {page,choices:page.locator('#candidates input[type=checkbox]'),
    authorize:page.locator('#authorize'),start:page.locator('#start')};
}
try {
  const zip = unzipSync(await readFile('dist/aspirantsforyou-extension.zip'));
  const manifest = JSON.parse(decode(zip['manifest.json']));
  assert.ok(zip['dispatch.html'] && zip['dispatch.mjs'] && zip['partners.mjs']);
  assert.match(decode(zip['partners.mjs']),/export const partners\s*=\s*\[\s*\];/);
  assert.match(decode(zip['partners.mjs']),/export const fixture\s*=\s*false;/);
  const csp = manifest.content_security_policy;
  assert.match(csp.extension_pages,/connect-src 'none';/);
  for (const key of ['host_permissions','optional_host_permissions','externally_connectable']) assert.ok(!Object.hasOwn(manifest,key));
  for (const [path,data] of Object.entries(zip)) {
    assert.ok(!path.includes('..') && !path.startsWith('/'));
    const target = join(directory,path);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,data);
  }

  // Open an untouched copy first. Ordinary users should see a manual
  // handoff with no enrollment controls and no requests to any employer.
  const shipped = await openDispatch('shipped');
  await shipped.page.locator('#fallback').waitFor();
  assert.ok(await shipped.page.locator('#setup').isHidden());
  assert.ok(await shipped.start.isDisabled() && await shipped.authorize.isDisabled());
  assert.match(await shipped.page.locator('#availability').textContent(),/No approved employers/);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  if (process.env.CAREERKIT_ACCESS_EVIDENCE) {
    await shipped.page.screenshot({path:process.env.CAREERKIT_ACCESS_EVIDENCE,fullPage:true});
  }
  await context.close();

  // The synthetic registry exists only in the isolated test directory.
  csp.extension_pages = csp.extension_pages.replace("connect-src 'none'","connect-src "+partner.origin);
  await writeFile(join(directory,'manifest.json'),JSON.stringify(manifest));
  await writeFile(join(directory,'partners.mjs'),'export const partners = '+JSON.stringify([partner])+'; export const fixture = true;');
  let {page,choices,authorize,start} = await openDispatch('fixture');
  const load = async selected => {
    await page.locator('#setup').waitFor();
    await page.locator('#packets').setInputFiles(files(selected));
  };
  await load(jobs);
  await choices.nth(2).waitFor({state:'attached'});
  assert.equal(await choices.count(),3);
  assert.equal(await authorize.isChecked(),false);
  await page.locator('#company-limit').fill('3');
  for (const choice of await choices.all()) {
    assert.equal(await choice.isChecked(),false);
    await choice.check();
  }
  assert.ok(await start.isDisabled());
  await authorize.check();
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  async function approve() {
    page.once('dialog',dialog=>{
      assert.equal(dialog.type(),'confirm');
      authorized = true;
      return dialog.accept();
    });
    await start.click();
  }
  page.once('dialog',dialog=>dialog.dismiss());
  await start.click();
  await page.waitForFunction(()=>!document.querySelector('#authorize').checked);
  assert.deepEqual(requests,[]);
  await authorize.check();
  await approve();
  await page.locator('#status').filter({hasText:'Batch finished'}).waitFor();
  authorized = false;
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,['GET c','GET a','POST a','GET b','POST b']);
  const activity = await page.locator('#activity').textContent();
  for (const expected of ['CONF-123','Unverified','Manual']) assert.ok(activity.includes(expected),expected);
  assert.ok(!activity.includes('WRONG-RECEIPT'));
  assert.match(activity,/Verification required/);
  assert.equal(await page.locator('#activity a').getAttribute('href'),inputs.c.sourceUrl);
  assert.equal(await page.locator('#candidates input:disabled').count(),2);
  const readQueue = () => page.evaluate(async()=>(await chrome.storage.local.get('queue')).queue ?? []);
  const queue = await readQueue();
  assert.equal(queue.length,2);
  assert.equal(await page.evaluate(async()=>(await chrome.storage.local.get('daily')).daily.attempts.length),2);
  for (const [job,status] of [['a','confirmed'],['b','unverified']]) {
    const row = queue.find(item=>item.jobId===inputs[job].jobId);
    assert.equal(row?.assisted,true);
    assert.equal(row.status,status);
    assert.equal(row.receipt,job==='a'?'CONF-123':undefined);
    assert.equal(row.resumeText,inputs[job].resumeText);
    assert.equal(row.letterText,inputs[job].letterText);
  }
  assert.equal(queue.some(row=>row.jobId===inputs.c.jobId && row.status==='confirmed'),false);

  if (process.env.CAREERKIT_BATCH_EVIDENCE) {
    await page.locator('.lab').filter({hasText:'Controlled test only'}).waitFor();
    await page.locator('#history').filter({hasText:'CONF-123'}).waitFor();
    await page.screenshot({path:process.env.CAREERKIT_BATCH_EVIDENCE,fullPage:true});
  }

  // Different export IDs must never bypass duplicate protection for a job,
  // particularly when an earlier response could not be trusted.
  await context.close();
  ({page,choices,authorize,start} = await openDispatch('fixture'));
  await page.locator('#history').filter({hasText:'CONF-123'}).waitFor();
  assert.equal(await authorize.isChecked(),false);
  assert.ok(await start.isDisabled());
  assert.deepEqual(await readQueue(),queue);
  assert.equal(await page.evaluate(async()=>(await chrome.storage.local.get('daily')).daily.attempts.length),2);
  for (const job of ['a','b']) inputs[job].jobId = randomUUID();
  await load(['a','b']);
  await page.waitForFunction(()=>document.querySelector('#candidates').textContent.split('Already tracked').length===3);
  assert.equal(await choices.count(),0);
  assert.equal(await authorize.isChecked(),false);
  assert.deepEqual(await readQueue(),queue);
  assert.deepEqual(errors,[]);
  // Pause, stop, and an erase from a different tab must revoke permission
  // even after a check has started. Hold the response until cancellation.
  for (const [job,action] of [['d','pause'],['e','stop'],['f','erase']]) {
    await load([job]);
    await page.locator('#company-limit').fill('3');
    await choices.first().check();
    await authorize.check();
    const before = requests.length;
    const hold = Promise.withResolvers();
    holds.set(job,hold);
    try {
      const checking = page.waitForRequest(inputs[job].sourceUrl+'/careerkit');
      await approve();
      await checking;
      if (action==='erase') {
        const settings = await context.newPage();
        await settings.goto('chrome-extension://'+id+'/options.html');
        await settings.waitForFunction(()=>!!document.querySelector('#erase').onclick);
        settings.once('dialog',dialog=>dialog.accept());
        await settings.locator('#erase').click();
        await page.waitForFunction(()=>!document.querySelector('#candidates').childElementCount);
      } else {
        await page.locator('#'+action).click();
      }
      await page.locator('#mode').filter({hasText:'Off'}).waitFor();
    } finally {
      hold.resolve();
      holds.delete(job);
      authorized = false;
    }
    assert.ok(await start.isDisabled());
    assert.equal(await authorize.isChecked(),false);
    assert.equal(await choices.count(),action==='pause'?1:0);
    assert.deepEqual(requests.slice(before),['GET '+job]);
    assert.deepEqual(await readQueue(),action==='erase'?[]:queue);
    assert.deepEqual(errors,[]);
  }
  console.log('Shipped ZIP disabled without approved employers. Controlled batch passed consent, minimal fields, two reviewed DOCX files, receipt binding, verification, restart, duplicate protection, pause, stop and cross-tab erase. No employer contacted.');
} finally {
  await context?.close();
  await rm(folder,{recursive:true,force:true});
}
