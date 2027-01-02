// Only the short-lived mail worker calls the provider. No inbox query can
// select an endpoint, request write access, change Tracker or grant a send.
import {MAX_MESSAGE_BYTES,parseEmail,previewHeaders} from './inbox.mjs';
export const authorizeEndpoint='https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
export const tokenEndpoint='https://login.microsoftonline.com/common/oauth2/v2.0/token';
export const graphMe='https://graph.microsoft.com/v1.0/me';
export const callbackPath='/mail-provider-return/';
const scopes='https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Read';
const deadline=180000;
function currentWindow(saved) {
  const now=Date.now();
  return saved && now>=saved.issuedAt && now-saved.issuedAt<deadline;
}
export const mailReadMs=90_000;
export const messages=Object.freeze({
  consent:'Allow one read and choose a folder, time range and expected email address.',
  denied:'Microsoft sign-in was cancelled or denied. No messages imported.',
  state:'Could not verify this sign-in. Close the sign-in window and try again.',
  auth:'Sign-in or read permissions could not be verified. Check the app registration.',
  account:'The signed-in Microsoft account did not match your address. No mail was read.',
  timeout:'The Outlook request timed out. Try again or import an .eml file.',
  network:'Outlook could not be reached. Try again or import an .eml file.',
  invalid:'Unexpected response from Outlook. No messages imported.',
  limit:'Microsoft has limited requests. Wait before trying again.',
  expired:'Your Microsoft access expired. Start a new read or choose exported .eml files.',
  unavailable:'Outlook is temporarily unavailable. Try later or choose exported .eml files.',
  permission:'Microsoft blocked this mailbox read. Check with your organization or import exported .eml files.',
});
function stop(code='invalid') { throw new Error(code); }
export function errorCode(error) {
  return error instanceof Error && Object.hasOwn(messages,error.message) ? error.message : 'network';
}

export function mailConfig(client,site,origin) {
  if (typeof client!=='string'|| !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(client) ||
      /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(client) || typeof site!=='string' || !site.startsWith('https://') ||
      site!==origin || typeof URL.canParse!=='function' || !URL.canParse(site) || new URL(site).origin!==site || new URL(site).port) return;
  return Object.freeze({client,redirect:site+callbackPath});
}
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const accountKey=email=>typeof email==='string' && email.length<=254 &&
  /^[^@\s\p{Cc}\p{Cf}<>]+@[^@\s\p{Cc}\p{Cf}<>]+\.[^@\s\p{Cc}\p{Cf}<>]+$/u.test(email) ? email.toLowerCase() : '';
const pending=new WeakMap();
const selections=new WeakMap();

export async function beginMail(config,selection) {
  const {email,folder,days,count=10}=selection;
  const account=accountKey(email);
  if (!config || !account || !['inbox','archive'].includes(folder) || ![1,3,7].includes(days) ||
      ![10,20,30].includes(count) || selection.consent!==true) stop('consent');
  const verifier=random(),state=random();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const args=new URLSearchParams({
    client_id:config.client,redirect_uri:config.redirect,response_type:'code',response_mode:'fragment',
    prompt:'select_account',scope:scopes,state,code_challenge_method:'S256',code_challenge:encode([...new Uint8Array(digest)]),
  });
  const login=Object.freeze({url:authorizeEndpoint+'?'+args});
  pending.set(login,{config,account,folder,days,count,verifier,state,issuedAt:Date.now()});
  return login;
}

function readGrant(fragment,state) {
  if (typeof fragment!=='string' || !fragment.startsWith('#') || fragment.length>16384) stop('state');
  const fields=new URLSearchParams(fragment.slice(1));
  if (fields.getAll('state').length!==1 || fields.get('state')!==state) stop('state');
  if (fields.has('error')) stop('denied');
  if (fields.getAll('code').length!==1 || !/^[!-~]{1,8192}$/.test(fields.get('code')) ||
      [...fields.keys()].some(field=>!['state','code','session_state'].includes(field))) stop('state');
  return fields.get('code');
}

async function request(url,options,remaining,mime=false,encodedMail=false) {
  const limit=mime ? MAX_MESSAGE_BYTES : encodedMail ? 4*Math.ceil(MAX_MESSAGE_BYTES/3)+4096 : 32768;
  // AbortSignal.timeout counts active time only. If a tab or worker was
  // suspended, never accept a late response just because its timer paused.
  const started=Date.now(),budget=Math.min(12000,remaining);
  const signal=AbortSignal.timeout(budget);
  const expired=()=>{
    const elapsed=Date.now()-started;
    return signal.aborted || elapsed<0 || elapsed>=budget;
  };
  let bytes;
  async function readResponse() {
    const response=await fetch(url,{...options,signal,credentials:'omit',redirect:'error',cache:'no-store',
      referrerPolicy:'no-referrer',mode:'cors'});
    if (expired()) {
      await response.body?.cancel();
      stop('timeout');
    }
    const type=response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
    if (response.status!==200 || response.redirected || response.url!==url || !response.body ||
        !(mime ? ['text/plain','message/rfc822','application/octet-stream'].includes(type) : type==='application/json')) {
      await response.body?.cancel();
      if (mime && [404,410].includes(response.status)) return null;
      if (response.status===429) stop('limit');
      if (response.status>=500) stop('unavailable');
      if (url!==tokenEndpoint && response.status===401) stop('expired');
      if (url!==tokenEndpoint && response.status===403) stop('permission');
      if ([400,401,403].includes(response.status)) stop('auth');
      stop();
    }
    if (Number(response.headers.get('content-length'))>limit) {
      await response.body.cancel();
      if (mime) return null;
      stop();
    }
    const reader=response.body.getReader();
    bytes=new Uint8Array(limit);
    let size=0;
    try {
      for (;;) {
        const {done,value}=await reader.read();
        if (expired()) stop('timeout');
        if (done) break;
        if (size+value.length>limit) {
          if (mime) return null;
          stop();
        }
        bytes.set(value,size);size+=value.length;
      }
    } finally {await reader.cancel();}
    if (mime) return size ? bytes.slice(0,size) : null;
    try {return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));}
    catch {stop();}
  }
  try {
    const data=await readResponse();
    if (expired()) {
      if (mime) data?.fill(0);
      stop('timeout');
    }
    return data;
  } catch (error) {
    if (expired()) stop('timeout');
    stop(errorCode(error));
  } finally {
    bytes?.fill(0);
  }
}

function bearer(result,requestedAt) {
  // Dedicated SPA only. Refuse broader or persistent access, including an
  // unexpectedly returned refresh token. Treat the access token as opaque.
  const granted=typeof result?.scope==='string' ? result.scope.split(/\s+/).map(s=>s.replace(/^https:\/\/graph\.microsoft\.com\//,'')).sort() : [];
  if (granted.join(' ')!=='Mail.Read User.Read' || result.token_type!=='Bearer' ||
      typeof result.access_token!=='string' || !/^[a-zA-Z0-9._~+\/-]{1,16000}={0,2}$/.test(result.access_token) ||
      !Number.isSafeInteger(result.expires_in) || result.expires_in<=0 || 'refresh_token' in result || 'id_token' in result) stop('auth');
  return {headers:{Authorization:'Bearer '+result.access_token},
    expires:requestedAt+Math.min(result.expires_in,3600)*1000};
}

// Page timers can be delayed by tab suspension. Count time in the worker
// queue against the same 90 seconds and fail closed on clock rollback.
function remainingReadMs(startedAt,grant) {
  const now=Date.now();
  if (!Number.isSafeInteger(startedAt) || now<startedAt || now-startedAt>=mailReadMs) stop('timeout');
  if (grant && now>=grant.expires) stop('expired');
  return mailReadMs-(now-startedAt);
}

// Only the isolated, opt-in Gmail adapter can use this transport. One GET,
// fixed host, original deadline, no redirects, refresh, cookies or body logs.
export async function gmailRead(path,grant,startedAt,encodedMail=false) {
  if (!/^profile$|^messages(?:\/[a-f0-9]{1,64})?\?[A-Za-z0-9%&=+_-]+$/.test(path)) stop();
  const url='https://gmail.googleapis.com/gmail/v1/users/me/'+path;
  const result=await request(url,{headers:grant.headers},remainingReadMs(startedAt,grant),false,encodedMail);
  remainingReadMs(startedAt,grant);
  return result;
}

async function graph(url,grant,startedAt,mime=false) {
  const data=await request(url,{headers:grant.headers},remainingReadMs(startedAt,grant),mime);
  try {remainingReadMs(startedAt,grant);}
  catch(error) {
    if (mime) data?.fill(0);
    throw error;
  }
  return data;
}

// Microsoft supplies the entire continuation URL. Reuse it only if the
// endpoint and every approved option remain identical. Never build a URL
// from a cursor, follow a redirect or let a provider expand the window.
function continuation(url,root,query) {
  if (typeof url!=='string' || url.length>4096 || !url.startsWith(root+'?') ||
      !URL.canParse(url) || url.includes('#') || new URL(url).href!==url) return;
  const params=new URL(url).searchParams;
  if (params.size!==query.size+1) return;
  for (const [key,value] of query)
    if (params.getAll(key).length!==1 || params.get(key)!==value) return;
  if (/^\d{1,12}$/.test(params.get('$skip')??'') ||
      /^[!-~]{1,2048}$/.test(params.get('$skiptoken')??'')) return url;
}

// Exactly one sign-in and header scan per in-memory challenge. Only display
// text and received times are exposed. Opaque item IDs stay in the worker.

export async function collectMail(login,fragment,startedAt=Date.now()) {
  const saved=pending.get(login);
  pending.delete(login);
  if (!currentWindow(saved)) stop('state');
  const {config,verifier,account,folder,days,state,count}=saved;
  const code=readGrant(fragment,state);
  const body=new URLSearchParams({client_id:config.client,redirect_uri:config.redirect,
    grant_type:'authorization_code',code_verifier:verifier,scope:scopes,code});
  const requestedAt=Date.now();
  const grant=bearer(await request(tokenEndpoint,{method:'POST',body},remainingReadMs(startedAt)),requestedAt);
  const me=await graph(graphMe+'?$select=id,mail,userPrincipalName',grant,startedAt);
  if (typeof me?.id!=='string' || !/^[a-z0-9-]{8,128}$/i.test(me.id) ||
      ![me.mail,me.userPrincipalName].some(v=>accountKey(v)===account)) stop('account');
  const now=Date.now(),cutoff=now-days*86400000;
  const root=graphMe+'/mailFolders/'+folder+'/messages';
  const query=new URLSearchParams({'$select':'id,receivedDateTime,isDraft,subject,from,internetMessageId','$top':'10',
    '$filter':'receivedDateTime ge '+new Date(cutoff).toISOString()+' and receivedDateTime le '+new Date(now).toISOString(),
    '$orderby':'receivedDateTime desc'});
  const previews=[],choices=[],ids=new Set(),visited=new Set();
  let page=root+'?'+query, last=now, more=false;
  while(page && visited.size<3 && ids.size+10<=count && !visited.has(page)){
    visited.add(page);
    const index=await graph(page,grant,startedAt);
    if (!Array.isArray(index?.value)||index.value.length>10) stop();
    for(const item of index.value){
      const time=typeof item?.receivedDateTime==='string'?Date.parse(item.receivedDateTime):NaN;
      const subject=item?.subject??'',from=item?.from?.emailAddress;
      const name=from?.name??'',email=from?.address??'';
      if (!item || typeof item.id!=='string' || !/^[a-zA-Z0-9_+=\/-]{1,1024}$/.test(item.id) ||
          ids.has(item.id) || item.isDraft!==false || !(time>=cutoff && time<=last) ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(item.receivedDateTime) ||
          new Date(time).toISOString().slice(0,19)!==item.receivedDateTime.slice(0,19) ||
          typeof subject!=='string'||subject.length>1024 || typeof name!=='string'||name.length>512 ||
          typeof email!=='string'||email.length>512) stop();
      last=time;
      ids.add(item.id);
      // Preserve the pairing in the worker. A missing sender address or
      // Internet Message-ID cannot be checked against the selected MIME.
      const {internetMessageId}=item, address=accountKey(email);
      if (!address || typeof internetMessageId!=='string' || internetMessageId.length>1024 ||
          !/^<[^<>\s@\p{Cc}\p{Cf}]+@[^<>\s@\p{Cc}\p{Cf}]+>$/u.test(internetMessageId)) continue;
      choices.push({id:item.id,internetMessageId,email:address,subject});
      const sender=name ? name+' <'+email+'>' : email;
      previews.push({...previewHeaders(subject,sender),date:new Date(time).toISOString()});
    }
    more=!!index['@odata.nextLink'];
    page=continuation(index['@odata.nextLink'],root,query);
  }
  remainingReadMs(startedAt,grant);
  const result={previews,more,skipped:ids.size-previews.length};
  if (choices.length) selections.set(result,{grant,root,choices,issuedAt:Date.now()});
  return result;
}

// Consume one explicit selection of up to ten unique positions in the
// worker's list. Nothing from the UI can supply an item ID or URL.
export async function collectSelected(list,indexes,startedAt=Date.now()) {
  const saved=selections.get(list);
  selections.delete(list);
  if (!currentWindow(saved)) stop('state');
  const {grant,root,choices}=saved;
  if(!Array.isArray(indexes)||!indexes.length||indexes.length>10)stop('consent');
  // The authorized set cannot grow or change while earlier reads are pending.
  const approved=Array.from(indexes);
  if(approved.length!==indexes.length||new Set(approved).size!==approved.length||
      !approved.every(n=>Number.isSafeInteger(n)&&n>=0&&n<choices.length))stop('consent');
  const items=[];
  for (const index of approved) {
    const selected=choices[index];
    const bytes=await graph(root+'/'+encodeURIComponent(selected.id)+'/$value',grant,startedAt,true);
    if (!bytes) continue;
    // Keep raw headers, HTML, attachments and discarded parts in this
    // short-lived worker. Only local text previews reach the page.
    try {
      const message=await parseEmail(bytes,selected);
      if(message.category!=='Drafts')items.push(message);
    } catch { /* Include malformed or unsupported messages in the skipped count. */ }
    finally { bytes.fill(0); }
  }
  // MIME parsing is asynchronous. Discard the whole batch if time ran out.
  remainingReadMs(startedAt,grant);
  return {items,skipped:approved.length-items.length,more:list.more};
}
