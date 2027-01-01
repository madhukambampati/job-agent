import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchBoard,readBoard,validBoard} from '../cloud/boards.mjs';
import {fetchPosting} from '../cloud/posting.mjs';
import {boardFit,boardGuesses,boardListing,pastBoards,tapReady} from '../web/lib/one-tap-boards.mjs';
import {decideAnswers} from '../cloud/form.mjs';

test('company names give bounded board guesses and links name one board',()=>{
  assert.deepEqual(boardGuesses('Top Hat Inc.').map(item=>item.provider+':'+item.board),['greenhouse:tophat','ashby:tophat','greenhouse:top-hat','ashby:top-hat']);
  assert.deepEqual(boardGuesses('https://jobs.ashbyhq.com/thinkific/abc?x=1'),[{provider:'ashby',board:'thinkific',name:'thinkific'}]);
  for(const value of ['','  !! ','https://example.com/a','https://jobs.lever.co/veeva','https://jobs.ashbyhq.com/','https://jobs.ashbyhq.com.example.test/a']) assert.deepEqual(boardGuesses(value),[],value);
  for(const input of [null,{},{provider:'lever',board:'a'},{provider:'ashby',board:'../x'},{provider:'ashby',board:'a/b'},{provider:'__proto__',board:'a'},{provider:'greenhouse',board:'a?b'}]) assert.equal(validBoard(input),false);
});
test('earlier employers give each public board once and skip internal boards',()=>{
  const rows=[{key:'greenhouse:acorn:1',company:'Acorn'},{key:'greenhouse:acorn:2',company:'Acorn Inc'},{key:'ashby:oak:x',company:'Oak'},{key:'greenhouse::55',company:'Hosted'},
    {key:'greenhouse:acorninternal:3',company:'Acorn'},{key:'workday:elm:r-1',company:'Elm'},{key:'lever:fir:x',company:'Fir'},{key:'',company:'None'},{key:'greenhouse:okta-like:9',company:''}];
  assert.deepEqual(pastBoards(rows).map(item=>item.provider+':'+item.board+':'+item.name),['greenhouse:acorn:Acorn','ashby:oak:Oak','greenhouse:okta-like:okta-like']);
  assert.equal(tapReady({oneTap:true,testing:true,countries:['canada']}),true);assert.equal(tapReady({oneTap:true,testing:true,countries:['united-states']}),false);
});
test('board rows keep only safe public fields',()=>{
  assert.deepEqual(readBoard('greenhouse',{jobs:[{title:'QA\u0000 Engineer',location:{name:'Toronto, ON'},absolute_url:'https://job-boards.greenhouse.io/a/jobs/1',first_published:'2026-12-20T10:00:00-05:00',extra:1},
    {title:'Bad',location:{},absolute_url:'javascript:alert(1)'},{title:'',absolute_url:'https://a.test'}]}),
    [{title:'QA Engineer',location:'Toronto, ON',url:'https://job-boards.greenhouse.io/a/jobs/1',posted:'2026-12-20T15:00:00.000Z'}]);
  assert.deepEqual(readBoard('ashby',{jobs:[{title:'SDET',location:'Remote',secondaryLocations:[{location:'Toronto'}],jobUrl:'https://jobs.ashbyhq.com/a/1',publishedAt:'x',isListed:true},{title:'Hidden',jobUrl:'https://jobs.ashbyhq.com/a/2',isListed:false}]}),
    [{title:'SDET',location:'Remote; Toronto',url:'https://jobs.ashbyhq.com/a/1',posted:''}]);
  assert.throws(()=>readBoard('ashby',{}));
});
test('an employer site posting uses the form that Greenhouse hosts',()=>{
  const row=(id,url)=>readBoard('greenhouse',{jobs:[{id,title:'QA',location:{name:'Toronto'},absolute_url:url}]},'okta')[0].form;
  assert.equal(row(12,'https://www.okta.com/job/?gh_jid=12'),'https://job-boards.greenhouse.io/embed/job_app?for=okta&token=12');
  assert.equal(row(12,'https://job-boards.greenhouse.io/okta/jobs/12'),undefined);assert.equal(row('1&x=2','https://www.okta.com/'),undefined);
});
test('a board request goes to one fixed host and fails closed',async()=>{
  const seen=[],get=status=>async(url,options)=>{seen.push([url,options.redirect]);return new Response(status===200?'{"jobs":[]}':'x',{status});};
  assert.deepEqual(await fetchBoard({provider:'greenhouse',board:'a'},get(200)),[]);
  assert.equal(await fetchBoard({provider:'ashby',board:'a'},get(404)),null);
  for(const status of [302,429,500]) await assert.rejects(fetchBoard({provider:'ashby',board:'a'},get(status)),/unavailable/);
  await assert.rejects(fetchBoard({provider:'ashby',board:'a'},async()=>new Response('<html>')),/unexpected format/);
  await assert.rejects(fetchBoard({provider:'ashby',board:'a'},async()=>{throw Error('x');}),/did not respond/);
  assert.deepEqual(seen.slice(0,2),[['https://boards-api.greenhouse.io/v1/boards/a/jobs','manual'],['https://api.ashbyhq.com/posting-api/job-board/a','manual']]);
});
test('an unreadable required choice stops the application',()=>{
  const plan=required=>decideAnswers([{n:0,kind:'radio',label:'',name:'q',required,options:['Yes','No']}],{person:{},answers:[{question:'Yes',answer:'Yes'}],facts:{}});
  assert.equal(plan(true).manual,true);assert.deepEqual([plan(false).manual,plan(false).actions],[false,[]]);
});
test('a saved choice titled Phone Number never replaces the phone',()=>{
  const plan=decideAnswers([{n:0,kind:'text',label:'Phone Number',name:'p',required:true},{n:1,kind:'radio',label:'Phone Number',name:'c',required:true,options:['Yes - texts','No - texts']}],
    {person:{tel:'4165550100'},answers:[{question:'Phone Number',answer:'No - texts'}],facts:{}});
  assert.equal(plan.actions[0].value,'4165550100');assert.deepEqual(plan.actions[1].picks,[1]);
});
test('home, place and unnamed-country sponsorship answers stay narrow',()=>{
  const facts={workCanada:'Yes',sponsorship:'No',workedBefore:'No',livesCanada:'Yes'},person={location:'Toronto, Ontario, Canada'};
  const run=(label,kind='radio',canada=true)=>{const plan=decideAnswers([{n:0,kind,label,name:'q',required:true,...(kind==='radio'&&{options:['Yes','No']})}],{person,answers:[],facts,canada});
    return plan.missing.length?'ask':plan.actions[0].value??plan.actions[0].picks[0];};
  for(const label of ['Do you currently reside in Canada?','Are you located in Canada or the US?','Do you currently reside in the Canada?']) assert.equal(run(label),0,label);
  for(const label of ['Are you based in Canada or willing to relocate?','Do you currently reside in the US?','Do you currently reside in Canada or the US? Note: We are not able to hire in the province of Quebec.','Are you located in or near Toronto?']) assert.equal(run(label),'ask',label);
  assert.equal(run('Do you now, or will you in the future, require immigration sponsorship to work at Example?'),1);
  assert.equal(run('Do you now, or will you in the future, require immigration sponsorship to work at Example?','radio',false),'ask');
  for(const label of ['Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?','Do you require sponsorship to work in the United States?']) assert.equal(run(label),'ask',label);
  assert.equal(run('Do you currently or have previously worked for Example, or any of our companies?'),1);
  for(const label of ['Where are you currently located?','What city/country are you currently located?']) assert.equal(run(label,'text'),'Toronto, Ontario, Canada');
  assert.equal(run('Where are you currently located?','combo'),'ask');
});
test('other wordings of an approved fact are answered, and a changed or added question is not',()=>{
  const all={workCanada:'Yes',anyEmployer:'Yes',sponsorship:'No',livesCanada:'Yes',workedBefore:'No',referred:'No',salary:'100000 CAD per year',start:'2 weeks',employer:'Sample Co'};
  const person={givenName:'Alex',familyName:'Sample',name:'Alex Sample',country:'Canada',location:'Toronto, Ontario, Canada'};
  const run=(label,kind='radio',{canada=true,facts=all}={})=>{const plan=decideAnswers([{n:0,kind,label,name:'q',required:true,...(kind==='radio'&&{options:['Yes','No']})}],{person,answers:[],facts,canada});
    return plan.missing.length?'ask':plan.actions[0].value??plan.actions[0].picks[0];};
  const only=(drop)=>({facts:{...all,[drop]:undefined}});
  for(const label of ['Will you now or in the future require visa sponsorship for employment?','Do you require sponsorship now or in the future?',
    'Do you now, or will you ever, require employment sponsorship to work in the country where this job is located?','Do you now or at a future date require visa sponsorship to work in Canada?',
    'Will you now or at any point in the future require visa sponsorship to work in the country for which you are applying?',
    'Will you now, or in the future, require sponsorship to legally work in Canada (e.g., work permit, LMIA-based sponsorship, etc.)?',
    'Do you require sponsorship to work in your country of hire? | Avez-vous besoin d\'un parrainage pour travailler dans votre pays d\'embauche?']) {
    assert.equal(run(label),1,label);assert.equal(run(label,'radio',only('sponsorship')),'ask',label);
  }
  for(const label of ['Are you legally authorized to work in the country that this role is based?','Are you legally authorized to work in the region in which the position you are applying for is located?',
    'Do you currently have authorization to work in Canada?','Are you legally authorized to work in the country where you are currently based?']) {
    assert.equal(run(label),0,label);assert.equal(run(label,'radio',only('workCanada')),'ask',label);
  }
  for(const label of ['Are you legally eligible to work in Canada? (Note: sponsorship by Sample not available)',
    'Are you legally authorized to work in the country where this position is located, without the need for employer-sponsored work authorization?']) {
    assert.equal(run(label),0,label);assert.equal(run(label,'radio',only('sponsorship')),'ask',label);assert.equal(run(label,'radio',only('workCanada')),'ask',label);
  }
  assert.equal(run('Are you authorized to work lawfully in Canada for any employer?'),0);
  assert.equal(run('Are you authorized to work lawfully in Canada for any employer?','radio',only('anyEmployer')),'ask');
  for(const label of ['Are you located in the United States/Canada?','Are you located in either Canada or the United States? | Résidez-vous au Canada ou aux États-Unis?']) assert.equal(run(label),0,label);
  // A posting that is not in Canada alone gives "this country" no meaning.
  for(const label of ['Do you require sponsorship now or in the future?','Are you legally authorized to work in the country that this role is based?']) assert.equal(run(label,'radio',{canada:false}),'ask',label);
  for(const label of ['Will you now or in the future require sponsorship for employment in the United States?','Will you now or in the future require sponsorship for employment visa status (e.g., H1B)?',
    'Will you now or in the future require sponsorship for a visa to remain in your current location?','Do you need any immigration-related support or sponsorship from Sample to begin employment?',
    'Do you require sponsorship to work in Canada and a licence?','Are you legally authorized to work in Canada without restrictions based on your citizenship?',
    'Are you legally authorized to work in Canada (citizen or permanent resident)?','Do you require sponsorship now or in the future? | Avez-vous un casier judiciaire?',
    'Are you located in either Canada or the United States? | Êtes-vous bilingue?','Have you been employed by Sample or any of its subsidiaries in the past?']) assert.equal(run(label),'ask',label);
  for(const [label,value] of [['What are your salary expectations for the role?',all.salary],['What is your base salary range expectation for this position?',all.salary],
    ["What's your desired salary?",all.salary],['Please share your base salary expectations',all.salary],['When is your earliest available start date?',all.start],
    ['Who is your current/most recent employer?','Sample Co'],['Which country do you currently reside in?','Canada'],['City & Country in which you are currently located',person.location],
    ['Name (first & last)','Alex Sample'],['What is your Preferred Last Name?','Sample']]) assert.equal(run(label,'text'),value,label);
  for(const label of ['Our base salary range for this role is $120,000 to $170,000 CAD. What base salary are you looking for?','What are your salary expectations in USD?',
    'What is your Legal Last Name?','What country are you a citizen of?']) assert.equal(run(label,'text'),'ask',label);
});
test('a Canadian work right answers a Canada or US question only',()=>{
  const ask=label=>decideAnswers([{n:0,kind:'radio',label,name:'q',required:true,options:['Yes','No']}],{person:{},answers:[],facts:{workCanada:'Yes',sponsorship:'No'},canada:true});
  assert.deepEqual(ask('Are you legally entitled to work in Canada or the US?').actions[0].picks,[0]);
  for(const label of ['Are you legally entitled to work in Canada and the US?','Are you legally entitled to work in the US?','Do you require sponsorship to work in the US or Canada?']) assert.equal(ask(label).missing.length,1,label);
});

const company = {provider:'greenhouse',board:'Sample',name:'Sample'};
const stamp = '2026-12-26T10:00:00.000Z';
const synthetic = {id:12,title:'Software Engineer in Test',location:{name:'Toronto, Canada'},
  absolute_url:'https://job-boards.greenhouse.io/sample/jobs/12',first_published:stamp};
const published = {metadata:[{name:'Work mode',value:'Hybrid'},{name:'Employment Type',value:'Full-time'}],
  pay_input_ranges:[{currency_type:'CAD',min_cents:10000000,max_cents:13000000,interval:'year'}]};
const prefs = {role:'qa',query:'SDET QA Automation',country:'canada',workplace:'flexible',type:'full-time',
  currency:'CAD',minSalary:'95000',payPeriod:'year'};
const opening = overrides=>readBoard('greenhouse',{jobs:[{...synthetic,...overrides}]},company.board)[0];

test('followed jobs are limited to the employer and portal that published them',()=>{
  const job=boardListing(company,opening(published),stamp);
  assert.deepEqual([job.oneTap,job.sourceId,job.followedId,job.provider,job.countries],
    [true,'greenhouse:sample:12','greenhouse:sample','greenhouse',['canada']]);
  assert.deepEqual([job.skills,job.description,job.sponsorship,job.metadataOnly],[[],'',{status:'unknown'},true]);
  const hosted=boardListing(company,opening({absolute_url:'https://careers.example.org/12'}),stamp);
  assert.equal(hosted.oneTap,true);
  assert.equal(hosted.sourceId,job.sourceId);
  for(const url of ['https://job-boards.greenhouse.io/sample2/jobs/12','https://jobs.ashbyhq.com/sample/12',
    'https://job-boards.greenhouse.io/embed/job_app?for=example&token=12','https://user@job-boards.greenhouse.io/sample/jobs/12']) {
    const mismatch=boardListing(company,{...opening({}),url},stamp);
    assert.equal(mismatch.oneTap,false,url);
    assert.equal(mismatch.directEmployer,false,url);
  }
});

test('publication is distinct from an edit date, with the existing Auto-apply fallback retained',()=>{
  const edit=opening({first_published:undefined,updated_at:stamp});
  assert.equal(edit.posted,stamp);
  assert.equal(boardListing(company,edit,stamp).posted,undefined);
  assert.equal(boardListing(company,opening({updated_at:'2026-12-27T00:00:00Z'}),stamp).posted,stamp);
});

test('private company openings apply the same role, target, geography, type, workplace and pay checks',()=>{
  const job=boardListing(company,opening(published),stamp);
  assert.deepEqual([job.workplace,job.type,job.salary],['hybrid','full-time',{currency:'CAD',interval:'year',min:100000,max:130000}]);
  assert.deepEqual(boardFit(job,prefs),[]);
  for(const change of [{query:'QA Automation Cypress'},{country:'germany'},{role:'data'},{type:'contract'},
    {workplace:'remote'},{currency:'USD'},{minSalary:'140000'},{payPeriod:'hour'}]) {
    assert.equal(boardFit(job,{...prefs,...change}),null,JSON.stringify(change));
  }
  const incomplete=boardListing(company,opening({}),stamp);
  assert.deepEqual(boardFit(incomplete,prefs),['work mode','employment type','pay']);
  assert.equal(boardFit({...incomplete,type:'contract'},prefs),null);
  assert.equal(boardFit({...incomplete,workplace:'onsite'},prefs),null);
  assert.equal(boardFit({...incomplete,salary:{...job.salary,currency:'USD'}},prefs),null);
  assert.equal(boardFit({...incomplete,countries:[]},prefs),null);
  assert.deepEqual(boardFit(incomplete,{role:'qa',country:'canada'}),[]);
});

test('Ashby pay requires one explicit salary range, and remote eligibility needs an actual location',()=>{
  const employer={provider:'ashby',board:'sample',name:'Sample'};
  const pay={compensationType:'Salary',currencyCode:'CAD',interval:'1 YEAR',minValue:100000,maxValue:120000};
  const job=(components,changes={})=>boardListing(employer,readBoard('ashby',{jobs:[{
    title:'QA Engineer',jobUrl:'https://jobs.ashbyhq.com/sample/position',publishedAt:stamp,location:'Remote',
    workplaceType:'Remote',employmentType:'FullTime',compensation:{compensationTiers:[{components}]},...changes} ]})[0],stamp);
  const remote=job([pay]);
  assert.deepEqual([remote.remoteEligibility,remote.oneTap,remote.posted,remote.workplace,remote.type],['unknown',true,stamp,'remote','full-time']);
  assert.equal(boardFit(remote,prefs),null);
  const canada=job([pay,{...pay,compensationType:'Bonus'}],{secondaryLocations:[{location:'Toronto, Canada'}]});
  assert.equal(canada.remoteEligibility,'restricted');
  assert.deepEqual(boardFit(canada,prefs),[]);
  for(const range of [[pay,pay],[{...pay,interval:''}],[{...pay,compensationType:'Bonus'}],[{...pay,maxValue:20}]]) assert.equal(job(range).salary,undefined);
  assert.equal(boardListing(company,opening({location:{name:'Toronto, Canada (not remote)'}}),stamp).workplace,'');
  assert.equal(boardListing(company,opening({location:{name:'Remote, Canada'}}),stamp).workplace,'remote');
});

test('a reviewed job loads one exact public description and nothing else',async()=>{
  const seen=[],text='Build reliable Playwright checks for our public API every day.';
  const get=body=>async url=>{seen.push(url);return Response.json(body);};
  const green='https://job-boards.greenhouse.io/Example/jobs/123', id='11111111-2222-4333-8444-555555555555';
  const post={id:123,title:' Senior  SDET ',content:'&lt;p&gt;'+text+'&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;'};
  assert.deepEqual(await fetchPosting(green+'?gh_src=x',get(post)),{title:'Senior SDET',description:text});
  await fetchPosting('https://job-boards.greenhouse.io/embed/job_app?for=Example&token=123',get(post));
  assert.deepEqual(new Set(seen),new Set(['https://boards-api.greenhouse.io/v1/boards/Example/jobs/123']));
  assert.equal(await fetchPosting(green,get({...post,id:124})),null,'another posting is never used');
  seen.length=0;
  const ashby='https://jobs.ashbyhq.com/CaseName/'+id, row={id,title:'SDET',descriptionHtml:'<p>'+text+'</p>'};
  assert.equal((await fetchPosting(ashby,get({jobs:[{...row,id:'x'},row]}))).description,text);
  assert.deepEqual(seen,['https://api.ashbyhq.com/posting-api/job-board/CaseName'],'Ashby names keep their case');
  assert.equal(await fetchPosting(ashby,get({jobs:[{...row,isListed:false}]})),null);
  assert.equal(await fetchPosting('https://jobs.lever.co/a/'+id,get({})),null);
  assert.equal(await fetchPosting(green,async()=>new Response('',{status:404})),null);
  await assert.rejects(fetchPosting(green,get({...post,content:'short'})));
});

test('French and bilingual forms use the same approved facts',()=>{
  const facts={workCanada:'Yes',sponsorship:'No',salary:'100000',source:'Company website',adult:'Yes'},person={givenName:'Alex',familyName:'Sample',email:'a@example.com',province:'Ontario',city:'Toronto'};
  const run=(label,{options,canada=true,drop,kind=options?'radio':'text',extra=[]}={})=>{const plan=decideAnswers([{n:0,kind,label,name:'q',required:true,...(options&&{options})},...extra],{person,answers:[],facts:{...facts,[drop]:undefined},canada});
    const action=plan.actions.find(item=>item.n===0);return action?action.value??options[action.picks[0]]:'ask';};
  const yes=['Yes','No'],oui=['Oui','Non'],offered='Avez-vous l’autorisation de travailler dans le pays où le poste annoncé est offert ?';
  for(const options of [yes,oui]) {
    assert.equal(run(offered,{options}),options[0]);assert.equal(run('Êtes-vous légalement autorisé(e) à travailler au Canada ?',{options}),options[0]);
    assert.equal(run("Dans l'avenir, aurez-vous besoin d'un parrainage de l'employeur pour travailler là où cet emploi est offert?",{options}),options[1]);
  }
  assert.equal(run(offered,{options:oui,canada:false}),'ask');assert.equal(run(offered,{options:oui,drop:'workCanada'}),'ask');
  assert.equal(run('Êtes-vous autorisé à travailler aux États-Unis ?',{options:oui}),'ask');assert.equal(run('Avez-vous un casier judiciaire ?',{options:oui}),'ask');
  assert.equal(run('Comment avez-vous entendu parler de nous ?'),'Company website');assert.equal(run('Quelles sont vos attentes salariales ?'),'100000');
  // "Nom" can mean a full name unless the form also asks for "Prénom".
  assert.equal(run('Nom'),'ask');assert.equal(run('Nom',{extra:[{n:1,kind:'text',label:'Prénom',name:'p',required:true}]}),'Sample');assert.equal(run('Adresse e-mail'),'a@example.com');
  const pairs=['Alberta / Alberta','Ontario / Ontario','Colombie-Britannique / British Columbia'];
  assert.equal(run('Place of residence province/state',{options:pairs,kind:'select'}),'Ontario / Ontario');
  assert.equal(run('Place of residence province/state',{options:['Ontario / East','Ontario / West'],kind:'select'}),'ask');
});
test('more employer wordings match, and a different question is still asked',()=>{
  const facts={workCanada:'Yes',sponsorship:'No',salary:'100000',source:'Company website',adult:'Yes',referred:'No',start:'2 weeks',workedBefore:'No'};
  const run=(label,canada=true)=>{const plan=decideAnswers([{n:0,kind:'text',label,name:'q',required:true}],{person:{},answers:[],facts,canada});return plan.actions[0]?.value??'ask';};
  for(const label of ['Are you lawfully authorized to work in the country where this job is located?','Are you legally entitled to work in the country of application ?',"Are you authorized to work at the job's location?",
    'Are you legally authorized to work in the country where this role is located without the need for current or future visa sponsorship?']){assert.equal(run(label),'Yes',label);assert.equal(run(label,false),'ask',label);}
  for(const label of ['Will you now or at any point in the future require sponsorship to maintain lawful employment in the country where this job is located?','Will you in the future require employer sponsorship to work where this job is located?',
    'Will you now or in the future require sponsorship for employment visa status?','Will you now or in the future require sponsorship to work at Sample Canada?']){assert.equal(run(label),'No',label);assert.equal(run(label,false),'ask',label);}
  for(const [label,value] of [['Are you 18 years or older?','Yes'],['Were you referred to this position by an existing Sample employee?','No'],['Where did you initially hear about the job?','Company website'],
    ['What is your desired salary range for this role?','100000'],['What would you expect to be paid in this role?','100000'],['If selected for the position, when would you be available to start?','2 weeks']]) assert.equal(run(label),value,label);
  for(const label of ['Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?','Will you require sponsorship to work at Sample and relocation support?','Are you lawfully authorized to work in the United States?',
    'What is your desired salary range (including base salary and bonus)?','Are you 18 years or older and do you hold a licence?','If you were referred by a Sample employee, please list their name:','Current Company']) assert.equal(run(label),'ask',label);
});
