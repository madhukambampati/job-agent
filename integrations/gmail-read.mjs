// Pilot adapter only. No client registration, consent screen, public import
// or background task. Call once inside a short-lived isolated worker after a
// separate, verified OAuth flow. No refresh token, token persistence or sends.
import {gmailRead,mailReadMs} from '../web/lib/mail-provider.mjs';
import {MAX_MESSAGE_BYTES,parseEmail,previewHeaders} from '../web/lib/inbox.mjs';

export const gmailScope='https://www.googleapis.com/auth/gmail.readonly';
const selections=new WeakMap();
const emailKey=s=>typeof s==='string' && s.length<=254 && /^[^\s<>@\p{C}]+@[^\s<>@\p{C}]+\.[^\s<>@\p{C}]+$/u.test(s)?s.toLowerCase():'';
function check(pass,code='invalid'){if(!pass)throw Error(code);}
function eligible(row,id,from,to){
  return row?.id===id && Array.isArray(row.labelIds) && row.labelIds.includes('INBOX') &&
    !row.labelIds.some(x=>['SPAM','TRASH','DRAFT','SENT'].includes(x)) &&
    typeof row.internalDate==='string' && /^\d{13}$/.test(row.internalDate) &&
    +row.internalDate>=from && +row.internalDate<=to;
}
function selectedHeaders(row){
  const headers=row?.payload?.headers;
  if(!Array.isArray(headers)||headers.length>20)return;
  const one=name=>{
    const matches=headers.filter(h=>typeof h?.name==='string'&&h.name.toLowerCase()===name);
    const s=matches[0]?.value;
    return matches.length===1 && typeof s==='string' && s.length<=1024 && !/[\r\n]/.test(s)?s:'';
  };
  const sender=one('from'),subject=one('subject'),internetMessageId=one('message-id');
  const from=sender.match(/^(?:[^<>@]*<([^<>]+)>|([^\s,<>]+))$/);
  const email=emailKey(from?.[1]??from?.[2]);
  if(!email||!subject||!/^<[^<>\s@]+@[^<>\s@]+>$/.test(internetMessageId))return;
  return {sender,subject,email,internetMessageId};
}
export async function listGmail(auth,{account,days,consent}){
  const now=Date.now(),expected=emailKey(account);
  check(consent===true && expected && [1,3,7].includes(days),'consent');
  check(auth?.scope===gmailScope && auth.token_type==='Bearer' && !('refresh_token' in auth) &&
    typeof auth.access_token==='string' && /^[a-zA-Z0-9._~+/-]{1,16000}={0,2}$/.test(auth.access_token) &&
    Number.isSafeInteger(auth.expiresAt) && auth.expiresAt>now && auth.expiresAt<=now+3600000,'auth');
  const grant={headers:{Authorization:'Bearer '+auth.access_token},expires:auth.expiresAt};
  const current=await gmailRead('profile',grant,now);
  check(emailKey(current?.emailAddress)===expected,'account');
  const cutoff=now-days*86400000;
  const query=new URLSearchParams({labelIds:'INBOX',maxResults:'10',q:'after:'+Math.floor(cutoff/1000),fields:'messages/id,nextPageToken'});
  const page=await gmailRead('messages?'+query,grant,now);
  const rows=page?.messages??[];
  check(page && typeof page==='object' && !Array.isArray(page) && Array.isArray(rows)&&rows.length<=10);
  const choices=[],previews=[],seen=new Set();
  for(const row of rows){
    const id=row?.id;
    check(typeof id==='string' && /^[a-f0-9]{1,64}$/.test(id) && !seen.has(id));
    seen.add(id);
    const fields='id,labelIds,internalDate,payload/headers';
    const query=new URLSearchParams({format:'metadata',fields});
    for(const name of ['From','Subject','Message-ID'])query.append('metadataHeaders',name);
    const item=await gmailRead('messages/'+id+'?'+query,grant,now);
    const headers=selectedHeaders(item);
    if(!eligible(item,id,cutoff,now)||!headers)continue;
    choices.push({...headers,id,time:+item.internalDate});
    previews.push({...previewHeaders(headers.subject,headers.sender),date:new Date(+item.internalDate).toISOString()});
  }
  const result={previews,more:!!page.nextPageToken,skipped:rows.length-choices.length};
  if(choices.length)selections.set(result,{grant,choices,now,more:result.more});
  return result;
}
export async function readGmailSelection(list,indexes){
  const saved=selections.get(list);
  selections.delete(list);
  check(saved,'state');
  const {grant,choices,now,more}=saved;
  check(Array.isArray(indexes)&&indexes.length>0 && indexes.length<=10,'consent');
  const selected=Array.from(indexes);
  check(new Set(selected).size===selected.length && selected.every(n=>Number.isSafeInteger(n)&&n>=0&&n<choices.length),'consent');
  const items=[];
  for(const n of selected){
    const choice=choices[n];
    const query=new URLSearchParams({format:'raw',fields:'id,labelIds,internalDate,raw'});
    const item=await gmailRead('messages/'+choice.id+'?'+query,grant,now,true);
    if(!eligible(item,choice.id,choice.time,choice.time) || typeof item.raw!=='string' ||
        item.raw.length>4*Math.ceil(MAX_MESSAGE_BYTES/3) || !/^[a-zA-Z0-9_-]+={0,2}$/.test(item.raw))continue;
    let bytes;
    try {
      bytes=Uint8Array.from(atob(item.raw.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
      const message=await parseEmail(bytes,choice);
      if(message.category!=='Drafts')items.push(message);
    }catch{/* A changed MIME envelope is skipped, never counted as a saved reply. */}
    finally{bytes?.fill(0);}
  }
  check(now<=Date.now() && Date.now()<Math.min(now+mailReadMs,grant.expires),'timeout');
  return {items,more,skipped:selected.length-items.length};
}
