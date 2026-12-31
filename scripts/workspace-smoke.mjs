import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const base='http://127.0.0.1:4273', marker='CK_WORKSPACE_PRIVATE_281';
const preview=spawn('python3',['scripts/local-preview.py','--port','4273'],{stdio:'ignore'});
const stamps=new Date().toISOString(), release='a'.repeat(24);
const feed={release,refreshed:stamps,segments:{},indexes:{},workplaces:{}};
const pages=new Map([['/feed/index.json',feed]]);
const jobs=['A','B','C','D'].map((name,i)=>({
  id:'local-job-'+name,title:'SDET '+name,company:'Example '+name,source:'Jobicy',location:'Canada',
  countries:['canada'],applyUrl:'https://jobicy.com/jobs/'+(55000+i)+'-fixture',skills:['Python','SQL'],
  matchCriteria:[[4,'Python'],[4,'SQL']],description:'Python and SQL are required.',sponsorship:{status:'unknown'},posted:stamps,verified:stamps,
  workplace:i===0?'':i===1?'onsite':'remote',type:i===0?'':i===2?'contract':'full-time',
}));
for(const country of ['worldwide','canada']){
  const path=release+'/'+country+'-1.json',index=release+'/'+country+'-search.json';
  feed.segments[country]=[path];feed.indexes[country]=index;feed.workplaces[country]=['remote','onsite'];
  pages.set('/feed/'+path,jobs);pages.set('/feed/'+index,jobs.map(({description,...row})=>({...row,detailPath:path})));
}
// An independently verifiable direct ATS result with no licensed description.
const direct={id:'review-01',title:'SDET',company:'Veeva',source:'CleanFeeds',sourceId:'lever:veeva:10000000-0000-4000-8000-000000000000',
  applyUrl:'https://jobs.lever.co/veeva/10000000-0000-4000-8000-000000000000',metadataOnly:true,directEmployer:true,
  description:'',skills:[],verified:stamps,sourceSnapshot:stamps,expiresAt:new Date(Date.parse(stamps)+48*3600_000).toISOString(),
  location:'United States',countries:['united-states'],sponsorship:{status:'unknown'}};
const path=release+'/united-states-1.json',index=release+'/united-states-search.json';
feed.segments['united-states']=[path];feed.indexes['united-states']=index;
pages.set('/feed/'+path,[direct]);pages.set('/feed/'+index,[{...direct,description:undefined,hasDescription:false,detailPath:path}]);
let browser;
try{
  for(let i=0;!(await fetch(base+'/').catch(()=>null));i++){
    if(i>40||preview.exitCode!==null)throw Error('No preview');
    await new Promise(done=>setTimeout(done,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1370,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  context.setDefaultTimeout(13000);
  context.on('weberror',e=>errors.push(e.error().message));
  await context.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');return socket.close();});
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==base||url.search||req.method()!=='GET'||req.postData()||req.headers().cookie||
      (req.url()+JSON.stringify(req.headers())).includes(marker)){
      errors.push('Unexpected network request');return route.abort();
    }
    if(pages.has(url.pathname))return route.fulfill({json:pages.get(url.pathname)});
    return route.continue();
  });
  const page=await context.newPage();
  const button=name=>page.getByRole('button',{name,exact:true});
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  await page.goto(base+'/dashboard/');
  const bar=page.locator('.workspace-bar');
  const brand=bar.locator('.logo span');
  await brand.waitFor();
  // Check the bundled font and the wider fallback seen on other systems.
  await page.evaluate(()=>document.fonts.ready.then(()=>{}));
  for (const font of ['','DejaVu Sans, Verdana, sans-serif']) {
    assert.ok(await brand.evaluate((node,font)=>{
      node.style.fontFamily=font;
      const fits=node.getBoundingClientRect().right<=node.closest('.workspace-bar').querySelector('nav').getBoundingClientRect().left-8;
      node.style.fontFamily='';
      return fits;
    },font),'The wordmark overlaps the navigation');
  }
  // Cold start and a visit with preferences use only the public regional feed.
  const demo=jobs.map((j,i)=>i===3?{...j,company:'StackAdapt',level:'senior',salary:{min:80000,max:110000,currency:'CAD',interval:'year'}}:j);
  const canada=feed.segments.canada[0],canadaIndex=feed.indexes.canada;
  const before=pages.get('/feed/'+canadaIndex);
  pages.set('/feed/'+canada,demo);
  pages.set('/feed/'+canadaIndex,demo.map(({description,...row})=>({...row,detailPath:canada})));
  await page.goto(base+'/');
  await page.locator('.spotlight').filter({hasText:'StackAdapt'}).waitFor();
  assert.equal(await page.getByLabel('Country',{exact:true}).inputValue(),'canada');
  const steps=page.getByRole('region',{name:'Get started'});
  assert.equal(await steps.getByRole('link').count(),4);
  await page.setViewportSize({width:390,height:844});
  const expandSteps=steps.getByRole('button',{name:/Your next steps/});
  await expandSteps.waitFor();
  assert.equal(await expandSteps.getAttribute('aria-expanded'),'false');
  await expandSteps.click();
  assert.equal(await steps.getByRole('link').count(),4);
  await expandSteps.click();
  await page.setViewportSize({width:1370,height:840});
  await expandSteps.waitFor({state:'detached'});
  await page.locator('.spotlight').getByText('Senior',{exact:true}).waitFor();
  await page.locator('.spotlight').getByText('Canada eligibility unknown',{exact:true}).waitFor();
  await page.locator('.spotlight').getByText('CAD 80,000–110,000 / year',{exact:true}).waitFor();
  await page.getByLabel('Job role',{exact:true}).selectOption('qa');
  await page.getByLabel('Quick filter by workplace').selectOption('flexible');
  await page.getByLabel('Quick filter by job type').selectOption('full-time');
  await page.reload();
  await page.getByText('1 result',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Job role',{exact:true}).inputValue(),'qa');
  assert.deepEqual(await page.locator('.job-title').allTextContents(),['SDET D']);
  await page.locator('.job-title').click();
  await page.locator('.detail.visible').getByText('Python and SQL are required.',{exact:true}).waitFor();
  for (const width of [1280,390,320]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Details '+width);
  }
  await page.locator('.back-to-list').click();
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Home '+width);
  }
  // The matching deep link must preserve defaults. Changes on a different
  // region must not overwrite unrelated choices with empty controls.
  await page.goto(base+'/jobs/canada/');
  await page.getByText('1 result',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Quick filter by workplace').inputValue(),'flexible');
  await page.goto(base+'/jobs/united-states/');
  await page.getByLabel('Job role',{exact:true}).selectOption('qa');
  const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:jobPreferences')));
  assert.equal(prefs.type,'full-time');
  assert.equal(prefs.workplace,'flexible');
  await button('Reset').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:jobPreferences')).role),'');
  await page.evaluate(()=>localStorage.clear());
  pages.set('/feed/'+canada,jobs);pages.set('/feed/'+canadaIndex,before);
  await page.goto(base+'/dashboard/');
  const docs=button('More tools');
  await docs.press('Enter');
  const firstTool=bar.getByRole('link',{name:'Dashboard'});
  await firstTool.waitFor();
  await page.keyboard.press('Tab');
  assert.equal(await firstTool.evaluate(node=>document.activeElement===node),true);
  await page.keyboard.press('Escape');
  assert.equal(await docs.getAttribute('aria-expanded'),'false');
  assert.equal(await docs.evaluate(node=>document.activeElement===node),true);
  await docs.click();
  assert.equal(await docs.getAttribute('aria-expanded'),'true');
  await bar.getByRole('link',{name:'Check extension'}).waitFor();
  await page.keyboard.press('Escape');
  const paths=['Calendar','Insights','Dashboard','Find Jobs','Autopilot','Applications','Resume Studio','Cover Letters','Interview Preparation','Profile','Settings'];
  for(const [name,group] of [
    ['Dashboard','More tools'],['Jobs'],['Saved'],['Apply'],['Autopilot','More tools'],['Tracker'],
    ['Resume Studio','More tools'],['Cover Letters','More tools'],['Interview Preparation','More tools'],
    ['Profile'],['Settings','More tools'],
  ]){
    if(group) await button(group).click();
    const link=bar.getByRole('link',{name,exact:true});
    const href=await link.getAttribute('href');
    await link.click();
    if (name!=='Saved') await page.waitForURL(base+href);
    await page.locator('#main h1').first().waitFor();
    if(group) await button(group).click();
    assert.equal(await link.getAttribute('aria-current'),'page',name);
    if(group) await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name);
    assert.ok(!(await page.locator('h1').first().innerText()).includes('Page unavailable'));
  }
  await page.evaluate(()=>{
    window.localStorage.setItem('careerkit:tracker',JSON.stringify([{id:'r1',company:'PRIVATE',title:'Example',status:'Ready for review'}]));
    window.displayed=[];
    window.Notification=class {
      static permission='default';
      static async requestPermission(){return this.permission='granted';}
      constructor(title,options){window.displayed.push(options.body);}
    };
  });
  const reminders=page.getByLabel('Enable desktop reminders');
  await reminders.check();
  await page.getByText(/Reminders enabled/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.displayed),['Ready for review · 1']);
  await reminders.uncheck();
  await page.getByRole('combobox',{name:'Region',exact:true}).selectOption('canada');
  await page.getByLabel('Strong resume match (%)').fill('60');
  await button('Save preferences').click();
  await page.evaluate(m=>{
    localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'r',name:'Resume',text:m+'\nSkills\nPython, SQL'}]));
    localStorage.setItem('careerkit:tracker',JSON.stringify([{id:'t',title:'Job',company:'Example',status:'Submission unverified',date:'2026-12-12'}]));
  },marker);
  await page.goto(base+'/dashboard/');
  await page.getByText(/4 of 4 active jobs/).waitFor();
  assert.deepEqual(await page.locator('.ck-metrics strong').allTextContents(),['4','4','0','0']);
  assert.deepEqual(await page.locator('.ck-match b').allTextContents(),['SDET A','SDET B','SDET C']);
  const top=page.locator('.ck-match').first();
  assert.equal(await top.getAttribute('href'),jobs[0].applyUrl);
  assert.equal(await top.getAttribute('rel'),'noopener noreferrer');
  assert.match(await top.innerText(),/Jobicy/);
  const nextMonth=await page.evaluate(()=>{
    const now=new Date(), month=new Date(now.getFullYear(),now.getMonth()+1,10);
    const interview=month.getFullYear()+'-'+String(month.getMonth()+1).padStart(2,'0')+'-10';
    localStorage.setItem('careerkit:tracker',JSON.stringify([
      {id:'t',title:'Job',company:'Example',status:'Submission unverified'},
      {id:'r',title:'Testing role',company:'Synthetic',status:'Ready for review'},
      {id:'i',title:'Developer role',company:'Local',status:'Interview scheduled',interview},
    ]));
    return interview;
  });
  await page.reload();
  await page.getByRole('link',{name:'Review application',exact:true}).click();
  const review=page.locator('.tr-board .tr-card');
  await review.first().waitFor();
  assert.deepEqual(await review.locator('strong').allTextContents(),['Testing role']);
  await review.click();
  await page.getByRole('dialog').getByLabel('Job title').waitFor();
  await page.keyboard.press('Escape');
  await button('More tools').click();
  await bar.getByRole('link',{name:'Dashboard'}).click();
  await page.locator('.ck-next time').waitFor();
  assert.equal(await page.locator('.ck-next time').getAttribute('datetime'),nextMonth);
  await page.getByRole('link',{name:'Open calendar'}).click();
  await page.locator('.tr-event',{hasText:nextMonth}).waitFor();
  await page.evaluate(()=>localStorage.removeItem('careerkit:tracker'));
  await nav.getByRole('link',{name:'Jobs',exact:true}).click();
  await page.getByRole('link',{name:'Matches',exact:true}).click();
  await page.getByText('4 results',{exact:true}).waitFor();
  await button('More filters').click();
  await page.getByRole('combobox',{name:'Employment type',exact:true}).selectOption('full-time');
  await page.getByRole('combobox',{name:'Workplace',exact:true}).selectOption('remote');
  await page.getByText('1 result',{exact:true}).waitFor();
  await page.getByLabel('Include unconfirmed hours or work arrangements').check();
  await button('Show jobs').click();
  assert.deepEqual(await page.locator('.job-title').allTextContents(),['SDET A','SDET D']);
  await page.locator('.ck-presets summary').click();
  await page.getByLabel('Saved search name').fill(marker);
  await button('Save search').click();
  await button('Reset').click();
  await button(marker+' · Canada').click();
  await page.getByText('2 results',{exact:true}).waitFor();
  await page.locator('.job-menu summary').first().click();
  await page.locator('.job-menu summary').last().click();
  await button('Compare').first().click();await button('Compare').last().click();
  await page.getByText('Compare jobs',{exact:true}).waitFor();
  await button('Clear comparison').click();
  await button('Skip').first().click();
  assert.equal(await page.locator('.job').count(),1);
  await button('Restore skipped (1)').click();
  assert.equal(await button('Add to Autopilot').count(),0,'Board links cannot be queued');
  await page.goto(base+'/jobs/united-states/');
  await page.locator('.job-menu summary').first().click();
  await button('Add to Autopilot').first().click();
  await button('Queued').waitFor();
  const dialog=page.getByRole('dialog');
  const veeva=page.locator('.job');
  await veeva.getByRole('link',{name:'Open form'}).waitFor();
  await veeva.locator('.job-title').click();
  const detail=page.locator('.detail.visible');
  await detail.getByText(/Salary · Not listed/).waitFor();
  await detail.getByRole('link',{name:'Open employer listing'}).waitFor();
  assert.ok(await detail.evaluate(el=>el.querySelector('.description-warning').getBoundingClientRect().top < el.querySelector('.decision-action').getBoundingClientRect().top));
  await page.locator('.back-to-list').click();
  if(!await veeva.locator('.job-menu').evaluate(el=>el.open))await veeva.locator('.job-menu summary').click();
  await page.locator('.job').getByRole('button',{name:'Prepare documents',exact:true}).click();
  await dialog.getByRole('region',{name:'Role-based drafts'}).waitFor();
  assert.ok((await dialog.getByRole('textbox',{name:'Resume draft',exact:true}).inputValue()).includes(marker));
  assert.match(await dialog.getByRole('textbox',{name:'Cover letter',exact:true}).inputValue(),/SDET position at Veeva/);
  assert.equal(await dialog.locator('.match-panel').count(),0);
  assert.equal(await dialog.getByText('Use this description in Autopilot').count(),0);
  await dialog.getByRole('region',{name:'Application details'}).waitFor();
  await dialog.getByText(/Resume and cover letter ready as DOCX files on this device/).waitFor();
  assert.ok(await button('Open Lever form').isDisabled());
  assert.equal(await page.evaluate(value=>JSON.stringify(sessionStorage).includes(value),marker),false);
  await button('Change resume or job description').click();
  const publicText='Python and SQL required. Maintain and verify software releases. PUBLIC_DESCRIPTION_678';
  await dialog.locator('#employer-description').fill(publicText);
  await dialog.getByLabel('Standard resume').fill(marker+'\nSkills\nPython and SQL');
  await button('Prepare both documents').click();
  await dialog.locator('.proof-header strong').waitFor();
  assert.equal(await dialog.getByRole('region',{name:'Role-based drafts'}).count(),0);
  await dialog.getByText('Use this description in Autopilot').click();
  await button('Add reviewed description to queue').click();
  await dialog.getByText(/The description is available in this tab/).waitFor();
  assert.ok(await page.evaluate(value=>!JSON.stringify(localStorage).includes(value)&&JSON.stringify(sessionStorage).includes(value),publicText));
  assert.equal(await page.evaluate(value=>JSON.stringify(sessionStorage).includes(value),marker),false);
  await page.goto(base+'/autopilot/');
  await page.getByLabel('Resume for review queue').fill(marker+'\nSkills\nPython and SQL');
  await button('Prepare').click();
  assert.ok((await dialog.getByLabel('Tailored resume').inputValue()).includes(marker));
  await button('Change resume or job description').click();
  assert.equal(await dialog.locator('#employer-description').inputValue(),publicText);
  await button('Close application').click();
  const capture=await page.evaluate(()=>Object.entries(sessionStorage).find(([k])=>k.startsWith('careerkit:picked-description:')));
  // The same employer and title are insufficient to bind the saved text.
  // Simulate a replacement posting carrying the earlier local job ID.
  const replacement={...direct,sourceId:direct.sourceId.replace(/0$/,'1'),applyUrl:direct.applyUrl.replace(/0$/,'1')};
  pages.set('/feed/'+path,[replacement]);
  pages.set('/feed/'+index,[{...replacement,description:undefined,hasDescription:false,detailPath:path}]);
  await button('Prepare').click();
  await page.getByRole('alert').filter({hasText:/This posting or its saved description/}).waitFor();
  assert.equal(await dialog.count(),0);
  assert.equal(await page.evaluate(([key])=>sessionStorage.getItem(key),capture),null);
  await page.evaluate(([key,value])=>sessionStorage.setItem(key,value),capture);
  await page.locator('.picked-jobs').getByRole('button',{name:'Remove'}).click();
  assert.equal(await page.evaluate(value=>JSON.stringify(sessionStorage).includes(value),publicText),false);
  await page.goto(base+'/jobs/matches/');
  await page.locator('.job-title').first().waitFor();
  await button('Use dark mode').click();
  for(const width of [1100,1024,768,390,320]){
    await page.setViewportSize({width,height:812});await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Match layout '+width);
  }
  await button('More tools').press('Enter');
  const menu=page.getByRole('dialog',{name:'AspirantsForYou workspace'});
  await menu.getByRole('link',{name:'AspirantsForYou home'}).waitFor();
  const mobileLinks=menu.getByRole('navigation',{name:'Workspace'});
  assert.equal(await mobileLinks.getByRole('link').count(),paths.length);
  for (const name of paths) await mobileLinks.getByRole('link',{name,exact:true}).waitFor();
  await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);
  await page.locator('.job-title').first().click();
  await page.locator('.detail.visible').waitFor();
  assert.equal(await page.locator('.job-list').isVisible(),false);
  await button('Save').click();
  await button('Back to results').click();
  await page.getByRole('button',{name:'Recently viewed'}).click();
  // Reset cleared the remembered filters. The recent list now contains
  // both the US direct job and the Canadian listing just opened.
  assert.equal(await page.getByLabel('Country',{exact:true}).inputValue(),'worldwide');
  await page.getByText('2 results',{exact:true}).waitFor();
  assert.deepEqual(await page.locator('.job-title').allTextContents(),['SDET A','SDET']);
  await page.getByLabel('Country',{exact:true}).selectOption('canada');
  await page.getByText('1 result',{exact:true}).waitFor();
  assert.deepEqual(await page.locator('.job-title').allTextContents(),['SDET A']);
  // A session restored with a stale or orphaned capture must clear it too.
  await page.evaluate(([key,value])=>sessionStorage.setItem(key,value),capture);
  await button('Privacy & data').click();
  page.once('dialog',d=>d.accept());
  await button('Clear all site data').click();
  await page.waitForFunction(()=>!localStorage.getItem('careerkit:resumes'));
  assert.equal(await page.evaluate(()=>['searchPresets','skipped','autopilot','tracker','recent'].some(k=>localStorage.getItem('careerkit:'+k))),false);
  assert.equal(await page.evaluate(([key])=>sessionStorage.getItem(key),capture),null);
  assert.deepEqual(errors,[]);assert.deepEqual(await context.cookies(),[]);
  console.log('Workspace passed: consolidated routes, responsive navigation, local metrics, saved filters, unknowns, strict contract exclusion, skip and compare, direct queue, description binding, mobile, deletion and privacy.');
}finally{await browser?.close();preview.kill();}
