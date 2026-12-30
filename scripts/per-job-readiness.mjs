// Local audit only. Do not read Worker secrets, user storage or any external
// service. A consistent build cannot prove permissions or provider delivery.
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {partners,fixture} from '../extension/partners.mjs';
import {approvedSource,employerSources} from './employer-source.mjs';
import {singleGrants} from '../web/lib/single-grants.mjs';
import {singleHeaders} from '../web/lib/single-delivery.mjs';
import {callbackPath,tokenEndpoint,graphMe} from '../web/lib/mail-provider.mjs';

export function inspectIntegrations({sources,intakes,grants,headers,workers,callback,now=Date.now()}) {
  const failures=[];
  const policy=headers.split('\n').find(line=>line.includes('Content-Security-Policy:'))??'';
  const targets=policy.match(/connect-src ([^;]+)/)?.[1]?.split(/\s+/)??[];
  if (!targets.includes("'self'") || /microsoft(online)?\.com/i.test(policy))
    failures.push('Check website network policy.');
  const authorized=grants.filter(row=>Date.parse(row.expires)>now);
  const published=sources.filter(row=>row.platform==='careerkit' && approvedSource(row,now));
  const enabled=authorized.filter(row=>
    intakes.some(p=>p.origin===row.origin && p.company===row.company && p.approval!==row.approval && p.expires>=row.expires) &&
    published.some(p=>p.origin===row.origin && p.company===row.company) &&
    targets.includes(row.origin+'/jobs/'));
  if (enabled.length!==authorized.length)
    failures.push('A website grant lacks matching publication, intake or network permission.');
  const policies=headers.split(/\n(?=\/)/);
  const microsoft=policies.filter(block=>/microsoft(online)?\.com/i.test(block));
  const mailWorker=workers.length===1 && microsoft.length===1 && microsoft[0].startsWith('/assets/'+workers[0]+'\n') &&
    microsoft[0].includes('connect-src '+tokenEndpoint+' '+graphMe+' '+graphMe+'/mailFolders/;');
  const returns=policies.some(block=>block.startsWith(callbackPath+'*\n') &&
    block.includes("connect-src 'none'") && block.includes('Cache-Control: no-store'));
  const outlook=!!mailWorker && callback && returns;
  if (!outlook && (microsoft.length || callback || returns))
    failures.push('Check the built Outlook callback and worker policy together.');
  return {published:published.length,activeWebsiteGrants:authorized.length,matchingEmployers:enabled.length,outlook,failures};
}

async function verify() {
  if (fixture) throw Error('A fixture cannot be a release.');
  const headers=await readFile('dist/_headers','utf8');
  const expected=singleHeaders(await readFile('public/_headers','utf8'));
  const connect=expected.match(/connect-src [^;]+;/)?.[0];
  if (!connect || !headers.split('\n')[1]?.includes(connect)) throw Error('Rebuild after reviewing connection permissions.');
  const workers=(await readdir('dist/assets')).filter(file=>/^mail-provider-worker-[\w-]+\.js$/.test(file));
  const callback=(await readdir('dist')).includes(callbackPath.slice(1,-1));
  if (callback) {
    const page=await readFile('dist'+callbackPath+'index.html','utf8');
    const script=await readFile('dist'+callbackPath+'return.js','utf8');
    if (!page.includes('src="./return.js"') || script!==await readFile('scripts/mail-provider-return.js','utf8'))
      throw Error('Review the Outlook return assets.');
  }
  const report=inspectIntegrations({headers,workers,callback,sources:employerSources,intakes:partners,grants:singleGrants});
  console.log('Static build only. No account, network, provider or delivery check.');
  console.log('Current dedicated publication approvals',report.published);
  console.log('Current website submission approvals',report.activeWebsiteGrants);
  console.log('Employers with matching release permissions',report.matchingEmployers);
  console.log('Outlook callback and worker permissions',report.outlook?'present, provider test required':'off');
  if (report.failures.length) throw Error(report.failures.join(' '));
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await verify();
