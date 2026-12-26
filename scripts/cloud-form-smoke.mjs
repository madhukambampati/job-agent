import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserScript} from '../cloud/form.mjs';
import {validateRequest} from '../cloud/request.mjs';
import {ashby,facts,greenhouse,person,resume} from './cloud-fixtures.mjs';

const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-sandbox']});
const compile=source=>(0,eval)('('+source+')');
async function open(form,options,answers=[]) {
  const context=await browser.newContext(),page=await context.newPage(),writes=[];
  await context.route('**/*',route=>{
    const request=route.request();if(request.method()!=='GET')writes.push(request.url());
    return request.url().includes('fixtureco')?route.fulfill({contentType:'text/html',body:form.html(options)}):route.fulfill({contentType:'text/html',body:''});
  });
  const {data}=validateRequest({url:form.url,title:'QA',company:'Fixture',canada:true,person,facts,answers,resume});
  const first=await compile(browserScript('prepare',data))({page});
  assert.equal(await page.evaluate(()=>window.submits??0),0,'preparing never submits');
  const submit=()=>compile(browserScript('submit',{provider:data.provider}))({page});
  return {page,first,submit,writes,close:()=>context.close()};
}
try {
  const done=[];
  await Promise.all([
    (async()=>{
      const run=await open(greenhouse);
      assert.equal(run.first.state,'ready',JSON.stringify(run.first));
      assert.deepEqual(await run.submit(),{state:'submitted'});
      assert.deepEqual(await run.page.evaluate(()=>[window.submits,window.sent]),[1,{first:'Alex',last:'Example',email:'alex@example.com',phone:'4165550100',country:'Canada +1',work:'Yes',sponsor:'No',file:'alex-example.pdf',size:16}]);
      assert.deepEqual(run.writes,[]);await run.close();done.push('greenhouse');
    })(),
    (async()=>{
      const question='Do you have any impediments to travelling internationally?';
      let run=await open(ashby);
      assert.deepEqual(run.first,{state:'questions',name:'QA Tester at Fixture',questions:[{question,type:'one',options:['Yes','No']}]});await run.close();
      run=await open(ashby,{}, [{question,answer:'No'}]);
      assert.equal(run.first.state,'ready',JSON.stringify(run.first));assert.equal((await run.submit()).state,'submitted');
      assert.deepEqual(await run.page.evaluate(()=>[window.submits,window.sent]),[1,{name:'Alex Example',phone:'4165550100',sponsor:'No',location:'Toronto, Ontario, Canada',travel:'No'}]);
      await run.close();done.push('ashby');
    })(),
    ...['captcha','code','invalid'].map(async submit=>{
      const run=await open(greenhouse,{submit});assert.equal(run.first.state,'ready');
      assert.equal((await run.submit()).state,submit);assert.equal(await run.page.evaluate(()=>window.submits),1);await run.close();done.push(submit);
    }),
    (async()=>{
      const gender='<fieldset><legend>Have you been convicted of an offence?*</legend><label><input type="radio" name="g" required>Yes</label><label><input type="radio" name="g" required>No</label></fieldset>';
      let run=await open(greenhouse,{extra:gender});assert.equal(run.first.state,'questions');assert.equal(run.first.questions.length,1);await run.close();
      run=await open(greenhouse,{extra:'<iframe src="https://hcaptcha.com/x" style="width:300px;height:300px"></iframe>'});assert.equal(run.first.state,'captcha');await run.close();done.push('stops');
    })(),
  ]);
  assert.equal(done.length,6);console.log('Cloud form smoke passed:',done.join(', '));
} finally { await browser.close(); }
