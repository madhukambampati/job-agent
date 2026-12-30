import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {siteOrigin} from './origin.mjs';
import {callbackPath,graphMe,mailConfig,tokenEndpoint} from '../web/lib/mail-provider.mjs';

// Isolate the optional grants to this exact dedicated worker. The site page
// policy must never allow connections to Microsoft. Cloudflare combines all
// matching routes, so remove the inherited CSP before setting the new one.
export function mailPolicies(headers,worker) {
  if (!/^[\w-]+\.js$/.test(worker) || !worker.startsWith('mail-provider-worker-') ||
      !headers.includes("connect-src 'self'") || /microsoft(?:online)?\.com/i.test(headers) ||
      headers.includes(callbackPath)) throw new Error('Check mail provider policy.');
  const source=graphMe+' '+graphMe+'/mailFolders/';
  const shared="default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none';";
  return headers.trimEnd()+'\n/assets/'+worker+
    '\n  ! Content-Security-Policy\n  Content-Security-Policy: '+shared+' connect-src '+tokenEndpoint+' '+source+';'+
    '\n  Cross-Origin-Resource-Policy: same-origin\n'+callbackPath+'*'+
    '\n  ! Content-Security-Policy\n  Content-Security-Policy: '+shared+" script-src 'self'; connect-src 'none';"+
    '\n  ! Cache-Control\n  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow, noarchive\n';
}

export async function mailAssets(folder,headers,env=process.env,site=siteOrigin) {
  const client=env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID;
  if (!client) return headers;
  if (!mailConfig(client,site,site)) throw new Error('Outlook requires an HTTPS site origin and public SPA application ID.');
  const workers=(await readdir(folder+'/assets')).filter(name=>/^mail-provider-worker-[\w-]+\.js$/.test(name));
  if (workers.length!==1) throw new Error('Could not isolate the Outlook worker.');
  const result=mailPolicies(headers,workers[0]);
  const directory=folder+callbackPath;
  await mkdir(directory,{recursive:true});
  await writeFile(directory+'index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Return to AspirantsForYou</title><script src="./return.js"></script></head><body>Return to AspirantsForYou. Close this window if it stays open.</body></html>');
  await writeFile(directory+'return.js',await readFile(new URL('./mail-provider-return.js',import.meta.url)));
  return result;
}
