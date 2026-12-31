// A local-only single file. No dev server, deployment assets, provider
// configuration, application entry point or untrusted inputs in this build.
import {build} from 'vite';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {pathToFileURL} from 'node:url';

const entry=resolve('simulation/desk.jsx');
export const practiceFile=resolve('practice-local/Auto-Apply.html');
const digest=content=>createHash('sha256').update(content).digest('base64');
export async function buildSimulation(){
  const [{output}]=await build({
    configFile:false,envFile:false,publicDir:false,logLevel:'error',
    // Matching imports discovery helpers. There is no publication registry
    // in rehearsal, so a job can never resolve to an employer integration.
    plugins:[{name:'no-employer-destinations',enforce:'pre',load(id){
      if(id===resolve('scripts/employer-source.mjs'))return 'export const hasPublishedRoute=()=>false;';
    }}],
    define:{'process.env.NODE_ENV':'"production"'},
    build:{write:false,lib:{entry,formats:['iife'],name:'Practice'},
      rollupOptions:{output:{inlineDynamicImports:true}}},
  });
  if(output.length!==1||output[0].type!=='chunk'||output[0].imports.length||output[0].dynamicImports.length)
    throw Error('The practice workspace must be self-contained.');
  const modules=Object.keys(output[0].modules).map(p=>relative('.',p));
  const disallowed=modules.filter(p=>/^(cloud|extension|integrations)\/|^web\/(?!lib\/)|^web\/lib\/(?:mail-provider|single-delivery|local\.|one-tap|auto-session|public-feed)/.test(p));
  const code=output[0].code;
  if(disallowed.length||/<\/script|\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(|\b(?:localStorage|sessionStorage|indexedDB)\b/i.test(code))
    throw Error('Unexpected external capability in the practice workspace. '+disallowed.join(', '));
  const css=await readFile('simulation/desk.css','utf8');
  if(/<\/style|url\s*\(|@import/i.test(css))throw Error('Styles must be fully inline.');
  const csp="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-"+digest(code)+"'; style-src 'sha256-"+digest(css)+"'";
  const html='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Auto Apply · Offline simulation · AspirantsForYou</title>'+
    '<style>'+css+'</style></head><body><div id="app">Offline simulation only. Download and open the HTML file locally in a browser with JavaScript enabled.</div>'+
    '<script>'+code+'</script></body></html>';
  await mkdir('practice-local',{recursive:true});
  await writeFile(practiceFile,html);
  return {file:practiceFile,bytes:Buffer.byteLength(html),modules};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=await buildSimulation();
  console.log('Open this file locally for a synthetic-only rehearsal.',result.file,result.bytes,'bytes');
}
