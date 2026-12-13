import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4198';
const preview = spawn('python3',['scripts/local-preview.py','--port','4198'],{stdio:'ignore'});
const marker = 'CAREERKIT_TRACKER_PRIVATE_1729';
const url = 'https://example.com/job';
let browser;
try {
  for (let i=0; ; i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i > 30) throw new Error('Local preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:360,height:800},timezoneId:'UTC'});
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-13T17:00:00Z'));
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.route('**/*',route => {
    const request = route.request();
    if (!request.url().startsWith(base+'/') || request.method() !== 'GET' || request.url().includes(marker) || request.url().includes('?')) {
      errors.push('Unexpected request'); return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole('button',{name,exact:true});
  const upload = (name,data) => page.getByLabel(name,{exact:true}).setInputFiles({
    name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
  });
  const confirm = () => page.once('dialog',d => d.accept());
  const dialog = page.getByRole('dialog');
  const row = page.locator('.tracker-table tbody tr');
  const fits = async selector => assert.ok(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth));
  const download = async name => {
    const file = page.waitForEvent('download');
    await button(name).click();
    return readFile(await (await file).path(),'utf8');
  };
  async function add() {
    await button('Add application').click();
    await dialog.getByLabel('Job title').fill(marker);
    await dialog.getByLabel('Company',{exact:true}).fill('Synthetic company');
    await button('Save application').click();
  }
  await page.goto(base+'/application-tracker/');
  await page.getByRole('heading',{name:'Tracker',exact:true}).waitFor();
  for (const width of [320,390,768,360]) {
    await page.setViewportSize({width,height:800});
    await fits('body');
    await fits('.tr-views');
    const bounds = await page.locator('.tr-views button').evaluateAll(items => items.map(item => item.getBoundingClientRect()));
    assert.equal(bounds.length,3);
    assert.ok(bounds.every(item => item.top === bounds[0].top && item.height <= 44), 'All view labels fit on one line');
  }
  assert.equal(await dialog.count(),0);
  await add();
  await row.filter({hasText:marker}).waitFor();
  await page.reload();
  await row.filter({hasText:marker}).waitFor();
  await add();
  await dialog.getByText('An application for this job already exists.').waitFor();
  await page.keyboard.press('Escape');
  await button('Edit').click();
  await dialog.getByRole('combobox',{name:'Status',exact:true}).selectOption('Interested');
  await dialog.getByText('More details').click();
  await dialog.getByLabel('Follow-up date').fill('2026-12-13');
  await dialog.getByLabel('Application link').fill(url);
  await dialog.getByLabel('Notes').fill('=SUM(1,2)');
  await fits('.tr-editor');
  await button('Save application').click();
  await row.filter({hasText:'Interested'}).waitFor();
  await page.getByText('Due today').waitFor();
  await fits('.tracker-table');
  await fits('html');
  await page.getByLabel('Search records').fill('missing');
  await page.getByText('No matching applications').waitFor();
  await button('Clear filters').click();
  await page.getByLabel('Filter status').selectOption('Applied');
  await button('Clear filters').click();
  await button('Board').click();
  await page.locator('.tr-board').getByText(marker).waitFor();
  await button('Calendar').click();
  await page.locator('.tr-event').filter({hasText:marker}).waitFor();
  await fits('.calendar');
  await button('Next month').click();
  await page.getByText('No interviews or follow-ups this month.').waitFor();
  await button('List').click();
  await page.getByText('Backup and import').click();
  await fits('html');
  assert.match(await download('Export CSV'),/"'=SUM/);
  const backup = JSON.parse(await download('Backup JSON'));
  assert.equal(backup.records[0].title,marker);
  confirm();
  await upload('Import extension outcomes',{version:1,kind:'careerkit-extension-outcomes',outcomes:[{title:marker,url,status:'unverified'}]});
  await row.filter({hasText:'Submission unverified'}).waitFor();
  const restore = fields => upload('Restore JSON',{version:1,records:[{title:marker,company:'Example',status:'Saved',...fields}]});
  await restore({url:'javascript:alert(1)'});
  await page.getByText(/unsafe application links/).waitFor();
  await restore({followup:'9999-02-06'});
  await page.getByText(/Follow-up date.*four-digit year/).waitFor();
  await restore({score:101});
  await page.getByText(/Estimated match.*between 0 and 100/).waitFor();
  for (const score of [null,'']) {
    confirm();
    await restore({score});
    await page.getByText('Backup restored.').waitFor();
    await row.filter({hasText:'Example'}).waitFor();
  }
  await page.setViewportSize({width:1280,height:800});
  await button('Edit').click();
  confirm();
  await button('Delete').click();
  await page.getByText('No applications yet').waitFor();
  confirm();
  await upload('Restore JSON',backup);
  await row.filter({hasText:'Synthetic company'}).waitFor();
  confirm();
  await button('Clear records').click();
  await page.getByText('No applications yet').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('careerkit:tracker')),'[]');
  await page.evaluate(() => localStorage.setItem('careerkit:tracker','[1,"bad",null]'));
  await page.reload();
  await page.getByText('No applications yet').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Tracker passed: editing, duplicate checks, filters, mobile list, board, calendar, CSV, restore, extension outcomes and local privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
