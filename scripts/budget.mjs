import { readdir, stat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const paths = await readdir('dist',{recursive:true,withFileTypes:true});
const files = paths.filter(file => file.isFile());
if (files.length > 20_000) throw new Error('Over Cloudflare Pages free file budget.');
let max = 0;
for (const file of files) {
  const path = join(file.parentPath,file.name);
  const size = (await stat(path)).size;
  if (size > 25 * 1024 * 1024) throw new Error('Over Cloudflare Pages free asset budget: ' + path);
  if (/^(?:_worker\.js|\.env)/.test(file.name)) throw new Error('Unexpected deployment asset.');
  max = Math.max(size, max);
}
const rules = (await readFile('dist/_headers','utf8')).split('\n');
if (rules.some(line => line.length > 2000) || rules.filter(line => line.startsWith('/')).length > 100)
  throw new Error('Over Cloudflare Pages header budget.');
console.log('Static site:',files.length,'files. Largest asset:',max,'bytes.');
