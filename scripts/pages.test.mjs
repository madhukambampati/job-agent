import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateSite } from './pages.mjs';
import { extensionChecksum, verifyExtension } from './check-extension.mjs';
import { jobLanding } from '../web/lib/landing.mjs';
import { supportPages } from '../web/lib/support.mjs';

const host = 'https://careerkit.example';
const now = Date.parse('2026-10-10T12:00:00Z');
const release = 'f'.repeat(24);

function listing(id,title,location,changes = {}) {
  return {
    id:'test-'+id, source:'Jobicy', sourceId:String(id), company:'Example '+id, title, location,
    applyUrl:'https://jobicy.com/jobs/'+id+'-test', availability:'active',
    posted:new Date(now-600_000).toISOString(), verified:new Date(now).toISOString(), ...changes,
  };
}

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(),'careerkit-pages-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  await copyFile('index.html',folder+'/index.html');
  const archive = folder+'/aspirantsforyou-extension.zip';
  const sample = Buffer.from('Synthetic extension integrity check');
  const hash = extensionChecksum(sample);
  await writeFile(archive,sample);
  await writeFile(archive+'.sha256',hash+'  aspirantsforyou-extension.zip\n');
  const canada = [
    listing(1,'QA Engineer <script> $&','Toronto'),listing(2,'SDET','Toronto'),listing(3,'SDET','Toronto'),
    listing(4,'SDET','Ottawa'),listing(5,'Accounting Associate','Ottawa'),listing(6,'Financial Analyst','Vancouver'),
    listing(7,'Expired','Ottawa',{expiresAt:new Date(now).toISOString()}),
    listing(8,'Stale','Ottawa',{verified:new Date(now-8*86_400_000).toISOString()}),
    listing(9,'Future','Ottawa',{posted:new Date(now+1).toISOString()}),
    listing(10,'Unsafe','Ottawa',{applyUrl:'javascript:alert(1)'}),
    listing(11,'Bad path','Ottawa',{applyUrl:'https://jobicy.com/other'}),
    listing(12,'Closed','Ottawa',{availability:'closed'}),
  ];
  const worldwide = [...canada,listing(13,'QA Tester','Boston'),listing(14,'SDET','Chicago')];
  const indexes = {};
  await mkdir(folder+'/feed/'+release,{recursive:true});
  for (const [key,rows] of Object.entries({canada,worldwide,remote:worldwide})) {
    indexes[key] = release+'/'+key+'-search.json';
    await writeFile(folder+'/feed/'+indexes[key],JSON.stringify(rows));
  }
  await writeFile(folder+'/feed/index.json',JSON.stringify({release,indexes}));
  return {folder,archive,hash,read:path => readFile(folder+path,'utf8')};
}

test('static role and city pages require fresh, safe, distinct listings and match browser route defaults',async t => {
  const {folder,read} = await fixture(t);
  await generateSite(folder,host,now);
  const map = await read('/sitemap.xml');
  for (const path of ['/jobs/city/toronto','/jobs/role/qa','/jobs/role/sdet','/jobs/canada/qa','/jobs/canada/sdet']) {
    const url = host+path+'/';
    assert.ok(map.includes('<loc>'+url+'</loc>'),path);
    const page = await read(path+'/index.html');
    assert.ok(page.includes('<link rel="canonical" href="'+url+'">'));
    assert.ok(page.includes('<meta property="og:url" content="'+url+'">'));
    assert.ok(page.includes('<h1>'+jobLanding(path+'/').title.replaceAll('&','&amp;')+'</h1>'));
    assert.match(page,/"@type":"CollectionPage"/);
    assert.doesNotMatch(page,/JobPosting|Expired|Stale|Future|Unsafe|Bad path|Closed|javascript:|<script>/);
  }
  const city = await read('/jobs/city/toronto/index.html');
  assert.match(city,/QA Engineer &lt;script&gt; \$&amp; · Jobicy/);
  assert.doesNotMatch(city,/Ottawa|Vancouver|Boston/);
  assert.doesNotMatch(await read('/jobs/canada/sdet/index.html'),/QA Engineer|Chicago/);
  assert.doesNotMatch(map,/\/jobs\/(city\/ottawa|remote|ireland)\//);
  await assert.rejects(read('/jobs/city/ottawa/index.html'),{code:'ENOENT'});
  assert.match(await read('/jobs/ireland/index.html'),/noindex,follow/);
  assert.match(await read('/jobs/remote/index.html'),/noindex,follow/);
  const jobs=await read('/jobs/index.html');
  assert.ok(map.includes('<loc>'+host+'/jobs/</loc>'));
  assert.ok(jobs.includes('<link rel="canonical" href="'+host+'/jobs/">'));
  assert.doesNotMatch(jobs,/noindex/);
  assert.ok(jobs.includes('<meta property="og:image" content="'+host+'/aspirantsforyou-share.png">'));
  assert.ok((await read('/index.html')).includes('<link rel="canonical" href="'+host+'/">'));
  assert.ok((await read('/robots.txt')).includes('Sitemap: '+host+'/sitemap.xml'));
});

test('support routes are real pages, FAQ schema matches visible copy, and Help and Apply pin the exact ZIP',async t => {
  const {folder,read,hash} = await fixture(t);
  await generateSite(folder,host,now);
  const redirects = await read('/_redirects');
  for (const [from,to] of [['matches','/jobs/matches/'],['applications','/application-tracker/']]) {
    assert.ok(redirects.includes('/'+from+' '+to+' 302\n/'+from+'/ '+to+' 302'));
  }
  for (const [path,content] of Object.entries(supportPages)) {
    assert.ok((await read(path+'/index.html')).includes('<h1>'+content.title+'</h1>'));
    assert.ok(!redirects.split('\n').some(line => line.startsWith(path+' ')));
  }
  const faq = await read('/faq/index.html');
  const data = JSON.parse(faq.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
  assert.equal(data['@type'],'FAQPage');
  assert.deepEqual(data.mainEntity.map(item => [item.name,item.acceptedAnswer.text]),supportPages['/faq'].sections);
  for (const path of ['/apply','/help']) {
    const html = await read(path+'/index.html');
    assert.ok(html.includes('<meta name="careerkit-extension-sha256" content="'+hash+'">'));
  }
  assert.match(await read('/help/index.html'),/href="\/jobs\/city\/toronto\/"/);
});

test('extension verification fails closed on changed bytes and malformed sidecars',async t => {
  const {archive,hash,folder} = await fixture(t);
  assert.equal(await verifyExtension(archive),hash);
  assert.equal(await verifyExtension(archive,hash.toUpperCase()),hash);
  await assert.rejects(verifyExtension(archive,hash+'  ../../other.zip'),/Invalid/);
  await writeFile(archive,'changed bytes');
  await assert.rejects(generateSite(folder,host,now),/failed SHA-256/);
});

test('empty worldwide search stays unindexed and share image has the declared dimensions', async t=>{
  const {folder,read}=await fixture(t);
  await writeFile(folder+'/feed/index.json',JSON.stringify({release,indexes:{}}));
  await generateSite(folder,host,now);
  assert.match(await read('/jobs/index.html'),/noindex,follow/);
  assert.ok(!(await read('/sitemap.xml')).includes('<loc>'+host+'/jobs/</loc>'));
  const png=await readFile('public/aspirantsforyou-share.png');
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.equal(png.readUInt32BE(16),1200);
  assert.equal(png.readUInt32BE(20),630);
});
