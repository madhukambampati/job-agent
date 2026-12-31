// Stub all feed requests. Neither the fixture nor the synthetic resume leaves loopback.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4197';
const preview = spawn('python3', ['scripts/local-preview.py','--port','4197'], { stdio:'ignore' });
const marker = 'CAREERKIT_PRIVATE_FIXTURE';
const now = Date.parse('2026-12-13T18:00:00Z');
const iso = hours => new Date(now - 3600000*hours).toISOString();
const release = n => String(n).padStart(24,'0');
function manifest(n) {
  const refreshed = iso(n === 8 ? 1 : n <= 5 ? 6-n : (7-n)/2);
  return {
    release:release(n), refreshed, newestPosted:iso(n === 8 ? 2 : 7-n),
    sourceChecks:{ Jobicy:refreshed, 'We Work Remotely':iso(6) },
    failedSources:n === 1 ? ['We Work Remotely'] : [],
    segments:{ worldwide:[release(n)+'/worldwide-1.json',release(n)+'/worldwide-2.json'], canada:[release(n)+'/canada-1.json'] },
    indexes:{ worldwide:release(n)+'/worldwide-search.json', canada:release(n)+'/canada-search.json' },
  };
}
// Nine different fresh Canadian QA titles, a non-QA title that mentions
// testing, and older postings still present in the incoming fixture.
const aliases=['SDET','QA Automation','Software Engineer in Test','Software Developer in Test','Test Automation Engineer','QA Engineer'];
const relatedTitles=[...aliases,'QA Automation Engineer','Développeur Senior de tests automatisés (SDET)','QA Engineer (12-month contract)'];
function jobs(n,region,index) {
  const original = {
    id:'fixture-'+n, title:'QA Engineer '+n, company:'Fixture', source:'Fixture', location:'Canada',
    applyUrl:'https://example.com/'+n, sponsorship:{status:'unknown'}, skills:['SQL'],
    posted:iso(7-n), verified:iso(n <= 5 ? 6-n : (7-n)/2),
    ...(index ? {detailPath:manifest(n).segments[region][0]} : {description:'SQL testing.'}),
  };
  if(n < 6) return [original];
  if(n===8) return Array.from({length:45},(_,i)=>({
    ...original,id:'pg-'+i,title:'QA Engineer '+i,applyUrl:'https://example.com/8/'+i,
    verified:iso(1),posted:iso(2),
  }));
  const titles = n === 6
    ? ['Senior Software Engineer, Developer Enablement', 'Director of Engineering, Agentic Engineering']
    : [...relatedTitles,'Quality Trust Engineer','SDET Lead','SDET Manager'];
  const types = ['contract','contract','mixed','','contract','mixed','full-time','contract','full-time','','contract','contract'];
  return titles.map((title,i)=>({...original,id:n+'-'+i,title,applyUrl:'https://example.com/'+n+'/'+i,
    type:n===7 ? types[i] : '',
    ...(i===10 ? {posted:iso(31*24)} : i===11 ? {posted:iso(110*24)} : {}),
    testingMention:'API tests',...(index?{}:{description:'The team runs API tests.'})}));
}
let browser;
try {
  for (let i=0; ; i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i>30) throw new Error('Local preview failed to start.');
    await new Promise(resolve => setTimeout(resolve,100));
  }
  browser = await chromium.launch({ executablePath:process.env.CAREERKIT_CHROMIUM || undefined, args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox'] });
  const page = await browser.newPage({ viewport:{width:360,height:820} });
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(now);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let version = 1, failure = 'manifest';
  const dataRequests = [];
  await page.route('**/*', async route => {
    const request = route.request();
    const url = request.url();
    if (!url.startsWith(base+'/') || request.method() !== 'GET' || url.includes('?') || url.includes(marker)) {
      errors.push('Unexpected network request'); return route.abort();
    }
    if (!url.startsWith(base+'/feed/')) return route.continue();
    if (url.endsWith('/feed/index.json')) {
      if (failure === 'manifest') return route.fulfill({status:503});
      return route.fulfill({json:manifest(version)});
    }
    const match = url.match(/\/(\d{24})\/(worldwide|canada)-(1|search)\.json$/);
    if (!match) { errors.push('Unexpected data path'); return route.abort(); }
    const [,id,region,part] = match;
    dataRequests.push(region+'-'+part);
    if (failure==='lag' && part==='search') {
      failure='';
      return route.fulfill({status:404});
    }
    if (failure === part) return route.fulfill({status:404});
    if (failure === 'invalid' && part === 'search') return route.fulfill({json:[{}]});
    return route.fulfill({json:jobs(Number(id),region,part === 'search')});
  });
  const check = page.getByRole('button',{name:'Check for updates'});
  const waitForJob = n => page.locator('.job-title').filter({hasText:'QA Engineer '+n}).waitFor();
  const status = text => page.locator('.feed-status').filter({hasText:text}).waitFor();
  const times = () => page.locator('.refresh summary time, .refresh strong time').evaluateAll(items => items.map(el => el.dateTime));
  await page.goto(base+'/jobs/canada/');
  await status(/public job feed could not be loaded/);
  failure = '';
  await check.click();
  await waitForJob(1);
  const alert=page.locator('.refresh summary .feed-stale');
  await alert.waitFor();
  assert.equal(await alert.count(),1);
  assert.equal(await alert.innerText(),'May be stale');
  assert.equal(await page.locator('.feed-status .feed-stale').count(),0);
  assert.deepEqual(await times(), [iso(5),iso(6)]);
  assert.deepEqual(dataRequests, ['canada-1']);
  await page.locator('.refresh summary').click();
  const health=page.getByRole('region',{name:'Job feed details'});
  await health.getByText(/Listings may be stale/).waitFor();
  await health.getByText(/Could not refresh We Work Remotely/).waitFor();
  await health.getByText(/Jobicy last checked/).waitFor();
  await page.locator('.refresh summary').click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
  const query = page.getByLabel('Job title, skill, or company');
  await query.fill(marker);
  const fallback=page.locator('.related-banner');
  const back=page.getByRole('button',{name:'Back to search',exact:true});
  await fallback.waitFor();
  assert.equal(await page.locator('.results-count').innerText(),'0 direct matches');
  assert.equal(await query.inputValue(),marker);
  await query.fill('Engineer');
  await page.getByLabel('Job role',{exact:true}).selectOption('qa');
  await page.getByLabel('Date posted',{exact:true}).selectOption('1');
  await waitForJob(1);
  version = 2;
  for (failure of ['1','search','invalid']) {
    await check.click();
    await status(/Showing the previous results/);
    await waitForJob(1);
    assert.deepEqual(await times(), [iso(5),iso(6)]);
  }
  failure = 'lag';
  const priorSearches = dataRequests.filter(path=>path==='canada-search').length;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await waitForJob(2);
  assert.equal(dataRequests.filter(path=>path==='canada-search').length-priorSearches,2);
  assert.deepEqual(await times(), [iso(4),iso(5)]);
  assert.equal(await page.locator('.feed-stale').count(),0);
  assert.equal(await query.inputValue(),'Engineer');
  assert.equal(await page.getByLabel('Job role',{exact:true}).inputValue(),'qa');
  assert.equal(await page.getByLabel('Date posted',{exact:true}).inputValue(),'1');
  await check.click();
  await status(/No newer feed available/);
  version = 3;
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await waitForJob(3);
  await page.locator('.job-title').click();
  await page.locator('.detail.visible').waitFor();
  version = 4;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await status(/An updated feed is available/);
  await page.locator('.detail.visible h3').filter({hasText:'QA Engineer 3'}).waitFor();
  await page.getByRole('button',{name:'Refresh listings'}).click();
  await waitForJob(4);

  await page.locator('.apply-card').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Standard resume').fill(marker+'\nSkills\nSQL');
  await dialog.getByRole('button',{name:'Prepare both documents'}).click();
  await dialog.getByRole('checkbox').check();
  version = 5;
  const response = page.waitForResponse(r => r.url().endsWith('/feed/index.json'));
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await response;
  await page.locator('.feed-title button:enabled').waitFor({state:'attached'});
  assert.match(await dialog.getByLabel('Tailored resume').inputValue(),new RegExp(marker));
  assert.ok(await dialog.getByRole('checkbox').isChecked());
  assert.deepEqual(await times(), [iso(2),iso(3)]);
  await dialog.getByLabel('Close application').click();
  await waitForJob(5);
  assert.ok(dataRequests.every(path => path.startsWith('canada-')));
  await page.evaluate(() => Object.defineProperty(AbortSignal,'any',{value:undefined}));
  const country = page.getByLabel('Country',{exact:true});
  await query.fill('');
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  // Selecting a resume now enables cross-page ranking and fetches the
  // regional index. Exercise recovery of the paginated recommended view here.
  const order=page.getByRole('combobox',{name:'Sort by',exact:true});
  assert.equal(await order.inputValue(),'match');
  await order.selectOption('recommended');
  failure = '1';
  await country.selectOption('worldwide');
  await status(/page of listings could not be loaded/);
  assert.equal(await page.getByRole('button',{name:'Load more listings'}).count(),0);
  failure = '';
  await check.click();
  await waitForJob(5);
  await page.getByRole('button',{name:'Load more listings'}).waitFor();
  // Reproduce a Canadian mobile SDET query. No cross-country requests
  // until the user explicitly selects the worldwide option.
  await country.selectOption('canada');
  await waitForJob(5);
  const offset = dataRequests.length;
  await query.fill('Sdet');
  await page.getByRole('button',{name:'Search jobs'}).click();
  const role = page.getByLabel('Job role',{exact:true});
  const days = page.getByLabel('Date posted',{exact:true});
  const titles=page.locator('.job-title');
  const countIs=n=>page.locator('.results-count').filter({hasText:new RegExp('^'+n+' results?$')}).waitFor();
  await countIs(1);
  await waitForJob(5);
  assert.equal(await country.inputValue(),'canada');
  assert.equal(await query.inputValue(),'Sdet');
  assert.equal(await role.inputValue(),'');
  assert.equal(await fallback.count(),0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
  await days.selectOption('1');
  await role.selectOption('sales');
  await fallback.waitFor();
  assert.match(await fallback.innerText(),/without the role family/i);
  assert.equal(await role.inputValue(),'sales');
  assert.equal(await query.inputValue(),'Sdet');
  await role.selectOption('qa');
  await query.fill('SDET SQL');
  await countIs(1);
  assert.equal(await query.inputValue(),'SDET SQL');
  assert.equal(await days.inputValue(),'1');
  assert.equal(await role.inputValue(),'qa');

  // Extra skills remain constraints. Related results are clearly identified,
  // appear without a click and never modify the user's query or filters.
  await query.fill('SDET Java');
  await fallback.waitFor();
  assert.match(await fallback.innerText(),/without the search words/i);
  assert.equal(await page.locator('.results-count').innerText(),'0 direct matches');
  assert.equal(await query.inputValue(),'SDET Java');
  await waitForJob(5);
  await back.click();
  assert.equal(await titles.count(),0);
  const linkedin = page.getByRole('link',{name:'SDET jobs on LinkedIn Canada'});
  assert.equal(await linkedin.getAttribute('href'),'https://ca.linkedin.com/jobs/sdet-jobs');
  assert.equal(await linkedin.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await page.getByRole('link',{name:'Find more jobs on Canada.ca'}).getAttribute('href'),'https://www.canada.ca/en/services/jobs.html');
  await page.getByRole('button',{name:'Clear search and show 1 job in Canada'}).click();
  assert.equal(await query.inputValue(),'');
  assert.equal(await country.inputValue(),'canada');
  assert.equal(await role.inputValue(),'qa');
  assert.equal(await days.inputValue(),'1');
  await role.selectOption('');
  await query.fill('adet');
  await back.click();
  const typo = page.getByRole('button',{name:'Did you mean SDET?'});
  await typo.waitFor();
  assert.equal(await query.inputValue(),'adet');
  await typo.click();
  await countIs(1);
  assert.equal(await query.inputValue(),'SDET');
  assert.ok(dataRequests.slice(offset).every(path => path.startsWith('canada-')));

  await query.fill('SDET Java');
  await back.click();
  await page.getByRole('button',{name:'Search SDET worldwide'}).click();
  assert.equal(await country.inputValue(),'worldwide');
  assert.equal(await role.inputValue(),'');
  assert.equal(await days.inputValue(),'1');
  assert.equal(await query.inputValue(),'SDET Java');
  await country.selectOption('canada');
  await query.fill('Sdet');
  await countIs(1);

  // Description-only mentions can appear solely under an explicit relaxation
  // notice. They must never count as direct QA matches.
  version = 6;
  await check.click();
  await fallback.waitFor();
  assert.equal(await page.locator('.results-count').innerText(),'0 direct matches');
  await back.click();
  await page.getByText(/Checked 2 listings/).waitFor();
  assert.equal(await titles.count(),0);
  await query.fill('software testing');
  await fallback.waitFor();
  assert.equal(await page.locator('.results-count').innerText(),'0 direct matches');

  version = 7;
  await check.click();
  await countIs(relatedTitles.length);
  await role.selectOption('qa');
  for (const phrase of [...aliases,'SDET QA Automation']) {
    await query.fill(phrase);
    await countIs(relatedTitles.length);
    assert.deepEqual((await titles.allTextContents()).sort(),[...relatedTitles].sort());
    assert.equal(await fallback.count(),0);
    assert.equal(await query.inputValue(),phrase);
    assert.equal(await country.inputValue(),'canada');
    assert.equal(await role.inputValue(),'qa');
  }

  // Only one QA posting is full-time. Reject contract, mislabeled contract,
  // mixed and unknown rows on both the alias and relaxed paths.
  const type = page.getByLabel('Employment type');
  await page.getByRole('button',{name:'More filters'}).click();
  await type.selectOption('full-time');
  await page.getByRole('button',{name:'Show jobs'}).click();
  await countIs(1);
  assert.equal(await type.inputValue(),'full-time');
  assert.equal(await query.inputValue(),'SDET QA Automation');
  assert.equal(await country.inputValue(),'canada');
  assert.equal(await days.inputValue(),'1');
  assert.deepEqual(await titles.allTextContents(),['QA Automation Engineer']);
  await titles.click();
  await page.locator('.detail.visible').waitFor();
  assert.match(await page.locator('.detail.visible .job-meta').textContent(),/Full-time/);
  await page.getByRole('button',{name:'Back to results'}).click();
  await query.fill('SDET Java');
  await fallback.waitFor();
  assert.deepEqual(await titles.allTextContents(),['QA Automation Engineer']);
  await back.click();
  await page.getByRole('button',{name:'Clear search and show 1 full-time job in Canada'}).click();
  assert.equal(await query.inputValue(),'');
  assert.equal(await type.inputValue(),'full-time');
  assert.deepEqual(await titles.allTextContents(),['QA Automation Engineer']);
  await page.getByRole('button',{name:'Remove full-time filter'}).click();
  await query.fill('Sdet');

  // A custom lower bound must remain visible in the main selector, even
  // after the advanced panel closes or the filters move to Review queue.
  const since = page.getByLabel('Posted since',{exact:true});
  const future = '2026-12-16';
  await page.getByRole('button',{name:'More filters'}).click();
  await type.selectOption('full-time');
  await page.getByRole('button',{name:'Clear filters'}).click();
  assert.equal(await query.inputValue(),'Sdet');
  assert.equal(await days.inputValue(),'');
  assert.equal(await country.inputValue(),'canada');
  assert.equal(await type.inputValue(),'');
  await since.fill(future);
  await page.getByRole('button',{name:'Show jobs'}).click();
  assert.equal(await days.inputValue(),'custom');
  assert.equal(await page.locator('.job').count(),0);
  await days.selectOption({label:'Any time'});
  assert.equal(await since.inputValue(),'');
  await countIs(relatedTitles.length+1);
  assert.equal(await titles.last().innerText(),'SDET Lead');
  assert.match(await page.locator('.job').last().locator('.old-posting').innerText(),/Older than 30 days/i);
  assert.equal(await titles.filter({hasText:'SDET Manager'}).count(),0);
  await days.selectOption('custom');
  await since.waitFor();
  await since.fill('');
  assert.equal(await days.inputValue(),'');
  await since.fill(future);
  await days.selectOption('7');
  assert.equal(await since.inputValue(),'');
  await countIs(relatedTitles.length);
  await since.fill(future);
  await page.getByRole('button',{name:'Review queue',exact:true}).click();
  await page.getByRole('heading',{name:'Review queue',exact:true}).first().waitFor();
  assert.ok((await page.getByLabel('Resume for review queue').inputValue()).includes(marker));
  assert.equal(await page.evaluate(m=>JSON.stringify(localStorage).includes(m)||JSON.stringify(sessionStorage).includes(m),marker),false);
  await since.waitFor();
  assert.equal(await days.inputValue(),'custom');
  assert.equal(await since.inputValue(),future);
  await days.selectOption({label:'Any time'});
  assert.equal(await since.inputValue(),'');
  await days.selectOption('custom');
  await since.fill('2026-12-10');
  await days.selectOption('3');
  assert.equal(await since.inputValue(),'');
  await page.getByText('More filters',{exact:true}).click();
  await since.fill(future);
  assert.equal(await days.inputValue(),'custom');
  await since.fill('');
  assert.equal(await days.inputValue(),'');
  version=8;
  await page.goto(base+'/jobs/canada/');
  await role.selectOption('qa');
  await page.getByText('45 results',{exact:true}).waitFor();
  for(const shown of [10,20,30,40]){
    await page.getByText('Showing '+shown+' of 45',{exact:true}).waitFor();
    assert.equal(await page.locator('.job').count(),shown);
    await page.getByRole('button',{name:'Show more matches'}).click();
  }
  assert.equal(await page.locator('.job').count(),45);
  assert.equal(await page.locator('.page-count').count(),0);
  await query.fill('Engineer 40');
  await page.getByText('1 result',{exact:true}).waitFor();
  assert.equal(await page.locator('.job').count(),1);
  assert.deepEqual(errors,[]);
  console.log('Feed updates passed: initial retry, timestamps, partial failures, stale warning, atomic refresh, tab return, reconnection, SDET query preservation, exact and related titles, custom dates and transfer, approvals and privacy.');
} finally {
  await browser?.close();
  preview.kill();
}
