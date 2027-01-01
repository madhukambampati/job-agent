import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLocal} from '../web/lib/local.mjs';
import {cloudTarget,apply,applyLabel,localApplyHold,manualForm,oneTapJob,readSetup,rememberable,requestFor,saveAnswers,setupReady} from '../web/lib/one-tap.mjs';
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

test('only general answers are offered for reuse on other jobs',()=>{
  const offered=question=>rememberable({question,answer:''});
  for(const question of ['Which testing tool do you prefer?','GitHub profile','What are your pronouns?','Highest level of education','Years of experience with Playwright','What time zone are you in?'])
    assert.equal(offered(question),true,question);
  for(const question of ['Why do you want to work with us?','Can you work from our Toronto office three days a week?','Are you open to relocating?','Have you worked here before?','Can you commute on-site?',
    'Are you comfortable with a hybrid schedule?','Why this role?','What interests you about the company?','Any non-compete?','What salary do you expect?','Do you need sponsorship?','When can you start?','Any criminal history?'])
    assert.equal(offered(question),false,question);
});

test('validated older Greenhouse addresses share a single direct employer form and duplicate key',async t=>{
  device(t);
  const {cloudTarget,recordFor}=await import('../web/lib/one-tap.mjs');
  const base='https://boards.greenhouse.io/fixtureco/jobs/4000001';
  const expected=cloudTarget('https://job-boards.greenhouse.io/embed/job_app?for=fixtureco&token=4000001');
  const submitted={key:cloudTarget(greenhouse.url).key,state:'submitted'};
  assert.equal(submitted.key,expected.key);
  for(const suffix of ['','?gh_jid=4000001','?t=gh_src=&gh_jid=4000001']){
    const applyUrl=base+suffix;
    assert.deepEqual(cloudTarget(applyUrl),expected);
    assert.equal(recordFor({applyUrl},[submitted]),submitted);
    assert.equal(oneTapJob({applyUrl,directEmployer:true}),false);
  }
  for(const url of [base+'?gh_jid=4000002',base+'?next=other',base+'?gh_jid=4000001&gh_jid=4000002',
    base.replace('https://','https://untrusted@'),base.replace('greenhouse.io','greenhouse.io.example'),
    base.replace('fixtureco','fixtureco/../other'),base.replace('fixtureco','login'),base+'#fragment',greenhouse.url+'?gh_jid=2',
    expected.url+'&for=wrong',expected.url+'&token=1']) assert.equal(cloudTarget(url),null,url);
  const verified=new Date().toISOString();
  const row={company:'Figma',source:'CleanFeeds',location:'Toronto, Canada',title:'QA Engineer',verified,sourceSnapshot:verified,
    directEmployer:true,metadataOnly:true,description:'',expiresAt:new Date(Date.parse(verified)+48*3600_000).toISOString(),
    applyUrl:'https://boards.greenhouse.io/figma/jobs/122?gh_jid=122',sourceId:'greenhouse:figma:122'};
  assert.equal(oneTapJob(row),false);
  saveLocal('oneTapKey',crypto.randomUUID().padEnd(43,'0'));
  assert.equal(oneTapJob(row),true);
  assert.equal(oneTapJob({...row,company:'Other'}),false);
  assert.equal(oneTapJob({...row,sourceId:'greenhouse:figma:123'}),false);
});

test('Tracker reads outcomes without sending history and preserves submissions made during the check',async t=>{
  device(t);
  const {readLocal}=await import('../web/lib/local.mjs');
  const {refresh}=await import('../web/lib/one-tap.mjs');
  const {localDateKey}=await import('../web/lib/calendar.mjs');
  const job={id:'first',key:cloudTarget(greenhouse.url).key,title:'QA Engineer',company:'Fixture Co',url:greenhouse.url};
  const updated=Date.now()-86400000*3;
  const saved={first:{applyUrl:greenhouse.url,location:'Canada',resumeName:'approved.pdf'},obsolete:{}};
  saveLocal('oneTapJobs',saved);
  saveLocal('oneTapKey',crypto.randomUUID().padEnd(43,'0'));
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    assert.equal(path,'/cloud/jobs');
    assert.equal(options.method,'GET');
    assert.equal(options.body,undefined);
    saveLocal('oneTapJobs',{...saved,second:{resumeName:'next.pdf'}});
    return Response.json({jobs:[{...job,state:'submitted',updated,evidence:'greenhouse-receipt'}],past:1});
  });
  await refresh({shareTracker:false});
  const records=readLocal('tracker',[]);
  assert.equal(records.length,1);
  assert.equal(records[0].status,'Applied');
  assert.equal(records[0].resume,'approved.pdf');
  assert.equal(records[0].date,localDateKey(new Date(updated)));
  assert.equal(records[0].receipt,'Greenhouse confirmation observed · '+new Date(updated).toISOString());
  const {trackerEvidence}=await import('../web/lib/send-status.mjs');
  assert.equal(trackerEvidence(records[0]),records[0].receipt);
  assert.deepEqual(Object.keys(readLocal('oneTapJobs',{})),['first','second']);
});

test('a local attempt blocks an owner send even when Tracker changed during review',async t=>{
  device(t);
  saveLocal('oneTap',{approved:true,person,facts:{},answers:[]});
  saveLocal('oneTapResume',resume);
  const request=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected request');});
  for(const {url} of [greenhouse,ashby]){
    const job={title:'Sample QA',company:'FixtureCo',applyUrl:url};
    const row={id:'sample',title:job.title,company:job.company,url,status:'Ready for review'};
    saveLocal('tracker',[row]);
    assert.equal(localApplyHold(url),'');
    const alias=url===greenhouse.url ? 'https://boards.greenhouse.io/fixtureco/jobs/4000001?gh_jid=4000001' : url+'/application';
    for(const patch of [{status:'Submission unverified',url:alias},{status:'Interview scheduled'},
      {status:'Applied',title:'Edited'},{pack:{sourceUrl:alias,confirmation:{}},url:''},
      {status:'Saved',timeline:[{at:'2026-01-01T00:00:00.000Z',kind:'edited',status:'Submission unverified'}]}]){
      saveLocal('tracker',[{...row,...patch}]);
      assert.match(localApplyHold(url),/Check Tracker/);
      await assert.rejects(apply(job,true),/Check Tracker/);
    }
    assert.equal(localApplyHold(url,[{...row,url:url===greenhouse.url ? url+'1' : url.slice(0,-1)+'6',status:'Applied'}]),'');
    localStorage.setItem('careerkit:tracker','[{}]');
    await assert.rejects(apply(job),/Unable to check previous applications/);
    localStorage.setItem('careerkit:tracker','invalid');
    await assert.rejects(apply(job),/Unable to check previous applications/);
  }
  assert.equal(request.mock.callCount(),0);
});

test('a same-length Tracker edit shares only eligible history and labels uncertainty honestly',async t=>{
  device(t);
  const {refresh,appliedBefore}=await import('../web/lib/one-tap.mjs');
  const row={id:'sample',title:'QA',company:'FixtureCo',url:greenhouse.url,status:'Ready for review',notes:'LOCAL ONLY'};
  const other={...row,id:'second',url:ashby.url,status:'Submission unverified'};
  const uploads=[];
  let past=[];
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    if(path==='/cloud/jobs') return Response.json({jobs:[],past:past.length});
    assert.equal(path,'/cloud/history');
    if(options.method==='POST'){
      const {rows}=JSON.parse(options.body);
      uploads.push(rows);
      past=rows.map(item=>({...item,key:cloudTarget(item.url).key}));
      return Response.json({added:rows.length});
    }
    return Response.json({past,turn:past.length});
  });
  saveLocal('tracker',[row,other]);
  await refresh();
  assert.deepEqual(uploads,[]);
  saveLocal('tracker',[{...row,date:'2026-01-01',status:'Submission unverified'},other]);
  await refresh();
  await refresh();
  assert.deepEqual(uploads,[[{company:row.company,title:row.title,url:row.url,date:'2026-01-01',source:'Submission unverified'}]]);
  assert.equal(appliedBefore({applyUrl:row.url}).entry.source,'Submission unverified');
});

test('invalid invitations and already connected browsers never attempt pairing',async t=>{
  device(t);
  const {pair}=await import('../web/lib/one-tap.mjs');
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected request');});
  await assert.rejects(pair('jobs'),/private setup link/);
  saveLocal('oneTapKey',crypto.randomUUID().padEnd(43,'0'));
  await assert.rejects(pair(crypto.randomUUID()),/private setup link/);
  assert.equal(network.mock.callCount(),0);
});

test('an interrupted setup change cannot silently send a new file under the old approval',async t=>{
  device(t);
  const {saveSetup,readResume}=await import('../web/lib/one-tap.mjs');
  const setup={person,facts:{},approved:true,answers:[]};
  assert.equal(saveSetup(resume,setup),true);
  assert.equal(setupReady(),true);
  const store=localStorage.setItem;
  let writes=0;
  t.mock.method(localStorage,'setItem',(key,value)=>{
    if(++writes===3) throw new Error('simulated storage limit');
    store(key,value);
  });
  assert.equal(saveSetup({...resume,name:'replacement.pdf'},setup),false);
  assert.equal(readResume().name,resume.name);
  assert.equal(setupReady(),true);
  assert.equal(saveSetup(resume,{...setup,approved:false}),true);
  assert.equal(setupReady(),false);
});

test('Apply has one display label for earlier history and tracker records',()=>{
  assert.equal(applyLabel('1-tap Apply'),'Apply');
  assert.equal(applyLabel('One-tap Apply'),'Apply');
  for(const source of ['Apply','Auto-apply','Tracker','Imported','',undefined])
    assert.equal(applyLabel(source),source);
});
