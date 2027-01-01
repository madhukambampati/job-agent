import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright';

// Hostile text in saved records, a resume, an email and the address bar must
// stay text. The production security headers are not served here on purpose, so
// the page itself has to hold.
const preview=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try {
  const base=await new Promise((done,fail)=>{createInterface({input:preview.stdout}).on('line',line=>{const url=line.replace(/\x1b\[[0-9;]*m/g,'').match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url)done(url);});preview.once('exit',()=>fail(new Error('No preview')));});
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext(),page=await context.newPage(),outside=[],dialogs=[];
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base)||/^(?:data|blob):/.test(url))return route.continue();outside.push(url);return route.abort();});
  page.on('dialog',dialog=>{dialogs.push(dialog.message());void dialog.dismiss();});
  const bad='<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>"\'><svg onload=window.pwned=1>';
  await page.goto(base+'/application-tracker/');
  await page.evaluate(bad=>{
    const row=(id,url)=>({id,title:'QA '+bad,company:'Maple '+bad,country:'Canada '+bad,url,resume:bad,date:'2026-12-01',interview:'',followup:'',notes:bad,status:'Applied',recruiter:bad,timeline:[]});
    localStorage.setItem('careerkit:tracker',JSON.stringify([row('a1','javascript:window.pwned=1'),row('a2','data:text/html,<script>parent.pwned=1</script>')]));
  },bad);
  const clean=async where=>{
    assert.equal(await page.evaluate(()=>window.pwned),undefined,where);
    assert.equal(await page.locator('img[src="x"],svg[onload],[onerror]').count(),0,where);
    assert.equal(await page.locator('a[href^="javascript:" i],a[href^="data:text" i]').count(),0,where+' has no script link');
  };
  await page.reload();await page.getByText('QA <img src=x').first().waitFor();await clean('Tracker');
  await page.getByRole('button',{name:'Search for hiring manager'}).first().click();await page.getByRole('dialog',{name:'Follow up'}).waitFor();await clean('Follow up');
  for(const path of ['/dashboard/','/apply/?job='+encodeURIComponent(bad),'/jobs/canada/?q='+encodeURIComponent(bad),'/jobs/canada/?url=javascript:window.pwned=1','/application-tracker/#inbox','/profile/#'+encodeURIComponent(bad)]) {
    await page.goto(base+path);await page.locator('main h1').first().waitFor();await page.waitForTimeout(300);await clean(path);
  }
  await page.goto(base+'/apply/');
  await page.getByRole('textbox',{name:'Job title',exact:true}).fill('QA '+bad);await page.getByRole('textbox',{name:'Company',exact:true}).fill('Maple '+bad);
  await page.getByRole('textbox',{name:'Job description',exact:true}).fill('Test the checkout. '+bad);await page.getByRole('button',{name:'Start application',exact:true}).click();
  await page.waitForTimeout(800);await clean('Application editor');
  assert.deepEqual(outside,[],'hostile text makes no request');assert.deepEqual(dialogs,[]);
  console.log('Injection smoke passed. Tracker, follow-up, Apply, Jobs and Profile keep hostile text as text, with no outside request.');
} finally { await browser?.close();preview.kill(); }
