// Controlled directory handle and in-memory email files only. No provider calls.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const port='4266',origin='http://127.0.0.1:'+port;
const tracker=origin+'/application-tracker/';
const policy=(await readFile('dist/_headers','utf8')).match(/^  Content-Security-Policy: (.+)$/m)?.[1];
assert.ok(policy);
const server=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
const marker='PRIVATE_FOLDER_92610';
const raw='From: team@example.test\nSubject: Interview invitation\n\nJoin us to discuss the Testing Intern role at Test Workshop. '+marker;
const added='From: team@example.test\nSubject: Application received\n\nThanks for applying to Test Workshop for Testing Intern.';
let browser;
try {
  for(let i=0;;i++){
    try{if((await fetch(origin)).ok)break;}catch{}
    if(i>=40)throw Error('Local preview unavailable');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  // The wildcard resolver rule also blocks literal IPs. Only the test
  // server needs to resolve, and the route guard pins its port and paths.
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext({viewport:{width:1280,height:880},serviceWorkers:'block'});
  const errors=[];
  context.setDefaultTimeout(12000);
  context.on('weberror',e=>errors.push(e.error().message));
  await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close();});
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin||req.method()!=='GET'||url.search||url.href.includes(marker)||JSON.stringify(req.headers()).includes(marker)){
      errors.push('Unexpected network request');return route.abort();
    }
    if(url.href!==tracker && !/^\/(?:assets\/[\w.-]+\.(?:js|css|woff2|svg|webp)|favicon\.svg|flight\.svg)$/.test(url.pathname)){
      errors.push('Unexpected asset');return route.abort();
    }
    return route.continue();
  });
  const page=await context.newPage();
  await page.addInitScript(raw=>{
    window.picks=0;
    window.testFiles=[raw,raw,'bad mail'];
    window.showDirectoryPicker=async({mode})=>{
      if(mode!=='read')throw Error('Expected read-only request');
      window.picks++;
      return {name:'Synthetic folder',async *values(){
        for(const [i,text] of window.testFiles.entries()){
          const name='example'+i+'.eml';
          yield {name,kind:'file',getFile:async()=>new File([text],name,{type:'message/rfc822',lastModified:1000})};
        }
      }};
    };
  },raw);
  const button=name=>page.getByRole('button',{name,exact:true});
  const click=name=>button(name).click();
  const dialog=page.getByRole('dialog');
  const pick=name=>dialog.getByRole('combobox',{name,exact:true});
  const label=name=>page.getByLabel(name,{exact:true});
  const stored=key=>page.evaluate(key=>JSON.parse(localStorage.getItem('careerkit:'+key)??'[]'),key);
  const response=await page.goto(tracker);
  assert.equal(response.status(),200);
  assert.equal(response.url(),tracker);
  assert.equal(response.request().redirectedFrom(),null);
  assert.equal(response.headers()['content-security-policy'],policy);
  assert.equal(response.headers()['cache-control'],'no-store');
  await click('Add application');
  await label('Job title').fill('Testing Intern');
  await label('Company').fill('Test Workshop');
  await click('Save application');
  await click('Inbox');
  const before=await stored('tracker');
  const [role]=before;
  await click('Sync messages');
  assert.equal(await page.evaluate(()=>window.picks),0);
  await click('Choose folder');
  await dialog.getByText(/1 new for review. 1 already in Inbox or repeated. 1 too large or unreadable./).waitFor();
  assert.equal(await pick('Category').inputValue(),'Interview');
  assert.equal(await pick('Link to application').inputValue(),role.id);
  assert.ok(await button('Save selected (0)').isDisabled());
  assert.deepEqual(await stored('inbox'),[]);
  await click('Close sync');
  assert.deepEqual(await stored('inbox'),[]);
  await click('Sync messages');
  await click('Scan again');
  await label('Include this message').check();
  await click('Save selected (1)');
  await page.getByText('Saved 1 message in this browser.').waitFor();
  assert.equal((await stored('inbox'))[0].applicationId,role.id);
  await page.setViewportSize({width:320,height:780});
  await click('Sync messages');
  await click('Scan again');
  await dialog.getByText(/No new messages/).waitFor();
  assert.equal(await page.evaluate(()=>window.picks),1);
  await page.evaluate(value=>window.testFiles.push(value),added);
  await click('Scan again');
  await dialog.getByText(/1 new for review/).waitFor();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.equal(await pick('Category').inputValue(),'Applied');
  await pick('Category').selectOption('Other');
  await pick('Link to application').selectOption('');
  await label('Include this message').check();
  await click('Save selected (1)');
  await page.getByText('Saved 1 message in this browser.').waitFor();
  const messages=await stored('inbox');
  assert.equal(messages.length,2);
  assert.equal(messages[0].applicationId,'');
  assert.equal(messages[0].category,'Other');
  assert.equal(messages[1].category,'Interview');
  await click('Sync messages');
  await click('Disconnect folder');
  await dialog.getByText('Folder disconnected.').waitFor();
  await click('Close sync');
  await page.evaluate(()=>{window.showDirectoryPicker=undefined;});
  await click('Sync messages');
  await dialog.getByText(/Folder access is unavailable/).waitFor();
  await label('Choose .eml files').setInputFiles([raw,added].map((value,i)=>({
    name:'mail'+i+'.eml',mimeType:'message/rfc822',buffer:Buffer.from(value),
  })));
  await dialog.getByText(/No new messages. 2 already/).waitFor();
  await click('Close sync');
  await page.locator('.mail-item').filter({hasText:'Interview invitation'}).click();
  await click('View application');
  assert.equal(await label('Job title').inputValue(),'Testing Intern');
  assert.deepEqual(await stored('tracker'),before);
  assert.deepEqual(errors,[]);
  console.log('Inbox folder passed. Read-only picker, consent, duplicate suppression, repeat scan, suggested link, category edits, mobile, fallback, no Tracker mutation or external requests.');
}finally{await browser?.close();server.kill();}
