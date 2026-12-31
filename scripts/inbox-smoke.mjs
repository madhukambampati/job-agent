// Synthetic imports in an isolated browser. This test never opens an email provider.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port='4247', base='http://127.0.0.1:'+port;
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
const marker='PRIVATE_INBOX_FIXTURE_7619';
const message='From: Test Team <team@example.test>\r\nSubject: Interview invitation\r\nDate: Tue, 1 Sep 2026 10:00:00 +0000\r\nContent-Type: text/html; charset=utf-8\r\n\r\n'+
  '<img src="https://tracking.example.test/'+marker+'"><p>'+marker+'</p><script>alert(1)</script>';
const applied='From: team@example.test\nSubject: Application received\n\nWe received your application.';
let browser;
try {
  for(let i=0;;i++){
    try{if((await fetch(base)).ok)break;}catch{}
    if(i>40)throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:880},serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request();
    if(!req.url().startsWith(base+'/')||req.method()!=='GET'||req.url().includes(marker)||req.url().includes('?')){
      errors.push('Unexpected outbound request');return route.abort();
    }
    return route.continue();
  });
  const labels=name=>page.getByLabel(name,{exact:true});
  const field=name=>page.getByRole('combobox',{name,exact:true});
  const btn=name=>page.getByRole('button',{name,exact:true});
  const click=name=>btn(name).click();
  const stored=key=>page.evaluate(k=>JSON.parse(localStorage.getItem('careerkit:'+k)||'[]'),key);
  const confirm=()=>page.once('dialog',d=>d.accept());
  const upload=raw=>labels('Choose .eml file').setInputFiles({name:'mock.eml',mimeType:'message/rfc822',buffer:Buffer.from(raw)});
  const restore=data=>labels('Restore inbox').setInputFiles({name:'inbox.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  const download=async name=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(name)]);
    return JSON.parse(await readFile(await file.path(),'utf8'));
  };
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto(base+'/application-tracker/');
  await click('Add application');
  await labels('Job title').fill('Synthetic analyst');
  await labels('Company').fill('Mock employer');
  await click('Save application');
  await click('Inbox');
  const before=await stored('tracker');
  const id=before[0].id;
  await page.getByText('No messages yet').waitFor();
  await click('Import email');
  await upload(message);
  await page.locator('.mail-body').filter({hasText:marker}).waitFor();
  assert.equal(await page.locator('.mail-body img, .mail-body script').count(),0);
  assert.deepEqual(await stored('inbox'),[]);
  assert.equal(await field('Category').inputValue(),'Interview');
  await field('Link to application').selectOption(id);
  await click('Save message');
  await page.getByText('1 unread',{exact:false}).waitFor();
  assert.equal((await stored('inbox'))[0].applicationId,id);
  await click('Import email');
  await upload(message);
  await page.getByText('That message is already in your inbox.').waitFor();
  await click('Close import');
  await click('Import email');
  await labels('Or paste email source').fill(applied);
  await click('Preview message');
  await field('Link to application').selectOption(id);
  assert.equal(await field('Category').inputValue(),'Applied');
  await click('Save message');
  const msg=subject=>page.locator('.mail-item').filter({hasText:subject});
  await msg('Application received').click();
  await click('View application');
  assert.equal(await labels('Job title').inputValue(),'Synthetic analyst');
  await click('Close editor');
  assert.deepEqual(await stored('tracker'),before);
  await field('Category').selectOption('Recruiter');
  await field('Link to application').selectOption('');
  assert.equal(await btn('View application').count(),0);
  await click('Mark unread');
  await click('Back to messages');
  await page.locator('.mail-folders button').filter({hasText:'Interview'}).click();
  assert.equal(await page.locator('.mail-item').count(),1);
  await msg('Interview invitation').click();
  await click('Mark unread');
  await click('Mark read');
  await click('Back to messages');
  await click('Unread');
  await click('Clear filters');
  await labels('Search inbox').fill('Synthetic analyst');
  assert.equal(await page.locator('.mail-item').count(),1);
  await click('Applications');
  await click('1 message');
  assert.equal(await field('Filter by application').inputValue(),id);
  await click('Import email');
  await upload('From: team@example.test\nSubject: New vacancy\n\nAnother role at an unrelated firm.');
  const link=page.getByRole('dialog').getByRole('combobox',{name:'Link to application'});
  await link.waitFor();
  assert.equal(await link.inputValue(),'');
  await click('Close import');
  assert.equal(await field('Filter by application').inputValue(),id);
  await page.setViewportSize({width:320,height:770});
  await fits();
  await msg('Interview invitation').click();
  await page.locator('.mail-body').filter({hasText:marker}).waitFor();
  await fits();
  await click('Back to messages');
  await page.getByText('Inbox backup and privacy').click();
  const backup=await download('Backup inbox');
  assert.equal(backup.mail.length,2);
  await restore({...backup,mail:[{...backup.mail[0],category:'fake'}]});
  await page.getByText(/Invalid inbox backup/).waitFor();
  assert.deepEqual(await stored('inbox'),backup.mail);
  confirm();await click('Clear inbox');
  await page.getByText('No messages yet').waitFor();
  confirm();await restore(backup);
  await page.getByText('Inbox restored.').waitFor();
  assert.deepEqual(await stored('inbox'),backup.mail);
  await page.goto(base+'/application-tracker/#inbox');
  await msg('Interview invitation').click();
  confirm();await click('Delete message');
  assert.equal((await stored('inbox')).length,1);
  assert.deepEqual(await stored('tracker'),before);
  await click('Privacy & data');
  assert.deepEqual((await download('Download my data')).inbox,await stored('inbox'));
  confirm();await Promise.all([page.waitForEvent('load'),click('Clear all site data')]);
  await page.getByText('No messages yet').waitFor();
  assert.deepEqual(await stored('inbox'),[]);
  assert.deepEqual(errors,[]);
  console.log('Inbox passed. Local file and paste, safe preview, opt-in link, filters, mobile, backup, deletion, no private requests and no application status change.');
} finally {
  await browser?.close();
  preview.kill();
}
