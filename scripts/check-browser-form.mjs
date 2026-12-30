import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {unzipSync} from 'fflate';

// No extension, no DNS and no live intake. Separate origins exercise the
// real browser security boundary and use the actual employer receiver.
export async function checkBrowserForm({assets,base,contact,marker,release,refreshed,detailPath,index,webForm,opening}) {
  const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  try {
    const receiver=await readFile('integrations/employer-prefill.mjs','utf8');
    const cfg={site:base,company:opening.company,title:opening.title,job:opening.sourceId,approval:webForm.approval};
    const policy=(await readFile('public/_headers','utf8')).split('\n')[1].split('Policy: ')[1]+'; frame-src '+webForm.origin+'/jobs/';
    for (const blocked of [false,true]) {
      const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
      const errors=[];
      let opened=0,allowed=false;
      context.setDefaultTimeout(18000);
      context.on('weberror',()=>errors.push('Browser error'));
      await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected socket');return socket.close();});
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if (req.method()!=='GET'||req.postData()||url.search||JSON.stringify(req.headers()).includes(marker)) {
          errors.push('Unexpected network activity');return route.abort();
        }
        if (url.href===opening.applyUrl+'/careerkit/review' && !req.headers().referer && allowed && ++opened===1) {
          return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <style>
              body{font:14px/1.4 system-ui;color:#16334c;margin:16px}
              strong{display:block;font-size:17px}small{display:block;color:#475c72;margin-bottom:16px}
              label{display:block;font-weight:600;margin:10px 0}
              input,button{display:block;border:1px solid #abbac9;border-radius:6px;
                width:100%;box-sizing:border-box;padding:8px;background:white;color:inherit;font:inherit;font-weight:400}
              input[type=file]{font-size:12px}
              button{background:#1a4269;color:white;font-weight:600;min-height:40px;margin:16px 0}
            </style>
            <strong>Testing Intern</strong><small>Controlled employer test · No delivery</small>
            <form method="post" enctype="multipart/form-data">
              <label>Name<input name="name"></label><label>Email<input name="email" type="email"></label>
              <label>Phone<input name="tel" type="tel"></label>
              <label>Resume<input name="resume" type="file"></label>
              <label>Cover letter<input name="letter" type="file"></label>
              ${blocked?'<input type="password" autocomplete="off">':''}
              <button>Submit</button>
            </form><script type="module">${receiver}
            const form=document.forms[0];
            window.submits=0;
            form.onsubmit=e=>{e.preventDefault();window.submits++};
            installEmployerPrefill({...(${JSON.stringify(cfg)}),form});</script>`});
        }
        if(url.origin!==base) {errors.push('Unapproved origin');return route.abort();}
        const path=url.pathname.endsWith('/')?'/index.html':url.pathname;
        if(path==='/feed/index.json') return route.fulfill({json:{release,refreshed,segments:{worldwide:[detailPath]},indexes:{worldwide:index}}});
        if(path==='/feed/'+detailPath) return route.fulfill({json:[opening]});
        if(path==='/feed/'+index) return route.fulfill({json:[{...opening,description:undefined,detailPath}]});
        if (path==='/favicon.svg'||path==='/flight.svg') return route.fulfill({contentType:'image/svg+xml',body:await readFile('public'+path)});
        if (!assets.has(path)) {errors.push('Unexpected asset');return route.abort();}
        return route.fulfill({headers:{'Content-Security-Policy':policy},contentType:path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript',body:assets.get(path)});
      });
      const page=await context.newPage();
      const button=name=>page.getByRole('button',{name,exact:true});
      const dialog=page.getByRole('dialog');
      await page.goto(base+'/jobs/');
      await page.evaluate(({contact,marker})=>localStorage.setItem('careerkit:profile',
        JSON.stringify({...contact,city:marker,givenName:'Casey',familyName:'Example'})),{contact,marker});
      if (!blocked) {
        await page.locator('article.job').getByRole('button',{name:'Review application',exact:true}).click();
        await dialog.getByLabel('Standard resume').waitFor();
        assert.equal(await button('Fill employer form').count(),0);
        await button('Close application').click();
      }
      await page.goto(base+'/autopilot/');
      await page.getByLabel('Resume for review queue').fill('Casey Example\nExperience\nBuilt tests in SQL and Python.');
      // Two criteria have a 60% ceiling.
      await page.getByLabel('Minimum match (%)').fill('60');
      await button('Start review queue').click();
      await button('Apply').click();
      const fill=button('Fill employer form');
      await fill.waitFor();
      assert.ok(await fill.isDisabled());
      // The DOCX status directly above this control reflows on narrow screens.
      await dialog.getByText(/Resume and cover letter ready/).waitFor();
      await dialog.locator('.answer-review summary').click();
      await dialog.locator('.answer-review[open]').waitFor();
      assert.ok(!(await dialog.locator('.answer-review').innerText()).includes(marker));
      await button('Omit Full name').click();
      await button('Include reviewed answers').click();
      await dialog.getByRole('checkbox',{name:/reviewed both documents/}).check();
      assert.ok(await fill.isDisabled());
      await dialog.locator('.answer-review summary').click();
      await button('Restore Full name').click();
      await button('Remove answers from pack').click();
      await button('Include reviewed answers').click();
      await dialog.getByRole('checkbox',{name:/reviewed both documents/}).check();
      await dialog.getByText(/Resume and cover letter ready/).waitFor();
      assert.equal(opened,0);
      await fill.evaluate(button=>button.click());
      assert.equal(await dialog.locator('iframe').count(),0);
      allowed=true;
      await fill.click();
      await dialog.getByText(blocked?/Form unavailable. No details shared/:/Form filled. Check both files/).waitFor();
      assert.equal(opened,1);
      const [row]=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
      assert.equal(row.status,'Ready for review');
      assert.equal(row.pack.deliveryApproval,undefined);
      assert.deepEqual(row.pack.profile,contact);
      assert.ok(!JSON.stringify(row.pack).includes(marker));
      if (!blocked) {
        const frame=page.frameLocator('iframe');
        for (const [key,value] of Object.entries(contact)) assert.equal(await frame.locator('[name='+key+']').inputValue(),value);
        for (const [field,expected] of [['resume','Built tests in SQL and Python.'],['letter',opening.company]]) {
          const bytes=await frame.locator('[name='+field+']').evaluate(async el=>Array.from(new Uint8Array(await el.files[0].arrayBuffer())));
          const text=new TextDecoder().decode(unzipSync(new Uint8Array(bytes))['word/document.xml']);
          assert.ok(text.includes(expected) && !text.includes(marker));
        }
        assert.equal(await frame.locator('body').evaluate(()=>window.submits),0);
        assert.ok(await frame.getByRole('button',{name:'Submit'}).isVisible());
        assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
        if(process.env.CAREERKIT_QA_SHOTS) await dialog.screenshot({path:process.env.CAREERKIT_QA_SHOTS+'/controlled-form.png'});
      }
      assert.deepEqual(errors,[]);
      assert.deepEqual(await context.cookies(),[]);
      await context.close();
    }
    console.log('Website only passed · separate form permission, consent, both DOCX attachments, login stop and no submission.');
  } finally {await browser.close();}
}
