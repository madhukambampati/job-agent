// No external service is contacted. Mock even the network-denial cases so a
// regression attempting an unexpected request cannot leave the test runner.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greenhouseRequest, greenhouseEndpoint, getGreenhouseDescription } from '../web/lib/greenhouse.mjs';

const snapshot=Date.now()-60_000;
const stamp=new Date(snapshot).toISOString();
const job={
  source:'StoreSignal fresh jobs sample',sourceId:'greenhouse:fixture:123',company:'Fixture',
  title:'Senior QA Engineer',applyUrl:'https://job-boards.greenhouse.io/fixture/jobs/123',
  sourceSnapshot:stamp,verified:stamp,expiresAt:new Date(snapshot+48*3600_000).toISOString(),
  metadataOnly:true,directEmployer:true,description:'',
};
const endpoint='https://boards-api.greenhouse.io/v1/boards/fixture/jobs/123';
const sentence='Test distributed systems using Python and SQL.';
const posting={
  id:123,title:job.title,company_name:'Fixture Inc.',absolute_url:job.applyUrl,
  content:'&amp;lt;p&amp;gt;'+sentence+'&amp;lt;/p&amp;gt;',
  first_published:stamp,application_deadline:new Date(Date.now()+3_600_000).toISOString(),
};
const json=(body)=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json; charset=utf-8'}});

test('Greenhouse one-time read only accepts verified source identities and exact posting aliases',async t=>{
  const network=t.mock.method(globalThis,'fetch',()=>{ throw new Error('unexpected request'); });
  assert.equal(greenhouseEndpoint(job),endpoint);
  assert.deepEqual(greenhouseRequest({...job,history:'private',resume:'personal',query:'local only'}),job);
  for(const changes of [
    {directEmployer:false},{metadataOnly:false},{source:'Jobicy'},{source:'CleanFeeds'},{availability:'closed'},
    {description:'Pasted already'},{title:'\u202einvalid'},{company:'Other'},{verified:null},{sourceSnapshot:null},
    {posted:'2099-01-01T00:00:00Z'},
    {sourceId:'greenhouse:other:123'},{sourceId:'greenhouse:fixture:123?user=private'},{sourceId:'lever:fixture:123'},
    {sourceId:'greenhouse:fixture:124'},{expiresAt:stamp},{expiresAt:null},{expiresAt:'2099-01-01T12:00:00Z'},
    {applyUrl:job.applyUrl+'?gh_jid=124'},{applyUrl:job.applyUrl+'?email=private'},{applyUrl:job.applyUrl+'#invalid'},
    {applyUrl:'https://job-boards.greenhouse.io/other/jobs/123'},
    {applyUrl:'https://job-boards.greenhouse.io.invalid/fixture/jobs/123'},
    {applyUrl:'https://job-boards.eu.greenhouse.io/fixture/jobs/123'},
    {applyUrl:'https://secret@job-boards.greenhouse.io/fixture/jobs/123'},
    {applyUrl:'https://job-boards.greenhouse.io/fixture/jobs/123/../123'},
    {applyUrl:'http://job-boards.greenhouse.io/fixture/jobs/123'},
  ]) {
    const invalid={...job,...changes};
    assert.equal(greenhouseRequest(invalid),null);
    assert.equal(greenhouseEndpoint(invalid),'');
    await assert.rejects(getGreenhouseDescription(invalid),/differs/);
  }
  assert.equal(network.mock.callCount(),0);
});

test('applicant read removes tracking parameters for supported legacy posting aliases',async t=>{
  let current;
  const network=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,endpoint.replace('fixture',current.board));
    return json({...posting,company_name:current.company,
      absolute_url:'https://job-boards.greenhouse.io/'+current.board+'/jobs/123'});
  });
  for (const [board,company,query] of [
    ['cloudflare','Cloudflare','?gh_jid=123'],['figma','Figma','?gh_jid=123'],
    ['robinhood','Robinhood','?t=gh_src=&gh_jid=123'],
  ]) {
    current={board,company};
    const input={...job,source:'CleanFeeds',sourceId:'greenhouse:'+board+':123',company,
      applyUrl:'https://boards.greenhouse.io/'+board+'/jobs/123'+query};
    assert.equal((await getGreenhouseDescription(input)).description,sentence);
  }
  assert.equal(network.mock.callCount(),3);
});

test('a single anonymous Greenhouse read returns bounded plain job text and deadline only',async t=>{
  const network=t.mock.method(globalThis,'fetch', async (url,options)=>{
    assert.equal(url,endpoint);
    const {signal,...init}=options;
    assert.equal(signal.aborted,false);
    assert.deepEqual(init,{method:'GET',mode:'cors',cache:'no-store',credentials:'omit',
      referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});
    return json({...posting,absolute_url:'https://boards.greenhouse.io/fixture/jobs/123?gh_jid=123',
      questions:[{label:'Untrusted screening text'}],metadata:{text:'Private'},
      content:'<script>doNotCall()</script><div aria-hidden="true"><div>Hidden</div></div>'+
        '<p>Responsibilities &amp; tasks</p><img src="https://invalid.example/marker">'+
        '<style>body {}</style><template>hidden</template><div style="display:none">hidden</div>'+
        '<form>form content</form><iframe>hidden</iframe><!-- comment -->'+
        '<li>Test <strong>distributed</strong> systems using Python and SQL.</li>'+
        '<p>Write <a title="test &gt; hidden attribute" href="https://invalid.example/">API tests</a> for the R&amp;D team.</p>'+
        '&#13;&amp;#xA;Use CI.'});
  });
  const read=await getGreenhouseDescription({...job,resume:'Private synthetic resume'});
  assert.deepEqual(read,{description:'Responsibilities & tasks\n'+sentence+'\nWrite API tests for the R&D team.\nUse CI.',
    validUntil:Date.parse(posting.application_deadline)});
  assert.equal(network.mock.callCount(),1);
});

test('Greenhouse identity, expiry, content and deadline checks reject stale or mismatched responses',async t=>{
  let changed;
  t.mock.method(globalThis,'fetch',async()=>json({...posting,...changed}));
  for(changed of [
    {id:124},{id:[123]},{title:'Director of quality'},{title:'Senior QA Engineer II'},{company_name:'Another Co.'},
    {absolute_url:'https://job-boards.greenhouse.io/another/jobs/123'},{absolute_url:'https://fixture.invalid/jobs/123'},
    {absolute_url:job.applyUrl+'?gh_jid=124'},{absolute_url:job.applyUrl+'#apply'},{absolute_url:job.applyUrl+'?'},
    {absolute_url:'https://job-boards.greenhouse.io/fixture/jobs/456'},
    {active:false},{status:'closed'},{isListed:false},{isArchived:true},{closed_at:stamp},
    {application_deadline:stamp},{application_deadline:'2099-02-30T00:00:00Z'},{first_published:'2099-01-01T00:00:00Z'},
    {content:sentence+'\nThis position has been filled.'},{content:sentence+'<script>incomplete'},
    {content:sentence+'<script/>not visible'},{content:sentence+'<a title="malformed>private'},
    {content:'x'.repeat(100_001)},{content:sentence+'\u202e'},{content:sentence+'\0'},{content:'Too short.'},{content:null},
  ]) await assert.rejects(getGreenhouseDescription(job));
  changed={company_name:undefined,application_deadline:undefined};
  assert.deepEqual(await getGreenhouseDescription(job),{description:sentence,validUntil:null});
});

test('no retry, redirect, unbounded body or response details escape a failed posting read',async t=>{
  let respond;
  const network=t.mock.method(globalThis,'fetch',async()=>respond());
  const cases=[
    [()=>new Response('private exception',{status:429}),/limiting requests/],
    [()=>new Response(null,{status:404}),/closed or expired/],
    [()=>new Response(null,{status:410}),/closed or expired/],
    [()=>new Response(null,{status:503}),/readable/],
    [()=>new Response(JSON.stringify(posting)),/readable/],
    [()=>new Response('private exception',{headers:{'content-type':'application/json'}}),/Unable to load/],
    [()=>new Response(JSON.stringify(posting),{headers:{'content-type':'application/json','content-length':'9999999'}}),/readable/],
    [()=>json({...posting,padding:'x'.repeat(520_000)}),/readable/],
    [()=>({url:'https://invalid.example/another'}),/differs/],
    [()=>({redirected:true}),/differs/],
    [()=>{throw new Error('private exception');},/Unable to load/],
  ];
  for (const [response,pattern] of cases) {
    respond=response;
    await assert.rejects(getGreenhouseDescription(job),error=>{
      assert.match(error.message,pattern);assert.doesNotMatch(error.message,/private exception/i);return true;
    });
  }
  assert.equal(network.mock.callCount(),cases.length);
});

test('closing the sheet cancels Greenhouse before or during a read and discards late replies',async t=>{
  const controller=new AbortController();
  const network=t.mock.method(globalThis,'fetch',async(_,options)=>{
    controller.abort();
    assert.ok(options.signal.aborted);
    return json(posting);
  });
  await assert.rejects(getGreenhouseDescription(job,controller.signal),/cancelled/);
  await assert.rejects(getGreenhouseDescription(job,controller.signal),/cancelled/);
  assert.equal(network.mock.callCount(),1);
});

test('a stalled public read times out without retrying',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const network=t.mock.method(globalThis,'fetch',(_,options)=>new Promise((_,reject)=>{
    options.signal.addEventListener('abort',()=>reject(new Error('stalled')),{once:true});
  }));
  const result=assert.rejects(getGreenhouseDescription(job),/took too long/);
  t.mock.timers.tick(12_000);
  await result;
  assert.equal(network.mock.callCount(),1);
});

const field=(name,type='input_text')=>({name,type,value:'PRIVATE_DEFAULT',values:['PRIVATE_OPTION']});
const question=(label,...fields)=>({label,required:true,fields,description:'PRIVATE_INSTRUCTIONS'});

test('only a separate explicit opt-in sends the fixed public questions query, with no application data',async t=>{
  const selected={...job,withQuestions:true,answer:'PRIVATE_ANSWER',query:'?questions=true'};
  const network=t.mock.method(globalThis,'fetch',async()=>json(posting));
  for(const flag of [undefined,false,'true',1,{}]) {
    const data=await getGreenhouseDescription(selected,undefined,flag);
    assert.ok(!Object.hasOwn(data,'questions'));
    assert.equal(network.mock.calls.at(-1).arguments[0],endpoint);
  }
  const data=await getGreenhouseDescription(selected,undefined,true);
  assert.deepEqual(data,{description:sentence,validUntil:Date.parse(posting.application_deadline),questions:[]});
  const [url,{signal,...init}]=network.mock.calls.at(-1).arguments;
  assert.equal(url,endpoint+'?questions=true');
  assert.deepEqual(init,{method:'GET',mode:'cors',cache:'no-store',credentials:'omit',
    referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});
  assert.equal(network.mock.callCount(),6);
  await assert.rejects(getGreenhouseDescription({...selected,source:'Himalayas'},undefined,true),/differs/);
  assert.equal(network.mock.callCount(),6);
});

test('questions are bounded plain prompts with safe controls, no values or demographic and compliance groups',async t=>{
  const questions=[
    question('First Name',field('first_name')),
    question('Resume/CV',field('resume_text','textarea'),field('resume','input_file')),
    {...question('Cover Letter',field('cover_letter','input_file')),required:false},
    question('  Which  R&amp;D   project? ',field('question_123','textarea')),
    question('Choose a team',field('question_124','multi_value_single_select')),
    question('Will you need sponsorship?',field('question_125')),
    question('I agree to the terms',field('question_126')),
    question('Unrelated label',field('email')),
    question('Other attachment',field('question_127','input_file')),
    question('Unknown group',field('first_name'),field('last_name')),
    question('Unsupported control',field('question_128','input_hidden')),
  ];
  const group=[question('PRIVATE_EXTRA',field('email'))];
  t.mock.method(globalThis,'fetch',async()=>json({...posting,questions,demographic_questions:group,
    location_questions:group,compliance:group,eeoc_questions:group,metadata:group}));
  const read=await getGreenhouseDescription(job,undefined,true);
  assert.deepEqual(read.questions,[
    {label:'First Name',required:true,field:'first_name',type:'input_text'},
    {label:'Resume/CV',required:true,field:'resume',type:'input_file'},
    {label:'Cover Letter',required:false,field:'cover_letter',type:'input_file'},
    {label:'Which R&D project?',required:true,field:'question_123',type:'textarea'},
    {label:'Choose a team',required:true,field:'question_124',type:'multi_value_single_select'},
    ...questions.slice(5).map(({label})=>({label,required:true,field:'',type:''})),
  ]);
  assert.doesNotMatch(JSON.stringify(read),/PRIVATE_/);
});

test('malformed questions fail closed without exposing text or weakening identity and redirect checks',async t=>{
  const good=question('Why this role?',field('question_11'));
  let payload,redirect=false;
  t.mock.method(globalThis,'fetch',async()=>redirect ? {url:endpoint} : json({...posting,...payload}));
  for(const questions of [
    null,{},[null],Array(51).fill(good),[good,good],[{...good,required:'false'}],
    [{...good,fields:[]}],[{...good,fields:Array(9).fill(field('question_1'))}],
    [{...good,fields:[null]}],[{...good,fields:[field(123)]}],[{...good,fields:[field('email','<script>')]}],
    ...['','x'.repeat(241),'x'.repeat(2049),'\u202eprivate','\0','\ud800',
      '<img src="https://example.test">','&amp;lt;script&amp;gt;private'].map(label=>[{...good,label}]),
  ]) {
    payload={questions};
    await assert.rejects(getGreenhouseDescription(job,undefined,true),error=>{
      assert.match(error.message,/verify the Greenhouse questions/);
      assert.doesNotMatch(error.message,/private|<script|example\.test/i);
      return true;
    });
  }
  assert.equal((await getGreenhouseDescription(job)).description,sentence);
  payload={id:456,questions:[good]};
  await assert.rejects(getGreenhouseDescription(job,undefined,true),/differs/);
  redirect=true;
  await assert.rejects(getGreenhouseDescription(job,undefined,true),/differs/);
});
