// No public network. The controlled Greenhouse API fixture is served to the
// actual reader worker under its built Content Security Policy.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { compileMatchCriteria,scoreResume } from '../web/lib/scoring.mjs';

const port='4287',base='http://127.0.0.1:'+port;
const release='f'.repeat(24),stamp=new Date(Date.now()-60_000).toISOString();
const first=release+'/canada-1.json',second=release+'/canada-2.json',index=release+'/canada-search.json';
const terms='Required skills: manual testing, Playwright, Python, SQL and Git. Preferred: Docker.';
const common={verified:stamp,location:'Canada',countries:['canada'],workplace:'remote',sponsorship:{status:'unknown'},skills:[]};
const marketing={...common,salary:{min:60000,max:100000,currency:'CAD',interval:'year'},id:'board-01',title:'Marketing QA Specialist',company:'Campaign Fixture',source:'Jobicy',
  description:'Required skills: SQL, Kubernetes, Java, Azure, C#, Excel.',applyUrl:'https://jobicy.com/jobs/1-sample',posted:stamp};
const testing={...common,salary:{min:92000,max:96000,currency:'CAD',interval:'year'},id:'board-02',title:'QA Automation Engineer',company:'Testing Fixture',source:'Jobicy',
  description:terms,applyUrl:'https://jobicy.com/jobs/2-sample',posted:new Date(Date.now()-86400000).toISOString()};
const job={...common,id:'direct-01',source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:fixture:123',company:'Fixture',
  title:'Senior QA Engineer',applyUrl:'https://job-boards.greenhouse.io/fixture/jobs/123',
  sourceSnapshot:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(),
  metadataOnly:true,directEmployer:true,description:''};
const endpoint='https://boards-api.greenhouse.io/v1/boards/fixture/jobs/123';
const compact=({description,...row},detailPath)=>({...row,detailPath,matchCriteria:compileMatchCriteria(description)});
const pages=new Map([
  ['/feed/index.json',{release,refreshed:stamp,segments:{canada:[first,second],worldwide:[release+'/worldwide-1.json']},
    indexes:{canada:index,worldwide:release+'/worldwide-search.json'}}],
  ['/feed/'+first,[marketing,job]],['/feed/'+second,[testing]],
  ['/feed/'+index,[compact(marketing,first),compact(job,first),compact(testing,second)]],
]);
const marker='CK_PRIVATE_RANK_5919';
const resume='Taylor Rivers\n'+marker+'@example.test\nSkills\nSQL, Playwright, Python, Git\nExperience\n- Built manual and automated test cases for checkout.';
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
let browser;
try {
  for(let i=0;;i++){
    try{if((await fetch(base)).ok) break;}catch{}
    if(i>40 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[];
  let approved=0,reads=0;
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
    if(req.method()!=='GET' || req.postData() || url.search || headers.cookie || headers.authorization ||
       (req.url()+JSON.stringify(headers)).toUpperCase().includes(marker)){
      errors.push('Disallowed request');return route.abort();
    }
    if(url.origin===base) return pages.has(url.pathname)?route.fulfill({json:pages.get(url.pathname)}):route.continue();
    if(req.url()!==endpoint || headers.referer || ++reads>approved) {
      errors.push('Unexpected third party request');return route.abort();
    }
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},status:reads===1?429:200,
      json:reads===1?{}:{id:123,title:job.title,company_name:'Fixture',absolute_url:job.applyUrl,content:'&lt;p&gt;'+terms+'&lt;/p&gt;'}});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  const response=await page.goto(base+'/jobs/canada/');
  assert.match(response.headers()['content-security-policy'],/connect-src 'self';/);
  const role=page.getByLabel('Job role',{exact:true});
  await role.selectOption('qa');
  const cards=page.locator('article.job');
  await cards.first().filter({hasText:marketing.title}).waitFor();
  const sort=page.getByRole('combobox',{name:'Sort by',exact:true});
  assert.equal(await sort.inputValue(),'recommended');
  await page.getByRole('button',{name:/Find direct jobs · 1 needs a description/}).waitFor();
  assert.equal(await cards.getByText('External listing — no direct apply',{exact:true}).count(),2);
  assert.equal(await cards.getByRole('button',{name:'Add to Autopilot'}).count(),0);
  await page.getByRole('button',{name:'More filters'}).click();
  await page.getByText('Sponsorship across 3 listings before filters').waitFor();
  const currency=page.getByLabel('Annual salary currency');
  await currency.fill('CAD');
  const minimum=page.getByLabel('Minimum annual pay');
  await minimum.fill('90000');
  await sort.selectOption('salary');
  await cards.first().filter({hasText:testing.title}).waitFor();
  assert.equal(await cards.count(),2);
  const range=page.getByLabel('Advertised pay range');
  await range.selectOption('within');
  await cards.filter({hasText:marketing.title}).waitFor({state:'detached'});
  assert.equal(await cards.count(),1);
  await range.selectOption('');
  await minimum.fill('');
  await currency.fill('');
  await page.getByRole('button',{name:'Show jobs'}).click();
  await sort.selectOption('company');
  await cards.first().filter({hasText:marketing.title}).waitFor();
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await role.selectOption('qa');
  await page.getByLabel('Upload resume').first().setInputFiles({name:'resume.txt',mimeType:'text/plain',buffer:Buffer.from(resume)});
  await page.waitForFunction(()=>document.querySelector('.match-order select')?.value==='match');
  assert.equal(await sort.inputValue(),'match');
  const score=scoreResume(resume,terms).score;
  assert.ok(score>scoreResume(resume,marketing.description).score);
  await cards.first().filter({hasText:testing.title}).locator('.job-estimate').filter({hasText:score+'%'}).waitFor();
  await sort.selectOption('latest');
  await cards.first().filter({hasText:marketing.title}).waitFor();
  await sort.selectOption('match');
  await cards.first().filter({hasText:testing.title}).waitFor();
  assert.equal(await role.inputValue(),'qa');
  assert.equal(await cards.filter({hasText:job.title}).count(),0);
  await page.getByRole('checkbox',{name:'Include 1 link without a description'}).check();
  const direct=cards.filter({hasText:job.title});
  assert.equal(await direct.locator('.job-estimate').count(),0);
  await direct.getByRole('button',{name:'Prepare application'}).click();
  const dialog=page.getByRole('dialog');
  const load=dialog.getByRole('button',{name:'Load from Greenhouse & prepare'});
  await load.waitFor();
  assert.match(await dialog.innerText(),/IP address/);
  assert.equal(reads,0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await load.evaluate(button=>button.click());
  assert.equal(await dialog.getByRole('button',{name:'Cancel lookup'}).count(),0);
  approved++;
  await load.click();
  await dialog.locator('.gh-import [role=alert]').waitFor();
  assert.equal(reads,1);
  assert.equal(await dialog.locator('#employer-description').inputValue(),'');
  assert.equal(await dialog.locator('.proof-header').count(),0);
  approved++;
  await load.click();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),score+'%');
  assert.match(await dialog.getByLabel('Tailored resume').inputValue(),/manual and automated test cases/);
  assert.match(await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue(),/Fixture/);
  assert.ok(!await dialog.getByRole('checkbox',{name:/reviewed both documents/}).isChecked());
  await dialog.getByText('Use this description in Autopilot').click();
  await dialog.getByRole('button',{name:'Add reviewed description to queue'}).click();
  await dialog.getByText(/Added to Autopilot/).waitFor();
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('careerkit:picked-description:')).length),1);
  assert.equal(reads,2);
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(text=>!JSON.stringify([localStorage,sessionStorage]).includes(text),marker));
  console.log('Pass: QA ranking across pages, sort toggle, opt-in isolated job read, throttled response recovery, score, resume and letter, manual approval, no candidate leaks.');
} finally {
  await browser?.close();
  preview.kill();
}
