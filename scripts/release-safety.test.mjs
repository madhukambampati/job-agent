import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root=new URL('../',import.meta.url);
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,maxBuffer:64_000_000}).toString().split('\0').filter(Boolean);
const text=name=>readFile(new URL(name,root),'utf8');
const code=files.filter(name=>/^(?:web|cloud|extension)\//.test(name)&&/\.(?:mjs|js|ts|tsx)$/.test(name)&&!name.startsWith('extension/generated/'));

test('no credential or key is in a tracked or new file',async()=>{
  const patterns=[/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,/\bgh[pousr]_[A-Za-z0-9]{36}\b/,/\bgithub_pat_[A-Za-z0-9_]{40,}/,/\bAKIA[0-9A-Z]{16}\b/,/\bAIza[0-9A-Za-z_-]{35}\b/,/\bGOCSPX-[A-Za-z0-9_-]{20,}/,
    /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/,/\bxox[abprs]-[A-Za-z0-9-]{20,}/,/\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/,/(?:CLOUDFLARE_API_TOKEN|CLIENT_SECRET|FEED_BUILD_HOOK)\s*[=:]\s*['"]?[A-Za-z0-9_:/.-]{24,}/];
  const found=[];
  for(const name of files.filter(name=>/\.(?:mjs|js|ts|tsx|json|jsonc|toml|ya?ml|md|txt|html|css|sh|example)$/.test(name))) {
    const body=await text(name).catch(()=>''); if(patterns.some(pattern=>pattern.test(body))) found.push(name);
  }
  assert.deepEqual(found,[]);
  assert.deepEqual(files.filter(name=>/(?:^|\/)\.(?:env|dev\.vars)(?!\.example)|\.(?:pem|p12|key)$/.test(name)),[]);
});

test('pages, the extension and the service log nothing and never run text as code',async()=>{
  for(const name of code) {
    const body=(await text(name)).replace(/^\s*\/\/.*$/gm,'');
    assert.doesNotMatch(body,/\bconsole\.\w+\(/,name);
    assert.doesNotMatch(body,/\.innerHTML\s*=(?!=)|\.outerHTML\s*=(?!=)|insertAdjacentHTML|document\.write\(|dangerouslySetInnerHTML|\beval\(/,name);
  }
});

test('the extension asks for the open tab only and its pages cannot reach the network',async()=>{
  const manifest=JSON.parse(await text('extension/manifest.json'));
  assert.deepEqual([...manifest.permissions].sort(),['activeTab','scripting','storage']);
  assert.deepEqual(manifest.optional_permissions,['notifications']);
  for(const key of ['host_permissions','content_scripts','externally_connectable']) assert.equal(manifest[key],undefined,key);
  assert.match(manifest.content_security_policy.extension_pages,/connect-src 'none'/);assert.doesNotMatch(manifest.content_security_policy.extension_pages,/unsafe/);
});

test('every page blocks outside scripts, framing and form posts',async()=>{
  const policy=(await text('public/_headers')).match(/^\/\*\n {2}Content-Security-Policy: (.*)$/m)[1];
  for(const rule of ["default-src 'none'","script-src 'self'","frame-ancestors 'none'","form-action 'none'","base-uri 'none'","object-src 'none'"]) assert.ok(policy.includes(rule),rule);
  assert.doesNotMatch(policy,/unsafe|\*/);
});
