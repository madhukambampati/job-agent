import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,readdir} from 'node:fs/promises';

const folder=new URL('./',import.meta.url);
const suites=(await readdir(folder)).filter(name=>name.endsWith('-smoke.mjs'));

// Request routes cannot stop preconnects or popups. Only the browser itself can.
test('no browser suite can look up or proxy to a real employer, provider or job board',async()=>{
  assert.ok(suites.length>30);
  for (const name of suites) {
    const source=await readFile(new URL(name,folder),'utf8');
    const launches=source.match(/chromium\.launch(?:PersistentContext)?\(/g)?.length??0;
    assert.ok(launches,name);
    assert.equal(source.match(/--host-resolver-rules=MAP \* ~NOTFOUND(?:, EXCLUDE 127\.0\.0\.1)?'/g)?.length,launches,name+' must block host lookup');
    assert.equal(source.match(/'--no-proxy-server'/g)?.length,launches,name+' must ignore a proxy');
  }
});
test('every browser suite runs in a package script',async()=>{
  const {scripts}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')),all=Object.values(scripts).join(' ');
  for (const name of suites) assert.ok(all.includes('scripts/'+name),name+' is never run');
});
