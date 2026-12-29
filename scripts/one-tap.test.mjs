import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLocal} from '../web/lib/local.mjs';
import {apply,manualForm,oneTapJob,readSetup,requestFor,saveAnswers,setupReady} from '../web/lib/one-tap.mjs';
import {ashby,greenhouse,person,resume} from './cloud-fixtures.mjs';

function device(t) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), data=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,v)
  }});
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
}

test('only validated ATS postings expose direct actions and only paired devices can use cloud forms',t=>{
  device(t);
  const stamp=new Date().toISOString();
  const direct=(provider,applyUrl)=>({
    id:'example',title:'Test Engineer',company:'FixtureCo',applyUrl,directEmployer:true,metadataOnly:true,
    source:'StoreSignal fresh jobs sample',sourceId:provider+':fixtureco:'+applyUrl.split('/').at(-1),
    location:'Toronto, Canada',countries:['canada'],description:'',skills:[],verified:stamp,sourceSnapshot:stamp,
    posted:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString()
  });
  const automatic=[direct('greenhouse',greenhouse.url),direct('ashby',ashby.url)];
  const lever=direct('lever','https://jobs.lever.co/fixtureco/11111111-2222-4333-8444-000000000009');
  const workday={...lever,source:'JobTech',sourceId:'91000000',company:'Hitachi Energy Sweden AB',metadataOnly:false,
    location:'Sweden',countries:['sweden'],descriptionTruncated:true,expiresAt:new Date(Date.parse(stamp)+3600000).toISOString(),
    description:'How you’ll make an impact\nDevelop Playwright tests and document defects in the test environment.\nYour background\nExperience in software testing and automation.',
    applyUrl:'https://hitachi.wd1.myworkdayjobs.com/hitachi/job/Sweden/Fixture-Tester_R0000000'};
  for(const paired of [false,true]) {
    if(paired) saveLocal('oneTapKey',crypto.randomUUID().padEnd(43,'0'));
    for(const row of automatic) {
      assert.equal(oneTapJob(row),paired);
      assert.equal(manualForm(row),'');
      assert.equal(oneTapJob({...row,directEmployer:false}),false);
      assert.equal(oneTapJob({...row,sourceId:'another posting'}),false);
    }
    for(const row of [lever,workday]){
      assert.equal(oneTapJob(row),false);
      assert.equal(manualForm(row),row===lever?lever.applyUrl+'/apply':workday.applyUrl);
      assert.equal(manualForm({...row,directEmployer:false}),'');
    }
  }
});

test('job-specific declarations and pay exceptions go only to that request, never to the reusable answer bank',async t=>{
  device(t);
  const facts={salary:'94000 CAD',start:'3 weeks',workCanada:'Yes'};
  const ordinary={question:'Which testing tool do you prefer?',answer:'Playwright'};
  const personal=['Any non-compete?', 'Are any relatives employed here?', 'Driver’s licence?', 'Any criminal history?',
    'Have you signed any non‑compete agreements?', 'Do any of your siblings work here?', 'Have you ever been charged with a crime?',
    'Are you proficient in both official languages?', 'Possédez-vous un permis professionnel?', 'Un frère travaille-t-il ici ?',
    'Avez-vous une clause de non–concurrence ?', 'Parlez-vous les deux langues officielles ?', 'Avez-vous un casier judiciaire ?',
    'Bilingual?', 'Work eligibility for any employer?', 'What is your notice period?'].map(question=>({question,answer:'Please see attached'}));
  const exception={question:'What salary do you expect?',answer:'90000 CAD'};
  const job={title:'QA Engineer',company:'FixtureCo',applyUrl:greenhouse.url,countries:['canada']};
  assert.equal(setupReady(),false);
  saveLocal('oneTap',{approved:true,person,facts,answers:[...personal,exception]});
  saveLocal('oneTapResume',resume);
  assert.equal(setupReady(),true);
  assert.deepEqual(readSetup().answers,[],'old exact answers cannot override confirmed preferences');
  const batch=[...personal,exception,ordinary];
  assert.equal(saveAnswers(batch),true);
  let sent;
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    assert.equal(path,'/cloud/jobs');
    sent=JSON.parse(options.body);
    return Response.json({job:{id:'example'}});
  });
  await apply(job,false,batch);
  assert.deepEqual(sent.answers,batch);
  assert.deepEqual(requestFor(job).answers,[ordinary]);
  assert.deepEqual(requestFor(job).facts,facts);
});
