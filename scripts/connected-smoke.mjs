// Exercise the installed ZIP on the local Jobs page. Use the production URL
// shape to test origin checks, but serve both employer pages inside Playwright.
// Block non-loopback DNS too. No employer receives a request or application.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const base='http://127.0.0.1:4173', stamp=new Date().toISOString(), release='b'.repeat(24);
const title='Software Development Engineer in Test', company='Sample Employer';
const portals=[
  {
    provider:'Lever', posting:'https://jobs.lever.co/sample/10000000-0000-4000-8000-000000000000',suffix:'/apply',
    header:`<header class="posting-headline"><h2>${title}</h2><span class="company-name">${company}</span></header>`,
    description:'data-qa="job-description"',receipt:'class="application-success"',
  },
  {
    provider:'Greenhouse',posting:'https://job-boards.greenhouse.io/sample/jobs/987654321',suffix:'',
    header:`<h1 class="app-title">${title}</h1><span class="company-name">at ${company}</span>`,
    description:'id="content"',receipt:'id="confirmation"',
  },
  {
    provider:'Ashby',posting:'https://jobs.ashbyhq.com/sample/20000000-0000-4000-8000-000000000000',suffix:'/application',
    header:`<h1 class="ashby-job-posting-heading">${title}</h1><span class="ashby-job-posting-company-name">${company}</span>`,
    description:'class="ashby-job-posting-job-description"',receipt:'data-testid="application-success"',
  },
];
const marker='CK_LOCAL_ONLY_4123';
const email='fixture@example.test', name='Taylor Rivers';
const resume=[
  'Name: '+name,'Email: '+email,'Skills','SQL, Python, Playwright',
  'Experience','Quality Analyst','- Validated SQL migrations with Python.',
  '- Automated checkout tests with Playwright for '+marker+'.',
].join('\n');

const folder=await mkdtemp(join(tmpdir(),'ck-connected-'));
const directory=join(folder,'extension');
const preview=spawn('python3',['scripts/local-preview.py','--port','4173'],{stdio:'ignore'});
try {
  const zip=unzipSync(await readFile('dist/careerkit-extension.zip'));
  assert.ok(new TextDecoder().decode(zip['generated/site.js']).includes(base),'Use the locally paired ZIP');
  assert.ok(zip['generated/bridge.js'] && zip['bridge-worker.mjs'],'Rebuild the paired ZIP before testing');
  const manifest=JSON.parse(new TextDecoder().decode(zip['manifest.json']));
  assert.deepEqual(manifest.optional_permissions,['notifications']);
  assert.ok(zip['notification.png'] && zip['alerts.mjs']);
  assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);
  assert.deepEqual(manifest.content_scripts,[{
    matches:['http://127.0.0.1/','http://127.0.0.1/jobs/*','http://127.0.0.1/autopilot/'],js:['generated/bridge.js'],run_at:'document_start',
  }]);
  assert.deepEqual(manifest.background,{service_worker:'bridge-worker.mjs',type:'module'});
  for (const key of ['host_permissions','optional_host_permissions','externally_connectable']) {
    assert.ok(!Object.hasOwn(manifest,key),key);
  }
  for (const [path,data] of Object.entries(zip)) {
    assert.ok(!path.includes('..') && !path.startsWith('/'));
    const target=join(directory,path);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,data);
  }
  const id=createHash('sha256').update(directory).digest('hex').slice(0,32).replace(/./g,h=>'abcdefghijklmnop'[parseInt(h,16)]);
  for (const portal of portals) {
    const context=await chromium.launchPersistentContext(join(folder,portal.provider),{
      channel:'chromium', executablePath:process.env.CAREERKIT_CHROMIUM || undefined,
      ignoreDefaultArgs:['--disable-extensions'],
      args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+directory,'--load-extension='+directory,
        '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    });
    console.log('Testing controlled '+portal.provider+' handoff');
    try { await runPortal(context,id,portal); }
    finally { await context.close(); }
  }
} finally {
  preview.kill();
  await rm(folder,{recursive:true,force:true});
}

async function runPortal(context,id,{provider,posting,suffix,header,description,receipt}) {
  const application=posting+suffix, jobId=posting.split('/').at(-1);
  const row={
    id:'direct-01', title, company, source:'CleanFeeds', applyUrl:posting,
    metadataOnly:true, directEmployer:true, skills:[], verified:stamp, sourceSnapshot:stamp,
    expiresAt:new Date(Date.now()+48*3600_000).toISOString(), location:'Canada', countries:['canada'],
    sponsorship:{status:'unknown'},
  };
  const detailPath=release+'/canada-1.json', index=release+'/canada-search.json';
  const pages=new Map([
    ['/feed/index.json',{release,refreshed:stamp,failedSources:[],segments:{canada:[detailPath],worldwide:[release+'/worldwide-1.json']},
      indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
    ['/feed/'+detailPath,[{...row,description:''}]],
    ['/feed/'+index,[{...row,detailPath}]],
  ]);
  const jobHtml=`<!doctype html><title>${company} - ${title}</title><link rel="icon" href="data:,">
    <main>${header}
      <section ${description}>
        <p>Required skills include SQL, Python and Playwright. Experience with Kubernetes is preferred.</p>
        <p hidden>Mandatory certification in Terraform.</p>
        <form><label>Work authorization<input name="private" value="PRIVATE_FORM_TEXT"></label></form>
      </section>
      <a href="${application}">Apply</a>
    </main>`;
  const formHtml=`<!doctype html><title>Controlled application</title><link rel="icon" href="data:,">
    <form id="application">
      <label>Full name<input name="name" required></label>
      <label>Email<input name="email" type="email" required></label>
      <label>Resume<input name="resume" type="file" accept=".docx" required></label>
      <label>Cover letter<input name="cover_letter" type="file" accept=".docx" required></label>
      <label>Work authorization<input name="authorization"></label>
      <button type="submit">Submit test</button>
    </form><script>
      window.submissions=0;
      document.onsubmit=event=>{
        event.preventDefault();
        window.submissions++;
        event.target.outerHTML='<h1 ${receipt} data-job-id="${jobId}">Application received.</h1>';
      };
    </script>`;

  context.setDefaultTimeout(12_000);
  const errors=[], visits=[];
  let allowed;
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket opened');return socket.close();});
  await context.route(/^https?:/,route=>{
    const request=route.request(), url=new URL(request.url()), headers=request.headers();
    const sent=decodeURIComponent(request.url())+JSON.stringify(headers);
    if (request.method()!=='GET' || request.postData() || url.search || headers.cookie ||
        [marker,email,name,'PRIVATE_FORM_TEXT'].some(token=>sent.includes(token))) {
      errors.push('Unexpected method, payload or personal information');return route.abort();
    }
    if (url.origin===base) {
      if (pages.has(url.pathname)) return route.fulfill({json:pages.get(url.pathname)});
      if (/^\/(?:jobs\/canada\/|application-tracker\/|assets\/[\w.-]+|favicon\.svg|flight\.svg)$/.test(url.pathname))
        return route.continue();
    } else if (allowed?.url===request.url() && request.isNavigationRequest() && !headers.referer) {
      const {body}=allowed;
      allowed=undefined;
      visits.push(request.url());
      return route.fulfill({contentType:'text/html',body});
    }
    errors.push('Unapproved request');
    return route.abort();
  });

  const controls=await context.newPage();
  await controls.goto('chrome-extension://'+id+'/options.html');
  const session=()=>controls.evaluate(()=>chrome.storage.session.get(['application','posting']));
  const cdp=await context.browser().newBrowserCDPSession();
  async function dismiss() {
    await controls.evaluate(()=>chrome.extension.getViews({type:'popup'}).forEach(view=>view.close()));
    await controls.waitForFunction(()=>!chrome.extension.getViews({type:'popup'}).length);
  }
  async function toolbar(page,selector) {
    await dismiss();
    await page.bringToFront();
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    const {targetId}=targetInfos.find(target=>target.url===page.url());
    await cdp.send('Extensions.triggerAction',{id,targetId});
    await controls.waitForFunction(key=>{
      const el=chrome.extension.getViews({type:'popup'})[0]?.document.querySelector(key);
      return el?.checkVisibility() && !el.disabled;
    },selector);
    const popup=await controls.evaluateHandle(()=>chrome.extension.getViews({type:'popup'})[0].document);
    return {
      popup,
      click:key=>popup.evaluate((doc,key)=>doc.querySelector(key).click(),key),
      wait:text=>controls.waitForFunction(({popup,text})=>popup.querySelector('#status').textContent.includes(text),{popup,text}),
    };
  }
  async function openFrom(button,url,body) {
    allowed={url,body};
    const [tab]=await Promise.all([context.waitForEvent('page'),button.click()]);
    await tab.waitForURL(url);
    assert.equal(await tab.evaluate(()=>document.referrer),'');
    return tab;
  }

  const site=await context.newPage();
  const records=()=>site.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker') || '[]'));
  await site.goto(base+'/jobs/canada/');
  const start=site.locator('.resume-start');
  await start.getByRole('button',{name:'Paste resume'}).click();
  await start.getByLabel('Paste resume text').fill(resume);
  await start.getByRole('button',{name:'Use this resume'}).click();
  await site.locator('.job .apply-card').click();
  const dialog=site.getByRole('dialog');
  const readJob=dialog.locator('#careerkit-read-job');
  await readJob.waitFor();
  // An offer without the user's button activation must have no listener.
  const ignored=await readJob.evaluate((button,job)=>button.dispatchEvent(new CustomEvent('careerkit:offer',{
    cancelable:true,detail:JSON.stringify({kind:'read',id:crypto.randomUUID(),until:Date.now()+8000,
      title:job.title,company:job.company,url:job.applyUrl}),
  })),row);
  assert.equal(ignored,true);
  assert.deepEqual(visits,[]);
  assert.deepEqual(await records(),[]);
  const details=await openFrom(readJob,posting,jobHtml);
  await details.getByRole('heading',{name:title}).waitFor();
  assert.deepEqual(await session(),{});
  await controls.waitForFunction(async()=>!!(await chrome.storage.session.get('careerkitRequest')).careerkitRequest);
  const pending=await controls.evaluate(async()=>(await chrome.storage.session.get('careerkitRequest')).careerkitRequest);
  assert.equal(pending.link,posting);
  assert.ok([email,name,marker].every(value=>!JSON.stringify(pending).includes(value)));
  assert.equal(await dialog.locator('.match-panel').count(),0);
  const reader=await toolbar(details,'#return-job');
  assert.equal(await reader.popup.evaluate(doc=>doc.querySelector('#return-title').textContent),title);
  await reader.click('#return-job');
  const score=await dialog.locator('.proof-header strong').innerText();
  await site.waitForFunction(()=>document.visibilityState==='visible' && document.hasFocus());
  // Greenhouse serves the detail and application on the same URL.
  // Close the first tab to disambiguate the next toolbar action.
  await details.close();
  assert.match(score,/^\d+%$/);
  const evidence=await dialog.locator('.match-terms').innerText();
  assert.match(evidence,/Kubernetes/);
  assert.doesNotMatch(evidence,/Terraform|PRIVATE_FORM_TEXT/);
  const draft=(await dialog.getByLabel('Tailored resume').inputValue()).trim();
  const letter=(await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue()).trim();
  assert.ok(draft.includes(marker) && draft.includes('Playwright'));
  assert.doesNotMatch(draft,/Kubernetes|Terraform|PRIVATE_FORM_TEXT/);
  assert.ok(letter.includes(company) && letter.includes(title));
  assert.deepEqual(await records(),[]);
  const answers=dialog.locator('.answer-review');
  if (!(await answers.evaluate(el=>el.open))) await answers.locator('summary').click();
  assert.ok((await answers.innerText()).includes(email));
  await answers.getByRole('button',{name:'Include reviewed answers'}).click();
  const approval=dialog.getByRole('checkbox',{name:/reviewed both documents/i});
  const send=dialog.locator('#careerkit-send-job');
  assert.ok(!await approval.isChecked());
  assert.ok(await send.isDisabled());
  await approval.check();
  // A page script can synthesize a click and a schema-valid offer during
  // user activation. Only a trusted click may arm the isolated bridge.
  const ignoredTransfer=await send.evaluate((button,{draft,letter,job})=>{
    let ignored=false;
    button.addEventListener('click',event=>{
      event.stopPropagation();
      const packet={kind:'careerkit-application',version:2,sourceUrl:job.applyUrl,jobId:crypto.randomUUID(),
        title:job.title,company:job.company,resumeText:draft,letterText:letter,
        resumeVersion:'Synthetic',template:'classic',profile:{},answers:[]};
      ignored=button.dispatchEvent(new CustomEvent('careerkit:offer',{cancelable:true,detail:JSON.stringify({
        kind:'prepare',id:crypto.randomUUID(),until:Date.now()+8000,packet,
      })}));
    },{once:true});
    button.click();
    return ignored;
  },{draft,letter,job:row});
  assert.equal(ignoredTransfer,true);
  assert.deepEqual(await session(),{});
  assert.deepEqual(visits,[posting]);
  const form=await openFrom(send,application,formHtml);
  await form.getByRole('button',{name:'Submit test'}).waitFor();
  await controls.waitForFunction(async()=>!!(await chrome.storage.session.get('application')).application);
  const packet=await session();
  assert.equal(packet.posting,posting);
  assert.equal(packet.application.resumeText,draft);
  assert.equal(packet.application.letterText,letter);
  assert.equal(packet.application.profile.email,email);
  assert.equal(packet.application.profile.name,name);
  const saved=await records();
  assert.equal(saved.length,1);
  assert.equal(saved[0].pack.jobId,packet.application.jobId);
  assert.equal(saved[0].pack.sourceUrl,posting);
  assert.equal(saved[0].pack.resumeText,draft);
  assert.equal(saved[0].pack.letterText,letter);
  assert.equal(saved[0].status,'Ready for review');
  assert.equal(saved[0].score+'%',score);

  // No field receives contact or document data until approval in the toolbar.
  const assist=await toolbar(form,'#assist');
  await assist.click('#once');
  await assist.click('#auto');
  await assist.wait('Select the entries');
  assert.equal(await form.locator('[name=email]').inputValue(),'');
  assert.equal(await form.locator('input[type=file]').evaluateAll(els=>els.reduce((n,el)=>n+el.files.length,0)),0);
  await assist.click('#fill');
  await assist.wait('Verify the employer');
  assert.equal(await form.locator('[name=name]').inputValue(),'');
  await assist.click('#verify');
  await assist.click('#fill');
  await assist.wait('Filled 4 of 4');
  assert.equal(await form.locator('[name=name]').inputValue(),name);
  assert.equal(await form.locator('[name=email]').inputValue(),email);
  assert.equal(await form.locator('[name=authorization]').inputValue(),'');
  for (const [field,text] of [['resume',draft],['cover_letter',letter]]) {
    const attachment=await form.locator('[name="'+field+'"]').evaluate(async input=>{
      const file=input.files[0];
      return {name:file.name,bytes:Array.from(new Uint8Array(await file.arrayBuffer()))};
    });
    assert.match(attachment.name,/\.docx$/);
    const extracted=await controls.evaluate(async ({name,bytes})=>{
      const {extractResume}=await import('./generated/kit.js');
      return extractResume(new File([new Uint8Array(bytes)],name));
    },attachment);
    // Empty paragraph gaps become Word paragraph spacing, never lost content.
    assert.equal(extracted,text.replace(/\n{2,}/g,'\n'));
  }
  assert.equal(await form.evaluate(()=>window.submissions),0);
  await dismiss();
  await form.getByRole('button',{name:'Submit test'}).click();
  await form.getByText('Application received.').waitFor();
  assert.equal(await form.evaluate(()=>window.submissions),1);
  const outcome=await toolbar(form,'#outcome');
  await controls.waitForFunction(doc=>doc.querySelector('#outcome-state').textContent.includes('Matching portal receipt observed'),outcome.popup);
  await dismiss();
  assert.equal((await records())[0].status,'Ready for review');
  await site.bringToFront();
  await dialog.getByRole('link',{name:/In Tracker/}).click();
  await site.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
  const tracker=await toolbar(site,'#tracker');
  await tracker.popup.evaluate(doc=>{
    const select=doc.querySelector('#tracker-list');
    select.selectedIndex=1;
    select.dispatchEvent(new Event('change'));
  });
  site.once('dialog',prompt=>prompt.accept());
  await tracker.click('#send-receipt');
  await site.waitForFunction(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].status==='Applied');
  const final=await records();
  assert.equal(final.length,1);
  assert.equal(final[0].pack.confirmation.kind,'observed');
  assert.equal(final[0].pack.letterText,letter);
  assert.deepEqual(visits,[posting,application]);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log(provider+' connected ZIP passed · public job read, local drafting, reviewed transfer, controlled fill, DOCX contents and confirmed Tracker receipt. No external requests.');
}
