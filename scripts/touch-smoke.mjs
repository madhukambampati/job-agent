import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const base='http://127.0.0.1:4298', marker='CK_TOUCH_PRIVATE_281';
const preview=spawn('python3',['scripts/local-preview.py','--port','4298'],{stdio:'ignore'});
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
  browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:840},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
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
  let total=0;
  const failures=[];
  for(const width of [320,390,768]){
    // Set the touch viewport before first navigation so the browser never scales a wider page down.
    const page=await context.newPage();
    await page.setViewportSize({width,height:812});
    const button=name=>page.getByRole('button',{name,exact:true});
    async function audit(route){
      const result=await page.evaluate(()=>{
        const surface=document.querySelector('dialog:modal')||document.documentElement;
        const issues=[];
        let count=0;
        if(surface.scrollWidth>surface.clientWidth+1) issues.push('Horizontal overflow '+(surface.scrollWidth-surface.clientWidth));
        for (const el of surface.querySelectorAll('a[href],summary,button,select,input,textarea,[role="button"]')) {
          if(!el.checkVisibility() || el.closest('dialog:not([open])'))continue;
          // Activating a native checkbox label toggles the control anywhere in its row.
          const target=el.type==='checkbox'&&el.labels?.[0]||el;
          const box=target.getBoundingClientRect();
          const name=el.ariaLabel||el.innerText||el.type;
          if(box.width<44||box.height<44)issues.push(name+' '+box.width+'×'+box.height);
          if(box.left< -1||box.right>innerWidth+1)issues.push(name+' outside viewport');
          count++;
        }
        return {count,issues};
      });
      if(route==='feed details'){
        const clear=await page.locator('.feed-sources').evaluate(panel=>{
          const box=panel.getBoundingClientRect();
          return panel.contains(document.elementFromPoint(box.left+box.width/2,box.bottom-8));
        });
        if(!clear)failures.push(route+' '+width+'px obscured by results');
      }
      total+=result.count;
      for(const issue of result.issues)failures.push(route+' '+width+'px '+issue.slice(0,100));
    }
    const routes=['dashboard','jobs/matches','autopilot','application-tracker','apply','resume-studio','cover-letters','interview-preparation','profile','settings','faq','contact','privacy','terms','help','jobs/canada'];
    for(const route of routes){
      await page.goto(base+'/'+route+'/');
      await page.locator('main h1').first().waitFor().catch(error=>{
        throw new Error(`Missing heading on /${route}/ at ${width}px`,{cause:error});
      });
      if(route==='jobs/canada')await page.locator('.job-title').first().waitFor();
      await audit(route);
      if(route==='application-tracker'){
        await button('Add application').tap();
        await page.getByRole('dialog').getByText('More details').tap();
        await audit('tracker editor');
        await page.keyboard.press('Escape');
      }
    }
    await button('More tools').tap();
    await audit('mobile menu');
    await page.keyboard.press('Escape');
    await button('Privacy & data').tap();
    await audit('privacy dialog');
    await button('Close privacy').tap();
    await page.locator('.refresh summary').tap();
    await audit('feed details');
    await page.locator('.refresh summary').tap();
    await button('More filters').tap();
    await audit('filters');
    const check=page.getByLabel('Include unconfirmed hours or work arrangements');
    await check.locator('..').tap({position:{x:40,y:4}});
    assert.equal(await check.isChecked(),true);
    await button('Show jobs').tap();
    await page.locator('.job-title').first().tap();
    await page.locator('.detail.visible').waitFor();
    await audit('job detail');
    await page.locator('.detail').getByRole('button',{name:'Prepare documents'}).tap();
    const sheet=page.getByRole('dialog');
    await sheet.getByLabel('Standard resume').waitFor();
    await audit('prepare application');
    await sheet.getByLabel('Standard resume').fill(marker+'\nSkills\nPython, SQL\nExperience\n- Developed Python and SQL tests for internal tools.');
    await button('Prepare both documents').tap();
    await sheet.getByText('Copy letter').waitFor();
    await audit('review application');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(await context.cookies(),[]);
  console.log('Touch targets checked:',total,'issues:',failures.length);
  assert.deepEqual(failures,[]);
} finally {await browser?.close();preview.kill();}
