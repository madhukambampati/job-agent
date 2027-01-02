import assert from 'node:assert/strict';
import {test} from 'node:test';
import {followUpDate,followUpMessage,mailDraft,managerTitles,noteLimit,peopleSearches,personName,reviewedRecruiterNames} from '../web/lib/follow-up.mjs';

test('only reviewed recruiter display names for this application are suggested locally',()=>{
  const message={applicationId:'r1',category:'Recruiter',read:true,sender:'"Jamie Sample" <sender@example.test>'};
  assert.deepEqual(reviewedRecruiterNames([message,message,{...message,sender:'Zoë Marin <second@example.test>'}],'r1'),['Jamie Sample','Zoë Marin']);
  const skipped=[{read:false},{category:'Interview'},{applicationId:'r2'},{applicationId:''},...[
    'Recruiting Team <sender@example.test>','Jamie Sample <no-reply@example.test>','Jamie Sample <a@example.test>, Name Other <b@example.test>',
    'Name\u202e Other <sender@example.test>','sender@example.test','<img src=x>', 'Team Careers','A Name\nB Name <sender@example.test>',
  ].map(sender=>({sender}))];
  assert.deepEqual(reviewedRecruiterNames(skipped.map(change=>({...message,...change})),'r1'),[]);
  assert.deepEqual(reviewedRecruiterNames([{...message,applicationId:''}],'') ,[]);
});
test('hiring manager searches use the role and employer and leave no private data in links',()=>{
  assert.deepEqual(managerTitles('Senior SDET'),['QA Manager','Head of Quality','Engineering Manager']);
  assert.equal(managerTitles('Software Developer')[0],'Engineering Manager');assert.equal(managerTitles('Chef')[0],'Hiring Manager');
  const links=peopleSearches({title:'QA Engineer',company:'Maple & "Co"',recruiter:'Sam',notes:'secret'});
  assert.equal(links.length,3);
  for(const {url} of links){const target=new URL(url);assert.ok(['www.linkedin.com','www.google.com'].includes(target.hostname));assert.match(decodeURIComponent(target.search),/"Maple & Co"/);assert.doesNotMatch(url,/Sam|secret/);}
  assert.deepEqual(peopleSearches({title:'QA',company:'Unknown company'}),[]);assert.deepEqual(peopleSearches({title:'QA',company:' '}),[]);
});
test('follow-up messages state saved facts only and fit a LinkedIn note',()=>{
  const item={title:'QA Engineer',company:'Maple',person:'Sam Lee',name:'Alex Example',date:'2026-12-30'};
  assert.match(followUpMessage(item),/^Hi Sam, I applied for the QA Engineer role at Maple\..*Alex Example$/);
  assert.match(followUpMessage(item,'email'),/on December 30[\s\S]*\nAlex Example$/);
  assert.match(followUpMessage({title:'QA',company:'Maple'},'email'),/^Hi there,\n\nI applied for the QA role at Maple and/);
  for(const size of [1,60,110,400]) assert.ok(followUpMessage({...item,title:'Q'.repeat(size),company:'M'.repeat(size)}).length<=noteLimit);
});
test('names and dates are read, never guessed',()=>{
  assert.equal(personName('Sam Lee, QA Manager'),'Sam Lee');assert.equal(personName('https://www.linkedin.com/in/sam-lee'),'');assert.equal(personName('sam@maple.example'),'');
  assert.equal(followUpDate('2026-12-31','2026-12-31'),'2027-01-07');assert.equal(followUpDate('2026-01-05','2026-12-31'),'2027-01-07');assert.equal(followUpDate('','2027-01-02'),'2027-01-08');
});

test('suggested employers are valid, unique and separate from the followed ones',async()=>{
  const {companyId,hiringNow,limit,moreEmployers,starters}=await import('../web/lib/one-tap-boards.mjs');
  const {validBoard}=await import('../cloud/boards.mjs');
  const all=[...starters,...moreEmployers];
  assert.ok(all.every(validBoard));assert.equal(new Set(all.map(companyId)).size,all.length);assert.ok(all.length<=limit);
  const job=(url,more={})=>({company:'Maple',countries:['canada'],applyUrl:url,...more});
  const found=hiringNow([job('https://job-boards.greenhouse.io/maple/jobs/123456'),job('https://job-boards.greenhouse.io/maple/jobs/123457'),
    job('https://job-boards.greenhouse.io/cedar/jobs/123458',{countries:['united-states']}),job('https://jobs.lever.co/pine/00000000-0000-4000-8000-000000000000'),job('https://careers.example.com/1')],[]);
  assert.deepEqual(found,[{provider:'greenhouse',board:'maple',name:'Maple'}]);assert.deepEqual(hiringNow([job('https://job-boards.greenhouse.io/maple/jobs/123456')],found),[]);
});

test('employers hiring for a role list only openings the owner has not applied to',async()=>{
  const {hiringRole}=await import('../web/lib/one-tap-boards.mjs');
  const job=(board,id,title,more={})=>({company:board,title,countries:['canada'],applyUrl:`https://job-boards.greenhouse.io/${board}/jobs/${id}`,...more});
  const rows=[job('maple',123456,'QA Engineer'),job('maple',123457,'Senior SDET'),job('maple',123458,'Accountant'),job('cedar',123459,'QA Lead'),job('birch',123460,'Accountant'),
    job('pine',123461,'QA Engineer',{countries:['india']}),job('elm',123462,'QA Analyst')];
  const found=hiringRole(rows,[{provider:'greenhouse',board:'Elm',name:'Elm'}],'qa',item=>item.company==='cedar');
  assert.deepEqual(found,[{company:{provider:'greenhouse',board:'maple',name:'maple'},titles:['QA Engineer','Senior SDET']}]);
  assert.deepEqual(hiringRole([],[],'qa'),[]);
});

test('a follow-up can name shared skills and opens as a draft in the applicant’s mail app',()=>{
  const item={title:'QA Engineer',company:'Maple',name:'Alex Example',skills:['Playwright','SQL','Jenkins','Java']};
  assert.match(followUpMessage(item,'email'),/My background includes Playwright, SQL and Jenkins, which the posting asks for\./);
  const note=followUpMessage(item);assert.match(note,/Playwright, SQL and Jenkins/);assert.ok(note.length<=noteLimit);
  assert.doesNotMatch(followUpMessage({...item,skills:[]},'email'),/background/);
  const link=new URL(mailDraft('jobs@maple.example','QA & Test','Hi\nthere'));
  assert.equal(link.protocol,'mailto:');assert.equal(link.pathname,'jobs@maple.example');assert.equal(link.searchParams.get('subject'),'Application for QA & Test');assert.equal(link.searchParams.get('body'),'Hi\nthere');
});
