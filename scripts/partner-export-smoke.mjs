// Build website assets in memory with one test-only destination. No server,
// production file, real browser profile, employer or live listing is used.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { build } from 'vite';
import { chromium } from 'playwright';
import { resolveEmployer, validatePartners } from '../extension/employer-target.mjs';

const partner = {origin:'https://hiring.example.test',company:'Test Workshop',approval:'TEST-1',expires:'2099-01-01T00:00:00.000Z'};
const registry = validatePartners([partner],true);
const registryModule = 'export const partners='+JSON.stringify([partner])+'; export const fixture=true;';
const job = {title:'Testing Intern',company:partner.company,applyUrl:partner.origin+'/jobs/qa-123'};
const out = await build({
  logLevel:'silent',build:{write:false},plugins:[{
    name:'synthetic-employer',enforce:'pre',
    load(path) {
      if (path.endsWith('/extension/partners.mjs')) return registryModule;
    },
  }],
});
const assets = new Map(out.output.map(row=>['/'+row.fileName,row.type==='chunk'?row.code:row.source]));
const base='http://127.0.0.1:4173';
const marker='CK_PRIVATE_MARKER_314';
const contact={name:'Casey Example',email:'casey@example.test',tel:'+1 555 010 0100'};
const folder=await mkdtemp(join(tmpdir(),'careerkit-partner-export-'));
const directory=join(folder,'extension');
const id=createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,hex=>'abcdefghijklmnop'[parseInt(hex,16)]);
const extension='chrome-extension://'+id;
const requests=[], errors=[];
let context, authorized=false;
async function respondToEmployer(route) {
  const request=route.request();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  try {
    assert.ok(authorized && request.frame().url()===extension+'/dispatch.html');
    const sent=await request.allHeaders();
    assert.ok(!sent.authorization && !sent.cookie && !sent.referer);
    if (request.method()==='OPTIONS') return route.fulfill({status:204,headers});
    requests.push(request.method());
    if (request.method()==='GET') {
      assert.equal(request.postDataBuffer(),null);
      return route.fulfill({status:200,headers,json:{
        version:1,job:'qa-123',title:job.title,company:job.company,approval:partner.approval,
        active:true,screening:false,verification:false,fields:['name','email','tel','resume','letter'],
      }});
    }
    assert.deepEqual(requests,['GET','POST']);
    const body=request.postDataBuffer();
    assert.ok(body && !body.includes(marker));
    const fields=await new Response(body,{headers:request.headers()}).formData();
    assert.deepEqual([...fields.keys()].sort(),['approval','attempt','email','letter','name','resume','tel']);
    for (const key of Object.keys(contact)) assert.equal(fields.get(key),contact[key]);
    assert.equal(fields.get('approval'),partner.approval);
    for (const [key,text] of [['resume','Built tests in SQL and Python.'],['letter','Reviewed test letter']]) {
      const file=fields.get(key);
      const xml=unzipSync(new Uint8Array(await file.arrayBuffer()))['word/document.xml'];
      assert.ok(new TextDecoder().decode(xml).includes(text));
    }
    const attempt=fields.get('attempt');
    assert.match(attempt,/^[a-f0-9-]{36}$/);
    return route.fulfill({status:201,headers,json:{version:1,job:'qa-123',attempt,receipt:'EMPLOYER-456'}});
  } catch {
    errors.push('Unexpected request or attachment on the controlled destination');
    return route.abort();
  }
}
try {
  const zip=unzipSync(await readFile('dist/careerkit-extension.zip'));
  const manifest=JSON.parse(new TextDecoder().decode(zip['manifest.json']));
  const policy=manifest.content_security_policy;
  assert.match(policy.extension_pages,/connect-src 'none';/);
  assert.ok(!manifest.host_permissions && !manifest.optional_host_permissions);
  assert.ok(new TextDecoder().decode(zip['generated/site.js']).includes(base),'Build the paired ZIP locally first.');
  // Change the extracted test copy only. No grant is added to the shipping ZIP.
  policy.extension_pages=policy.extension_pages.replace("connect-src 'none'","connect-src "+partner.origin);
  zip['manifest.json']=new TextEncoder().encode(JSON.stringify(manifest));
  zip['partners.mjs']=new TextEncoder().encode(registryModule);
  for (const [name,bytes] of Object.entries(zip)) {
    assert.ok(!name.includes('..') && !name.startsWith('/'));
    const target=join(directory,name);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,bytes);
  }
  context=await chromium.launchPersistentContext(join(folder,'profile'),{
    channel:'chromium',ignoreDefaultArgs:['--disable-extensions'],executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  context.setDefaultTimeout(20000);
  context.on('weberror',()=>errors.push('Unexpected browser error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close();});
  await context.route(/^https?:/,async route=>{
    const req=route.request();
    const url=new URL(req.url());
    if (url.href===job.applyUrl+'/careerkit') return respondToEmployer(route);
    if (req.method()!=='GET'||url.origin!==base||url.search||req.postData()||JSON.stringify(req.headers()).includes(marker)) {
      errors.push('Unexpected request');return route.abort();
    }
    const path=url.pathname.endsWith('/')?'/index.html':url.pathname;
    if (path==='/favicon.svg'||path==='/flight.svg') return route.fulfill({contentType:'image/svg+xml',body:await readFile('public'+path)});
    if (!assets.has(path)) { errors.push('Unexpected asset');return route.abort(); }
    const type=path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'application/javascript';
    return route.fulfill({contentType:type+'; charset=utf-8',body:assets.get(path)});
  });
  const page=context.pages()[0] ?? await context.newPage();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/apply/');
  await page.locator('.answer-bank summary').click();
  const label=name=>page.getByLabel(name,{exact:true});
  const button=name=>page.getByRole('button',{name,exact:true});
  await label('Full name').fill(contact.name);
  await label('Email').fill(contact.email);
  await label('Phone').fill(contact.tel);
  await label('City').fill(marker);
  await label('Years per skill').fill('Python | 3');
  await button('Save answers').click();
  const dialog=page.getByRole('dialog');
  const submit=button('Save in Tracker and export for automatic submission');
  const accurate=dialog.getByRole('checkbox',{name:/reviewed both documents/i});
  const tracker=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')??'[]'));
  async function prepare(url) {
    await label('Job title').fill(job.title);
    await label('Company').fill(job.company);
    await label('Job description').fill('Required skills include SQL and Python.');
    await page.getByLabel(/Job link/).fill(url);
    await button('Start application').click();
    await dialog.getByLabel('Standard resume').fill('Casey Example\nExperience\nBuilt tests in SQL and Python.');
    await button('Prepare both documents').click();
    await accurate.waitFor();
  }
  await prepare(partner.origin+'/jobs/qa-123?other=job');
  assert.equal(await submit.count(),0);
  await accurate.check();
  assert.ok(await button('Save reviewed pack').isEnabled());
  assert.equal(await dialog.getByRole('button',{name:/^(Apply (on|via)|Continue with CareerKit|Share with extension|Export for extension)/,includeHidden:true}).count(),0);
  assert.equal(await dialog.locator('a[href^="'+partner.origin+'"]').count(),0);
  assert.deepEqual(await tracker(),[]);
  await button('Close application').click();
  await page.goto(base+'/apply/');
  await prepare(job.applyUrl);
  assert.ok(await submit.isDisabled());
  await accurate.check();
  assert.ok(await submit.isDisabled());
  await dialog.locator('.answer-review summary').click();
  await button('Include reviewed answers').click();
  assert.ok(await submit.isDisabled());
  await accurate.check();
  assert.ok(await submit.isEnabled());
  await dialog.getByLabel('Cover letter').fill('Reviewed test letter');
  assert.ok(await submit.isDisabled());
  await accurate.check();
  assert.deepEqual(await tracker(),[]);
  const downloaded=page.waitForEvent('download');
  await submit.click();
  const file=await downloaded;
  const applicationFile=await file.path();
  const raw=await readFile(applicationFile,'utf8');
  assert.ok(!raw.includes(marker));
  const packet=JSON.parse(raw);
  const {application}=resolveEmployer(registry,packet);
  assert.deepEqual(application.profile,contact);
  assert.deepEqual(application.answers,[]);
  assert.equal(application.letterText,'Reviewed test letter');
  const [saved]=await tracker();
  assert.equal(saved.status,'Ready for review');
  assert.equal(saved.pack.jobId,packet.jobId);
  assert.deepEqual(saved.pack.profile,contact);
  assert.deepEqual(saved.pack.answers,[]);
  assert.equal(context.pages().length,1);
  await dialog.getByText(/Nothing has been sent/).waitFor();
  const repeated=page.waitForEvent('download');
  await button('Download the same review again').click();
  assert.equal(await readFile(await (await repeated).path(),'utf8'),raw);
  assert.equal((await tracker()).length,1);
  await button('Done').click();

  // Carry the actual website download through the installed extension UI.
  const dispatch=await context.newPage();
  await dispatch.goto(extension+'/dispatch.html');
  await dispatch.locator('#setup').waitFor();
  await dispatch.locator('#packets').setInputFiles(applicationFile);
  const selected=dispatch.locator('#candidates input[type=checkbox]');
  await selected.waitFor();
  assert.equal(await selected.count(),1);
  const authorize=dispatch.locator('#authorize'), start=dispatch.locator('#start');
  assert.ok(!await selected.isChecked() && !await authorize.isChecked() && await start.isDisabled());
  await selected.check();
  assert.ok(await start.isDisabled());
  await authorize.check();
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  dispatch.once('dialog',dialog=>{
    authorized=dialog.type()==='confirm' && dialog.message().includes(job.title) && dialog.message().includes(partner.origin);
    return authorized ? dialog.accept() : dialog.dismiss();
  });
  await start.click();
  await dispatch.locator('#status').filter({hasText:'Batch finished'}).waitFor();
  authorized=false;
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,['GET','POST']);
  await dispatch.locator('#history').filter({hasText:'EMPLOYER-456'}).waitFor();
  const options=await context.newPage();
  await options.goto(extension+'/options.html');
  await options.locator('#queue').filter({hasText:'confirmed'}).waitFor();
  const exported=options.waitForEvent('download');
  await options.locator('#export-results').click();
  const resultsFile=await (await exported).path();
  const copy=JSON.parse(await readFile(resultsFile,'utf8'));
  assert.equal(copy.outcomes.length,1);
  assert.equal(copy.outcomes[0].jobId,packet.jobId);
  assert.equal(copy.outcomes[0].confirmation.reference,'EMPLOYER-456');

  await page.bringToFront();
  await page.goto(base+'/application-tracker/');
  await page.getByText('Backup and import').click();
  const upload=label('Import extension outcomes');
  copy.outcomes[0].jobId='mismatch';
  await upload.setInputFiles({name:'mismatch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  await page.getByText(/No matching tracker records/).waitFor();
  assert.equal((await tracker())[0].status,'Ready for review');
  page.once('dialog',dialog=>dialog.accept());
  await upload.setInputFiles(resultsFile);
  await page.getByText('Extension outcomes imported.').waitFor();
  assert.equal((await tracker())[0].status,'Applied');
  assert.equal((await tracker())[0].pack.confirmation.reference,'EMPLOYER-456');
  assert.deepEqual(errors,[]);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(requests,['GET','POST']);
  console.log('Website export, explicit ZIP extension approval, controlled employer receipt and Tracker import passed. No real employer received a request.');
} finally {
  await context?.close();
  await rm(folder,{recursive:true,force:true});
}
