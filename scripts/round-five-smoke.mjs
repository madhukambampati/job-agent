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
const specialist={...common,salary:{min:60000,max:100000,currency:'CAD',interval:'year'},id:'board-01',title:'Platform QA Specialist',company:'Campaign Fixture',source:'Jobicy',
  description:'Required skills: SQL, Kubernetes, Java, Azure, C#, Excel.',applyUrl:'https://jobicy.com/jobs/1-sample',posted:stamp};
const marketing={...specialist,id:'board-03',title:'Marketing QA Specialist',applyUrl:'https://jobicy.com/jobs/3-sample'};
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
  ['/feed/'+first,[marketing,specialist,job]],['/feed/'+second,[testing]],
  ['/feed/'+index,[compact(marketing,first),compact(specialist,first),compact(job,first),compact(testing,second)]],
]);
const marker='CK_PRIVATE_RANK_5919';
const resume='Taylor Rivers\n'+marker+'@example.test\nSkills\nSQL, Playwright, Python, Git\nExperience\n- Built manual and automated test cases for checkout.';
const bankMarker='CK_LOCAL_7824', prompt='Which tool do you use?', sensitive='Are you authorized to work in Canada?';
const answer='Playwright · '+bankMarker, edit='Python · '+bankMarker;
const profile={email:bankMarker+'@example.test',screening:prompt+' | '+answer};
const questions=[
  {label:'Email',required:true,fields:[{name:'email',type:'input_text'}]},
  {label:prompt,required:true,fields:[{name:'question_123',type:'textarea'}]},
  {label:sensitive,required:true,fields:[{name:'question_124',type:'input_text'}]},
];
const preview=spawn('python3',['scripts/local-preview.py','--port',port],{stdio:'ignore'});
let browser;
try {
  for(let i=0;;i++){
    try{if((await fetch(base)).ok) break;}catch{}
    if(i>40 || preview.exitCode!==null) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
    args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const errors=[];
  let approved=0,reads=0;
  context.on('weberror',()=>errors.push('Page error'));
  await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),headers=await req.allHeaders();
    const sent=(req.url()+JSON.stringify(headers)).toUpperCase();
    if(req.method()!=='GET' || req.postData() || headers.cookie || headers.authorization ||
       sent.includes(marker) || sent.includes(bankMarker)){
      errors.push('Disallowed request');return route.abort();
    }
    if(url.origin===base && !url.search) return pages.has(url.pathname)?route.fulfill({json:pages.get(url.pathname)}):route.continue();
    const expected=reads===0 ? endpoint : endpoint+'?questions=true';
    if(req.url()!==expected || headers.referer || reads>=approved) {
      errors.push('Unexpected third party request');return route.abort();
    }
    reads++;
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},status:reads===1?429:200,
      json:reads===1?{}:{id:123,title:job.title,company_name:'Fixture',absolute_url:job.applyUrl,questions,content:'&lt;p&gt;'+terms+'&lt;/p&gt;'}});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  const response=await page.goto(base+'/jobs/canada/');
  assert.match(response.headers()['content-security-policy'],/connect-src 'self';/);
  const role=page.getByLabel('Job role',{exact:true});
  await role.selectOption('qa');
  // The selected role must remain legible alongside the filter action.
  assert.ok(await role.evaluate(el=>{
    const style=getComputedStyle(el);
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.font=style.font;
    return ctx.measureText(el.selectedOptions[0].label).width<=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  }));
  const cards=page.locator('article.job');
  await cards.first().filter({hasText:specialist.title}).waitFor();
  assert.equal(await cards.filter({hasText:marketing.title}).count(),0);
  const sort=page.getByRole('combobox',{name:'Sort by',exact:true});
  assert.equal(await sort.inputValue(),'recommended');
  await page.getByRole('button',{name:/Find direct jobs · 1 needs a description/}).waitFor();
  assert.equal(await cards.getByText('External listing — no direct apply',{exact:true}).count(),2);
  assert.equal(await cards.getByRole('button',{name:'Add to Autopilot'}).count(),0);
  await page.getByRole('button',{name:'More filters'}).click();
  await page.getByText('Sponsorship across 4 listings before filters').waitFor();
  const currency=page.getByLabel('Annual salary currency');
  await currency.fill('CAD');
  const minimum=page.getByLabel('Minimum annual pay');
  await minimum.fill('90000');
  await sort.selectOption('salary');
  await cards.first().filter({hasText:testing.title}).waitFor();
  assert.equal(await cards.count(),2);
  const range=page.getByLabel('Advertised pay range');
  await range.selectOption('within');
  await cards.filter({hasText:specialist.title}).waitFor({state:'detached'});
  assert.equal(await cards.count(),1);
  await range.selectOption('');
  await minimum.fill('');
  await currency.fill('');
  await page.getByRole('button',{name:'Show jobs'}).click();
  await sort.selectOption('company');
  await cards.first().filter({hasText:specialist.title}).waitFor();
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await role.selectOption('qa');
  await page.getByLabel('Upload resume').first().setInputFiles({name:'resume.txt',mimeType:'text/plain',buffer:Buffer.from(resume)});
  await page.waitForFunction(()=>document.querySelector('.match-order select')?.value==='match');
  assert.equal(await sort.inputValue(),'match');
  const score=scoreResume(resume,terms).score;
  assert.ok(score>scoreResume(resume,specialist.description).score);
  await cards.first().filter({hasText:testing.title}).locator('.job-estimate').filter({hasText:score+'%'}).waitFor();
  const highlighted=page.locator('.spotlight');
  assert.equal(await highlighted.locator('.job-title').innerText(),testing.title);
  assert.equal(await highlighted.locator('.review-path').count(),0);
  assert.equal(await highlighted.getByRole('link',{name:'View on Jobicy'}).count(),1);
  await highlighted.getByText('Why this match?',{exact:true}).click();
  await highlighted.getByText(/not an employer ATS score/).waitFor();
  await highlighted.getByText('Why this match?',{exact:true}).click();
  // Changing the saved default elsewhere must not silently replace an
  // unsaved resume being reviewed in this tab.
  const secondTab=await context.newPage();
  await secondTab.goto(base+'/privacy/');
  await secondTab.evaluate(()=>{
    localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'another',name:'Other resume',text:'Skills: Java, Azure and Excel'}]));
    localStorage.setItem('careerkit:defaultResumeId',JSON.stringify('another'));
  });
  await secondTab.close();
  const mobileNav=page.getByRole('navigation',{name:'Main navigation'});
  await mobileNav.getByRole('link',{name:'Saved',exact:true}).click();
  await mobileNav.getByRole('link',{name:'Jobs',exact:true}).click();
  assert.equal(await role.inputValue(),'qa');
  await cards.first().filter({hasText:testing.title}).locator('.job-estimate').filter({hasText:score+'%'}).waitFor();
  await page.getByRole('link',{name:'Matches',exact:true}).click();
  assert.equal(new URL(page.url()).pathname,'/jobs/matches/');
  await page.getByRole('button',{name:'More filters'}).click();
  const matchFilter=page.getByRole('spinbutton',{name:'Minimum resume match (%)'});
  await matchFilter.fill(String(score));
  await page.getByText('1 result',{exact:true}).waitFor();
  await matchFilter.fill(String(score+1));
  await page.getByText('0 results',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Show jobs'}).click();
  await page.getByText(/1 direct job needs a description before scoring/).waitFor();
  await page.getByRole('button',{name:'Show direct jobs without a minimum'}).click();
  assert.equal(await role.inputValue(),'qa');
  assert.equal(await cards.count(),1);
  assert.equal(await cards.locator('.job-title').innerText(),job.title);
  await page.getByRole('button',{name:'Listing sources',exact:true}).click();
  await page.getByRole('button',{name:'Direct to employer',exact:true}).click();
  await page.goBack();
  await page.getByText('2 results',{exact:true}).waitFor();
  assert.equal(new URL(page.url()).pathname,'/jobs/canada/');
  assert.equal(await role.inputValue(),'qa');
  assert.equal(await sort.inputValue(),'match');
  assert.equal(await page.evaluate(m=>JSON.stringify([localStorage,sessionStorage,history.state]).includes(m),marker),false);
  await sort.selectOption('latest');
  await cards.first().filter({hasText:specialist.title}).waitFor();
  await sort.selectOption('match');
  await cards.first().filter({hasText:testing.title}).waitFor();
  assert.equal(await role.inputValue(),'qa');
  assert.equal(await cards.filter({hasText:job.title}).count(),0);
  await page.getByRole('checkbox',{name:'Include 1 link without a description'}).check();
  const direct=cards.filter({hasText:job.title});
  assert.equal(await direct.locator('.job-estimate').count(),0);
  await page.evaluate(data=>localStorage.setItem('careerkit:profile',JSON.stringify(data)),profile);
  const apply={click:async()=>{
    const menu=direct.getByLabel('More job actions');
    if(!await direct.locator('.job-menu[open]').count())await menu.click();
    await direct.getByRole('button',{name:'Prepare documents',exact:true}).click();
  }};
  await apply.click();
  const dialog=page.getByRole('dialog');
  const interim=dialog.getByRole('region',{name:'Role-based drafts'});
  await interim.getByText(/no match score yet/).waitFor();
  const resumeDraft=dialog.getByRole('textbox',{name:'Resume draft',exact:true});
  const cover=dialog.getByRole('textbox',{name:'Cover letter',exact:true});
  const firstResume=await resumeDraft.inputValue(),firstCover=await cover.inputValue();
  assert.match(firstResume,/manual and automated test cases/);
  assert.match(firstCover,/Fixture/);
  assert.equal(await dialog.locator('.proof-header').count(),0);
  const load=dialog.getByRole('button',{name:'Load from Greenhouse & prepare'});
  const include=dialog.getByRole('checkbox',{name:/Include public application questions/});
  await load.waitFor();
  assert.ok(!await include.isChecked());
  assert.match(await dialog.innerText(),/IP address/);
  assert.equal(reads,0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await load.evaluate(button=>button.click());
  assert.equal(await dialog.getByRole('button',{name:'Cancel lookup'}).count(),0);
  approved++;
  await load.click();
  await dialog.locator('.gh-import [role=alert]').filter({hasText:/limiting requests/}).waitFor();
  assert.equal(reads,1);
  assert.equal(await resumeDraft.inputValue(),firstResume);
  assert.equal(await cover.inputValue(),firstCover);
  assert.equal(await dialog.locator('.proof-header').count(),0);
  await include.check();
  assert.equal(reads,1);
  approved++;
  await load.click();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),score+'%');
  assert.match(await dialog.getByLabel('Tailored resume').inputValue(),/manual and automated test cases/);
  assert.match(await cover.inputValue(),/Fixture/);
  const details=dialog.getByRole('region',{name:'Application details'});
  const email=details.getByRole('textbox',{name:'Email',exact:true});
  const screening=details.getByRole('textbox',{name:prompt,exact:true});
  assert.equal(await email.inputValue(),profile.email);
  assert.equal(await email.getAttribute('aria-required'),'true');
  assert.equal(await screening.inputValue(),answer);
  assert.equal(await details.getByRole('textbox',{name:sensitive}).count(),0);
  await details.locator('.candidate-manual').getByText(sensitive+' (required)',{exact:true}).waitFor();
  const approval=dialog.getByRole('checkbox',{name:/reviewed both documents/});
  assert.ok(!await approval.isChecked());
  await approval.check();
  await screening.fill(edit);
  assert.ok(!await approval.isChecked());
  assert.equal(await screening.inputValue(),edit);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:profile'))),profile);
  await dialog.getByText('Use this description in Autopilot').click();
  await dialog.getByRole('button',{name:'Add reviewed description to queue'}).click();
  await dialog.getByText(/Added to Autopilot/).waitFor();
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('careerkit:picked-description:')).length),1);
  await dialog.getByRole('button',{name:'Close application'}).click();
  await dialog.waitFor({state:'detached'});
  await apply.click();
  await dialog.getByText(/Using the description you reviewed for this job in this tab/).waitFor();
  assert.equal(await dialog.locator('.proof-header strong').innerText(),score+'%');
  assert.equal(await load.count(),0);
  assert.equal(await details.locator('.candidate-manual').count(),0);
  assert.ok(!await approval.isChecked());
  assert.equal(reads,2);
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(text=>!JSON.stringify([localStorage,sessionStorage]).includes(text),marker));
  assert.ok(await page.evaluate(text=>!JSON.stringify(sessionStorage).includes(text),bankMarker));
  console.log('Pass: QA ranking and filters, role drafts through HTTP 429, opt-in questions, local prefill, manual eligibility, revoked approval and reviewed description reuse without another read.');
} finally {
  await browser?.close();
  preview.kill();
}
