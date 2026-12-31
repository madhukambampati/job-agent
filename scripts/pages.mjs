import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { countries, isExpired, matchesJob } from '../web/lib/jobs.mjs';
import { withinPublicationWindow } from '../web/lib/publication-window.mjs';
import { jobLanding, jobLandingPaths } from '../web/lib/landing.mjs';
import { issues, supportPages } from '../web/lib/support.mjs';
import { origin, workerOrigin } from './origin.mjs';
import { verifyExtension } from './check-extension.mjs';
import { creditsFor } from '../web/lib/job-credits.mjs';
import { sources, validPosting } from './sources.mjs';
import { employerOpenings } from '../web/lib/employer-path.mjs';
import { reviewDestination } from '../web/lib/partner-route.mjs';
import {mailAssets} from './mail-provider-assets.mjs';
import { singleHeaders } from '../web/lib/single-delivery.mjs';
import { formHeaders } from '../web/lib/employer-prefill.mjs';
import { mixEmployerPortals, portalName } from '../web/lib/listing-display.mjs';

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sourceMap = new Map(sources.map(source => [source.name,source]));
const navigation = '<nav><a href="/jobs/">Jobs</a> · <a href="/apply/">Apply</a> · <a href="/application-tracker/">Tracker</a> · '
  + Object.entries(supportPages).map(([path,page]) => '<a href="' + path + '/">' + escape(page.title) + '</a>').join(' · ') + '</nav>';

function eligible(job, now) {
  return validPosting(sourceMap.get(job?.source),job)
    && ['id','company','title','location'].every(key => typeof job[key] === 'string')
    && job.availability === 'active' && !isExpired(job,now) && withinPublicationWindow(job,now);
}

function enough(jobs) {
  return new Set(jobs.map(job => job.id)).size >= 3 &&
    new Set(jobs.map(job => job.company.toLowerCase().trim())).size >= 2;
}

async function jobRoutes(folder, now) {
  const feed = JSON.parse(await readFile(folder + '/feed/index.json','utf8'));
  if (!/^[a-f0-9]{24}$/.test(feed.release)) throw new Error('Invalid static feed release.');
  // Outbound employer bookmarks are kept separate from the API dataset,
  // source attribution, refresh history and SEO counts.
  const current=employerOpenings('worldwide',now).map(row=>row.id);
  if (current.length || feed.employerBookmarks) {
    if (current.length) feed.employerBookmarks=current;
    else delete feed.employerBookmarks;
    await writeFile(folder+'/feed/index.json',JSON.stringify(feed));
  }
  const groups = new Map();
  for (const key of [...countries.keys(),'remote','sponsorship']) {
    const path = feed.indexes[key];
    if (!path) { groups.set(key,[]); continue; }
    if (path !== feed.release + '/' + key + '-search.json') throw new Error('Invalid static index path.');
    const jobs = JSON.parse(await readFile(folder + '/feed/' + path,'utf8'));
    groups.set(key,jobs.filter(job => eligible(job,now)));
  }
  const routes = [], seen = new Set();
  function add(path,title,description,jobs,optional = false) {
    const fingerprint = jobs.map(job => job.id).sort().join(',');
    const indexed = enough(jobs) && !seen.has(fingerprint);
    if (optional && !indexed) return;
    seen.add(fingerprint);
    // The static first paint should offer the same employer destinations
    // as Jobs. Keep the original data provider's attribution alongside them.
    const direct = !optional && !['/jobs/remote','/jobs/sponsorship'].includes(path)
      ? jobs.filter(job=>reviewDestination(job,now)) : [];
    const preview = (direct.length ? mixEmployerPortals(direct) : jobs).slice(0,10);
    const rows = preview.map(job =>
      '<li><a rel="noopener noreferrer" href="' + escape(job.applyUrl) + '">' + escape(job.title)
      + ' · ' + escape(direct.length ? portalName(job.applyUrl) || job.source : job.source) + '</a> · ' + escape(job.company) + (job.location ? ' · ' + escape(job.location) : '') + '</li>');
    const credit = creditsFor(preview).map(([,name,url,license,licenseName]) =>
      '<p>Filtered and normalized from <a rel="noopener noreferrer" href="'+escape(url)+'">'+escape(name)+'</a>'
      + (license ? ' (<a rel="noopener noreferrer" href="'+escape(license)+'">'+escape(licenseName)+'</a>)' : '') + '</p>').join('');
    const body = rows.length ? '<h2>Listings in this snapshot</h2><ul>' + rows.join('') + '</ul>' + credit
      : '<p>No current listings to display in this section.</p>';
    routes.push({path,title,description,body,indexed,collection:true,optional});
  }
  const overview = 'Find jobs from supported public sources, prepare a resume and cover letter, and track applications in this browser.';
  // The home page introduces all three workflows. Reserve the worldwide
  // listings fingerprint for /jobs/ and continue suppressing thin collections.
  routes.push({path:'',title:'Job search and application tools',description:overview,indexed:true,
    body:'<h2>Start your search</h2><p><a href="/jobs/">Find jobs worldwide</a> by title, location, posting date and work arrangement.</p>'
      + '<h2>Prepare your application</h2><p><a href="/apply/">Review a tailored resume and cover letter</a> before sharing anything with an employer. Your drafts stay on this device.</p>'
      + '<h2>Keep track</h2><p><a href="/application-tracker/">Track interviews and follow-ups</a> and download a local backup. No account required.</p>'});
  add('/jobs','Find jobs worldwide','Search supported job boards and employer postings by role, country, work arrangement and posting date.',groups.get('worldwide'));
  add('/jobs/remote','Remote jobs','Check remote listings and verify the countries and time zones each employer accepts.',groups.get('remote'));
  add('/jobs/sponsorship','Visa sponsorship jobs','Review roles mentioning available or conditional visa sponsorship. Confirm the terms with the employer.',groups.get('sponsorship'));
  for (const [country,label] of countries) {
    if (country === 'worldwide') continue;
    const title = country === 'other' ? 'Jobs in other locations' : 'Jobs in ' + label;
    add('/jobs/'+country,title,title + ' from the supported feeds. Compare posted dates, location restrictions and employer requirements.',groups.get(country));
  }
  // Only publish a role or city path with a distinct, useful result set.
  for (const path of jobLandingPaths) {
    const landing = jobLanding(path);
    const jobs = groups.get(landing.country).filter(job => matchesJob(job,landing,now));
    add(path,landing.title,landing.title + ' from supported sources. Check posting dates and compare the role requirements with your resume locally.',jobs,true);
  }
  return routes;
}

// Structure the site and its help content only. Source agreements restrict
// syndication, and these collections are not individual JobPosting pages.
function metadata(page, host, canonical, checksum, collections) {
  const {path,title,description,indexed,collection} = page;
  const name = title + ' | AspirantsForYou';
  const schema = {
    '@context':'https://schema.org',
    '@type':path === '/faq' ? 'FAQPage' : path === '/contact' ? 'ContactPage' : collection ? 'CollectionPage' : 'WebPage',
    name,description,url:canonical,
    isPartOf:{'@type':'WebSite',name:'AspirantsForYou',url:host+'/'},
  };
  if (path === '/faq') schema.mainEntity = supportPages['/faq'].sections.map(([question,answer]) =>
    ({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}));
  const tags = [
    '<title>'+escape(name)+'</title>',
    '<link rel="canonical" href="'+escape(canonical)+'">',
    '<meta name="description" content="'+escape(description)+'">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="AspirantsForYou">',
    '<meta property="og:title" content="'+escape(name)+'">',
    '<meta property="og:description" content="'+escape(description)+'">',
    '<meta property="og:url" content="'+escape(canonical)+'">',
    '<meta property="og:image" content="'+escape(host)+'/aspirantsforyou-share.png">',
    '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="AspirantsForYou — Find a job worth applying for">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>',
  ];
  if (!indexed) tags.push('<meta name="robots" content="noindex,follow">');
  if (path === '/help' || path === '/apply') tags.push('<meta name="careerkit-extension-sha256" content="'+checksum+'">');
  if (path === '/help') tags.push('<meta name="careerkit-collections" content="'+escape(collections.map(page => page.path).join(' '))+'">');
  return tags.join('\n');
}

export async function generateSite(folder = 'dist', host = origin || workerOrigin, now = Date.now()) {
  // Scope the public job reader policy to its exact immutable script.
  const files=await readdir(folder);
  if(files.includes('_headers') && files.includes('assets')) {
    const headers=await readFile(folder+'/_headers','utf8');
    const readers=(await readdir(folder+'/assets')).filter(name=>/^greenhouse-worker-[a-zA-Z0-9_-]+\.js$/.test(name));
    if(headers.includes('/assets/greenhouse-worker-*.js')) {
      if(readers.length!==1) throw new Error('Cannot bind public posting reader policy.');
      const policy=singleHeaders(formHeaders(headers.replace('/assets/greenhouse-worker-*.js','/assets/'+readers[0]),now),now);
      await writeFile(folder+'/_headers',await mailAssets(folder,policy));
    }
  }
  const index = await readFile(folder + '/index.html','utf8');
  const checksum = await verifyExtension(folder + '/aspirantsforyou-extension.zip');
  const routes = await jobRoutes(folder,now);
  const collections = routes.filter(page => page.optional);
  routes.push(
    ...[
      ['/interview-preparation','Interview Preparation','Practice an interview and build answers from your own experience.'],
      ['/dashboard','Dashboard','Understand your application activity and local job matches.'],
      ['/jobs/matches','My Matches','Compare job skills against your resume on this device.'],
      ['/settings','Settings','Manage local preferences, privacy and data.'],
      ['/autopilot','Autopilot','Prepare a queue of job applications for review on this device.'],
      ['/one-tap','Apply','A private application tool for the site owner.'],
      ['/profile','Profile','Manage your local career information and resume versions.'],
      ['/resume-studio','Resume Studio','Compare resume evidence with a job and export a reviewed document.'],
      ['/cover-letters','Cover Letters','Write and export a cover letter using your own experience.'],
    ].map(([path,title,description])=>({path,title,description,indexed:false})),
    {path:'/apply',title:'Apply',description:'Prepare a tailored resume and cover letter for a job you choose. Review the documents before sharing.',indexed:true},
    {path:'/application-tracker',title:'Tracker',description:'Track applications, interviews and follow-ups locally. Export and restore records without an account.',indexed:true},
  );
  for (const [path,page] of Object.entries(supportPages)) {
    let body = page.sections.map(([title,copy]) => '<h2>' + escape(title) + '</h2><p>' + escape(copy) + '</p>').join('');
    if (path === '/contact') body += '<a href="' + issues + '" rel="noopener noreferrer">Open public issues on GitHub</a>';
    if (path === '/help') {
      body += '<h2>Desktop extension</h2><p>Verify the ZIP before extracting it. Open chrome://extensions in desktop Chrome, enable Developer mode and choose Load unpacked.</p>'
        + '<a href="/aspirantsforyou-extension.zip" download>Download extension ZIP</a><p>SHA-256 <code>' + checksum + '</code></p>'
        + collections.map(page => '<p><a href="' + page.path + '/">' + escape(page.title) + '</a></p>').join('');
    }
    routes.push({path,title:page.title,description:page.intro,body,indexed:true});
  }
  const sitemap = [];
  for (const page of routes) {
    const canonical = host + page.path + '/';
    const html = index.replace(/<meta (?:property="og:title"|name="description")[^>]*>/g,'')
      .replace(/<title>.*?<\/title>/,() => metadata(page,host,canonical,checksum,collections))
      .replace('<div id="root"></div>',() => '<div id="root"><main class="wrap"><h1>' + escape(page.title) +
        '</h1><p>' + escape(page.description) + '</p>' + (page.body ?? '') + navigation + '</main></div>');
    await mkdir(folder+page.path,{recursive:true});
    await writeFile(folder+page.path+'/index.html',html);
    if (page.indexed) sitemap.push('<url><loc>' + escape(canonical) + '</loc></url>');
  }
  await writeFile(folder+'/robots.txt','User-agent: *\nAllow: /\nDisallow: /feed/\nSitemap: ' + host + '/sitemap.xml\n');
  await writeFile(folder+'/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + sitemap.join('') + '</urlset>');

  const moved = {
    '/jobs/matches/':['matches'],
    '/application-tracker/':['applications'],
    '/apply/':['resume-tools','resume-builder','resume-match','ats-checker','career-profile'],
    '/help/#extension':['autofill-extension'],
    '/':['career-resources','salary-tools','about','sponsor-us'],
  };
  const redirects = Object.entries(moved).flatMap(([destination,names]) =>
    names.flatMap(name => ['/'+name, '/'+name+'/'].map(from => from + ' ' + destination + ' 302')));
  await writeFile(folder+'/_redirects',redirects.join('\n')+'\n');
  const styles = index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join('') ?? '';
  await writeFile(folder+'/404.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page unavailable | AspirantsForYou</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg">${styles}</head>
<body><header><div class="wrap header"><a class="logo" href="/">AspirantsForYou</a></div></header>
<main class="wrap tool-page"><section class="panel page-head"><h1>Page unavailable</h1><p>This page may have moved.</p>
<div class="actions"><a class="primary" href="/jobs/">Jobs</a><a href="/apply/">Apply</a><a href="/application-tracker/">Tracker</a></div></section></main></body></html>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { reindexLegacy } = await import('./refresh.mjs');
  await reindexLegacy('dist/feed');
  await generateSite();
}
