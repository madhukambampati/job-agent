import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { matchesJob, classifySponsorship } from '../web/lib/jobs.mjs';
import { rankListings, similarOpenings } from '../web/lib/discovery.mjs';
import { deduplicate, normalizeRemotive, reindexLegacy, releaseId, writeSegments } from './refresh.mjs';
import { sources } from './sources.mjs';

const now = Date.parse('2026-12-15T10:00:00.000Z');
const ago = days => new Date(now - days * 86_400_000).toISOString();
const listing = (id, fields={}) => normalizeRemotive({
  id, url:'https://remotive.com/remote-jobs/synthetic-'+id,
  title:'SDET (Software Development Engineer in Test)',
  company_name:'Example Systems', candidate_required_location:'Canada',
  job_type:'full_time', publication_date:ago(3),
  description:'Design automated tests with TypeScript.', ...fields,
}, sources[0], ago(0));

test('R4 discovery ranks evidenced, current matches without discarding direct and older openings', () => {
  const ready = listing(1), newer = {...ready,id:'newer',posted:ago(1)};
  const missing = {...ready,id:'direct',directEmployer:true,metadataOnly:true,description:'',posted:undefined};
  const old = {...ready,id:'old',posted:ago(92)};
  const incomplete = {...missing,id:'dated',posted:ago(0)};
  const evergreen = listing(5,{title:'SDET – Future opportunities',publication_date:ago(0)});
  const stale = {...ready,id:'stale',verified:ago(2)};
  const candidates = [missing,old,evergreen,incomplete,stale,ready,newer,listing(6,{job_type:'contract'}),listing(7,{title:'QA lead'})];
  const matches = candidates.filter(job=>matchesJob(job,{query:'Sdet',type:'full-time'},now));
  const initial = [...matches];
  assert.deepEqual(rankListings(matches,now),[newer,ready,incomplete,stale,missing,old,evergreen]);
  const scores = new Map([[ready.id,89],[newer.id,75],[old.id,99],[missing.id,100]]);
  let calls = 0;
  const ranked = rankListings(matches,now,job=>{calls++; return scores.get(job.id)});
  assert.deepEqual(ranked.slice(0,3),[old,ready,newer]);
  assert.equal(calls,matches.filter(job=>job.description).length);
  assert.deepEqual(matches,initial);
});

test('R4 freshness is optional, respects publication precision, and never promotes an unknown age', () => {
  const fresh = job => matchesJob(job,{excludeGhosts:'yes'},now);
  const current = listing(1);
  for (const change of [
    {posted:ago(90.01)},{posted:ago(-2)},{posted:undefined},{posted:'invalid'},
    {verified:ago(1)},{verified:undefined},{discovery:{evergreen:true}},
  ]) {
    const row = {...current,...change};
    assert.equal(fresh(row),false,JSON.stringify(change));
    assert.equal(matchesJob(row,{},now),true);
  }
  assert.equal(fresh({...current,posted:ago(90)}),true);
  const calendarOnly = {...current,posted:undefined,postedDay:'2026-12-15'};
  assert.equal(fresh(calendarOnly),true);
  assert.equal(matchesJob(calendarOnly,{days:'1'},now),false);
  assert.equal(fresh(listing(2,{title:'Developer – Talent community'})),false);
  assert.equal(fresh(listing(3,{description:'You will improve our data pipeline.'})),true);
});

test('R4 comparison keeps distinct same-board requirements and resolves only visible alternate jobs', () => {
  const common = Array.from({length:100},(_,i)=>'example'+i).join(' ');
  const first = listing(1,{description:common+' Python and SQL.'});
  const next = listing(2,{title:'SDET(Software Development Engineer in Test) - Applications',
    description:common+' Azure and SQL.'});
  const differentMarket = {...next,id:'market',location:'Toronto'};
  const differentPay = {...next,id:'shift',type:'contract'};
  const later = {...next,id:'later',posted:ago(8),applyUrl:'https://remotive.com/remote-jobs/synthetic-8'};
  const kept = deduplicate([first,next,differentMarket,differentPay,later],now);
  assert.equal(kept.length,5);
  assert.deepEqual(similarOpenings(kept[0],kept),[kept[1]]);
  assert.deepEqual(similarOpenings(kept[1],kept),[kept[0]]);
  assert.deepEqual(similarOpenings(kept[1],[kept[1]]),[]);
  assert.equal(kept[0].description,first.description);
  assert.equal(kept[1].applyUrl,next.applyUrl);
  assert.equal(first.discovery.similarIds,undefined);
});

test('R4 mirror normalization accepts typography differences, preserving differing duties or pay', () => {
  const job = listing(1,{description:'Validate “Orders” – production checks.'});
  const copy = {...job,source:'Another board',id:'second',title:job.title.replace(' (','('),
    applyUrl:'https://example.test/jobs/2',description:'Validate "Orders" - production checks.'};
  assert.equal(deduplicate([job,copy],now).length,1);
  assert.equal(deduplicate([job,{...copy,description:copy.description+' Java required.'}],now).length,2);
  assert.equal(deduplicate([{...job,salary:{min:100}}, {...copy,salary:{min:200}}],now).length,2);
});

test('R4 Canada and visa classifications require local evidence even on long or ambiguous lines', () => {
  for (const [sentence,expected] of [
    ['You must be eligible to work without sponsorship to qualify for this position.','unavailable'],
    ['Applicants must be authorized to work in Canada without employer sponsorship.','unavailable'],
    ['We cannot provide sponsorship.','unavailable'],
    ['Visa sponsorship and transfer support are not available.','unavailable'],
    ['We don’t sponsor work visas.','unavailable'],
    ['Visa Sponsorship: We do not sponsor U.S. work permits.','unavailable'],
    ['We can sponsor an H-1B visa.','available'],
    ['We can sponsor an EU Blue Card.','available'],
    ['We offer visa sponsorship for other roles.','unknown'],
    ['We offer visa sponsorship in other roles only.','unknown'],
    ['For previous openings, visa sponsorship was provided.','unknown'],
    ['In other positions, visa sponsorship is available.','unknown'],
    ['Visa sponsorship is available in certain roles only.','conditional'],
    ['We offer visa sponsorship, but not for this position.','unavailable'],
    ['This position may be eligible for visa sponsorship.','conditional'],
    ['We may offer an LMIA for eligible candidates.','conditional'],
    ['Visa sponsorship is available.','available'],
    ['Visa eligibility and relocation assistance are available.','unknown'],
    ['Our employer is accredited. Certain positions may be eligible for visa sponsorship.','unknown'],
    ['We support Visa and Mastercard.','unknown'],
    ['We offer visa sponsorship training to clients.','unknown'],
    ['EIMT disponible.','available'],
    ['Labour Market Impact Assessment (LMIA) support available.','available'],
    ['No LMIA required.','unknown'],
    ['No LMIA is needed.','unknown'],
    ['Work permit required. LMIA-exempt hires only.','unknown'],
    ['Will you need sponsorship to work in Canada?','unknown'],
  ]) {
    const result = classifySponsorship(sentence);
    assert.equal(result.status,expected,sentence);
    if (expected==='unknown') assert.equal(result.evidence,undefined);
    else assert.ok(result.evidence && sentence.includes(result.evidence));
  }
  const long = listing(1,{description:'Example '.repeat(70)+'LMIA support is available.'});
  assert.ok(matchesJob(long,{lmia:'available',sponsorship:'available'},now));
  assert.match(long.sponsorship.evidence,/LMIA support is available/);
  assert.match(long.discoveryEvidence.lmia,/LMIA support is available/);
});

test('R4 legacy reindex corrects unknown exclusions and compact empty-description flags without a refresh',async t=>{
  const dir = await mkdtemp(join(tmpdir(),'ck-r4-quality-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const read = async path=>JSON.parse(await readFile(join(dir,path),'utf8'));
  const legacy = {...listing(1,{description:'Eligible to work without sponsorship.'}),sponsorship:{status:'unknown'}};
  const empty = listing(2,{description:''});
  const rows = [legacy,empty], refreshed = ago(0), release = releaseId(refreshed,rows);
  const files = await writeSegments(dir,release,rows);
  await writeFile(join(dir,'index.json'),JSON.stringify({release,refreshed,...files,discoveryVersion:3}));
  const manifest = await reindexLegacy(dir,now);
  const index = await read(manifest.indexes.canada);
  const detail = await read(manifest.segments.canada[0]);
  assert.equal(manifest.refreshed,refreshed);
  assert.equal(index.find(row=>row.id===legacy.id).sponsorship.status,'unavailable');
  assert.equal(detail.find(row=>row.id===legacy.id).sponsorship.evidence,legacy.description);
  assert.equal((await read(files.segments.canada[0]))[0].sponsorship.status,'unknown');
  for (const data of [index,detail]) {
    assert.deepEqual(data.filter(row=>matchesJob(row,{hasDescription:'yes'},now)).map(row=>row.id),[legacy.id]);
    assert.equal(rankListings(data,now)[0].id,legacy.id);
  }
});
