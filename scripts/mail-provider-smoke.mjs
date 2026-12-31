// Standalone Chromium test of the optional flow. Reserved .test names,
// deny-all DNS, fixture responses only, no registered app or credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {build} from 'vite';
import {mailPolicies} from './mail-provider-assets.mjs';

const base='https://applicant.example.test',entry=resolve('web/test-mail-fixture.ts');
const client='11111111-1111-1111-1111-111111111111';
const fixture=text=>text.replaceAll('login.microsoftonline.com','auth.example.test')
  .replaceAll('graph.microsoft.com','graph.example.test');
const substitute=()=>({
  name:'email-fixture',enforce:'pre',
  resolveId(id){if (id===entry) return id;},
  load(id){
    if (id===entry) return `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import Inbox,{useInbox} from './inbox.tsx';
      const roles=[{id:'local-1',title:'Testing Intern',company:'Test Workshop',country:'Canada',url:'',status:'Submission unverified'}];
      localStorage.setItem('careerkit:tracker',JSON.stringify(roles));
      function App(){
        return React.createElement(Inbox,{roles,store:useInbox(),initialRole:'',open:id=>{
          document.querySelector('output').textContent=id;
        }});
      }
      createRoot(document.querySelector('main')).render(React.createElement(App));
    `;
  },
  transform(code,id){if(id.endsWith('/web/lib/mail-provider.mjs')) return fixture(code);},
});
const {output}=await build({configFile:false,envFile:false,logLevel:'silent',
  plugins:[substitute()],worker:{plugins:()=>[substitute()]},
  define:{'import.meta.env.CAREERKIT_SITE':JSON.stringify(base),
    'import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID':JSON.stringify(client)},
  build:{write:false,copyPublicDir:false,rollupOptions:{input:entry}}});
const files=new Map(output.map(part=>['/'+part.fileName,part.code??Buffer.from(part.source).toString('utf8')]));
const worker=[...files.keys()].find(k=>k.startsWith('/assets/mail-provider-worker-'));
const script='/'+output.find(o=>o.isEntry).fileName;
const headers=fixture(mailPolicies(await readFile('public/_headers','utf8'),worker.slice('/assets/'.length)));
const policy=path=>headers.split('\n'+path+'\n').at(-1).split('  Content-Security-Policy: ')[1].split('\n')[0];
const callback='/mail-provider-return/';
files.set(callback+'return.js',await readFile('scripts/mail-provider-return.js','utf8'));
const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
  args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking','--no-proxy-server','--no-sandbox']});
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  let list=0,auth=0,profile=0,mime=0,invalid=0;
  let failure=0,exchanges=0;
  await context.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url()),p=u.pathname;
    const cors={'access-control-allow-origin':base,'access-control-allow-methods':'GET, POST, OPTIONS',
      'access-control-allow-headers':'authorization, content-type'};
    const json=data=>route.fulfill({headers:cors,json:data});
    const html=(body,csp)=>route.fulfill({contentType:'text/html',headers:{'content-security-policy':csp},body});
    if (u.origin===base && !u.search && req.method()==='GET'){
      if (p==='/') return html('<main></main><output></output><script type="module" src="'+script+'"></script>',policy('/*'));
      if (p===callback) return html('<script src="./return.js"></script>',policy(callback+'*'));
      if (files.has(p)) return route.fulfill({contentType:'text/javascript',
        headers:{'content-security-policy':policy(p===worker?worker:'/*')},body:files.get(p)});
      if (p==='/favicon.ico') return route.fulfill({status:204});
    }
    if (u.origin==='https://auth.example.test' && p.endsWith('/authorize') && req.method()==='GET') {
      ++auth;
      const result=failure==='denied'?'error=access_denied':'code=simulated';
      const destination=base+callback+'#'+result+'&state='+u.searchParams.get('state');
      return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(destination)+')</script>'});
    }
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    if (u.origin==='https://auth.example.test' && p.endsWith('/token') && req.method()==='POST') {
      ++exchanges;
      return json({scope:'User.Read Mail.Read',access_token:'fixture-only',token_type:'Bearer',expires_in:600});
    }
    if (u.origin==='https://graph.example.test' && req.method()==='GET' &&
        req.headers().authorization==='Bearer fixture-only') {
      if (p==='/v1.0/me') { ++profile; return json({id:'test-identity',mail:'applicant@example.test'}); }
      if (p==='/v1.0/me/mailFolders/inbox/messages') {
        ++list;
        const time=new Date(Date.now()-5000).toISOString();
        if(!u.searchParams.has('$skip'))return json({
          value:[{id:'unrelated',internetMessageId:'<skip@example.test>',from:{emailAddress:{address:'mail@example.test'}},subject:'Personal reminder',receivedDateTime:time,isDraft:false}],
          '@odata.nextLink':u.href+'&$skip=1',
        });
        const role={id:'mock',internetMessageId:'<MIME-private-marker@example.test>',subject:'Interview fixture',
          receivedDateTime:new Date(Date.now()-30000).toISOString(),
          from:{emailAddress:{address:'hr@example.test',name:'Test Workshop'}},isDraft:false};
        return json({value:[role,{...role,id:'moved',subject:'Changed fixture',internetMessageId:'<other@example.test>'}]});
      }
      if (p==='/v1.0/me/mailFolders/inbox/messages/moved/$value') {
        ++mime;
        if (failure) return route.fulfill({status:failure,headers:cors,json:{error:'fixture'}});
        return route.fulfill({headers:cors,contentType:'text/plain',body:
          'Message-ID: <replaced@example.test>\r\nFrom: Test <hr@example.test>\r\nSubject: Changed fixture\r\n\r\nMIME-private-marker'});
      }
      if (p==='/v1.0/me/mailFolders/inbox/messages/mock/$value') {
        ++mime;
        return route.fulfill({headers:cors,contentType:'text/plain',body:
          'Message-ID: <MIME-private-marker@example.test>\r\nFrom: Test <hr@example.test>\r\nSubject: Interview fixture\r\nX-Private: MIME-private-marker\r\n\r\nAn invitation to interview for Testing Intern at Test Workshop.'});
      }
    }
    ++invalid;
    return route.abort();
  });
  const page=await context.newPage();
  await page.addInitScript(()=>{
    window.cleanPreviews=[];
    window.Worker=class extends Worker{
      postMessage(data,...args) {
        // Delay only the explicit choice, as if the worker was suspended.
        if (window.staleChoice && Array.isArray(data?.indexes)) data={...data,startedAt:Date.now()-90_000};
        return super.postMessage(data,...args);
      }
      constructor(...args) {
        super(...args);
        this.addEventListener('message',({data})=>{
          if(data?.items) window.cleanPreviews.push(data.items.every(item=>
            typeof item.body==='string' && !('raw' in item) && !JSON.stringify(item).includes('MIME-private-marker')));
        });
      }
    };
  });
  page.setDefaultTimeout(10000);
  await page.goto(base);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const snapshot=()=>page.evaluate(()=>[localStorage.getItem('careerkit:tracker'),sessionStorage.length,Object.keys(localStorage).sort()]);
  const before=await snapshot();
  await click('Sync messages');
  const go=page.getByRole('button',{name:'Read Outlook once'});
  await go.waitFor();
  assert.ok(await go.isDisabled());
  assert.equal(auth,0);
  // Blocked popups cannot retain consent for a subsequent click.
  await page.evaluate(()=>{
    const open=window.open;
    window.open=()=>{window.open=open;return null;};
  });
  await page.getByLabel('Expected Microsoft email').fill('applicant@example.test');
  await page.getByRole('checkbox').check();
  await go.click();
  await page.getByText(/Allow a pop-up for Microsoft sign-in/).waitFor();
  assert.equal(await page.getByLabel('Expected Microsoft email').inputValue(),'');
  assert.ok(!await page.getByRole('checkbox').isChecked() && await go.isDisabled());
  assert.equal(auth,0);
  for (const email of ['wrong@example.test','applicant@example.test','applicant@example.test']) {
    await page.getByLabel('Expected Microsoft email').fill(email);
    assert.ok(await go.isDisabled());
    await page.getByRole('checkbox').check();
    if(auth===1){
      await page.getByLabel('Headers to list').selectOption('20');
      assert.ok(await go.isDisabled());
      await page.getByRole('checkbox').check();
    }
    await go.click();
    if(email.startsWith('wrong')) {
      await page.getByText(/did not match your address/).waitFor();
      assert.equal(list,0);
      assert.equal(mime,0);
    }else{
      await page.getByText(/No message bodies fetched yet/).waitFor();
      assert.equal(mime,0);
      assert.ok(await page.getByRole('button',{name:'Read selected (0)'}).isDisabled());
      assert.deepEqual(await snapshot(),before);
      if(auth===2){
        await click('Cancel Outlook read');
        await page.getByText('Outlook read cancelled.').waitFor();
        assert.equal(await page.getByLabel('Expected Microsoft email').inputValue(),'');
        assert.equal(mime,0);
        continue;
      }
      await page.getByRole('checkbox',{name:/Interview fixture/}).check();
      assert.equal(mime,0);
      await page.getByRole('checkbox',{name:/Changed fixture/}).check();
      await click('Read selected (2)');
    }
  }
  await page.getByText('Interview fixture',{exact:true}).waitFor();
  await page.getByText(/1 skipped\. A message changed/).waitFor();
  assert.doesNotMatch(await page.getByRole('dialog').innerText(),/MIME-private-marker|Changed fixture/);
  assert.deepEqual(await page.evaluate(()=>window.cleanPreviews),[true]);
  assert.deepEqual({auth,profile,list,mime,invalid},{auth:3,profile:3,list:4,mime:2,invalid:0});
  assert.deepEqual(await snapshot(),before);
  const dialog=page.getByRole('dialog');
  assert.equal(await dialog.getByRole('combobox',{name:'Category',exact:true}).inputValue(),'Interview');
  assert.equal(await dialog.getByRole('combobox',{name:'Link to application'}).inputValue(),'local-1');
  await dialog.getByLabel('Include this message').check();
  await click('Save selected (1)');
  await page.getByText('Saved 1 message in this browser.').waitFor();
  await page.locator('.mail-item').filter({hasText:'Interview fixture'}).click();
  await click('View application');
  assert.equal(await page.locator('output').textContent(),'local-1');
  assert.deepEqual(await snapshot(),[before[0],0,['careerkit:inbox','careerkit:tracker']]);
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('careerkit:inbox')),/fixture-only|applicant@example.test|Personal reminder|unrelated|replaced|MIME-private-marker|Changed fixture/);
  // Repeat a previously saved selection after fresh consent. The linked
  // record and local read flag must survive without another review or save.
  const savedMail=()=>page.evaluate(()=>localStorage.getItem('careerkit:inbox'));
  const saved=await savedMail();
  assert.equal(JSON.parse(saved).length,1);
  assert.equal(JSON.parse(saved)[0].applicationId,'local-1');
  await click('Sync messages');
  await dialog.getByLabel('Expected Microsoft email').fill('applicant@example.test');
  await dialog.getByLabel('Headers to list').selectOption('20');
  await dialog.getByRole('checkbox').check();
  await go.click();
  await dialog.getByText(/No message bodies fetched yet/).waitFor();
  assert.equal(mime,2);
  await dialog.getByRole('checkbox',{name:/Interview fixture/}).check();
  await click('Read selected (1)');
  await dialog.getByText(/No new messages\. 1 already in Inbox or repeated/).waitFor();
  assert.equal(await dialog.getByLabel('Include this message').count(),0);
  assert.equal(await savedMail(),saved);
  assert.deepEqual(await snapshot(),[before[0],0,['careerkit:inbox','careerkit:tracker']]);
  assert.deepEqual({auth,profile,list,mime,invalid},{auth:4,profile:4,list:6,mime:3,invalid:0});
  assert.deepEqual(await page.evaluate(()=>window.cleanPreviews),[true,true]);
  await click('Close sync');
  await dialog.waitFor({state:'detached'});
  // A clear in another tab discards the pending selection and removes the
  // saved message from the UI. No follow-up body fetch is allowed.
  await click('Sync messages');
  await dialog.getByLabel('Expected Microsoft email').fill('applicant@example.test');
  await dialog.getByRole('checkbox').check();
  await go.click();
  await dialog.getByText(/No message bodies fetched yet/).waitFor();
  await dialog.getByRole('checkbox',{name:/Personal reminder/}).check();
  assert.ok(await dialog.getByRole('button',{name:'Read selected (1)'}).isEnabled());
  const other=await context.newPage();
  await other.goto(base);
  await other.evaluate(()=>localStorage.removeItem('careerkit:inbox'));
  await dialog.waitFor({state:'detached'});
  await other.close();
  await page.bringToFront();
  await page.getByText('No messages yet',{exact:true}).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/Interview fixture|Personal reminder|applicant@example.test/);
  assert.deepEqual(await snapshot(),before);
  assert.deepEqual({auth,profile,list,mime,invalid},{auth:5,profile:5,list:7,mime:3,invalid:0});
  // A denial must end before exchange. If a later body fails, even the first
  // valid message must stay inside the worker and the next read needs consent.
  await click('Sync messages');
  const address=dialog.getByLabel('Expected Microsoft email');
  const consent=dialog.getByRole('checkbox',{name:'Allow this read through Microsoft'});
  for(const [fault,notice] of [['denied',/Microsoft sign-in was cancelled or denied/],
    [401,/Microsoft access expired/],[403,/Microsoft blocked this mailbox read/],[429,/Microsoft has limited requests/]]) {
    failure=fault;
    const counts={auth,exchanges,profile,list,mime};
    await address.fill('applicant@example.test');
    await dialog.getByLabel('Headers to list').selectOption('20');
    await consent.check();
    await go.click();
    const reads=fault==='denied'?0:1;
    if(reads) {
      await dialog.getByText(/No message bodies fetched yet/).waitFor();
      assert.equal(mime,counts.mime);
      await dialog.getByRole('checkbox',{name:/Interview fixture/}).check();
      await dialog.getByRole('checkbox',{name:/Changed fixture/}).check();
      await click('Read selected (2)');
    }
    await dialog.getByText(notice).waitFor();
    assert.deepEqual({auth,exchanges,profile,list,mime,invalid},{
      auth:counts.auth+1,exchanges:counts.exchanges+reads,profile:counts.profile+reads,
      list:counts.list+2*reads,mime:counts.mime+2*reads,invalid:0,
    });
    assert.equal(await address.inputValue(),'');
    assert.ok(!await consent.isChecked() && await go.isDisabled());
    assert.doesNotMatch(await dialog.innerText(),/Interview fixture|Changed fixture|invitation to interview|Save selected/);
    assert.deepEqual(await page.evaluate(()=>window.cleanPreviews),[true,true]);
    assert.deepEqual(await snapshot(),before);
  }
  failure=0;
  const beforeTimeout=mime;
  await address.fill('applicant@example.test');
  await consent.check();
  await go.click();
  await dialog.getByText(/No message bodies fetched yet/).waitFor();
  await dialog.getByRole('checkbox',{name:/Personal reminder/}).check();
  await page.evaluate(()=>{window.staleChoice=true;});
  await click('Read selected (1)');
  await dialog.getByText(/Outlook request timed out/).waitFor();
  assert.equal(mime,beforeTimeout);
  assert.equal(invalid,0);
  assert.equal(await address.inputValue(),'');
  assert.ok(!await consent.isChecked() && await go.isDisabled());
  assert.doesNotMatch(await dialog.innerText(),/Personal reminder|Interview fixture|Save selected/);
  assert.deepEqual(await snapshot(),before);
  console.log('Outlook mock passed. Consent, popup blocking, delayed selection timeout, account mismatch, paged headers, cancellation, mismatched message skipped, worker-only MIME, reviewed text, application link, repeat import, cross-tab clearing, denial and mid-read 401/403/429 without partial import or Tracker mutation.');
} finally {await browser.close();}
