// The Vite test build uses an isolated .test registry. Every request,
// including the employer's response, is served inside this browser context.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLeverStore} from '../integrations/lever-store.mjs';
import {chromium} from 'playwright';
import {unzipSync} from 'fflate';
import {createLeverPilot} from '../integrations/lever-pilot.mjs';

export async function checkSingleDelivery({assets,base,contact,marker,release,refreshed,detailPath,index,grant,opening:baseOpening}) {
  const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  const policy=(await readFile('public/_headers','utf8')).split('\n')[1].split('Policy: ')[1]
    .replace("connect-src 'self';","connect-src 'self' "+grant.origin+"/jobs/;");
  try {
    for (const scenario of ['accepted','lever approved','lever from jobs','lever linked','lever processing changed','lever ambiguous','lever lost response','lever inline recovery','unsupported browser','approval expired','wrong receipt','disconnected','login','changed','profile reset','closed','throttled','storage denied','proof denied','concurrent record']) {
      const context=await browser.newContext({viewport:{width:scenario==='accepted'?390:1280,height:850},serviceWorkers:'block'});
      context.setDefaultTimeout(18000);
      const errors=[],calls=[];
      let approved=false,allowCheck=false;
      const response=Promise.withResolvers();
      const inline=scenario==='lever inline recovery';
      const lost=inline || scenario==='lever lost response';
      const lever=scenario.startsWith('lever ');
      let accepted=['accepted','lever approved','lever from jobs','lever linked'].includes(scenario);
      const reference=lever?'LEV-123':'TEST-123';
      const postingId='11111111-2222-4333-8444-555555555555';
      const fromJobs=scenario==='lever from jobs';
      const linked=fromJobs || scenario==='lever linked' || scenario==='lever lost response';
      const opening=linked ? {...baseOpening,sourceId:'linked',applyUrl:grant.origin+'/jobs/linked'} : baseOpening;
      const mirror={...opening,id:'e'.repeat(24),source:'Open-Apply Jobs',sourceId:'lever:workshop:'+postingId,
        metadataOnly:true,description:'',sourceSnapshot:refreshed,expiresAt:new Date(Date.parse(refreshed)+172800000).toISOString(),
        applyUrl:'https://jobs.lever.co/workshop/'+postingId};
      const listings=fromJobs?[opening,mirror]:[opening];
      const events=[];
      const directory=lever && await mkdtemp(join(tmpdir(),'test-employer-'));
      const ledger=lever && {path:join(directory,'applications.sqlite'),identityKey:crypto.getRandomValues(new Uint8Array(32))};
      let store=lever && openLeverStore({...ledger,create:true});
      if (store) {
        assert.equal(store.paused(),true);
        assert.ok(store.setPaused(false)); // Only this new, temporary synthetic ledger.
      }
      let lookups=0,proof,scans=0,dispatches=0;
      let revokeAtRelease=false,uploadedResume;
      // The employer adapter runs here, outside the website. Only its provider
      // transport, permission records and custody of the test key are stubbed.
      const intake=lever && createLeverPilot({
        grant,website:base,job:opening.sourceId,title:opening.title,site:'workshop',postingId,region:'global',fixture:true,bindPosting:linked,
        lookup:async()=>({postingId,title:opening.title,step:'ready',fields:['name','email','tel']}),
        allow:async({operation})=>operation==='receipt'||!store.paused(),getKey:async()=>crypto.randomUUID(),
        scan:async({resume,letter})=>{
          scans++;
          return approved && resume.size>0 && letter.size>0;
        },
        checkCandidate:async({email})=>approved && email===contact.email && !events.length,
        authorizeReceipt:async({phase})=>approved && lookups>0 && !(revokeAtRelease && phase==='release'),
        authorizeDispatch:async()=>approved && scans===1,
        // Forward through the current connection, including after a simulated
        // process restart. Never bypass the pilot's final dispatch policy.
        store:{
          paused:signal=>store.paused(signal),
          setPaused:value=>store.setPaused(value),
          claimDispatch:args=>{dispatches++;return store.claimDispatch(args);},
          reserve:args=>{
            proof=args.proof;
            assert.ok(proof && proof!==args.attempt);
            events.push('reserved');
            return store.reserve(args);
          },
          record:args=>{
            events.push(args.status);
            return store.record(args);
          },
          getReceipt:args=>store.getReceipt(args),
        },
        transport:async(url,{method,body})=>{
          assert.equal(new URL(url).pathname,'/v0/postings/workshop/'+postingId);
          if (method==='GET') {
            assert.equal(url,'https://api.lever.co/v0/postings/workshop/'+postingId+'?mode=json');
            assert.equal(body,undefined);
            const hostedUrl='https://jobs.lever.co/workshop/'+postingId;
            return Response.json({id:postingId,text:opening.title,hostedUrl,applyUrl:hostedUrl+'/apply'});
          }
          assert.equal(method,'POST');assert.deepEqual(events,['reserved']);
          assert.equal(body.get('name'),contact.name);assert.equal(body.get('email'),contact.email);
          assert.equal(body.has('processing'),false);
          assert.equal(body.get('phone'),contact.tel);assert.equal(body.get('silent'),'true');
          assert.ok(body.get('comments').includes(opening.company));
          const forwarded=Buffer.from(await body.get('resume').arrayBuffer());
          assert.ok(forwarded.equals(uploadedResume),'Resume changed during provider handoff');
          const xml=unzipSync(forwarded)['word/document.xml'];
          assert.ok(new TextDecoder().decode(xml).includes('Built tests in SQL'));
          events.push('sent to stub');
          await response.promise;
          return Response.json(accepted||lost?{ok:true,applicationId:reference}:{ok:true});
        },
      });
      context.on('weberror',e=>errors.push(e.error().message));
      await context.routeWebSocket('**/*',socket=>{errors.push('Socket');return socket.close();});
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        try {
          if (url.href===opening.applyUrl+'/careerkit/single/receipt') {
            assert.ok(approved && lever && !accepted);
            const headers=await req.allHeaders();
            assert.ok(!headers.authorization && !headers.cookie && !headers.referer);
            if (req.method()==='POST') {
              const query=req.postDataJSON();
              assert.deepEqual(Object.keys(query).sort(),['approval','attempt','job','proof','version']);
              assert.equal(query.proof,proof);
              lookups++;
            } else assert.equal(req.method(),'OPTIONS');
            const result=await intake(new Request(url,{method:req.method(),headers,body:req.postDataBuffer()}));
            if (revokeAtRelease && req.method()==='POST') {
              assert.equal(result.status,403);
              assert.deepEqual(await result.clone().json(),{error:'Unable to verify this application.'});
            }
            if (lost && !inline && req.method()==='POST' && lookups===1) {
              assert.equal(result.status,200);
              const other={...await result.json(),attempt:crypto.randomUUID()};
              return route.fulfill({status:200,headers:Object.fromEntries(result.headers),json:other});
            }
            return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
          }
          if (url.href===opening.applyUrl+'/careerkit/single') {
            const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
            const sent=await req.allHeaders();
            assert.ok(allowCheck && !sent.authorization && !sent.cookie && !sent.referer);
            if (req.method()==='OPTIONS') return route.fulfill({status:204,headers});
            calls.push(req.method());
            if(lever){
              assert.ok(req.method()==='GET'||approved);
              if (req.method()==='POST') {
                const form=await new Response(req.postDataBuffer(),{headers:sent}).formData();
                assert.equal(form.get('processing'),'lever-comments-v1');
                assert.equal(form.get('posting'),linked?'https://jobs.lever.co/workshop/'+postingId:null);
                uploadedResume=Buffer.from(await form.get('resume').arrayBuffer());
              }
              const result=await intake(new Request(url,{method:req.method(),headers:sent,body:req.postDataBuffer()}));
              if (scenario==='lever processing changed' && approved && req.method()==='GET') {
                const changed={...await result.json(),processing:'employer-docx-v1'};
                return route.fulfill({status:200,headers:Object.fromEntries(result.headers),json:changed});
              }
              if (lost && req.method()==='POST') {
                assert.equal(result.status,201);
                return route.abort('connectionreset');
              }
              return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
            }
            if (req.method()==='GET') {
              assert.ok(!req.postData());
              if (scenario==='profile reset' && approved)
                await page.evaluate(()=>localStorage.clear());
              if (scenario==='throttled' && approved) return route.fulfill({status:429,headers});
              if (scenario==='concurrent record' && approved) {
                await page.evaluate(job=>localStorage.setItem('careerkit:tracker',JSON.stringify([{
                  id:'other-tab',company:job.company,title:job.title,url:job.applyUrl,status:'Submission unverified'
                }])),opening);
              }
              const step=['login','closed'].includes(scenario)?scenario:scenario==='changed' && approved?'declaration':'ready';
              return route.fulfill({status:200,headers,json:{version:2,job:opening.sourceId,
                company:opening.company,title:opening.title,approval:grant.approval,step,...(step==='ready'?{processing:'employer-docx-v1'}:{}),...(scenario.endsWith('denied')?{receiptCheck:true}:{}),fields:['name','email','notice','start']}});
            }
            assert.ok(approved);
            assert.deepEqual(calls,['GET','GET','POST']);
            const data=req.postDataBuffer();
            assert.ok(data && !data.includes(marker));
            const body=await new Response(data,{headers:req.headers()}).formData();
            assert.deepEqual([...body.keys()].sort(),['approval','attempt','email','letter','name','notice','processing','resume','start']);
            assert.equal(body.get('approval'),grant.approval);
            assert.equal(body.get('processing'),'employer-docx-v1');
            assert.equal(body.get('notice'),'Two weeks');
            assert.equal(body.get('start'),'After graduation');
            assert.equal(body.get('name'),contact.name);
            assert.equal(body.get('email'),contact.email);
            for(const [key,text] of [['resume','Built tests in SQL'],['letter',opening.company]]) {
              const file=body.get(key);
              const xml=unzipSync(new Uint8Array(await file.arrayBuffer()))['word/document.xml'];
              assert.ok(new TextDecoder().decode(xml).includes(text));
            }
            await response.promise;
            if (scenario==='disconnected') return route.abort('connectionreset');
            return route.fulfill({status:201,headers,json:{version:2,job:opening.sourceId,
              attempt:scenario==='accepted'?body.get('attempt'):'wrong-id',receipt:'TEST-123'}});
          }
          assert.equal(url.origin,base);assert.equal(req.method(),'GET');assert.equal(url.search,'');
          assert.ok(!req.postData() && !JSON.stringify(req.headers()).includes(marker));
          const path=url.pathname.endsWith('/')?'/index.html':url.pathname;
          if(path==='/feed/index.json') return route.fulfill({json:{release,refreshed,segments:{worldwide:[detailPath]},indexes:{worldwide:index}}});
          if(path==='/feed/'+detailPath) return route.fulfill({json:listings});
          if(path==='/feed/'+index) return route.fulfill({json:listings.map(row=>({...row,description:undefined,detailPath}))});
          if(path==='/favicon.svg') return route.fulfill({contentType:'image/svg+xml',body:await readFile('public'+path)});
          assert.ok(assets.has(path),path);
          const type=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript';
          return route.fulfill({headers:{'Content-Security-Policy':policy},contentType:type+'; charset=utf-8',body:assets.get(path)});
        } catch (error) { errors.push(error.message.slice(0,210));return route.abort(); }
      });
      const page=await context.newPage();
      if (scenario==='unsupported browser')
        await page.addInitScript(()=>Object.defineProperty(navigator,'userActivation',{value:undefined}));
      await page.addInitScript(({contact,marker})=>{
        localStorage.setItem('careerkit:profile',JSON.stringify({...contact,city:marker,screening:'What is your earliest start date? | After graduation'}));
        localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'example',name:'QA master',text:'Casey Example\nExperience\nBuilt tests in SQL and Python.',updatedAt:Date.now()}]));
        localStorage.setItem('careerkit:defaultResumeId','example');
      },{contact,marker});
      const showDirect=async()=>{
        const direct=page.getByRole('button',{name:'Employer links only',exact:true});
        if(await direct.getAttribute('aria-pressed')!=='true') await direct.click();
      };
      const dialog=page.getByRole('dialog'),button=name=>dialog.getByRole('button',{name,exact:true});
      const tracker=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')||'[]'));
      try {
        if (linked && !fromJobs) {
          await page.goto(base+'/apply/');
          const field=page.getByLabel('Job link');
          await field.fill('https://jobs.lever.co/workshop/'+postingId+(lost?'/apply':''));
          await page.getByText(/Matched the employer’s published job/).waitFor();
          assert.equal(await page.getByRole('textbox',{name:/^Job description/}).inputValue(),opening.description);
          await page.getByRole('button',{name:'Start application',exact:true}).click();
        } else {
          await page.goto(base+'/jobs/');
          if(fromJobs) await showDirect();
          const jobs=page.locator('article.job');
          const chosen=fromJobs?jobs.filter({hasText:'We’ll check the employer'}):jobs;
          await chosen.getByRole('button',{name:'Apply',exact:true}).first().click();
        }
        const accurate=dialog.getByRole('checkbox',{name:/reviewed both documents/i});
        await accurate.waitFor();
        assert.deepEqual(calls,[]);
        assert.ok(await button('Check employer requirements').isDisabled());
        assert.equal(await button('Track application').count(),0);
        await accurate.check();
        allowCheck=true;
        await button('Check employer requirements').click();
        if (scenario==='unsupported browser') {
          await dialog.getByText('Stopped before sending').waitFor();
          await dialog.getByRole('link',{name:'Open employer posting'}).waitFor();
          assert.deepEqual(calls,[]);assert.deepEqual(await tracker(),[]);
        } else if (scenario==='login'||scenario==='closed') {
          await dialog.getByText('Stopped before sending').waitFor();
          const handoff=dialog.getByRole('link',{name:'Open employer posting'});
          if (scenario==='login') {
            assert.match(await dialog.innerText(),/Sign in on the employer site/);
            assert.equal(await handoff.getAttribute('href'),opening.applyUrl);
            await dialog.getByText('Complete this application manually').waitFor();
            for (const [label,expected] of [['Resume DOCX','Built tests in SQL'],['Cover letter DOCX',opening.company]]) {
              const pending=page.waitForEvent('download');
              await button(label).click();
              const file=await pending;
              const xml=unzipSync(await readFile(await file.path()))['word/document.xml'];
              assert.ok(new TextDecoder().decode(xml).includes(expected));
              await file.delete();
            }
          } else {
            assert.match(await dialog.innerText(),/closed this job/);
            assert.equal(await handoff.count(),0);
          }
          assert.equal(await button('Send application').count(),0);
          assert.deepEqual(calls,['GET']);assert.deepEqual(await tracker(),[]);
          if (scenario==='login') {
            await button('Save documents in Tracker').click();
            await dialog.getByText(/Documents saved. In Tracker/).waitFor();
            const [row]=await tracker();
            assert.equal(row.status,'Ready for review');
            assert.equal(row.date,'');
            assert.deepEqual(row.pack.profile,{});
            assert.deepEqual(row.pack.answers,[]);
            assert.ok(!row.receipt && !row.pack.confirmation && !row.pack.deliveryApproval);
            await dialog.getByRole('link',{name:'View in Tracker'}).click();
            assert.equal(await page.getByRole('link',{name:'Open employer posting'}).getAttribute('href'),opening.applyUrl);
            await page.getByText('Already submitted?',{exact:true}).waitFor();
            await page.goto(base+'/jobs/');
            await page.locator('article.job').first().getByRole('link',{name:'Check application'}).waitFor();
            assert.deepEqual(calls,['GET']);
          }
        } else {
          const send=button('Send application');
          await send.waitFor();
          await dialog.getByText(/Review valid until/).waitFor();
          assert.equal(await send.isDisabled(),!lever);
          assert.equal(await dialog.getByLabel('Full name',{exact:true}).inputValue(),contact.name);
          if(lever) {
            assert.equal(await dialog.getByLabel('Phone',{exact:true}).inputValue(),contact.tel);
            assert.match(await dialog.locator('#sd-processing').innerText(),/resume file to Lever.*plain text in the comments field/);
            assert.match(await send.getAttribute('aria-describedby'),/sd-processing/);
            if (scenario==='lever approved' && process.env.SINGLE_DELIVERY_SHOTS)
              await page.screenshot({path:process.env.SINGLE_DELIVERY_SHOTS+'/lever-review.png'});
          }
          else {
            assert.equal(await dialog.getByLabel('What is your earliest start date?',{exact:true}).inputValue(),'After graduation');
            await dialog.getByLabel('Notice period',{exact:true}).fill('Two weeks');
          }
          assert.ok(await send.isEnabled());
          if (scenario==='approval expired') {
            await page.evaluate(()=>{
              const late=Date.now()+11*60*1000;
              Date.now=()=>late;
              window.dispatchEvent(new Event('focus'));
            });
            await dialog.getByText(/This review expired/).waitFor();
            assert.ok(await send.isDisabled());
            assert.deepEqual(calls,['GET']);
            assert.deepEqual(await tracker(),[]);
            assert.deepEqual(errors,[]);
            continue;
          }
          if (scenario==='accepted') {
            await dialog.evaluate(el=>el.scrollTop=0);
            const box=await send.boundingBox();
            assert.ok(box && box.y>=0 && box.y+box.height<=page.viewportSize().height);
            assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
            if (process.env.SINGLE_DELIVERY_SHOTS) await page.screenshot({path:process.env.SINGLE_DELIVERY_SHOTS+'/mock-review.png'});
          }
          await send.evaluate(el=>el.click());
          assert.deepEqual(calls,['GET']);assert.deepEqual(await tracker(),[]);
          if(scenario.endsWith('denied')) await page.evaluate(proof=>{
            const set=Storage.prototype.setItem;
            Storage.prototype.setItem=function(key,value) {
              if (proof ? this===sessionStorage && key.startsWith('careerkit:receipt-check:')
                  : this===localStorage && key==='careerkit:tracker' && value.includes('Submission unverified')) {
                throw new DOMException('Unavailable','QuotaExceededError');
              }
              return set.call(this,key,value);
            };
          },scenario==='proof denied');
          approved=true;
          await send.click();
          if (['throttled','concurrent record','storage denied','proof denied'].includes(scenario)) {
            await dialog.getByText('Stopped before sending').waitFor();
            const warning={'throttled':/limiting requests/,'concurrent record':/Already tracked/,
              'storage denied':/existing application records/,'proof denied':/tab storage/};
            assert.match(await dialog.innerText(),warning[scenario]);
            assert.equal(await dialog.getByRole('link',{name:'Open employer posting'}).count(),0);
            assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(key=>key.startsWith('careerkit:receipt-check:'))),false);
            assert.deepEqual(calls,['GET','GET']);
            assert.deepEqual((await tracker()).map(x=>x.id),scenario==='concurrent record'?['other-tab']:[]);
          } else if (scenario==='changed' || scenario==='profile reset' || scenario==='lever processing changed') {
            if (lever) {assert.deepEqual(events,[]);assert.equal(scans,0);assert.equal(dispatches,0);}
            await dialog.getByText('Stopped before sending').waitFor();
            assert.deepEqual(calls,['GET','GET']);assert.deepEqual(await tracker(),[]);
          } else {
            await dialog.getByText('Sending application…',{exact:true}).waitFor();
            const pending=await tracker();
            assert.equal(pending.length,1);assert.equal(pending[0].status,'Submission unverified');
            assert.equal(pending[0].pack.confirmation,undefined);
            assert.match(pending[0].nextAction,/Attempt ID [0-9a-f-]{36}/);
            assert.equal(await send.count(),0);
            response.resolve();
            await dialog.getByText(accepted?'Sent':'Submission unverified',{exact:true}).waitFor();
            assert.deepEqual(calls,['GET','GET','POST']);
            if (scenario==='accepted' && process.env.SINGLE_DELIVERY_SHOTS) await page.screenshot({path:process.env.SINGLE_DELIVERY_SHOTS+'/mock-receipt.png'});
            let [record]=await tracker();
            assert.equal(record.status,accepted?'Applied':'Submission unverified');
            assert.equal(record.receipt,accepted?reference:'');
            if(lever) assert.deepEqual(events,['reserved','sent to stub',accepted||lost?'submitted':'unverified']);
            else assert.equal(record.pack.answers[0].value,'After graduation');
            assert.equal(record.pack.profile.city,undefined);
            assert.equal(record.pack.confirmation?.reference,accepted?reference:undefined);
            const inlineCheck=dialog.getByRole('button',{name:'Check receipt',exact:true});
            assert.equal(await inlineCheck.count(),lever && !accepted?1:0);
            if (inline) {
              assert.equal(lookups,0);
              assert.ok(store.setPaused(true));
              await context.setOffline(true);
              await inlineCheck.click();
              await dialog.getByText(/You’re offline/).waitFor();
              assert.equal(lookups,0);
              await context.setOffline(false);
              // Access revoked after the ledger read must withhold the existing
              // receipt and leave the original attempt available for recovery.
              revokeAtRelease=true;
              await inlineCheck.click();
              await dialog.getByText(/No matching receipt verified/).waitFor();
              assert.equal(lookups,1);
              assert.doesNotMatch(await dialog.innerText(),/LEV-123/);
              assert.deepEqual(await tracker(),[record]);
              assert.equal(dispatches,1);
              revokeAtRelease=false;
              await inlineCheck.click();
              await dialog.getByText('Sent',{exact:true}).waitFor();
              await dialog.getByText(reference,{exact:true}).waitFor();
              assert.equal(await inlineCheck.count(),0);
              [record]=await tracker();
              assert.equal(record.receipt,reference);
              assert.equal(record.status,'Applied');
              assert.deepEqual(calls,['GET','GET','POST']);
              assert.deepEqual(events,['reserved','sent to stub','submitted']);
              accepted=true;
            }
            await dialog.getByRole('link',{name:'View in Tracker'}).click();
            await page.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
            await page.getByText(opening.title,{exact:true}).first().waitFor();
            if(lever) {
              const check=page.getByRole('button',{name:'Check receipt',exact:true});
              assert.equal(lookups,inline?2:0);
              assert.equal(scans,1);
              assert.equal(dispatches,1);
              assert.ok(!JSON.stringify(record).includes(proof));
              assert.ok(!await page.evaluate(p=>JSON.stringify(localStorage).includes(p),proof));
              if (!accepted) {
                // Simulate a restart of the employer process and browser reload.
                assert.ok(store.setPaused(true)); // Freeze sends, keep authorized lookups available.
                store.close();
                store=openLeverStore(ledger);
                if(lost){
                  await page.getByRole('button',{name:'Edit',exact:true}).click();
                  await dialog.getByText('More details',{exact:true}).click();
                  for (const label of ['Next action','Submission method','Application date','Receipt reference']) {
                    assert.equal(await dialog.getByLabel(label,{exact:true}).getAttribute('readonly'),'',label);
                  }
                  await dialog.getByLabel('Follow-up date',{exact:true}).fill('2028-05-02');
                  await dialog.getByLabel('Notes',{exact:true}).fill('Keep this note when the receipt arrives');
                  await button('Save application').click();
                  await dialog.waitFor({state:'hidden'});
                  [record]=await tracker();
                  assert.match(record.notes,/Keep this note/);
                  assert.equal(record.followup,'2028-05-02');
                  assert.match(record.nextAction,/Attempt ID /);
                }
                await page.reload();
                await check.waitFor();
                await check.evaluate(el=>el.click());
                assert.equal(lookups,0);
                await check.click();
                if (lost) {
                  // A receipt for a different attempt cannot repair this one.
                  await page.getByText(/No matching receipt verified/).waitFor();
                  assert.equal(lookups,1);
                  assert.deepEqual(await tracker(),[record]);
                  // A verified receipt can arrive after local storage fills.
                  // Keep the reference visible, the reservation and its proof.
                  await page.evaluate(()=>{
                    const set=Storage.prototype.setItem;
                    Storage.prototype.setItem=function(key,value) {
                      if (this===localStorage && key==='careerkit:tracker') {
                        Storage.prototype.setItem=set;
                        throw new DOMException('Storage full','QuotaExceededError');
                      }
                      return set.call(this,key,value);
                    };
                  });
                  await check.click();
                  await page.getByText('Employer receipt '+reference+' verified. Tracker could not save it').waitFor();
                  // Receipt instructions must not take the entire right-hand
                  // column on a phone and collapse the job details to zero.
                  const row=page.locator('.tracker-table tbody tr').filter({has:check});
                  assert.match(await row.innerText(),/No confirmation saved in Tracker\./);
                  assert.doesNotMatch(await row.innerText(),/before trying again/);
                  for (const width of [320,390,768,1280]) {
                    await page.setViewportSize({width,height:850});
                    const layout=await row.evaluate(el=>{
                      const [job,,status,,,actions]=el.cells;
                      return {readable:job.clientWidth>=100 && status.clientWidth>=100,
                        stacked:actions.getBoundingClientRect().top>=status.getBoundingClientRect().bottom,
                        fits:el.scrollWidth<=el.clientWidth+1 && actions.scrollWidth<=actions.clientWidth+1};
                    });
                    assert.ok(layout.readable && layout.fits && (width>390 || layout.stacked),
                      'Tracker receipt layout at '+width+'px '+JSON.stringify(layout));
                    if (process.env.SINGLE_DELIVERY_SHOTS && width===390) await row.screenshot({
                      path:process.env.SINGLE_DELIVERY_SHOTS+'/mock-storage-warning.png',
                    });
                  }
                  assert.equal(lookups,2);
                  assert.deepEqual(await tracker(),[record]);
                  assert.equal(dispatches,1);
                  await check.click();
                  await page.getByText('Employer receipt · '+reference,{exact:true}).waitFor();
                  [record]=await tracker();
                  assert.equal(record.pack.confirmation.reference,reference);
                  assert.match(record.notes,/Keep this note/);
                  assert.equal(record.status,'Applied');
                  assert.equal(await check.count(),0);
                  accepted=true;
                } else {
                  await page.getByText(/No matching receipt verified/).waitFor();
                  assert.deepEqual(await tracker(),[record]);
                }
                assert.equal(lookups,lost?3:1);
                assert.equal(events.filter(x=>x==='sent to stub').length,1);
              } else assert.equal(await check.count(),0);
              assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(key=>key.startsWith('careerkit:receipt-check:'))),!accepted);
              // A real mail import is a separate user decision. Even a message
              // that sounds conclusive cannot verify an ambiguous submission.
              const click=name=>page.getByRole('button',{name,exact:true}).click();
              await click('Inbox');
              await click('Sync messages');
              const eml='From: hiring@example.test\nSubject: Application received\n\nThanks for applying to '+record.company+' for '+record.title+'. Reference '+reference+'.';
              await dialog.getByLabel('Choose .eml files',{exact:true}).setInputFiles({
                name:'message.eml',mimeType:'message/rfc822',buffer:Buffer.from(eml)
              });
              const pick=name=>dialog.getByRole('combobox',{name,exact:true});
              assert.equal(await pick('Category').inputValue(),'Applied');
              assert.equal(await pick('Link to application').inputValue(),record.id);
              await dialog.getByLabel('Include this message',{exact:true}).check();
              await click('Save selected (1)');
              await page.getByText('Saved 1 message in this browser.').waitFor();
              await page.locator('.mail-item').filter({hasText:'Application received'}).click();
              await click('View application');
              assert.equal(await page.getByLabel('Job title',{exact:true}).inputValue(),record.title);
              await dialog.getByText('Reviewed application',{exact:true}).click();
              const evidence=await dialog.locator('.tr-pack').innerText();
              assert.doesNotMatch(evidence,/observed by the extension/);
              assert.match(evidence,accepted?/Employer receipt/:/No confirmation saved/);
              assert.deepEqual(await tracker(),[record]);
            }
            await page.goto(base+'/jobs/');
            await page.locator('article.job').first().waitFor();
            if(fromJobs) {
              await showDirect();
              const alias=page.locator('article.job').filter({hasText:'Check application history'});
              await alias.getByRole('link',{name:'Check application'}).waitFor();
              assert.doesNotMatch(await alias.innerText(),/LEV-123/);
              assert.equal((await tracker()).length,1);
            }
            const card=fromJobs ? page.locator('article.job').filter({hasText:'Employer receipt'}) : page.locator('article.job').first();
            await card.getByRole('link',{name:'Check application'}).waitFor();
            assert.equal(await card.getByRole('button',{name:'Apply',exact:true}).count(),0);
            assert.match(await card.innerText(),accepted?new RegExp('Employer receipt · '+reference):/Submission unverified/);
            assert.deepEqual(calls,['GET','GET','POST']);
          }
        }
        assert.deepEqual(errors,[]);
        console.log('Single submission fixture passed · '+scenario);
      } catch (e) {
        console.error('Synthetic case',scenario,calls,errors,(await dialog.innerText({timeout:500}).catch(()=>'' )).slice(-380));
        throw e;
      } finally {
        response.resolve();
        await context.close();
        if (store) {
          store.close();
          await rm(directory,{recursive:true,force:true});
        }
      }
    }
  } finally {await browser.close();}
}
