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
import { resolveAtsUrl } from './ats-url.mjs';

const base='http://127.0.0.1:4173', stamp=new Date().toISOString(), release='b'.repeat(24);
const title='Software Development Engineer in Test', company='Sample';
// The listing names the Lever board. Its page shows the employer's full name.
const brand='Sample Systems';
const portals=[
  {
    provider:'Lever', posting:'https://jobs.lever.co/sample/10000000-0000-4000-8000-000000000000',suffix:'/apply',
    header:`<header class="posting-headline"><h2>${title}</h2><span class="company-name">${brand}</span></header>`,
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
const question='Which project are you proud of?', answer='Checkout regression suite '+marker;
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
  const zip=unzipSync(await readFile('dist/aspirantsforyou-extension.zip'));
  assert.ok(new TextDecoder().decode(zip['generated/site.js']).includes(base),'Use the locally paired ZIP');
  assert.ok(zip['generated/bridge.js'] && zip['bridge-worker.mjs'],'Rebuild the paired ZIP before testing');
  const manifest=JSON.parse(new TextDecoder().decode(zip['manifest.json']));
  assert.deepEqual(manifest.optional_permissions,['notifications']);
  assert.ok(zip['notification.png'] && zip['alerts.mjs']);
  assert.deepEqual(manifest.permissions,['activeTab','scripting','storage','alarms']);
  // Employer access is optional. Chrome asks when the owner turns on the laptop queue.
  assert.deepEqual(manifest.optional_host_permissions,['https://jobs.lever.co/*','https://jobs.eu.lever.co/*','https://*.myworkdayjobs.com/*','http://127.0.0.1/*']);
  assert.deepEqual(manifest.content_scripts,[{
    matches:['http://127.0.0.1/','http://127.0.0.1/jobs/*','http://127.0.0.1/autopilot/','http://127.0.0.1/apply/'],js:['generated/bridge.js'],run_at:'document_start',
  }]);
  assert.deepEqual(manifest.background,{service_worker:'bridge-worker.mjs',type:'module'});
  for (const key of ['host_permissions','externally_connectable']) {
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
    id:'1'.repeat(24), title, company, source:'StoreSignal fresh jobs sample', applyUrl:posting,
    sourceId:provider.toLowerCase()+':sample:'+jobId, atsUrl:application, availability:'active',
    metadataOnly:true, directEmployer:true, skills:[], verified:stamp, sourceSnapshot:stamp,
    expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(), location:'Canada', countries:['canada'],
    sponsorship:{status:'unknown'},
  };
  const detailPath=release+'/canada-1.json', index=release+'/canada-search.json';
  assert.equal(resolveAtsUrl({...row,description:''}),application);
  assert.equal(resolveAtsUrl({...row,detailPath}),application);
  const pages=new Map([
    ['/feed/index.json',{release,refreshed:stamp,failedSources:[],segments:{canada:[detailPath],worldwide:[release+'/worldwide-1.json']},
      indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
    ['/feed/'+detailPath,[{...row,description:''}]],
    ['/feed/'+index,[{...row,detailPath}]],
  ]);
  const validThrough=new Date(Date.now()+600_000).toISOString();
  const jobHtml=`<!doctype html><title>${company} - ${title}</title><link rel="icon" href="data:,">
    <script type="application/ld+json">${JSON.stringify({'@type':'JobPosting',title,validThrough})}</script>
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
      <label>${question}<textarea name="project" required></textarea></label>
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
      if (/^\/(?:apply\/|autopilot\/|jobs\/canada\/|application-tracker\/|assets\/[\w.-]+|favicon\.svg|flight\.svg|app\.webmanifest|app-icon-192\.png)$/.test(url.pathname))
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
  async function toolbar(page,selector,reopened=false) {
    await dismiss();
    await page.bringToFront();
    const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
    const {targetId}=targetInfos.find(target=>target.url===page.url());
    await cdp.send('Extensions.triggerAction',{id,targetId});
    const shown=await controls.waitForFunction(key=>{
      const doc=chrome.extension.getViews({type:'popup'})[0]?.document, el=doc?.querySelector(key);
      if (el?.checkVisibility() && !el.disabled) return 'ready';
      return doc?.querySelector('#status')?.textContent.startsWith('Chrome did not share this page.') && 'withheld';
    },selector);
    // Follow the popup's own instruction once when it was opened mid-load.
    if (await shown.jsonValue()==='withheld') {
      assert.ok(!reopened,'Chrome withheld the page twice');
      console.log('Reopened the toolbar after a page load');
      return toolbar(page,selector,true);
    }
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
  let trackerPage=site;
  const records=()=>site.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker') || '[]'));
  async function sendToTracker() {
    const tracker=await toolbar(trackerPage,'#tracker');
    await tracker.popup.evaluate(doc=>{
      const select=doc.querySelector('#tracker-list');
      select.selectedIndex=1;
      select.dispatchEvent(new Event('change'));
    });
    trackerPage.once('dialog',prompt=>prompt.accept());
    await tracker.click('#send-receipt');
  }
  await site.goto(base+'/apply/');
  const bank=site.locator('.answer-bank');
  await bank.locator('summary').click();
  await bank.getByLabel('Reusable screening answers').fill(question+' | '+answer);
  await bank.getByRole('button',{name:'Save answers'}).click();
  await bank.getByRole('status').waitFor();
  const viaQueue=provider==='Ashby';
  const returnHere=provider==='Lever';
  if (viaQueue) {
    // Keep coverage for a metadata-only review queue job.
    // The form is still unreachable until the user reviews a prepared pack.
    await site.goto(base+'/autopilot/');
    await site.getByRole('combobox',{name:'Country',exact:true}).selectOption('canada');
    await site.getByLabel('Job role',{exact:true}).selectOption('qa');
    await site.getByLabel('Resume for review queue').fill(resume);
    await site.getByRole('button',{name:'Start review queue'}).click();
    const links=site.locator('.pending-descriptions');
    await links.getByText(title,{exact:true}).waitFor();
    assert.equal(await site.locator('.auto-card').count(),0);
    assert.deepEqual(visits,[]);
    await links.getByRole('button',{name:'Prepare application'}).click();
  } else {
    await site.goto(base+'/jobs/canada/');
    const start=site.locator('.resume-start');
    await start.getByRole('button',{name:'Paste resume'}).click();
    await start.getByLabel('Paste resume text').fill(resume);
    await start.getByRole('button',{name:'Use this resume'}).click();
    const card=site.locator('article.job').filter({hasText:title});
    await card.getByText(/Chrome autofill available/).waitFor();
    await card.getByRole('button',{name:'Apply',exact:true}).click();
  }
  const dialog=site.getByRole('dialog');
  if (!viaQueue) {
    // A title-only draft must be ready locally before asking for more text.
    await dialog.getByRole('region',{name:'Role-based drafts'}).waitFor();
    assert.ok((await dialog.getByRole('textbox',{name:'Resume draft',exact:true}).inputValue()).includes(marker));
    assert.ok((await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue()).includes(company));
    assert.equal(await dialog.locator('#careerkit-read-job').count(),1);
  }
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
  await dialog.getByText('Use this description in Autopilot').click();
  await dialog.getByRole('button',{name:'Add reviewed description to queue'}).click();
  await dialog.getByText(/Added to Autopilot/).waitFor();
  const deadline=await site.evaluate(()=>JSON.parse(sessionStorage.getItem(Object.keys(sessionStorage)
    .find(key=>key.startsWith('careerkit:picked-description:')))).until);
  assert.equal(deadline,Date.parse(validThrough),'A reviewed description expires at the earlier employer deadline');
  const draft=(await dialog.getByLabel('Tailored resume').inputValue()).trim();
  const letter=(await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue()).trim();
  assert.ok(draft.includes(marker) && draft.includes('Playwright'));
  assert.doesNotMatch(draft,/Kubernetes|Terraform|PRIVATE_FORM_TEXT/);
  assert.ok(letter.includes(provider==='Lever'?brand:company) && letter.includes(title));
  assert.equal(await dialog.getByText('The posting names the employer '+brand+'.').count(),provider==='Lever'?1:0);
  assert.deepEqual(await records(),[]);
  // Before any form opens, the applicant can inspect both attachment
  // contents. Sensitive questions are never included in this preview.
  const preview=dialog.getByRole('region',{name:'Application preview'});
  await dialog.getByRole('button',{name:'Step 3 · Preview'}).click();
  assert.equal(await dialog.getByRole('button',{name:'With extension',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await preview.locator('dl').count(),0);
  assert.ok((await preview.innerText()).includes(new URL(application).hostname));
  assert.deepEqual((await preview.locator('summary').allTextContents()).map(t=>t.trim()),['Resume.docx · classic','Cover-Letter.docx · classic']);
  assert.deepEqual(await preview.locator('pre').allTextContents(),[draft,letter]);
  assert.deepEqual(await session(),{});
  assert.deepEqual(visits,[posting]);
  // Greenhouse needs two name parts. Ask for them and never split the name.
  const first=dialog.getByRole('region',{name:'Application details'}).getByRole('textbox',{name:'First name',exact:true});
  if (provider==='Greenhouse') {
    assert.equal(await first.inputValue(),'');
    await dialog.getByText('Greenhouse asks for your first and last name separately.').waitFor();
    await first.fill('Taylor');
    await dialog.getByRole('textbox',{name:'Last name',exact:true}).fill('Rivers');
    await dialog.getByText('Greenhouse asks for your first and last name separately.').waitFor({state:'detached'});
  } else assert.equal(await first.count(),0);
  const answers=dialog.locator('.answer-review');
  if (!(await answers.evaluate(el=>el.open))) await answers.locator('summary').click();
  assert.ok((await answers.innerText()).includes(email));
  assert.ok((await answers.innerText()).includes(answer));
  await answers.getByRole('button',{name:'Include reviewed answers'}).click();
  const answerValues=await preview.locator('dd').allTextContents();
  for (const included of [email,name,answer]) assert.ok(answerValues.includes(included));
  assert.doesNotMatch(await preview.innerText(),/authorization|sponsorship/i);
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
  assert.deepEqual([packet.application.profile.givenName,packet.application.profile.familyName],provider==='Greenhouse'?['Taylor','Rivers']:[undefined,undefined]);
  assert.deepEqual(packet.application.answers,[{question,value:answer}]);
  const saved=await records();
  assert.equal(saved.length,1);
  assert.equal(saved[0].pack.jobId,packet.application.jobId);
  assert.equal(saved[0].pack.sourceUrl,posting);
  assert.equal(saved[0].pack.resumeText,draft);
  assert.equal(saved[0].pack.letterText,letter);
  assert.deepEqual(saved[0].pack.answers,packet.application.answers);
  assert.equal(saved[0].status,'Ready for review');
  assert.equal(saved[0].score+'%',score);

  // A saved master must never displace this job's reviewed DOCX or change
  // the resume version that Tracker expects when the receipt is returned.
  await controls.evaluate(()=>chrome.storage.local.set({resumes:[
    {id:crypto.randomUUID(),name:'Unrelated-master.txt',type:'txt',bytes:btoa('A different synthetic resume')},
  ]}));
  // No field receives contact or document data until approval in the toolbar.
  const assist=await toolbar(form,'#apply');
  assert.equal(await assist.popup.evaluate(doc=>doc.querySelector('#assist-destination').textContent),new URL(application).origin);
  assert.equal(await assist.popup.evaluate(doc=>doc.querySelector('#plan').children.length),0);
  assert.equal(await form.locator('[name=name]').inputValue(),'');
  assert.equal(await form.evaluate(()=>window.submissions),0);
  await assist.click('#apply');
  await assist.wait('Select the entries');
  await dialog.getByText(/Check the proposed fields/).waitFor();
  assert.deepEqual(await assist.popup.evaluate(doc=>Array.from(doc.querySelector('#version').options,o=>o.value)),['tailored','']);
  assert.equal(await assist.popup.evaluate(doc=>doc.querySelector('#destination').textContent),new URL(application).origin);
  const selections=await assist.popup.evaluate(doc=>Array.from(doc.querySelectorAll('#plan input:checked'),input=>input.parentElement.textContent));
  assert.equal(selections.length,5);
  for (const value of [name,email,answer,'Resume.docx','Cover-Letter.docx']) assert.ok(selections.some(label=>label.includes(value)));
  assert.ok(await assist.popup.evaluate(doc=>doc.querySelector('#share-notice').checkVisibility() && doc.querySelector('#fill').textContent==='Approve and fill'));
  assert.equal(await form.locator('[name=email]').inputValue(),'');
  assert.equal(await form.locator('[name=project]').inputValue(),'');
  assert.equal(await form.locator('input[type=file]').evaluateAll(els=>els.reduce((n,el)=>n+el.files.length,0)),0);
  assert.equal(await form.locator('[name=name]').inputValue(),'');
  assert.equal(await form.evaluate(()=>window.submissions),0);
  await assist.click('#fill');
  await assist.wait('Filled 5 of 5');
  await dialog.getByText(/Extension reported a fill/).waitFor();
  const overlay=form.locator('#careerkit-review-summary');
  await overlay.waitFor({state:'visible'});
  assert.equal(await form.locator('[name=name]').inputValue(),name);
  assert.equal(await form.locator('[name=email]').inputValue(),email);
  assert.equal(await form.locator('[name=project]').inputValue(),answer);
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
  if (process.env.CAREERKIT_QA_SHOTS) await form.screenshot({path:process.env.CAREERKIT_QA_SHOTS+'/controlled-'+provider+'.png'});
  await dismiss();
  // The work authorization question stays manual. An approved progress
  // update must record the outstanding step without claiming submission.
  await site.bringToFront();
  // Lever stays in Apply. Greenhouse tests cross-tab updates. Ashby
  // tests the existing standalone Tracker import after leaving Apply.
  let progress;
  if (returnHere) {
    assert.equal((await records())[0].status,'Ready for review');
    assert.equal(await site.evaluate(()=>document.dispatchEvent(new CustomEvent('careerkit:receipt',
      {cancelable:true,detail:'{"kind":"careerkit-extension-outcomes","outcomes":[{"status":"confirmed"}]}'}))),true);
    assert.equal(await dialog.getByRole('region',{name:'Review extension result'}).count(),0);
  } else {
    if (provider==='Greenhouse') {
      trackerPage=await context.newPage();
      await trackerPage.goto(base+'/application-tracker/');
    } else await dialog.getByRole('link',{name:/In Tracker/}).click();
    await trackerPage.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
    await sendToTracker();
    await site.waitForFunction(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].timeline?.at(-1)?.kind==='progress');
    if (trackerPage!==site) {
      await dialog.getByText(/Filled with manual steps remaining/).waitFor();
      assert.equal(await dialog.getByRole('button',{name:'Save outcome'}).count(),1);
    }
    const [interim]=await records();
    progress=interim.timeline.at(-1);
    assert.equal(interim.status,'Ready for review');
    assert.equal(interim.pack.confirmation,undefined);
    assert.deepEqual(progress,{kind:'progress',at:progress.at,reason:'manual',portal:provider.toLowerCase(),status:'Ready for review'});
    await dismiss();
  }
  await form.bringToFront();
  assert.equal(await form.evaluate(()=>window.submissions),0);
  await form.getByRole('button',{name:'Submit test'}).click();
  await form.getByText('Application received.').waitFor();
  await overlay.waitFor({state:'detached'});
  assert.equal(await form.evaluate(()=>window.submissions),1);
  const outcome=await toolbar(form,'#outcome');
  await controls.waitForFunction(doc=>doc.querySelector('#outcome-state').textContent.includes('Matching portal receipt observed'),outcome.popup);
  assert.equal((await records())[0].status,'Ready for review');
  if (returnHere) {
    await controls.waitForFunction(doc=>doc.querySelector('#return-receipt').checkVisibility(),outcome.popup);
    await outcome.click('#return-receipt');
    const result=dialog.getByRole('region',{name:'Review extension result'});
    await result.getByText('Extension found a matching receipt').waitFor();
    await site.waitForFunction(()=>document.visibilityState==='visible' && document.hasFocus());
    assert.equal((await records())[0].status,'Ready for review','preview does not write the result');
    await result.getByRole('button',{name:'Record Applied in Tracker'}).click();
  } else {
    await dismiss();
    await sendToTracker();
  }
  await site.waitForFunction(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].status==='Applied');
  if (returnHere || trackerPage!==site) {
    await dialog.getByText('Tracker received a matching submission receipt.').waitFor();
    assert.equal(await dialog.getByRole('button',{name:'Save outcome'}).count(),0);
    assert.equal(await dialog.getByRole('link',{name:'Reopen posting'}).count(),0);
  }
  const final=await records();
  assert.equal(final.length,1);
  assert.deepEqual(final[0].timeline.find(event=>event.kind==='progress'),progress);
  assert.equal(final[0].pack.confirmation.kind,'observed');
  assert.equal(final[0].pack.resumeVersion,packet.application.resumeVersion);
  assert.equal(final[0].pack.resumeText,draft);
  assert.equal(final[0].pack.letterText,letter);
  assert.deepEqual(final[0].pack.answers,packet.application.answers);
  if (returnHere) {
    await dialog.getByRole('link',{name:/In Tracker/}).click();
    await site.locator('.tracker-table tbody tr').filter({hasText:title}).getByText(/Extension receipt recorded/).waitFor();
    // A form the applicant marked as submitted opens as a draft. Only Save adds it.
    const report=detail=>site.evaluate(detail=>document.dispatchEvent(new CustomEvent('careerkit:receipt',{cancelable:true,detail:JSON.stringify(detail)})),detail);
    const row={version:1,kind:'careerkit-form-record',title:'QA Analyst - Fixture',url:'https://apply.workable.com/fixture/j/DEF',at:new Date(Date.now()-60_000).toISOString()};
    for(const wrong of [{...row,url:'http://fixture.example/'},{...row,title:''},{...row,at:'2999-01-01T00:00:00.000Z'},{...row,status:'Offer received'}]) assert.equal(await report(wrong),true);
    assert.equal(await site.locator('dialog.tr-editor[open]').count(),0);
    assert.equal(await report(row),false);
    const editor=site.getByRole('dialog',{name:'Add application'});
    assert.equal(await editor.getByLabel('Job title').inputValue(),row.title);assert.equal((await records()).length,1,'nothing is saved yet');
    await editor.getByLabel('Company',{exact:true}).fill('Fixture');await editor.getByRole('button',{name:'Save application'}).click();
    await site.waitForFunction(()=>JSON.parse(localStorage.getItem('careerkit:tracker')).length===2);
    const added=(await records()).find(item=>item.title===row.title);assert.deepEqual([added.status,added.url,added.company],['Applied',row.url,'Fixture']);
    assert.equal(await report(row),false);await site.getByText('This application is already in Tracker.').waitFor();
  }
  assert.deepEqual(visits,[posting,application]);
  assert.deepEqual(await context.cookies(),[]);
  assert.deepEqual(errors,[]);
  console.log(provider+' connected ZIP passed · public job read, local drafting, reviewed transfer, controlled contact and screening fill, DOCX contents and confirmed Tracker receipt. No external requests.');
}
