// The Vite test build uses an isolated .test registry. Every request,
// including the employer's response, is served inside this browser context.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {unzipSync} from 'fflate';
import {createLeverIntake} from '../integrations/lever-intake.mjs';

export async function checkSingleDelivery({assets,base,contact,marker,release,refreshed,detailPath,index,grant,opening}) {
  const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  const policy=(await readFile('public/_headers','utf8')).split('\n')[1].split('Policy: ')[1]
    .replace("connect-src 'self';","connect-src 'self' "+grant.origin+"/jobs/;");
  try {
    for (const scenario of ['accepted','lever approved','lever ambiguous','wrong receipt','disconnected','login','changed','profile reset']) {
      const context=await browser.newContext({viewport:{width:scenario==='accepted'?390:1280,height:850},serviceWorkers:'block'});
      context.setDefaultTimeout(18000);
      const errors=[],calls=[];
      let approved=false,allowCheck=false;
      const response=Promise.withResolvers();
      const lever=scenario.startsWith('lever '), accepted=scenario==='accepted'||scenario==='lever approved';
      const reference=lever?'LEV-123':'TEST-123';
      const postingId='11111111-2222-4333-8444-555555555555';
      const events=[];
      // The employer adapter runs here, outside the website. Only its provider
      // transport, permission records and custody of the test key are stubbed.
      const intake=lever && createLeverIntake({
        grant,website:base,job:opening.sourceId,title:opening.title,site:'workshop',postingId,region:'global',fixture:true,
        lookup:async()=>({postingId,title:opening.title,step:'ready',fields:['name','email','tel']}),
        allow:async()=>true,getKey:async()=>crypto.randomUUID(),
        reserve:async({email})=>{
          if(!approved||email!==contact.email||events.length) return false;
          events.push('reserved');return true;
        },
        record:async({status,receipt})=>{
          events.push(status);return !accepted||receipt===reference;
        },
        transport:async(url,{method,body})=>{
          assert.equal(new URL(url).pathname,'/v0/postings/workshop/'+postingId);
          assert.equal(method,'POST');assert.deepEqual(events,['reserved']);
          assert.equal(body.get('name'),contact.name);assert.equal(body.get('email'),contact.email);
          assert.equal(body.get('phone'),contact.tel);assert.equal(body.get('silent'),'true');
          assert.ok(body.get('comments').includes(opening.company));
          const xml=unzipSync(new Uint8Array(await body.get('resume').arrayBuffer()))['word/document.xml'];
          assert.ok(new TextDecoder().decode(xml).includes('Built tests in SQL'));
          events.push('sent to stub');
          await response.promise;
          return Response.json(accepted?{ok:true,applicationId:reference}:{ok:true});
        },
      });
      context.on('weberror',e=>errors.push(e.error().message));
      await context.routeWebSocket('**/*',socket=>{errors.push('Socket');return socket.close();});
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        try {
          if (url.href===opening.applyUrl+'/careerkit/single') {
            const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
            const sent=await req.allHeaders();
            assert.ok(allowCheck && !sent.authorization && !sent.cookie && !sent.referer);
            if (req.method()==='OPTIONS') return route.fulfill({status:204,headers});
            calls.push(req.method());
            if(lever){
              assert.ok(req.method()==='GET'||approved);
              const result=await intake(new Request(url,{method:req.method(),headers:sent,body:req.postDataBuffer()}));
              return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
            }
            if (req.method()==='GET') {
              assert.ok(!req.postData());
              if (scenario==='profile reset' && approved)
                await page.evaluate(()=>localStorage.clear());
              const step=scenario==='login'?'login':scenario==='changed' && approved?'declaration':'ready';
              return route.fulfill({status:200,headers,json:{version:2,job:opening.sourceId,
                company:opening.company,title:opening.title,approval:grant.approval,step,fields:['name','email','notice','start']}});
            }
            assert.ok(approved);
            assert.deepEqual(calls,['GET','GET','POST']);
            const data=req.postDataBuffer();
            assert.ok(data && !data.includes(marker));
            const body=await new Response(data,{headers:req.headers()}).formData();
            assert.deepEqual([...body.keys()].sort(),['approval','attempt','email','letter','name','notice','resume','start']);
            assert.equal(body.get('approval'),grant.approval);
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
          if(path==='/feed/'+detailPath) return route.fulfill({json:[opening]});
          if(path==='/feed/'+index) return route.fulfill({json:[{...opening,description:undefined,detailPath}]});
          if(path==='/favicon.svg'||path==='/flight.svg') return route.fulfill({contentType:'image/svg+xml',body:await readFile('public'+path)});
          assert.ok(assets.has(path),path);
          const type=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript';
          return route.fulfill({headers:{'Content-Security-Policy':policy},contentType:type+'; charset=utf-8',body:assets.get(path)});
        } catch (error) { errors.push(error.message.slice(0,210));return route.abort(); }
      });
      const page=await context.newPage();
      await page.addInitScript(({contact,marker})=>{
        localStorage.setItem('careerkit:profile',JSON.stringify({...contact,city:marker,screening:'What is your earliest start date? | After graduation'}));
        localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'example',name:'QA master',text:'Casey Example\nExperience\nBuilt tests in SQL and Python.',updatedAt:Date.now()}]));
        localStorage.setItem('careerkit:defaultResumeId','example');
      },{contact,marker});
      const dialog=page.getByRole('dialog'),button=name=>dialog.getByRole('button',{name,exact:true});
      const tracker=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')||'[]'));
      try {
        await page.goto(base+'/jobs/');
        await page.locator('article.job').getByRole('button',{name:'Apply',exact:true}).first().click();
        const accurate=dialog.getByRole('checkbox',{name:/reviewed both documents/i});
        await accurate.waitFor();
        assert.deepEqual(calls,[]);
        assert.ok(await button('Check employer requirements').isDisabled());
        await accurate.check();
        allowCheck=true;
        await button('Check employer requirements').click();
        if (scenario==='login') {
          await dialog.getByText('Stopped before sending').waitFor();
          assert.match(await dialog.innerText(),/Sign in on the employer site/);
          assert.deepEqual(calls,['GET']);assert.deepEqual(await tracker(),[]);
        } else {
          const send=button('Send application');
          await send.waitFor();
          assert.equal(await send.isDisabled(),!lever);
          assert.equal(await dialog.getByLabel('Full name',{exact:true}).inputValue(),contact.name);
          if(lever) assert.equal(await dialog.getByLabel('Phone',{exact:true}).inputValue(),contact.tel);
          else {
            assert.equal(await dialog.getByLabel('What is your earliest start date?',{exact:true}).inputValue(),'After graduation');
            await dialog.getByLabel('Notice period',{exact:true}).fill('Two weeks');
          }
          assert.ok(await send.isEnabled());
          if (scenario==='accepted') {
            await dialog.evaluate(el=>el.scrollTop=0);
            const box=await send.boundingBox();
            assert.ok(box && box.y>=0 && box.y+box.height<=page.viewportSize().height);
            assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
            if (process.env.SINGLE_DELIVERY_SHOTS) await page.screenshot({path:process.env.SINGLE_DELIVERY_SHOTS+'/mock-review.png'});
          }
          await send.evaluate(el=>el.click());
          assert.deepEqual(calls,['GET']);assert.deepEqual(await tracker(),[]);
          approved=true;
          await send.click();
          if (scenario==='changed' || scenario==='profile reset') {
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
            const [record]=await tracker();
            assert.equal(record.status,accepted?'Applied':'Submission unverified');
            assert.equal(record.receipt,accepted?reference:'');
            if(lever) assert.deepEqual(events,['reserved','sent to stub',accepted?'submitted':'unverified']);
            else assert.equal(record.pack.answers[0].value,'After graduation');
            assert.equal(record.pack.profile.city,undefined);
            assert.equal(record.pack.confirmation?.reference,accepted?reference:undefined);
            await dialog.getByRole('link',{name:'View in Tracker'}).click();
            await page.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
            await page.getByText(opening.title,{exact:true}).first().waitFor();
            if(lever) {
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
              assert.deepEqual(await tracker(),[record]);
            }
            await page.goto(base+'/jobs/');
            await page.locator('article.job').first().waitFor();
            const card=page.locator('article.job').first();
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
      } finally {response.resolve();await context.close();}
    }
  } finally {await browser.close();}
}
