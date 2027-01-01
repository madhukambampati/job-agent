// Import only mail the applicant explicitly selected. No mailbox, HTML
// renderer, network requests, application status changes or sending APIs.
export const categories = Object.freeze([
  'Interview','Recruiter','Assessment','Offer','Rejection','Reminder','Applied','Verification','Drafts','Other',
]);
export const MAX_MESSAGE_BYTES = 1024 * 1024;
export const MAX_MESSAGES = 200;
const maxBody = 60000, maxHeader = 32000;
const encoder = new TextEncoder();
function fail(message='Could not read this email. Choose an original .eml file with a plain text or HTML message.') {
  throw new Error(message);
}

// Keep MIME boundaries and transfer encodings in byte space until we know
// each part's charset. A browser TextDecoder("latin1") would remap C1 bytes.
function binary(bytes) {
  let text='';
  for (let i=0; i<bytes.length; i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return text;
}

function decode(raw, encoding='', charset='utf-8') {
  let octets=raw;
  if (encoding==='base64') {
    try { octets=atob(raw.replace(/[ \r\n\t]/g,'')); } catch { fail(); }
  } else if (encoding==='quoted-printable') {
    octets=raw.replace(/=\r?\n/g,'').replace(/=([\da-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
  } else if (!['','7bit','8bit','binary'].includes(encoding)) fail('Unsupported email transfer encoding.');
  try {
    const bytes=new Uint8Array(octets.length);
    for (let i=0;i<bytes.length;i++) bytes[i]=octets.charCodeAt(i);
    return new TextDecoder(charset,{fatal:true}).decode(bytes);
  } catch { fail('Could not decode the email text. Try a UTF-8 .eml file.'); }
}

function headerText(value='') {
  const text=decode(value).replace(/\?=[ \t]+(?==\?)/g,'?=');
  return clean(text.replace(/=\?([\w.-]{1,40})\?([bq])\?([^?\s]{1,2048})\?=/gi,
    (_,charset,mode,word)=>mode.toLowerCase()==='b' ? decode(word,'base64',charset)
      : decode(word.replaceAll('_',' '),'quoted-printable',charset))).replace(/\s+/g,' ');
}

function splitMessage(raw) {
  const split=raw.indexOf('\n\n');
  if (split<1 || split>maxHeader) fail('Include email headers, a blank line and the message.');
  const headers=Object.create(null);
  const lines=raw.slice(0,split).replace(/\n[ \t]+/g,' ').split('\n');
  if (lines.length>500) fail();
  for (const line of lines) {
    const colon=line.indexOf(':'), name=line.slice(0,colon).toLowerCase();
    if (colon<1 || !/^[!-9;-~]{1,128}$/.test(name)) fail();
    if (!['from','to','subject','date','message-id','x-unsent','x-gmail-labels','content-type','content-disposition',
      'content-transfer-encoding'].includes(name)) continue;
    if (Object.hasOwn(headers,name)) fail('Ambiguous email headers. Import one original message at a time.');
    headers[name]=line.slice(colon+1).trim();
  }
  return {headers,body:raw.slice(split+2)};
}

const named = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',hellip:'…'};
// Never give mail to a DOM parser. Even detached elements can load images.
// Discard attributes, comments and non-message blocks. Return text only.
function plainHtml(html) {
  const out=[];
  let skip='', i=0, tokens=0;
  while (i<html.length) {
    const start=html.indexOf('<',i);
    if (!skip) out.push(html.slice(i,start===-1 ? html.length : start));
    if (start===-1) break;
    if (++tokens>16000) fail('HTML email too complex. Try a plain text copy.');
    if (html.startsWith('<!--',start)) {
      const end=html.indexOf('-->',start+4);
      if (end===-1) break;
      i=end+3;
      continue;
    }
    if (!/[a-z/!?]/i.test(html[start+1]||'')) {
      if (!skip) out.push('<');
      i=start+1;
      continue;
    }
    let quote='';
    for (i=start+1;i<html.length;i++) {
      if (quote) { if (html[i]===quote) quote=''; }
      else if (html[i]==='"' || html[i]==="'") quote=html[i];
      else if (html[i]==='>') break;
    }
    if (i===html.length) break;
    const name=html.slice(start+1,i++).match(/^\/?[a-z0-9-]+/i)?.[0]?.toLowerCase();
    if (skip) { if (name==='/'+skip) skip=''; }
    else if (['head','style','script','title','template','iframe','noscript','svg','object'].includes(name)) skip=name;
    else if (/^\/?(?:br|p|li|div|tr|td|h[1-6]|hr|section)$/.test(name)) out.push('\n');
  }
  return out.join('').replace(/&(#x[a-f0-9]{1,6}|#\d{1,7}|[a-z]{2,10});/gi,(original,entity)=>{
    if (entity[0]!=='#') return named[entity.toLowerCase()] ?? original;
    const n=entity[1].toLowerCase()==='x' ? parseInt(entity.slice(2),16) : Number(entity.slice(1));
    return n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : '';
  });
}

function clean(s) {
  return s.replace(/\r\n?|\u2028|\u2029/g,'\n').replaceAll('\t',' ')
    .replace(/[^\P{Cc}\n]|[\p{Cf}\p{Cs}]/gu,'').replace(/\n{3,}/g,'\n\n').trim();
}

function readPart({headers,body},budget,depth=0) {
  if (++budget.count>64 || depth>6) fail('Too many email parts. Choose a simpler message.');
  const type=headers['content-type']||'text/plain', mime=type.split(';',1)[0].trim().toLowerCase();
  const disposition=headers['content-disposition']||'';
  if ((disposition && !/^inline(?:;|\s|$)/i.test(disposition)) ||
    /;\s*(?:filename|name)(?:\*\d+)?\*?\s*=/i.test(type+';'+disposition)) return null;
  if (mime.startsWith('multipart/')) {
    const match=type.match(/;\s*boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
    const boundary=match?.[1]||match?.[2];
    if (!boundary || !/^[ -~]{1,70}$/.test(boundary)) fail('Invalid email part boundary.');
    const edge='--'+boundary;
    // Search only boundary lines. Splitting every body line up front can
    // allocate a large array even for an email within the byte limit.
    let start=-1,offset=0,result=null;
    while (offset<body.length) {
      const marker=body.indexOf(edge,offset);
      if (marker<0) break;
      const end=body.indexOf('\n',marker);
      offset=end<0 ? body.length : end+1;
      if (marker && body[marker-1]!=='\n') continue;
      const tag=body.slice(marker,offset).trimEnd();
      if (tag!==edge && tag!==edge+'--') continue;
      if (start!==-1) {
        const child=readPart(splitMessage(body.slice(start,marker)),budget,depth+1);
        if (child && (!result || mime==='multipart/alternative' && child.plain)) result=child;
      }
      if (tag===edge+'--') return result;
      start=offset;
    }
    fail('Email is incomplete. Import the original message.');
  }
  if (!['text/plain','text/html'].includes(mime)) return null;
  const charset=type.match(/;\s*charset\s*=\s*"?([\w.-]{1,40})/i)?.[1];
  const decoded=decode(body,headers['content-transfer-encoding']?.toLowerCase(),charset);
  const plain=mime==='text/plain';
  const text=clean(plain ? decoded : plainHtml(decoded));
  return text ? {plain,text} : null;
}

function parseDate(value='') {
  // Never substitute the import time, normalize invalid dates into another
  // month, or assume the applicant's timezone.
  if (value.length>128) return '';
  const text=value.replace(/\([a-z]{2,6}\)$/i,'').trimEnd();
  const rfc=text.match(/^(?:[a-z]{3},\s*)?(\d{1,2})\s+([a-z]{3})\s+(\d{4})\s+(\d\d?:\d\d(?::\d\d)?)\s+(GMT|UTC|[+-]\d\d:?\d\d)$/i);
  const iso=text.match(/^(\d{4})-(\d\d)-(\d\d)T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/);
  if (!rfc && !iso) return '';
  const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const year=Number(rfc ? rfc[3] : iso[1]), day=Number(rfc ? rfc[1] : iso[3]);
  const month=rfc ? months.indexOf(rfc[2].toLowerCase())+1 : Number(iso[2]);
  if (month<1 || month>12 || day<1 || day>new Date(Date.UTC(year,month,0)).getUTCDate()) return '';
  const time=Date.parse(text);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

// Exclude quoted history from both category and job suggestions. Keep
// the complete text for the applicant's review and code masking.
export function replyText(body) {
  return body.slice(0,6000).split(/^[ \t]*(?:>|On [^\n]{1,300} wrote:|-{2,}[ \t]*(?:original|forwarded) message|From:[^\n]*\n[ \t]*Sent:)/im,1)[0];
}

const verificationCue=/\b(?:verification code|verify (?:your )?(?:email|account|identity)|confirm your email|security code|one[- ]time (?:password|code|passcode)|otp|reset your password|sign[- ]in code)\b/;
// Labels are user-editable suggestions. Never turn a sender's words into
// verified employer evidence. Avoid classifying quoted threads as new mail.
export function classifyEmail(subject, body, sender='') {
  const reply=replyText(body), s=(subject+'\n'+reply).toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ');
  const kind=mailKind(subject,reply,sender);
  if (['Verification','Rejection',''].includes(kind)) return kind||'Other';
  if (/\b(?:reminder|follow[- ]up due|don't forget|due tomorrow|deadline approaching)\b/.test(s)) return 'Reminder';
  if (/\b(?:not (?:yet )?(?:been )?(?:received|submitted|complete)|didn't receive|haven't received|did not receive)\b/.test(s) ||
    /\b(?:failed to submit|could not (?:be )?submit(?:ted)?|submission failed|application (?:is )?(?:incomplete|pending|failed)|finish (?:your )?application)\b/.test(s))
    return 'Other';
  return kind==='Reply' ? 'Other' : kind;
}

// The Gmail script carries the same function, word for word. A test compares them.
function mailKind(subject, reply, sender) {
  const flat = value => value.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim(), title = flat(subject), text = title + '. ' + flat(reply);
  if (/\b(?:verification code|verify (?:your )?(?:email|account|identity)|confirm your email|security code|one[- ]time (?:password|code|passcode)|otp|reset your password|sign[- ]in code)\b/.test(text)) return 'Verification';
  if (/\b(?:job (?:alerts?|digest)|recommended jobs|new jobs|newsletter|webinar|limited[- ]time offer|promotional offer|special offer|save \d+%|unsubscribe from (?:job|all))\b/.test(text)) return '';
  if (/\bregret to inform\b|\bapplication (?:was )?(?:rejected|unsuccessful|declined)\b|\b(?:was|were|been) (?:not successful|unsuccessful)\b|\bnot (?:been )?(?:successful (?:on|at|in) this|selected|shortlisted|moving forward|proceeding|invited for an interview)\b/.test(text) ||
    /\b(?:not to|will not|won't|unable to|not able to|cannot|can't) (?:be )?(?:mov(?:e|ing)|proceed(?:ing)?|progress(?:ing)?|continu(?:e|ing)|tak(?:e|ing) your application|offer|extend an offer)\b/.test(text) ||
    /\b(?:pursue|(?:proceed(?:ing)?|continu(?:e|ing)) with|mov(?:e|ing) forward with|go(?:ing)? with|went with|selected|chosen|hired) (?:(?:other|another|a different) (?:candidates?|applicants?)|(?:candidates?|applicants?|someone) (?:who|whose))\b/.test(text) ||
    /\b(?:have|already) filled (?:this|the|that)\b|\b(?:position|role|opening|vacancy) (?:has (?:now |already |since )?been|was|is)(?: now| already)? (?:filled|closed|cancelled|canceled)\b|\bunfortunately\b[^.!?]{0,160}\b(?:application|candida\w+|position|role|applicants?)\b|\bno longer (?:considering|under consideration|accepting)\b/.test(text)) return 'Rejection';
  // Receipts often describe what may happen later. Only a plain statement counts.
  const now = text.split(/(?<=[.!?])\s+/).filter(line => !/\b(?:if (?:you|your|we|there|selected|shortlisted|the|a)|should (?:you|your|we|there)|in the event|only (?:selected|shortlisted))\b/.test(line)).join(' ');
  // The subject of an answer repeats the earlier mail, so it is no receipt by itself.
  const receipt = /\b(?:thank(?:s| you) for (?:applying|(?:submitting )?your application|your interest)|received your application|application (?:confirmation|receipt)|your application (?:to|for|with) [^.!?]{2,80} (?:is in|was received|has been received)|confirm that we have your (?:application|resume)|application (?:for [^.!?]{2,120}? )?(?:has been |was |is )?(?:successfully )?(?:submitted|received))\b/.test(/^(?:re|fwd?|aw): /.test(title) ? flat(reply) : text);
  if (/\b(?:offer letter|job offer|employment offer|offer of employment|extend (?:you )?an offer|(?:pleased|excited|delighted|happy|thrilled|glad|like) to offer you|offer you (?:the |a |an )?(?:role|position|job))\b/.test(now)) return 'Offer';
  if (/\b(?:(?:coding|skills|technical|programming|aptitude|online) (?:test|challenge|exercise|assessment)|take[- ]home (?:test|exercise|assignment|task)|(?:complete (?:an?|the|this|your|our)|your|online) (?:online |technical |short )?assessment|assessment (?:test|invitation|link|request))\b/.test(now)) return 'Assessment';
  if (/\b(?:interview (?:request|schedule|invitation|confirmation|availability|has been|is (?:scheduled|confirmed|booked))|(?:schedule|scheduling|confirm|book|arrange|set up|setting up) (?:an? |your )?(?:[\w-]+ ){0,2}(?:interview|screen|call|chat)|(?:invited|invite you|like you|bring you in|you in) (?:to|for) (?:an? )?(?:[\w-]+ )?(?:interview|phone screen)|\d+[- ]minute (?:[\w-]+ )?(?:interview|call|chat|phone screen)|(?:phone|recruiter) screen|your availability)\b/.test(now) ||
    /\b(?:move|reschedule|change) (?:your|our|the) interview\b|\b(?:would you have|do you have|are you (?:free|available)|when (?:are you|would you be) (?:free|available)|could we|can we)\b[^.!?]{0,80}\b(?:to (?:talk|chat|speak|meet|connect)|for (?:an? )?(?:(?:quick|short|brief) )?(?:call|chat|interview))\b/.test(now) ||
    /^(?:re: |fwd: )*(?:invitation: )?(?:your |technical |phone |video |final |onsite )*interview\b(?! (?:tips|questions|advice|guide|coaching|prep\w*|practice|course))/.test(title)) return 'Interview';
  if (receipt) return 'Applied';
  if (/\b(?:(?:i'm|i am|as) an? [\w -]{0,30}recruiter|i (?:recruit|work in (?:recruiting|talent acquisition))|talent (?:acquisition|partner)|(?:came across|found|saw|liked) your (?:profile|resume)|your (?:profile|background) looks like|open to (?:a|new)|opportunity (?:at|with)|discuss (?:a |an |the )?(?:role|position|opportunity))\b/.test(now) ||
    /\b(?:recruiter|recruiting|talent (?:acquisition|partner))\b/.test(sender.toLowerCase()) || /\b(?:from|with|at) [\w ]{2,40} recruiting\b/.test(now)) return 'Recruiter';
  return 'Reply';
}

// No mail links or active HTML. Mask common verification codes as a further
// precaution. Applicants should review the preview before storing any mail.
function redact(text,verification) {
  const value=text.replace(/\b(?:https?:\/\/|www\.)[^\s<>]+/gi,'[link removed]');
  return verification ? value.replace(/\b\d(?:[ -]?\d){3,9}\b/g,'[code removed]')
    .replace(/(\b(?:code|otp|passcode|pin)(?: is)?[: ]+)(?!removed\])[a-z0-9-]{4,20}\b/gi,'$1[code removed]') : value;
}

// Provider metadata stays in memory until the applicant chooses specific
// messages. Never render active links, HTML, control characters or known OTPs.
const line=value=>clean(value).replace(/\s+/g,' ');
export function previewHeaders(subject,sender) {
  const title=line(subject), from=line(sender);
  const verification=classifyEmail(title,'',from)==='Verification';
  return {subject:redact(title,verification),sender:redact(from,verification)};
}

// Compare the selected, unredacted Graph headers to the original MIME
// envelope. Do not trust a display name, a masked code or the request URL
// alone. This verifies a preview match only. It cannot authenticate the sender.
function checkSelection(headers,title,expected) {
  const mailbox=headers.from?.match(/^(?:[^<>@]*<([^<>]+)>|([^\s,<>]+))$/);
  const address=mailbox?.[1]??mailbox?.[2];
  if (!address || address.toLowerCase()!==expected.email ||
      !headers['message-id'] || headers['message-id']!==expected.internetMessageId ||
      title!==line(expected.subject)) fail();
}

export async function parseEmail(raw,expected=undefined) {
  if (typeof raw==='string' && raw.length>MAX_MESSAGE_BYTES) fail('Choose an email up to 1 MiB.');
  const bytes=typeof raw==='string' ? encoder.encode(raw) : raw;
  if (!(bytes instanceof Uint8Array) || !bytes.length) fail();
  if (bytes.length>MAX_MESSAGE_BYTES) fail('Choose an email up to 1 MiB.');
  const source=binary(bytes).replace(/^\xef\xbb\xbf/,'').replace(/\r\n?/g,'\n');
  const message=splitMessage(source), h=message.headers;
  const draft=h['x-unsent']==='1' || /(?:^|,)\s*drafts?\s*(?:,|$)/i.test(h['x-gmail-labels']||'');
  const from=headerText(h.from), title=headerText(h.subject);
  if (expected) checkSelection(h,title,expected);
  if (!from && !(draft && h.to)) fail('Include a From header with the original email.');
  const part=readPart(message,{count:0});
  if (!part) fail('No readable message body. Attachments, images and encrypted mail are unsupported.');
  const label=classifyEmail(title,part.text,from);
  const verification=label==='Verification';
  const sender=redact(from,verification), subject=redact(title,verification);
  const body=redact(part.text,verification||verificationCue.test(part.text.toLowerCase().replace(/\s+/g,' ')));
  const date=parseDate(h.date);
  if (sender.length>512 || subject.length>1024 || body.length>maxBody) fail('Message too long. Choose a shorter email.');
  const data=encoder.encode(JSON.stringify([sender,subject,date,body,draft]));
  const digest=await crypto.subtle.digest('SHA-256',data);
  const id=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return {id, sender, subject, body, date, category:draft ? 'Drafts' : label, applicationId:'', read:false};
}

const keys=['id','sender','subject','body','date','category','applicationId','read'];
const safeLine = (text,limit)=>typeof text==='string' && text.length<=limit && !/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(text);
export function validateInbox(value) {
  if (!Array.isArray(value) || value.length>MAX_MESSAGES) fail('Inbox can hold up to '+MAX_MESSAGES+' messages.');
  const ids=new Set();
  let size=0;
  for (const row of value) {
    if (!row || Object.keys(row).length!==keys.length || !keys.every(key=>Object.hasOwn(row,key)) ||
      typeof row.id!=='string' || !/^[a-f0-9]{64}$/.test(row.id) ||
      !safeLine(row.sender,512) || !safeLine(row.subject,1024) ||
      typeof row.body!=='string' || row.body.length>maxBody || !row.body.trim() || row.body!==clean(row.body) ||
      typeof row.applicationId!=='string' || !/^[\w.:-]{0,128}$/.test(row.applicationId) ||
      !safeLine(row.date,24) || (row.date && (!Number.isFinite(Date.parse(row.date)) ||
        new Date(row.date).toISOString()!==row.date)) || typeof row.read!=='boolean' ||
      !categories.includes(row.category)) fail('Invalid inbox record.');
    if (ids.has(row.id)) fail('This email is already in the inbox.');
    ids.add(row.id);
    size+=JSON.stringify(row).length+1;
    if (size>1000000) fail('Inbox is full. Export or delete older messages before adding more.');
  }
  return value;
}
