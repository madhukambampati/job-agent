import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {mergeReplies,receiptFor} from '../cloud/replies.mjs';
import {companyNames} from '../cloud/history.mjs';
import {followUpDate,followUpMessage,lastFollowUp,suggestedFollowUp} from '../web/lib/follow-up.mjs';
import {classifyEmail,parseEmail} from '../web/lib/inbox.mjs';
import {reviewProviderMessages,suggestLink} from '../web/lib/inbox-folder.mjs';
import {reminderCounts} from '../web/lib/reminders.mjs';
import {replyScript} from '../web/lib/replies.mjs';
import {withTrackerEvent} from '../web/lib/track-job.mjs';
import {fresh,held,kindOfCategory,mailbox,measure,third} from './mailbox-fixtures.mjs';

const source=await readFile(new URL('../web/assets/gmail/replies.gs.txt',import.meta.url),'utf8');
const context=vm.createContext({JSON,Number,String});vm.runInContext(replyScript(source,{site:'https://site.example',companies:[]}),context);
const readers={inbox:mail=>kindOfCategory[classifyEmail(mail.subject,mail.body,mail.sender)]??'unclear',
  gmail:mail=>{context.input=[mail.subject,mail.body,mail.sender];return kindOfCategory[vm.runInContext('kindOf(...input)',context)]??'unclear';}};

test('made-up employer mail is labelled with at least 90% precision',()=>{
  for(const [name,read] of Object.entries(readers)) for(const messages of [mailbox,held,third,fresh]) {
    const result=measure(read,messages);
    assert.ok(result.precision>=.9,name+' '+JSON.stringify(result));
    // Mail that says no must never be shown as good news or as a receipt.
    assert.deepEqual(result.wrong.filter(([,kind,found])=>kind==='rejection'&&found!=='unclear'),[]);
  }
});

test('the website and the Gmail script use the same rules',async()=>{
  const inbox=await readFile(new URL('../web/lib/inbox.mjs',import.meta.url),'utf8');
  const rules=text=>{const at=text.indexOf('function mailKind(');assert.ok(at>0);return text.slice(at,text.indexOf('\n}\n',at));};
  assert.equal(rules(source),rules(inbox));
});

const raw=(subject,body,extra='')=>'From: Maple Jobs <jobs@maple.example>\nSubject: '+subject+'\nDate: Mon, 04 Jan 2027 10:00:00 +0000\n'+extra+'\n'+body+'\n';
const day=86_400_000, now=Date.UTC(2027,0,6,12), id=n=>String(n).padStart(64,'0');
test('repeated mail and threads count once',async()=>{
  // 1. The same message imported twice. 2. The same message with other transport headers.
  const first=await parseEmail(raw('Application received','Thank you for applying to Maple.'));
  const again=await parseEmail(raw('Application received','Thank you for applying to Maple.','Message-ID: <other@maple.example>\n'));
  assert.equal(first.id,again.id);assert.deepEqual(reviewProviderMessages([again],[first]),{messages:[],duplicates:1,skipped:0,limited:false});
  // 3. A reply that quotes the receipt is not a second receipt.
  const reply=await parseEmail(raw('Re: Application received','Hi Alex, I will check.\n\nOn Mon, Jan 4 Maple wrote:\nThank you for applying to Maple.'));
  assert.notEqual(reply.id,first.id);assert.equal(reply.category,'Other');
  // 4. The Gmail report arrives again after the owner marked the reply as done.
  const row={id:id(1),company:'Maple',kind:'Interview',at:now};
  const saved=mergeReplies([],[row]);saved[0].done=true;
  assert.deepEqual(mergeReplies(saved,[row,row]),[{...row,done:true}]);
  // 5. A later message of the same thread is a new row.
  assert.equal(mergeReplies(saved,[{...row,id:id(2),kind:'Rejection',at:now+day}]).length,2);
});

test('a reply confirms or links an application only when it can mean one job',()=>{
  const job=(title,more={})=>({title,company:'Maple Inc.',state:'unconfirmed',at:now-day,...more}), receipt={company:'Maple',kind:'Applied',at:now};
  const one=job('QA Engineer');
  assert.equal(receiptFor([one],receipt,companyNames),one);
  assert.equal(receiptFor([one,job('SDET')],receipt,companyNames),null,'two open applications stay unconfirmed');
  assert.equal(receiptFor([job('QA Engineer',{at:now+day})],receipt,companyNames),null,'a receipt before the attempt does not count');
  const roles=[{id:'a',title:'QA Engineer',company:'Maple'},{id:'b',title:'SDET',company:'Maple'}];
  const mail=body=>({sender:'Maple <jobs@maple.example>',subject:'Your application',body});
  assert.equal(suggestLink(mail('About the SDET role at Maple.'),roles)?.id,'b');
  assert.equal(suggestLink(mail('About your application to Maple.'),roles),null,'the company alone does not pick a job');
});

test('follow-ups are suggested after five weekdays, once, and never sent',()=>{
  const item={id:'a',title:'QA Engineer',company:'Maple',status:'Applied',date:'2027-01-05',timeline:[]};
  // 1. Five weekdays, over a weekend.
  assert.equal(suggestedFollowUp(item),'2027-01-12');
  // 2. A date the applicant chose wins. 3. No suggestion after a reply or a rejection.
  assert.equal(suggestedFollowUp({...item,followup:'2027-01-20'}),'');
  for(const status of ['Interview scheduled','Recruiter contacted','Rejected','Submission unverified']) assert.equal(suggestedFollowUp({...item,status}),'',status);
  // 4. Recorded once, it is not suggested again and keeps the status.
  const sent=withTrackerEvent(item,'followup');
  assert.equal(suggestedFollowUp(sent),'');assert.equal(sent.status,'Applied');assert.ok(lastFollowUp(sent));
  // 5. The reminder counts it on that day only and holds no name.
  const count=date=>reminderCounts([item],{},new Date(date+'T12:00:00')).followups;
  assert.deepEqual(['2027-01-11','2027-01-12','2027-01-13'].map(count),[0,1,0]);
  // 6. The draft states only saved facts. 7. An old application is suggested from today.
  const draft=followUpMessage({...item,name:'Alex Example'},'email');
  assert.match(draft,/QA Engineer role at Maple on January 5/);assert.doesNotMatch(draft,/undefined|\[/);
  assert.equal(followUpDate('2026-11-02','2027-01-05'),'2027-01-12');
});

test('a company-only email never promotes an application, including stale saved email hints',async()=>{
  const {groupOf}=await import('../web/lib/one-tap.mjs');
  const {applySummary}=await import('../web/lib/apply-summary.mjs');
  const receipt={id:id(16),company:'Maple',kind:'Applied',at:now};
  const attempt={key:'greenhouse:example:1',company:'Maple',state:'unconfirmed',at:now-day};
  for(const state of ['manual','login','captcha','opened','code','submitted','questions']) {
    const other={...attempt,state};
    assert.equal(receiptFor([other],receipt,companyNames),null);
    assert.equal(receiptFor([attempt,other],receipt,companyNames),null);
  }
  const saved={...attempt,mailed:now,mailHintId:receipt.id};
  assert.equal(receiptFor([saved,{...attempt,company:'Cedar'}],{...receipt,company:'Cedar'},companyNames),null);
  assert.equal(groupOf(saved),'needs');
  const [summary]=applySummary([saved]);
  assert.equal(summary.confirmed,0);
  assert.equal(summary.unconfirmed,1);
});
