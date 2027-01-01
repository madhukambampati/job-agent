import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserScript} from '../cloud/form.mjs';
import {validateRequest} from '../cloud/request.mjs';
import {ashby,facts,greenhouse,person,resume} from './cloud-fixtures.mjs';

const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
const compile=source=>(0,eval)('('+source+')');
async function open(form,options,answers=[],extra={}) {
  const context=await browser.newContext(),page=await context.newPage(),writes=[];
  await context.route('**/*',route=>{
    const request=route.request();if(request.method()!=='GET')writes.push(request.url());
    return request.url().includes('fixtureco')?route.fulfill({contentType:'text/html',body:form.html(options)}):route.fulfill({contentType:'text/html',body:''});
  });
  const {data}=validateRequest({url:form.url,title:'QA',company:'Fixture',canada:true,person,facts,answers,resume,...extra});
  const first=await compile(browserScript('prepare',data))({page});
  assert.equal(await page.evaluate(()=>window.submits??0),0,'preparing never submits');
  const submit=()=>compile(browserScript('submit',{provider:data.provider,url:data.url}))({page});
  return {page,first,submit,writes,close:()=>context.close()};
}
try {
  const done=[];
  await Promise.all([
    (async()=>{
      const run=await open(greenhouse);
      assert.equal(run.first.state,'ready',JSON.stringify(run.first));
      await run.page.evaluate(()=>history.replaceState({},'','/other/jobs/4000001'));
      assert.deepEqual(await run.submit(),{state:'changed'});
      assert.equal(await run.page.evaluate(()=>window.submits??0),0,'a changed destination blocks Submit');
      await run.page.evaluate(url=>history.replaceState({},'',url),greenhouse.url);
      const form=run.page.locator('form');
      await form.evaluate(el=>el.action='https://other.example/apply');
      assert.deepEqual(await run.submit(),{state:'changed'});
      assert.equal(await run.page.evaluate(()=>window.submits??0),0,'a foreign form destination blocks Submit');
      await form.evaluate(el=>el.action='/other/jobs/4000001');
      assert.deepEqual(await run.submit(),{state:'changed'});
      assert.equal(await run.page.evaluate(()=>window.submits??0),0,'a different employer on the same host blocks Submit');
      await form.evaluate(el=>el.removeAttribute('action'));
      assert.deepEqual(await run.submit(),{state:'submitted',confirmation:{provider:'greenhouse',url:greenhouse.url}});
      assert.deepEqual(await run.page.evaluate(()=>[window.submits,window.sent]),[1,{first:'Alex',last:'Example',email:'alex@example.com',phone:'4165550100',country:'Canada +1',work:'Yes',sponsor:'No',file:'alex-example.pdf',size:16}]);
      assert.deepEqual(run.writes,[]);await run.close();done.push('greenhouse');
    })(),
    (async()=>{
      const question='Do you have any impediments to travelling internationally?';
      let run=await open(ashby);
      assert.deepEqual(run.first,{state:'questions',name:'QA Tester at Fixture',questions:[{question,type:'one',options:['Yes','No']}]});await run.close();
      run=await open(ashby,{}, [{question,answer:'No'}]);
      assert.equal(run.first.state,'ready',JSON.stringify(run.first));
      const marker=await run.page.evaluateHandle(()=>{
        const stale=document.createElement('div');stale.className='ashby-application-form-success-container';stale.textContent='Stale';document.body.append(stale);return stale;
      });
      assert.deepEqual(await run.submit(),{state:'changed'});
      assert.equal(await run.page.evaluate(()=>window.submits??0),0,'an old success banner is not a receipt');
      await marker.evaluate(el=>el.remove());
      assert.deepEqual(await run.submit(),{state:'submitted',confirmation:{provider:'ashby',url:ashby.url+'/application'}});
      assert.deepEqual(await run.page.evaluate(()=>[window.submits,window.sent]),[1,{name:'Alex Example',phone:'4165550100',sponsor:'No',location:'Toronto, Ontario, Canada',travel:'No'}]);
      await run.close();done.push('ashby');
    })(),
    (async()=>{
      const run=await open(greenhouse);
      assert.equal(run.first.state,'ready');
      await run.page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<input autocomplete="one-time-code">'));
      assert.deepEqual(await run.submit(),{state:'code'});
      assert.equal(await run.page.evaluate(()=>window.submits??0),0,'a late human check blocks Submit');
      await run.close();done.push('late check');
    })(),
    (async()=>{
      const run=await open(greenhouse);
      assert.equal(run.first.state,'ready');
      await run.page.evaluate(()=>document.querySelector('form').addEventListener('submit',()=>{
        history.replaceState({},'','/other/jobs/4000001/confirmation');
      }));
      assert.deepEqual(await run.submit(),{state:'unconfirmed'},'a different employer cannot confirm this job');
      assert.equal(await run.page.evaluate(()=>window.submits),1);
      await run.close();done.push('wrong receipt');
    })(),
    (async()=>{
      // Isolate receipt checks from form preparation. Each simulation
      // uses a fresh synthetic form on a locally intercepted page.
      const run=await open(greenhouse);
      for(const [provider,html,state='unconfirmed'] of [
        ['ashby','Done'],['ashby','<div style="opacity:0">Application received</div>'],
        ['ashby','<div data-job-id="another">Application received</div>'],
        ['ashby','<h1>Application received</h1><p>We could not submit.</p>'],
        ['greenhouse','<h1>Thank you for applying</h1><p>Error processing.</p>'],
        ['greenhouse','Your application has not been received'],
        ['greenhouse','Thank you for applying. We couldn’t process your application.'],
        ['greenhouse','Thank you for applying. You have already applied.'],
        ['greenhouse','<p>Thank you for your interest in Fixture. Keep an eye on your inbox.</p>'],
        ['greenhouse','<div style="opacity:0">Your application has been received.</div>'],
        ['ashby','<h1>Success</h1><p>Your application was not submitted.</p>'],
        // Wordings employers really use, with a made-up name.
        ['greenhouse','<div class="confirmation"><div class="confirmation__content"><p>Thank you for applying to <b>Fixture</b>! Your application has been received. If you are not selected, we will keep it on file.</p></div></div>','submitted'],
        ['greenhouse','<div class="confirmation__content">Thanks for your interest. We’ve successfully received your application.</div>','submitted'],
        ['greenhouse','<p>Bonjour ! Nous avons bien reçu votre candidature.</p>','submitted'],
        ['ashby','<div role="status"><h2>Success</h2><p>The Fixture team says hello.</p></div>','submitted'],
        ['ashby','<div role="status"><h2>Success</h2><p>Your application was successfully submitted. We\'ll contact you if there are next steps.</p></div>','submitted']
      ]) {
        const url=provider==='ashby'?ashby.url+'/application':greenhouse.url;
        await run.page.goto(url);
        await run.page.evaluate(({provider,html})=>{
          document.body.innerHTML='<form><input data-afy><button type="submit" class="ashby-application-form-submit-button">Send</button></form>';
          document.querySelector('form').onsubmit=e=>{
            e.preventDefault();
            if(provider==='greenhouse') history.pushState({},'',location.pathname+'/confirmation');
            document.body.innerHTML=provider==='ashby'?'<div class="ashby-application-form-success-container">'+html+'</div>':html;
          };
        },{provider,html});
        assert.deepEqual(await compile(browserScript('submit',{provider,url}))({page:run.page}),state==='submitted'?{state,confirmation:{provider,url}}:{state},html);
      }
      assert.deepEqual(run.writes,[]);await run.close();done.push('ambiguous receipts');
    })(),
    ...[greenhouse,ashby].map(async form=>{
      // One answer reveals a question, and its answer reveals another.
      const chain=['Do you hold a security clearance?','Which clearance level?','When does it expire?'];
      const script=`<script>{const ask=(i,after)=>{if(document.querySelector('[name=chain'+i+']'))return;const row=document.createElement('div');
        row.className='${form===ashby?'ashby-application-form-field-entry':'field-wrapper'}';
        row.innerHTML='<label class="ashby-application-form-question-title" for="chain'+i+'">'+${JSON.stringify(chain)}[i]+'</label><input type="text" required id="chain'+i+'" name="chain'+i+'">';
        after.after(row);row.querySelector('input').onchange=e=>{if(i<2&&e.target.value)setTimeout(()=>ask(i+1,row),100);};};
        ask(0,document.querySelector('${form===ashby?'.ashby-application-form-field-entry':'.field-wrapper'}'));}<\/script>`;
      const made={...form,html:options=>form.html(options)+script.replace('<\\/','</')};
      const answers=[{question:'Do you have any impediments to travelling internationally?',answer:'No'}];
      for(const question of chain) {
        const run=await open(made,{},answers);
        assert.deepEqual(run.first.questions?.map(item=>item.question),[question],JSON.stringify(run.first));
        answers.push({question,answer:'Fixture '+question});await run.close();
      }
      const run=await open(made,{},answers,{showForm:true});
      assert.equal(run.first.state,'ready',JSON.stringify(run.first));
      const seen=Object.fromEntries(run.first.answers.map(row=>[row.question,row.answer]));
      for(const question of chain) assert.equal(seen[question],'Fixture '+question);
      assert.equal(seen.Resume,'alex-example.pdf');
      if(form===ashby) assert.deepEqual([seen.Name,seen['Do you require sponsorship to work in Canada?'],seen.Location,seen['Do you have any impediments to travelling internationally?']],['Alex Example','No','Toronto, Ontario, Canada','No'],'shown values come from the page');
      else assert.deepEqual([seen['First Name'],seen.Country,seen['Are you legally authorized to work in Canada?'],seen['I acknowledge the privacy policy']],['Alex','Canada +1','Yes','I agree']);
      assert.equal((await run.submit()).state,'submitted');
      await run.close();done.push('revealed questions '+(form===ashby?'ashby':'greenhouse'));
    }),
    (async()=>{
      // A form that keeps adding questions goes to the owner.
      const extra='<script>{let i=0;const ask=()=>{const row=document.createElement("div");row.className="field-wrapper";row.innerHTML="<label for=e"+i+">Email</label><input type=text required id=e"+i+" name=e"+i+">";i++;document.querySelector("form").prepend(row);row.querySelector("input").onchange=ask;};ask();}</script>';
      const run=await open({...greenhouse,html:options=>greenhouse.html(options)+extra});
      assert.equal(run.first.state,'manual',JSON.stringify(run.first));await run.close();done.push('endless form');
    })(),
    ...['captcha','code','invalid'].map(async submit=>{
      const run=await open(greenhouse,{submit});assert.equal(run.first.state,'ready');
      assert.deepEqual(await run.submit(),{state:submit,clicked:true});assert.equal(await run.page.evaluate(()=>window.submits),1);await run.close();done.push(submit);
    }),
    (async()=>{
      const gender='<fieldset><legend>Have you been convicted of an offence?*</legend><label><input type="radio" name="g" required>Yes</label><label><input type="radio" name="g" required>No</label></fieldset>';
      let run=await open(greenhouse,{extra:gender});assert.equal(run.first.state,'questions');assert.equal(run.first.questions.length,1);await run.close();
      run=await open(greenhouse,{extra:'<iframe src="https://hcaptcha.com/x" style="width:300px;height:300px"></iframe>'});assert.equal(run.first.state,'captcha');await run.close();done.push('stops');
    })(),
  ]);
  assert.equal(done.length,12);console.log('Cloud form smoke passed:',done.join(', '));
} finally { await browser.close(); }
