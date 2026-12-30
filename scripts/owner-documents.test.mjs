import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewedPlan,decideAnswers} from '../cloud/form.mjs';
import {validateRequest} from '../cloud/request.mjs';
import {request,service,asDocx} from './owner-documents-fixtures.mjs';
import {resume} from './cloud-fixtures.mjs';

const {cover,coverText,reviewedDocuments,...plain}=request;
test('per-job review allows only bounded reviewed documents for the private cloud providers',()=>{
  assert.equal(validateRequest({...plain,resume}).data.cover,undefined);
  assert.equal(validateRequest(request).data.cover,cover);
  assert.equal(validateRequest({...plain,reviewedDocuments,coverText}).data.coverText,coverText);
  assert.equal(validateRequest({...plain,reviewedDocuments,cover}).job.reviewedDocuments,true);
  for(const change of [
    {reviewedDocuments:undefined},{reviewedDocuments:false},{url:'https://jobs.lever.co/fixtureco/11111111-2222-4333-8444-555555555555'},
    {cover:resume},{cover:{...cover,name:'../cover.docx'}},{cover:{...cover,name:'unsafe.pdf'}},{cover:plain.resume},
    {cover:{...cover,extra:true}},{cover:asDocx('cover','invalid')},{cover:{...cover,bytes:'UEsDBA==bad'}},
    {resume:asDocx('resume','PK\x03\x04'+'a'.repeat(999_997))},{cover:asDocx('cover','PK\x03\x04'+'a'.repeat(299_997))},
    {coverText:' '},{coverText:'\u0000unsafe'},{coverText:'a'.repeat(12001)},
    {answers:Array.from({length:200},(_,i)=>({question:'Example '+i,answer:'技'.repeat(5000)}))},
  ])assert.throws(()=>validateRequest({...request,...change}));
});
test('reviewed form maps only exact document destinations and preserves unanswered declarations',()=>{
  const file={label:'Resume',name:'resume',kind:'file',n:0,required:true,accept:'.pdf,.docx'};
  const letter={label:'Cover Letter (optional)',name:'cover_letter',kind:'file',n:1};
  const text={...letter,label:'Cover Letter',kind:'textarea'};
  const plan=(fields,input=request)=>reviewedPlan([file,...fields],validateRequest(input).data,decideAnswers);
  assert.deepEqual(plan([letter]).actions.map(x=>x.n),[0,1]);
  assert.equal(plan([text],{...request,answers:[{question:'Cover Letter',answer:'Stale answer'}]}).actions[1].value,coverText);
  assert.equal(plan([text,{label:'Do you have a non-compete?',kind:'text',name:'noncompete',required:true,n:2}]).missing[0].question,'Do you have a non-compete?');
  for(const fields of [[],[letter,text],[letter,{...letter,n:2}],[{...letter,accept:'.pdf'}],[{...letter,label:'Proof of status'}],
    [{...text,kind:'text'}],[{...text,max:5}],[{...letter,label:'Statement',name:'statement'}],[file,letter]]) {
    assert.equal(plan(fields).attachment,true);
  }
});
test('questions delete files, preserve owner-only exact review and never downgrade on retry',async()=>{
  const steps=[{state:'questions',questions:[{question:'Where?',type:'text'}]},{state:'ready',stamp:'a'.repeat(64)},{state:'submitted',confirmation:{provider:'greenhouse',url:request.url}}];
  const s=await service(async()=>steps.shift());
  assert.equal((await s.post(request,false)).status,401);
  assert.equal((await s.post(request)).status,202);
  await s.run();
  const record=await s.job();
  assert.equal(record.state,'questions');
  assert.equal(record.reviewedDocuments,true);
  assert.deepEqual([...s.data.keys()].filter(k=>k.startsWith('data:')),[]);
  assert.doesNotMatch(JSON.stringify([...s.data]),/Synthetic cover letter|test-letter|test-resume|alex@example/);
  for(const change of [plain,{...request,coverText:'Different'}, {...request,resume},{...request,cover:undefined}])
    assert.equal((await s.post(change)).status,409);
  assert.equal((await s.post({...request,answers:[{question:'Where?',answer:'Toronto'}]})).status,202);
  await s.run();
  assert.equal((await s.job()).state,'submitted');
  assert.equal((await s.post(request)).status,409);
  assert.ok(![...s.data.keys()].some(k=>/^(data|review):/.test(k)));
});
test('owner can discard an unsent attempt, and an invalid preparation never counts as a receipt',async()=>{
  for(const step of [{state:'ready'},{state:'submitted'}]){
    const s=await service(async()=>step);
    await s.post(request);await s.run();
    assert.equal((await s.job()).state,'changed');
    assert.equal((await s.post(plain)).status,409);
    assert.equal((await s.remove((await s.job()).id)).status,200);
    assert.equal((await s.post(plain)).status,202);
  }
});
