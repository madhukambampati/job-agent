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
  description:'Python and SQL are required.',sponsorship:{status:'unknown'},posted:stamps,verified:stamps,
  workplace:i===0?'':i===1?'onsite':'remote',type:i===0?'':i===2?'contract':'full-time',
}));
for(const country of ['worldwide','canada']){
  const path=release+'/'+country+'-1.json',index=release+'/'+country+'-search.json';
  feed.segments[country]=[path];feed.indexes[country]=index;feed.workplaces[country]=['remote','onsite'];
  pages.set('/feed/'+path,jobs);pages.set('/feed/'+index,jobs.map(({description,...row})=>({...row,detailPath:path})));
}
let browser;
try{
  for(let i=0;!(await fetch(base+'/').catch(()=>null));i++){
    if(i>40||preview.exitCode!==null)throw Error('No preview');
    await new Promise(done=>setTimeout(done,100));
  }
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-sandbox']});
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
  await button('Collapse sidebar').click();
  await button('Expand sidebar').click();
  const paths=['Dashboard','Find Jobs','My Matches','Autopilot','Applications','Apply','Resume Studio','Cover Letters','Interview Preparation','Profile','Settings'];
  for(const name of paths){
    const link=nav.getByRole('link',{name,exact:true});
    const href=await link.getAttribute('href');
    await link.click();
    await page.waitForURL(base+href);
    await page.locator('#main h1').first().waitFor();
    assert.equal(await link.getAttribute('aria-current'),'page',name);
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
  await page.getByLabel('Strong skill overlap (%)').fill('70');
  await button('Save preferences').click();
  await page.evaluate(m=>{
    localStorage.setItem('careerkit:resumes',JSON.stringify([{id:'r',name:'Resume',text:m+'\nSkills\nPython, SQL'}]));
    localStorage.setItem('careerkit:tracker',JSON.stringify([{id:'t',title:'Job',company:'Example',status:'Submission unverified',date:'2026-12-12'}]));
  },marker);
  await page.goto(base+'/dashboard/');
  await page.getByText(/4 of 4 active jobs/).waitFor();
  assert.deepEqual(await page.locator('.ck-metrics strong').allTextContents(),['4','4','0','0']);
  await nav.getByRole('link',{name:'My Matches'}).click();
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
  await button('Compare').first().click();await button('Compare').last().click();
  await page.getByText('Compare jobs',{exact:true}).waitFor();
  await button('Clear comparison').click();
  await button('Skip').first().click();
  assert.equal(await page.locator('.job').count(),1);
  await button('Restore skipped (1)').click();
  await button('Add to Autopilot').first().click();
  await button('Queued').waitFor();
  await button('Use dark mode').click();
  for(const width of [1100,1024,768,390,320]){
    await page.setViewportSize({width,height:812});await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Match layout '+width);
  }
  await button('Open workspace').press('Enter');
  const menu=page.getByRole('dialog',{name:'CareerKit workspace'});
  assert.equal(await menu.getByRole('link').count(),paths.length);
  await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);
  await page.locator('.job-title').first().click();
  await page.locator('.detail.visible').waitFor();
  assert.equal(await page.locator('.job-list').isVisible(),false);
  await button('Save').click();
  await button('Back to results').click();
  await page.getByRole('button',{name:'Recently viewed'}).click();
  await page.getByText('1 result',{exact:true}).waitFor();
  await button('Privacy & data').click();
  page.once('dialog',d=>d.accept());
  await button('Clear all site data').click();
  await page.waitForFunction(()=>!localStorage.getItem('careerkit:resumes'));
  assert.equal(await page.evaluate(()=>['searchPresets','skipped','autopilot','tracker','recent'].some(k=>localStorage.getItem('careerkit:'+k))),false);
  assert.deepEqual(errors,[]);assert.deepEqual(await context.cookies(),[]);
  console.log('Workspace passed: 11 routes, responsive navigation, local metrics, saved filters, unknowns, strict contract exclusion, skip and compare, queue, mobile, deletion and privacy.');
}finally{await browser?.close();preview.kill();}
