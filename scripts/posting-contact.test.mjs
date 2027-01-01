import assert from 'node:assert/strict';
import {test} from 'node:test';
import {contactEndpoint,postingContact,publishedContacts,readPostingContact,readPostingLink} from '../web/lib/posting-contact.mjs';
import {peopleSearches} from '../web/lib/follow-up.mjs';

test('only a person or title stated in the posting is returned',()=>{
  for(const [text,name,title] of [
    ['Location: Toronto\nReports To: Robin Vale, Director, Engineering\nAbout us','Robin Vale','Director, Engineering'],
    ['Reports To: Ana de Souza | Associate Manager, Operations & Efficiency','Ana de Souza','Associate Manager, Operations & Efficiency'],
    ['Reporting To : Lee Marsh, Manager, Support | Kim Roe, Associate Manager','Lee Marsh','Manager, Support'],
    ['Reports To: Manager, Customer Success','','Manager, Customer Success'],
    ['Reporting to the Director of Quality, the Senior SDET will own tests.','','Director of Quality'],
    ['You will report into our VP, Product. This role is remote.','','VP, Product'],
    ['This role reports directly to a QA Manager and works with others.','','QA Manager'],
  ]) assert.deepEqual(postingContact(text),{name,title},text);
  for(const text of ['You regularly report to clients the progress of work.','A team reporting to this role is small.','Reports to:\nWhat you will do','Hiring Manager: A 1-hour video interview with the team.',
    'You will have sellers that report to you.','Move reports to the new warehouse.','Reporting to Customer Success Team, you will help.','',null]) assert.equal(postingContact(text),null,String(text));
});

test('only the public board of the saved job is read',async()=>{
  const id='7fd242fc-0000-4000-8000-277208aa5689',ashby='https://jobs.ashbyhq.com/birch/'+id;
  assert.equal(contactEndpoint('https://job-boards.greenhouse.io/maple/jobs/77').url,'https://boards-api.greenhouse.io/v1/boards/maple/jobs/77');
  assert.equal(contactEndpoint(ashby).url,'https://api.ashbyhq.com/posting-api/job-board/birch');
  for(const link of ['','https://jobs.lever.co/birch/'+id,'https://example.com/job','javascript:alert(1)','http://jobs.ashbyhq.com/birch/'+id]) assert.equal(contactEndpoint(link),null,link);
  const answer=(data,status=200)=>async(url,options)=>{assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return new Response(JSON.stringify(data),{status});};
  const job={id,descriptionHtml:'<p>Reports To: Robin Vale, Director, Engineering</p>'};
  assert.deepEqual(await readPostingContact(ashby,answer({jobs:[{id:'other',descriptionHtml:'<p>Reports To: Kim Roe, CTO</p>'},job]})),{contact:{name:'Robin Vale',title:'Director, Engineering'},people:[],text:'Reports To: Robin Vale, Director, Engineering',read:true});
  assert.deepEqual(await readPostingContact(ashby,answer({jobs:[]})),{contact:null,read:false});
  assert.deepEqual(await readPostingContact(ashby,answer({},404)),{contact:null,read:false});
  assert.deepEqual(await readPostingContact('https://job-boards.greenhouse.io/maple/jobs/77',answer({id:77,content:'&lt;p&gt;Reporting to the Head of Quality&lt;/p&gt;'})),{contact:{name:'',title:'Head of Quality'},people:[],text:'Reporting to the Head of Quality',read:true});
  assert.deepEqual(await readPostingContact('https://job-boards.greenhouse.io/maple/jobs/77',answer({id:78,content:'Reporting to the CTO'})),{contact:null,read:false});
});

test('the stated person leads the searches',()=>{
  const job={title:'SDET',company:'Birch Example'};
  assert.equal(peopleSearches(job).length,3);
  const [first]=peopleSearches(job,{name:'',title:'Head of Quality'});
  assert.equal(first.label,'Head of Quality on LinkedIn');assert.equal(new URL(first.url).searchParams.get('keywords'),'"Birch Example" Head of Quality');
});

test('only contacts printed for applicants are shown, with their sentence',()=>{
  const first=text=>{const [row]=publishedContacts(text);return row?[row.name,row.title,row.email]:null;};
  assert.deepEqual(first('Recruiter: Sam Lee'),['Sam Lee','Recruiter','']);
  assert.deepEqual(first('Your recruiter is Ana de Souza, ana@maple.example'),['Ana de Souza','Recruiter','ana@maple.example']);
  assert.deepEqual(first('We are hiring.\nQuestions? Send your resume to Careers@maple.example today.'),['','','careers@maple.example']);
  assert.equal(publishedContacts('Send your resume to jobs@maple.example.')[0].quote,'Send your resume to jobs@maple.example.');
  for(const text of ['Need an accommodation? Contact access@maple.example.','Report recruitment fraud to safety@maple.example.','For privacy questions contact dpo@maple.example','Recruitment agencies: contact vendors@maple.example',
    'Recruiter: the Talent Team','Contact: Human Resources','Our product sends mail from bot@maple.example.','',null]) assert.deepEqual(publishedContacts(text),[],String(text));
});

test('a pasted public link gives the title, employer and description of that one posting',async()=>{
  const id='7fd242fc-0000-4000-8000-277208aa5689',text='<p>Test the release with Playwright and SQL.</p>';
  const answer=data=>async()=>new Response(JSON.stringify(data));
  const green='https://job-boards.greenhouse.io/maple/jobs/77',ashby='https://jobs.ashbyhq.com/birch-labs/'+id;
  assert.deepEqual(await readPostingLink(green,answer({id:77,title:'Senior  SDET',company_name:'Maple Example',content:text})),
    {read:true,title:'Senior SDET',company:'Maple Example',description:'Test the release with Playwright and SQL.'});
  const found=await readPostingLink(ashby,answer({jobs:[{id,title:'SDET',descriptionHtml:text}]}));
  assert.equal(found.company,'Birch Labs');
  assert.deepEqual(await readPostingLink(green,answer({id:77,title:'<b>SDET</b>',content:text})),{read:false});
  assert.deepEqual(await readPostingLink(green,answer({id:78,title:'SDET',content:text})),{read:false});
  assert.deepEqual(await readPostingLink('https://example.com/job',()=>{throw Error('no request');}),{read:false});
});
