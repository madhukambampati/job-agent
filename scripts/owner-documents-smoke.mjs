// Synthetic owner applications, in-memory service and intercepted employer forms.
// No external DNS, real applicant, GitHub session, live browser service or submissions.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {renderApplicationDocx} from '../web/lib/document-layout.mjs';
import {ashby,greenhouse} from './cloud-fixtures.mjs';
import {asDocx,request,service} from './owner-documents-fixtures.mjs';

const render=async(text,kind)=>asDocx('reviewed-'+kind,await(await renderApplicationDocx(text,kind)).arrayBuffer());
const resume=await render('Alex Example\nQA engineer\nTested a synthetic system.','resume');
const cover=await render(request.coverText,'letter');
const upload='<fieldset><legend>Cover letter*</legend><input type="file" name="cover_letter" accept=".docx" onchange="this.nextElementSibling.textContent=this.files[0]?.name??\'\'"><p></p></fieldset>';
const text='<div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title">Cover Letter</label><textarea name="coverLetter" required></textarea></div>';
const reasons=[];
const browser=await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM||undefined,
  args:['--no-proxy-server','--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND']});
async function exercise(scenario) {
  const file=scenario!=='text';
  const input={...request,resume,cover,url:file?greenhouse.url:ashby.url};
  const html=file?greenhouse.html({extra:scenario==='absent'?'':upload})
    .replace('<form ',scenario==='foreign'?'<form action="https://unrelated.example/test" ':'<form ')
    :ashby.html().replace('</div><button class="ashby-application-form-submit-button"',text+'</div><button class="ashby-application-form-submit-button"');
  const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage(),writes=[];
  await context.route('**/*',route=>{
    const req=route.request();
    if(req.method()!=='GET')writes.push(req.method());
    return route.fulfill({contentType:'text/html',body:req.url().startsWith(input.url)?html:''});
  });
  let checked=false;
  const s=await service(async(source,submit)=>{
    if(submit){
      assert.equal(source.includes(request.coverText.split('\n')[2]),false);
      assert.equal(source.includes(cover.bytes),false);
      const docs=await page.evaluate(async()=>{
        const files=await Promise.all([...document.querySelectorAll('input[type=file]')].map(async el=>{
          const file=el.files[0];
          return [file.name,btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer())))];
        }));
        return {files,text:document.querySelector('textarea')?.value};
      });
      assert.deepEqual(docs.files.map(row=>row[0]),file?[resume.name,cover.name]:[resume.name]);
      assert.ok(docs.files[0][1]===resume.bytes,'reviewed resume bytes');
      if(file)assert.ok(docs.files[1][1]===cover.bytes,'reviewed letter bytes');
      else assert.equal(docs.text,input.coverText);
      assert.equal(await page.evaluate(()=>window.submits??0),0);
      if(scenario==='changed')await page.locator('[name=cover_letter]').setInputFiles([]);
      if(scenario==='challenge')await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<input autocomplete="one-time-code">'));
      checked=true;
    }
    return (0,eval)('('+source+')')({page});
  });
  try {
    assert.equal((await s.post(input)).status,202);
    assert.equal((await s.job()).state,'queued');
    await s.run();
    if(!file) {
      const item=await s.job();
      assert.equal(item.state,'questions');
      assert.equal(item.questions.length,1);
      assert.match(item.questions[0].question,/impediments to travelling/);
      assert.ok(![...s.data.keys()].some(k=>k.startsWith('data:')));
      assert.equal((await s.post({...input,answers:[{question:item.questions[0].question,answer:'No'}]})).status,202);
      await s.run();
    }
    const expected=({changed:'changed',challenge:'code',absent:'attachment',foreign:'unavailable'})[scenario]??'submitted';
    assert.equal((await s.job()).state,expected,scenario+' outcome: '+(await s.job()).state);
    assert.equal(checked,!['absent','foreign'].includes(scenario));
    if(!checked)assert.equal(await page.evaluate(()=>document.querySelector('#resume').files.length),0);
    assert.equal(await page.evaluate(()=>window.submits??0),expected==='submitted'?1:0);
    if(expected==='submitted')assert.equal((await s.post(input)).status,409);
    assert.ok(![...s.data.keys()].some(k=>/^(data|review):/.test(k)));
    assert.deepEqual(writes,[]);
    reasons.push(scenario);
  } finally { await context.close(); }
}
try {
  await Promise.all(['file','text','absent','changed','challenge','foreign'].map(exercise));
  console.log('Owner reviewed documents smoke passed:',reasons.join(', '));
} finally { await browser.close(); }
