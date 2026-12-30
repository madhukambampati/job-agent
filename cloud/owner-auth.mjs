// Optional owner authentication. The public app never needs GitHub or a session.
// This flow can mint the same device key as an invitation, never an application.
const callbackPath = '/cloud/owner/callback';
const cookieName = '__Host-afy-owner';
const startTTL = 300, finishTTL = 60, hourlyLimit = 20;
const headers = {'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const error = (status,message) => Response.json({error:message},{status,headers});
const cookie = (value,seconds,sameSite) =>
  cookieName+'='+value+'; Secure; HttpOnly; Path=/; SameSite='+sameSite+'; Max-Age='+seconds;
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const nonce = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const hash = async text => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));

function browserNonce(request) {
  const entries = (request.headers.get('cookie') ?? '').split(';').map(item=>item.trim())
    .filter(item=>item.startsWith(cookieName+'='));
  const value = entries[0]?.slice(cookieName.length+1);
  return entries.length===1 && /^[\w-]{43}$/.test(value) ? value : '';
}

// Store only short-lived hashes and rate counters. The transaction consumes
// each challenge before contacting GitHub and each grant before device creation.
async function tickets(storage,change) {
  return storage.transaction(async tx=>{
    const now = Date.now();
    const data = await tx.get('owner:sign-in') ?? {starts:[],pending:[],grants:[]};
    data.starts = data.starts.filter(at=>at>now-3_600_000);
    data.pending = data.pending.filter(item=>item.until>now);
    data.grants = data.grants.filter(item=>item.until>now);
    if (!change(data,now)) return false;
    await tx.put('owner:sign-in',data);
    return true;
  });
}

function consume(list,key) {
  const index = list.findIndex(item=>item.key===key);
  if (index<0) return false;
  list.splice(index,1);
  return true;
}

async function githubOwner(env,code,verifier) {
  const options = {redirect:'error',signal:AbortSignal.timeout(10_000)};
  const token = await fetch('https://github.com/login/oauth/access_token',{
    ...options,method:'POST',headers:{accept:'application/json'},
    body:new URLSearchParams({
      client_id:env.OWNER_GITHUB_CLIENT_ID,client_secret:env.OWNER_GITHUB_CLIENT_SECRET,
      redirect_uri:env.OWNER_ORIGIN+callbackPath,code,code_verifier:verifier
    })
  });
  if (!token.ok) return false;
  const {access_token,scope,token_type} = await token.json();
  // Use a dedicated OAuth App. Reject even a prior grant of broader scopes.
  if (scope!=='' || token_type!=='bearer' || typeof access_token!=='string' || !access_token) return false;
  const account = await fetch('https://api.github.com/user',{
    ...options,headers:{accept:'application/vnd.github+json',authorization:'Bearer '+access_token,
      'user-agent':'AspirantsForYou'}
  });
  if (!account.ok) return false;
  const {id} = await account.json();
  return Number.isSafeInteger(id) && String(id)===env.OWNER_GITHUB_ID;
}

export async function ownerSignIn(request,env,storage,addDevice) {
  const url = new URL(request.url);
  const site = env.OWNER_ORIGIN, client = env.OWNER_GITHUB_CLIENT_ID, owner = env.OWNER_GITHUB_ID;
  if (url.protocol!=='https:' || site!==url.origin || !/^[1-9]\d{0,15}$/.test(owner ?? '') ||
      !Number.isSafeInteger(Number(owner)) || !/^[\w.-]{6,100}$/.test(client ?? '') ||
      !env.OWNER_GITHUB_CLIENT_SECRET?.trim()) return error(404,'Owner sign-in is unavailable.');
  const callback = url.pathname===callbackPath && request.method==='GET';
  const redirect = grant => new Response(null,{status:303,headers:{
    ...headers,location:site+'/profile/#owner-'+(grant?'verified':'failed'),
    ...(grant && {'set-cookie':cookie(grant,finishTTL,'Strict')})
  }});
  // A grant from a previous deployment or another account cannot be redeemed.
  const bound = (...parts) => hash(JSON.stringify([site,client,owner,...parts]));
  try {
    if (callback) {
      const params = url.searchParams, state = params.get('state'), verifier = browserNonce(request);
      if (!verifier || params.getAll('state').length!==1 || !/^[\w-]{43}$/.test(state)) return redirect();
      const key = await bound('start',state,verifier);
      if (!await tickets(storage,data=>consume(data.pending,key))) return redirect();
      const code = params.get('code');
      if (params.has('error') || params.getAll('code').length!==1 || !/^[\w-]{1,256}$/.test(code) ||
          !await githubOwner(env,code,verifier)) return redirect();
      const grant = nonce(), grantKey = await bound('finish',grant);
      await tickets(storage,(data,now)=>{
        data.grants.push({key:grantKey,until:now+finishTTL*1000});
        return true;
      });
      return redirect(grant);
    }
    if (request.method!=='POST' || request.headers.get('origin')!==site || url.search ||
        !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '') ||
        Number(request.headers.get('content-length') ?? Infinity)>64 ||
        !/^\s*\{\s*\}\s*$/.test(await request.text())) return error(403,'Not allowed.');
    if (url.pathname==='/cloud/owner/start') {
      const state = nonce(), verifier = nonce(), key = await bound('start',state,verifier);
      if (!await tickets(storage,(data,now)=>{
        if (data.starts.length>=hourlyLimit) return false;
        data.starts.push(now);
        data.pending.push({key,until:now+startTTL*1000});
        return true;
      })) return error(429,'Too many sign-in attempts. Try again in an hour.');
      const authorize = new URL('https://github.com/login/oauth/authorize');
      authorize.search = new URLSearchParams({client_id:client,redirect_uri:site+callbackPath,
        scope:'',state,code_challenge:await hash(verifier),code_challenge_method:'S256',allow_signup:'false'});
      return Response.json({url:authorize.href},{headers:{...headers,'set-cookie':cookie(verifier,startTTL,'Lax')}});
    }
    if (url.pathname==='/cloud/owner/finish') {
      const grant = browserNonce(request);
      if (grant) {
        const key = await bound('finish',grant);
        if (await tickets(storage,data=>consume(data.grants,key))) {
          const device = await addDevice();
          return Response.json(device ? {key:device} : {error:'The owner device limit has been reached.'},
            {status:device?200:409,headers:{...headers,'set-cookie':cookie('',0,'Strict')}});
        }
      }
      return error(403,'Sign-in expired. Start again from Profile.');
    }
    return error(404,'Not found.');
  } catch {
    // Never echo an OAuth error, provider response, URL, account or token.
    return callback ? redirect() : error(503,'Owner sign-in is unavailable. Try again later.');
  }
}
