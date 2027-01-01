// Phone alerts for the owner's connected devices. A message has no content. It
// only wakes the site's alert script, which shows one fixed sentence, so the push
// provider never receives a job, an employer or a name.
const provider = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export function pushAddress(value) {
  if (typeof value !== 'string' || value.length > 1000) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash && provider.test(url.hostname) ? url.href : '';
  } catch { return ''; }
}
const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const text = value => base64(new TextEncoder().encode(JSON.stringify(value)));
const curve = {name:'ECDSA',namedCurve:'P-256'};

// The key pair is made inside the private storage. Nobody has to copy a secret.
export async function pushKeys(storage) {
  const saved = await storage.get('push:keys');
  if (saved) return saved;
  const pair = await crypto.subtle.generateKey(curve,true,['sign','verify']);
  const keys = {open:base64(await crypto.subtle.exportKey('raw',pair.publicKey)),hidden:await crypto.subtle.exportKey('jwk',pair.privateKey)};
  await storage.put('push:keys',keys);
  return keys;
}

// True when the address is gone and must be forgotten.
export async function wakeDevice({address,site}, keys, now = Date.now()) {
  const body = text({typ:'JWT',alg:'ES256'}) + '.' + text({aud:new URL(address).origin,exp:Math.floor(now / 1000) + 12 * 3600,sub:site});
  const key = await crypto.subtle.importKey('jwk',keys.hidden,curve,false,['sign']);
  const signature = await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(body));
  const response = await fetch(address,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),
    headers:{authorization:'vapid t=' + body + '.' + base64(signature) + ', k=' + keys.open,ttl:'86400',urgency:'high',topic:'apply'}});
  return [404,410].includes(response.status);
}
