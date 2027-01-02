import test from 'node:test';
import assert from 'node:assert/strict';
import { collectOpenApply, openApplyCandidate, openApplyLimits, selectOpenApply } from './open-apply-collector.mjs';
import { openApplySource as source, openApplyDataset, validOpenApply } from './open-apply.mjs';
import { employers } from './open-apply-employers.mjs';
import { normalizeRemotive } from './refresh.mjs';
import { sources, validPosting } from './sources.mjs';
import { resolveAtsUrl } from './ats-url.mjs';
import { cloudTarget } from '../cloud/request.mjs';
import { creditsFor } from '../web/lib/job-credits.mjs';

const stamp='2026-12-30T17:00:00.000Z', now='2026-12-31T05:00:00.000Z', at=Date.parse(stamp);
const uuid='04ab4a95-e43b-49b7-bb69-93989c3d192a', sha='a'.repeat(40);
const platforms=['greenhouse','ashby','lever','workday','smartrecruiters'];
const meta={id:openApplyDataset,sha,lastModified:stamp,private:false,gated:false,disabled:false,cardData:{license:'mit'},
  siblings:platforms.map(name=>({rfilename:`data/date=2026-12-30/source=${name}/part-0.parquet`}))};
const green=(i,extra={})=>({id:'greenhouse:geotab:'+i,source_slug:'geotab',title:'Software developer '+i,
  apply_url:'https://job-boards.greenhouse.io/geotab/jobs/'+i,employment_type:null,locations:['Toronto, ON'],remote:null,
  posted_at:'2026-12-20T10:00:00.000Z',salary_min:null,salary_max:null,salary_currency:null,salary_period:null,...extra});
const lever=(extra={})=>({...green(1),id:'lever:kabam:'+uuid,source_slug:'kabam',title:'QA analyst',
  apply_url:'https://jobs.lever.co/kabam/'+uuid,...extra});
const workday=(extra={})=>({...green(1),id:'workday:bmo:/job/Toronto-ON/Data-Analyst_R123',source_slug:'bmo/wd3/campus',title:'Data analyst',
  apply_url:'https://bmo.wd3.myworkdayjobs.com/campus/job/Toronto-ON/Data-Analyst_R123',posted_at:'2026-12-20',...extra});
const smart=(extra={})=>({...green(1),id:'smartrecruiters:ubisoft2:744000100000001',source_slug:'ubisoft2',title:'Game designer',
  apply_url:'https://jobs.smartrecruiters.com/ubisoft2/744000100000001',locations:['Montreal, QC, Canada'],...extra});
// Enough distinct employers that the per-employer limit is not reached.
const names=Object.keys(employers.greenhouse).slice(0,60);
const filler=Array.from({length:240},(_,i)=>green(1000+i,{id:`greenhouse:${names[i%60]}:${1000+i}`,source_slug:names[i%60],
  apply_url:`https://boards.greenhouse.io/${names[i%60]}/jobs/${1000+i}`}));
const tables=(extra={})=>({greenhouse:filler,ashby:[{}],lever:[{}],workday:[{}],smartrecruiters:[{}],...extra});
const collect=(data=tables(),metadata=meta,previous=new Map(),seen=[])=>collectOpenApply({source,now,previous,normalize:normalizeRemotive,
  read:async url=>{ assert.equal(url,source.endpoint); return metadata; },
  readTable:async url=>{ seen.push(url); return data[/source=([a-z]+)/.exec(url)[1]]; }});

test('Open-Apply publishes only Canadian metadata from a pinned, licensed snapshot',async()=>{
  const seen=[];
  const rows=await collect(tables({
    lever:[lever({salary_min:80000,salary_max:95000,salary_currency:'CAD',salary_period:'PER-YEAR-SALARY'})],
    workday:[workday({description_html:'private employer text'}),workday({id:'workday:bmo:/job/Toronto-ON/QA-Tester_R9',title:'QA tester',posted_at:null,
      apply_url:'https://bmo.wd3.myworkdayjobs.com/campus/job/Toronto-ON/QA-Tester_R9'})],
    ashby:[{...green(1),id:'ashby:jobber:'+uuid,source_slug:'jobber',apply_url:'https://jobs.ashbyhq.com/jobber/'+uuid,title:'Product manager',
      salary_min:100000,salary_max:120000,salary_currency:'USD',salary_period:null}],
    smartrecruiters:[smart()],
  }),meta,new Map(),seen);
  assert.deepEqual(seen.map(url=>url.split('/resolve/')[1].split('/')[0]),platforms.map(()=>sha));
  assert.equal(rows.length,245);
  for (const job of rows) {
    assert.ok(validPosting(source,job));
    assert.ok(job.countries.includes('canada'));
    assert.equal(job.description,'');
    assert.equal(job.metadataOnly,true);
    assert.equal(job.verified,stamp);
    assert.equal(job.expiresAt,'2027-01-01T17:00:00.000Z');
    const {description,...summary}=job;
    assert.equal(description,'');
    assert.ok(validOpenApply({...summary,detailPath:'a'.repeat(24)+'/canada-1.json'}));
    assert.equal(validOpenApply({...summary,detailPath:'elsewhere'}),false);
  }
  assert.ok(!JSON.stringify(rows).includes('private employer text'));
  const by=title=>rows.find(row=>row.title===title);
  // Lever publishes a creation time, so no posting date is claimed.
  assert.equal(by('QA analyst').posted,undefined);
  assert.equal(by('QA analyst').company,'Kabam');
  assert.equal(by('QA analyst').salaryText,'CAD 80,000–95,000 / year');
  assert.equal(by('Data analyst').postedDay,'2026-12-20');
  assert.equal(by('Data analyst').posted,undefined);
  assert.equal(by('QA tester').postedDay,undefined);
  // A range without a pay period is not shown as an annual salary.
  assert.equal(by('Product manager').salary,undefined);
  assert.equal(by('Game designer').location,'Montreal, QC, Canada');
  assert.equal(by('Software developer 1000').location,'Toronto, ON, Canada');
  assert.equal(resolveAtsUrl(by('QA analyst')),by('QA analyst').applyUrl+'/apply');
  for (const title of ['Data analyst','Game designer','Software developer 1000']) assert.equal(resolveAtsUrl(by(title)),by(title).applyUrl);
  const job=by('Data analyst');
  for (const change of [{sourceSnapshot:now},{expiresAt:now},{verified:now},{postedDay:'2027-02-01'},{metadataOnly:false},
    {directEmployer:false},{description:'Text'},{applyUrl:job.applyUrl+'?source=x'}]) assert.equal(validPosting(source,{...job,...change}),false);
  assert.equal(validPosting(source,{...by('QA analyst'),posted:'2026-12-01T00:00:00.000Z'}),false);
});

test('Open-Apply accepts only the exact employer link for the recorded tenant and requisition',()=>{
  const valid=(sourceId,applyUrl,company='Fixture')=>validOpenApply({sourceId,applyUrl,company});
  const gh='https://job-boards.greenhouse.io/geotab/jobs/12', id='greenhouse:geotab:12';
  assert.ok(valid(id,gh)); assert.ok(valid(id,gh+'?gh_jid=12'));
  for (const url of [gh+'?gh_jid=13',gh+'?utm=1',gh+'#app',gh.replace('geotab','other'),gh.replace('https','http'),
    'https://www.geotab.com/jobs?gh_jid=12','https://job-boards.greenhouse.io.example.test/geotab/jobs/12',
    'https://user@job-boards.greenhouse.io/geotab/jobs/12',gh+'/']) assert.equal(valid(id,url),false,url);
  assert.equal(valid(id,gh,''),false); assert.equal(valid(id,gh,'<b>x</b>'),false);
  const row=workday();
  assert.ok(valid(row.id,row.apply_url));
  for (const url of [row.apply_url.replace('bmo.','evil.'),row.apply_url+'/apply',row.apply_url+'?x=1',row.apply_url.replace('R123','R124')])
    assert.equal(valid(row.id,url),false,url);
  assert.equal(valid(lever().id,'https://jobs.lever.co/kabam/'+uuid+'/apply'),false);
  assert.equal(valid(smart().id,smart().apply_url.replace('jobs.','www.')),false);
  assert.equal(valid('taleo:x:1','https://x.taleo.net/1'),false);
});

test('Open-Apply skips unreviewed employers, other countries, and old or future postings',()=>{
  const pick=(row,name='greenhouse')=>openApplyCandidate(name,row,at);
  assert.ok(pick(green(1)));
  assert.equal(pick(green(1,{id:'greenhouse:unreviewed:1',source_slug:'unreviewed',apply_url:'https://boards.greenhouse.io/unreviewed/jobs/1'})),undefined);
  assert.equal(pick(green(1,{id:'greenhouse:constructor:1',source_slug:'constructor',apply_url:'https://boards.greenhouse.io/constructor/jobs/1'})),undefined);
  for (const place of ['Ontario, CA','Vancouver, WA','Helmond, NB, Netherlands','London','Remote','US and Canada time zones (remote)','San Francisco, CA'])
    assert.equal(pick(green(1,{locations:[place]})),undefined,place);
  const where=locations=>pick(green(1,{locations})).raw.candidate_required_location;
  assert.equal(where(['Kitchener']),'Kitchener, Canada');
  assert.equal(where(['London, Ontario']),'London, Ontario, Canada');
  assert.equal(where(['Canada, , Canada']),'Canada');
  assert.equal(where(['San Francisco, CA','Toronto']),'Toronto, Canada; San Francisco, CA');
  const old=(title,posted_at)=>pick(green(1,{title,posted_at}));
  assert.equal(old('Software developer','2026-11-20T10:00:00.000Z'),undefined);
  // A testing role that is still on the board keeps its own, older date.
  assert.equal(old('QA automation engineer','2026-08-20T10:00:00.000Z').posted,'2026-08-20T10:00:00.000Z');
  assert.equal(old('QA automation engineer','2026-06-20T10:00:00.000Z'),undefined);
  assert.equal(pick(green(1,{posted_at:'2026-12-31T10:00:00.000Z'})),undefined);
  assert.equal(pick(workday({posted_at:null}),'workday'),undefined);
  assert.ok(pick(workday({posted_at:null,title:'QA automation engineer'}),'workday'));
  assert.equal(pick(green(1,{title:'<img src=x>'})),undefined);
  assert.equal(pick(lever()),undefined);
  // A job shown on the employer's own site keeps its Greenhouse identity.
  const site=apply_url=>pick(green(1,{apply_url}))?.raw.url;
  const id=green(1).id.split(':').at(-1), slug=green(1).source_slug;
  const board='https://boards.greenhouse.io/'+slug+'/jobs/'+id;
  for (const query of ['?gh_jid='+id,'?id=7&gh_jid='+id,'?gh_jid='+id+'&gh_jid='+id]) assert.equal(site('https://www.example.com/careers/'+query),board);
  for (const link of ['https://www.example.com/careers/','https://www.example.com/careers/?gh_jid=9','https://www.example.com/?gh_jid='+id+'&gh_jid=9',
    'https://user@www.example.com/?gh_jid='+id,'javascript:alert(1)?gh_jid='+id,'https://boards.greenhouse.io/other/jobs/'+id+'?gh_jid='+id]) assert.equal(site(link),undefined,link);
  assert.equal(cloudTarget(board).url,'https://job-boards.greenhouse.io/embed/job_app?for='+slug+'&token='+id);
  // The site part matters where one tenant hosts several employers.
  assert.equal(pick(workday({id:'workday:bb:/job/Ottawa/Dev_1',source_slug:'bb/wd3/other',locations:['Ottawa'],
    apply_url:'https://bb.wd3.myworkdayjobs.com/other/job/Ottawa/Dev_1'}),'workday'),undefined);
});

test('Open-Apply keeps testing roles first and limits each employer and group',()=>{
  const row=(id,extra)=>({qa:false,technical:true,time:Number(id),key:'k',company:'C',raw:{id,title:'Role '+id},...extra});
  const rows=Array.from({length:30},(_,i)=>row(String(100+i)));
  const picked=selectOpenApply([...rows,row('1',{qa:true}),row('500',{raw:{id:'500',title:'role 129'}}),
    row('200',{technical:false,key:'other'})],{technical:10,other:5,perEmployer:4});
  assert.equal(picked[0].raw.id,'1');
  assert.deepEqual(picked.map(item=>item.raw.id),['1','500','128','127','126','200']);
  assert.ok(openApplyLimits.technical+openApplyLimits.other<=2700);
});

test('Open-Apply fails closed on license, age, rollback, or a thin or partial snapshot',async()=>{
  for (const change of [{cardData:{license:'other'}},{gated:true},{private:true},{sha:'main'},{id:'someone/else'},{siblings:[]},
    {lastModified:'2026-12-31T06:00:00.000Z',siblings:meta.siblings.map(s=>({rfilename:s.rfilename.replace('12-30','12-31')}))},
    {lastModified:'2026-12-28T17:00:00.000Z'},{siblings:meta.siblings.slice(0,3)}])
    await assert.rejects(collect(tables(),{...meta,...change}),/Open-Apply/,JSON.stringify(change).slice(0,60));
  // An old file inside a freshly touched repository is still old.
  await assert.rejects(collect(tables(),{...meta,siblings:meta.siblings.map(s=>({rfilename:s.rfilename.replace('12-30','12-20')}))}),/Open-Apply/);
  await assert.rejects(collect(tables({greenhouse:filler.slice(0,20)})),/Open-Apply/);
  await assert.rejects(collect(tables({ashby:[]})),/Open-Apply/);
  await assert.rejects(collect(tables(),meta,new Map([['x',{source:source.name,sourceSnapshot:'2026-12-31T01:00:00.000Z'}]])),/Open-Apply/);
  // The newest incomplete day is skipped in favour of the last full one.
  const seen=[];
  await collect(tables(),{...meta,siblings:[...meta.siblings,{rfilename:'data/date=2026-12-31/source=ashby/part-0.parquet'}]},new Map(),seen);
  assert.ok(seen.every(url=>url.includes('date=2026-12-30')));
});

test('Open-Apply file reads accept one signed redirect and stop at the byte budget',async()=>{
  const read=async()=>meta;
  const run=fetcher=>collectOpenApply({source,now,previous:new Map(),read,normalize:normalizeRemotive,fetcher,deadline:Date.now()+5000});
  const reply=(status,headers)=>({status,headers:new Headers(headers),arrayBuffer:async()=>new ArrayBuffer(8)});
  const urls=[];
  for (const target of ['https://evil.example/x','http://us.aws.cdn.hf.co/x','https://hf.co.evil.example/x','https://user@evil.example/.hf.co/'])
    await assert.rejects(run(async url=>{ urls.push(url); return reply(302,{location:target,'x-linked-size':'50000'}); }),/Open-Apply/);
  assert.ok(urls.every(url=>url.startsWith(source.rights+'/resolve/'+sha+'/')));
  await assert.rejects(run(async()=>reply(200,{})),/Open-Apply/);
  await assert.rejects(run(async(url,init)=>init.method==='HEAD' ? reply(302,{location:'https://us.aws.cdn.hf.co/x','x-linked-size':'50000'})
    : reply(200,{})),/Open-Apply/);
  await assert.rejects(run(async(url,init)=>init.method==='HEAD' ? reply(302,{location:'https://us.aws.cdn.hf.co/x','x-linked-size':'999999999'})
    : reply(206,{})),/Open-Apply/);
});

test('Open-Apply is registered, credited with its own license, and names only reviewed employers',()=>{
  assert.ok(sources.includes(source));
  assert.equal(source.metadataOnly && source.siteOnly,true);
  assert.deepEqual(creditsFor([{source:source.name}]).map(row=>row[4]),['MIT']);
  const all=Object.values(employers).flatMap(Object.entries);
  assert.ok(all.length>900);
  for (const [slug,name] of all) assert.ok(name===name.trim() && name.length<=80 && !/[<>@|]|linkedin|recruiting portal|job board|not found|\berror\b|\b404\b/i.test(name),slug);
  assert.ok(!all.some(([slug])=>/jobgether|usasurveyjob/i.test(slug)));
});

test('Open-Apply preserves the HTTP cooldown on HEAD and on a signed byte range',async()=>{
  for (const at of [1,2]) {
    let calls=0;
    const fetcher=async()=>++calls===at ? new Response(null,{status:429,headers:{'Retry-After':'86400'}}) :
      new Response(null,{status:302,headers:{location:'https://cdn.hf.co/fixture','x-linked-size':'50000'}});
    await assert.rejects(collectOpenApply({source,now,previous:new Map(),read:async()=>meta,
      normalize:normalizeRemotive,fetcher,deadline:Date.now()+5000}),error=>
      error.status===429 && Date.parse(error.retryAt)===Date.parse(now)+86400000 && !error.message.includes('https:'));
    assert.equal(calls,at);
  }
});
