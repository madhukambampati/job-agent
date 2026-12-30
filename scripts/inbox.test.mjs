import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, parseEmail, classifyEmail, validateInbox, MAX_MESSAGES, MAX_MESSAGE_BYTES } from '../web/lib/inbox.mjs';

const sender='Example Hiring <hiring@example.test>';
const mail=(subject,body,extra='')=>'From: '+sender+'\nSubject: '+subject+'\n'+extra+'\n'+body;
const sample=mail('Application received','Thanks for applying. Receipt XY-2715.','Date: Thu, 8 Jan 2026 11:30:00 -0500\n');
const alternative=(...parts)=>'Content-Type: multipart/alternative; boundary="sep"\n\nPreamble\n'+parts.map(p=>'--sep\n'+p+'\n').join('')+'--sep--\nEpilogue';
const text='Content-Type: text/plain; charset=utf-8\n\n';
const html='Content-Type: text/html; charset=utf-8\n\n';

test('raw and .eml imports produce one identity and no delivery or tracker action',async()=>{
  const a=await parseEmail(sample), b=await parseEmail(new TextEncoder().encode(sample.replaceAll('\n','\r\n')));
  assert.deepEqual(a,b);
  assert.match(a.id,/^[a-f0-9]{64}$/);
  assert.deepEqual(a,{id:a.id,sender,subject:'Application received',date:'2026-01-08T16:30:00.000Z',
    body:'Thanks for applying. Receipt XY-2715.',category:'Applied',applicationId:'',read:false});
  const updated={...a,read:true,category:'Other',applicationId:crypto.randomUUID()};
  assert.deepEqual(validateInbox([updated]),[updated]);
  assert.throws(()=>validateInbox([updated,b]),/already/);
  assert.notEqual(a.id,(await parseEmail(sample+' Changed.')).id);
});

test('RFC encoded names and folded subjects, quoted printable text and base64 UTF-8',async()=>{
  const encoded='From: =?utf-8?Q?Ex=C3=A1mple_Hiring?= <jobs@example.test>\n'+
    'Subject: =?utf-8?B?SW50ZXJ2aWV3?=\n\t=?utf-8?Q?_invitation?=\n'+
    'Content-Transfer-Encoding: quoted-printable\nContent-Type: text/plain;\n charset="utf-8"\n\n'+
    'Bonjour =C3=A0 tous.=\n Rendez-vous?';
  const decoded=await parseEmail(encoded);
  assert.equal(decoded.sender,'Exámple Hiring <jobs@example.test>');
  assert.equal(decoded.subject,'Interview invitation');
  assert.equal(decoded.body,'Bonjour à tous. Rendez-vous?');
  assert.equal(decoded.date,'');
  assert.equal(decoded.category,'Interview');
  const body='こんにちは • QA • 🌻';
  const packed=await parseEmail(mail('Update',Buffer.from(body).toString('base64'),'Content-transfer-encoding: base64\n'));
  assert.equal(packed.body,body);
  assert.equal((await parseEmail(mail('Update','caf=E9','Content-Transfer-Encoding: quoted-printable\nContent-type: text/plain; charset=iso-8859-1\n'))).body,'café');
});

test('nested multipart prefers plain text and ignores attachments, metadata and alternative boilerplate',async()=>{
  const nested=alternative(html+'<div>Interview invitation</div>',text+'Your application has been received.');
  const raw='From: '+sender+'\nContent-Type: multipart/mixed; boundary=parent\n\n'+
    '--parent\nContent-Disposition: attachment; filename=offer.txt\n'+text+'Job offer!\n'+
    '--parent\n'+nested+'\n--parent\nContent-Type: image/jpeg\nContent-Transfer-Encoding: base64\n\ninvalid\n--parent--\n';
  const result=await parseEmail(raw);
  assert.equal(result.body,'Your application has been received.');
  assert.equal(result.category,'Applied');
  assert.equal(result.subject,'');
});

test('HTML conversion strips markup without browser resources or sender-controlled actions',async()=>{
  const raw='From: '+sender+'\nSubject: Receipt\n'+html+
    '<head><title>Rejection</title><style>@import "/mail"</style></head><body>'+
    '<script>alert("interview")</script><iframe src="https://evil.test">offer letter</iframe>'+
    '<img src="https://example.test/track"><a href="https://example.test">Application received</a>'+
    '<!--hidden--><p>Résumé &amp; QA &#x1f33b;&#33;</p>\u202e</body>';
  const result=await parseEmail(raw);
  assert.equal(result.body,'Application received\nRésumé & QA 🌻!');
  assert.equal(result.category,'Applied');
  assert.doesNotMatch(JSON.stringify(result),/https|<img|script|evil|offer letter|hidden|\u202e/);
  await assert.rejects(parseEmail('From: '+sender+'\n'+html+'<script>application received</script><img src="cid:robot">'));
});

test('mail labels come from explicit cues, avoiding promotional, quoted and negative receipts',async()=>{
  const examples=[
    ['Technical interview','Schedule an interview on Monday.','Interview'],
    ['QA opportunity at Example','We came across your profile.','Recruiter'],
    ['Next steps','Complete your assessment.','Assessment'],
    ['Offer of employment','Offer letter attached.','Offer'],
    ['Update','We regret to inform you that you have not been selected.','Rejection'],
    ['Thank you for applying','We have decided not to move forward with your application.','Rejection'],
    ['Interview reminder','Please bring your laptop.','Reminder'],
    ['Application confirmation','Thank you for your application. We will contact you if selected for an interview.','Applied'],
    ['Thank you for applying','We have chosen another candidate.','Rejection'],
    ['Verification code','Verify your email.','Verification'],
    ['Newsletter','Limited-time offer!','Other'],
    ['Job alert','Application received for all roles?','Other'],
    ['Application confirmation','Your application was not received.','Other'],
    ['Update','Something changed.\n> Thanks for applying','Other'],
    ['Update','We offer comprehensive benefits.','Other'],
  ];
  for (const [subject,body,want] of examples) {
    assert.equal(classifyEmail(subject,body),want,subject+' / '+body);
  }
  const draft=await parseEmail('To: jobs@example.test\nX-Unsent: 1\nSubject: Follow up\n\nChecking on my application.');
  assert.equal(draft.sender,'');
  assert.equal(draft.category,'Drafts');
  assert.deepEqual(new Set([...examples.map(row=>row[2]),draft.category]),new Set(categories));
});

test('mask common codes and link text, retain non-sensitive references and withhold unknown dates',async()=>{
  const item=await parseEmail(mail('Verification code 123456','Code: X9Y8B7\nVisit https://jobs.example.test/activate?sample=example','Date: first Tuesday\n'));
  assert.equal(item.category,'Verification');
  assert.equal(item.date,'');
  assert.equal((await parseEmail(mail('Update','Hello','Date: 31 Feb 2026 12:30:00 +0000\n'))).date,'');
  assert.doesNotMatch(JSON.stringify(item),/123456|X9Y8B7|https|activate/);
  const report=await parseEmail(mail('Application confirmation','Reference 123456. Find it at https://example.test/portal'));
  assert.match(report.body,/Reference 123456/);
  assert.doesNotMatch(report.body,/https/);
});

test('reject malformed and oversized raw or encoded inputs and incomplete or excessive MIME structures',async()=>{
  const prefix='From: '+sender+'\n';
  let deep=text+'Test';
  for (let i=0;i<8;i++) deep='Content-Type: multipart/mixed; boundary=b'+i+'\n\n--b'+i+'\n'+deep+'\n--b'+i+'--\n';
  const invalid=[
    null,[],{},'',new Uint8Array(MAX_MESSAGE_BYTES+1),'★'.repeat(MAX_MESSAGE_BYTES/2),
    'Not an email','Subject: Job offer\n\nInvitation',prefix+sample,prefix+'\n\t\n',
    prefix+'X-Mail: '+'x'.repeat(33000)+'\n\nMessage',
    prefix+'Content-Transfer-Encoding: base64\n\n?!',
    prefix+'Content-Disposition: attachment\n'+text+'Attachment',
    prefix+'Content-type: application/pdf\n\nPDF',
    prefix+'Content-type: text/plain; charset=invalid\n\nHi',
    prefix+'Content-type: multipart/mixed; boundary=a\n\n--a\n'+text+'Missing end',
    prefix+alternative(...Array(65).fill(text+'Multiple')),
    prefix+deep,prefix+text+'z'.repeat(60001),prefix+html+'<br>'.repeat(16001)+'body',
  ];
  for (const raw of invalid) await assert.rejects(parseEmail(raw));
});

test('storage validator restricts rows, nested objects, dates, content, link identifiers and total size',async()=>{
  const ok=await parseEmail(sample);
  for (const patch of [
    {id:'invalid'},{subject:null},{sender:'bad\nvalue'},{applicationId:'../other'},
    {applicationId:{}},{body:'\u202aSpoof'},{read:'false'},{body:''},{date:'2026-02-31'},
    {category:'Sent'},{receipt:{}},{category:null},
  ]) assert.throws(()=>validateInbox([{...ok,...patch}]),/Invalid inbox/);
  assert.deepEqual(validateInbox([]),[]);
  assert.throws(()=>validateInbox(Array(MAX_MESSAGES+1).fill(ok)));
  assert.throws(()=>validateInbox(Array.from({length:20},(_,i)=>({...ok,id:String(i).padStart(64,'0'),body:'a'.repeat(58000)}))),/full/);
});

test('mask codes in quoted messages without turning them into new verification requests',async()=>{
  const item=await parseEmail(mail('Update','Please review.\n> Your verification code is 123456.'));
  assert.equal(item.category,'Other');
  assert.doesNotMatch(item.body,/123456/);
});
