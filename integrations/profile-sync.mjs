// Disabled pilot boundary. No listener, SDK, default verifier, storage binding
// or outbound fetch. The server-side verifier must check a one-time signed
// login/session, including signature, nonce, expiry and revocation, before
// passing claims. Never accept identity from a client-controlled header/body.
import {vaultEnvelope,vaultLimit} from '../web/lib/profile-vault.mjs';

const tag=/^"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"$/;
function authorized(claims,audience) {
  return claims?.iss==='https://accounts.google.com' && claims.aud===audience &&
    typeof claims.sub==='string' && /^[a-zA-Z0-9_-]{1,255}$/.test(claims.sub) &&
    Number.isSafeInteger(claims.exp) && claims.exp*1000>Date.now();
}
function response(status,etag,body=null) {
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Content-Type':'application/octet-stream'};
  if(etag)headers.ETag=etag;
  return new Response(body,{status,headers});
}
async function receive(request) {
  const reader=request.body?.getReader();
  if(!reader)return;
  const data=new Uint8Array(vaultLimit);
  let size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(value.length>vaultLimit-size)return;
      data.set(value,size);size+=value.length;
    }
    const bytes=data.slice(0,size);
    if(vaultEnvelope(bytes))return bytes;
  }finally{await reader.cancel();}
}

export function profileSync({site,audience,verifySession,store}={}) {
  if(!site||new URL(site).origin!==site||!site.startsWith('https://') ||
    !audience || typeof audience!=='string'||typeof verifySession!=='function'||
    typeof store?.read!=='function'||typeof store.compareExchange!=='function')
    throw Error('Account pilot is not configured.');
  return async request=>{
    try{
      const {method,headers}=request;
      if(request.url!==site+'/profile-vault' || !['GET','PUT','DELETE'].includes(method))return response(404);
      if(headers.get('Sec-Fetch-Site')!=='same-origin' || headers.get('X-Profile-Action')!==method ||
        (method!=='GET' && headers.get('Origin')!==site))return response(403);
      const claims=await verifySession(request);
      if(!authorized(claims,audience))return response(401);
      // Consent must be server-side, scoped to the verified account. Sign-in
      // alone never allows data transfer. Deletion remains possible after opt-out.
      if(method!=='DELETE' && claims.profileSyncConsent!==true)return response(403);
      const account='google:'+claims.sub;
      // Revalidate the same signed-in subject after slow reads. The verifier
      // checks server session state without consuming or logging request data.
      const current=async()=>{
        const latest=await verifySession(request);
        return authorized(latest,audience) && 'google:'+latest.sub===account &&
          (method==='DELETE' || latest.profileSyncConsent===true);
      };
      if(method==='GET'){
        const entry=await store.read(account);
        if(!await current())return response(403);
        if(!entry)return response(404);
        if(!tag.test(entry.etag)||!vaultEnvelope(entry.bytes))return response(503);
        return response(200,entry.etag,entry.bytes);
      }
      const match=headers.get('If-Match'),create=headers.get('If-None-Match');
      const fresh=method==='PUT' && create==='*' && match===null;
      if(!fresh && (create!==null||!tag.test(match??'')))return response(428);
      let next=null;
      if(method==='PUT'){
        if(headers.get('Content-Type')!=='application/octet-stream' || headers.has('Content-Encoding'))return response(415);
        if(Number(headers.get('Content-Length'))>vaultLimit)return response(413);
        const bytes=await receive(request);
        if(!bytes)return response(400);
        next={bytes,etag:'"'+crypto.randomUUID()+'"'};
      }
      // Storage must atomically compare this account's current version with
      // match (null = absent). A stale device must re-read and review conflicts.
      if(!await current())return response(403);
      if(await store.compareExchange(account,match,next)!==true)return response(412);
      return response(204,next?.etag);
    }catch{return response(503);}
  };
}
