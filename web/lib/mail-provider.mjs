// Only the short-lived mail worker calls the provider. No inbox query can
// select an endpoint, request write access, change Tracker or grant a send.
export const authorizeEndpoint='https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
export const tokenEndpoint='https://login.microsoftonline.com/common/oauth2/v2.0/token';
export const graphMe='https://graph.microsoft.com/v1.0/me';
export const callbackPath='/mail-provider-return/';
const scopes='https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Read';
const maxBytes=1_048_576;
const deadline=180000;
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

export async function beginMail(config,selection) {
  const {email,folder,days}=selection;
  const account=accountKey(email);
  if (!config || !account || !['inbox','archive'].includes(folder) || ![1,3,7].includes(days) ||
      selection.consent!==true) stop('consent');
  const verifier=random(),state=random();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const args=new URLSearchParams({
    client_id:config.client,redirect_uri:config.redirect,response_type:'code',response_mode:'fragment',
    prompt:'select_account',scope:scopes,state,code_challenge_method:'S256',code_challenge:encode([...new Uint8Array(digest)]),
  });
  const login=Object.freeze({url:authorizeEndpoint+'?'+args});
  pending.set(login,{config,account,folder,days,verifier,state,expires:Date.now()+deadline});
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

async function request(url,options,mime=false) {
  const limit=mime ? maxBytes : 32768;
  const signal=AbortSignal.timeout(12000);
  try {
    const response=await fetch(url,{...options,signal,credentials:'omit',redirect:'error',cache:'no-store',
      referrerPolicy:'no-referrer',mode:'cors'});
    const type=response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
    if (response.status!==200 || response.redirected || response.url!==url || !response.body ||
        !(mime ? ['text/plain','message/rfc822','application/octet-stream'].includes(type) : type==='application/json')) {
      await response.body?.cancel();
      if (response.status===429) stop('limit');
      if ([400,401,403].includes(response.status)) stop('auth');
      stop();
    }
    if (Number(response.headers.get('content-length'))>limit) {
      await response.body.cancel();
      if (mime) return null;
      stop();
    }
    const reader=response.body.getReader(), bytes=new Uint8Array(limit);
    let size=0;
    try {
      for (;;) {
        const {done,value}=await reader.read();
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
  } catch (error) {
    if (signal.aborted) stop('timeout');
    stop(errorCode(error));
  }
}

function bearer(result) {
  // Dedicated SPA only. Refuse broader or persistent access, including an
  // unexpectedly returned refresh token. Treat the access token as opaque.
  const granted=typeof result?.scope==='string' ? result.scope.split(/\s+/).map(s=>s.replace(/^https:\/\/graph\.microsoft\.com\//,'')).sort() : [];
  if (granted.join(' ')!=='Mail.Read User.Read' || result.token_type!=='Bearer' ||
      typeof result.access_token!=='string' || !/^[a-zA-Z0-9._~+\/-]{1,16000}={0,2}$/.test(result.access_token) ||
      !Number.isSafeInteger(result.expires_in) || result.expires_in<=0 || 'refresh_token' in result || 'id_token' in result) stop('auth');
  return {Authorization:'Bearer '+result.access_token};
}

// Exactly one authorization attempt per in-memory challenge. The Graph
// token never leaves the worker. Never follow provider-supplied links.
export async function collectMail(login,fragment) {
  const saved=pending.get(login);
  pending.delete(login);
  if (!saved || Date.now()>=saved.expires) stop('state');
  const {config,verifier,account,folder,days,state}=saved;
  const code=readGrant(fragment,state);
  const body=new URLSearchParams({client_id:config.client,redirect_uri:config.redirect,
    grant_type:'authorization_code',code_verifier:verifier,scope:scopes,code});
  const headers=bearer(await request(tokenEndpoint,{method:'POST',body}));
  const me=await request(graphMe+'?$select=id,mail,userPrincipalName',{headers});
  if (typeof me?.id!=='string' || !/^[a-z0-9-]{8,128}$/i.test(me.id) ||
      ![me.mail,me.userPrincipalName].some(v=>accountKey(v)===account)) stop('account');
  const now=Date.now(),cutoff=now-days*86400000;
  const root=graphMe+'/mailFolders/'+folder+'/messages';
  const query=new URLSearchParams({'$select':'id,receivedDateTime,isDraft','$top':'10',
    '$filter':'receivedDateTime ge '+new Date(cutoff).toISOString(),'$orderby':'receivedDateTime desc'});
  const index=await request(root+'?'+query,{headers});
  if (!Array.isArray(index?.value)||index.value.length>10) stop();
  const ids=new Set();
  for (const item of index.value) {
    if (!item || typeof item.id!=='string' || !/^[a-zA-Z0-9_+=\/-]{1,1024}$/.test(item.id) ||
        ids.has(item.id) || item.isDraft!==false || typeof item.receivedDateTime!=='string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(item.receivedDateTime) ||
        !(Date.parse(item.receivedDateTime)>=cutoff && Date.parse(item.receivedDateTime)<=now)) stop();
    ids.add(item.id);
  }
  const items=[];
  for (const id of ids) {
    const bytes=await request(root+'/'+encodeURIComponent(id)+'/$value',{headers},true);
    if (bytes) items.push({source:'Outlook · Email '+(items.length+1),raw:bytes});
  }
  return {items,skipped:ids.size-items.length,more:!!index['@odata.nextLink']};
}
