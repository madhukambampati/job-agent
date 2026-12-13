import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { countries, safeHttps, isExpired } from '../web/lib/jobs.mjs';

import { origin } from './origin.mjs';
const index = await readFile('dist/index.html', 'utf8');
const feed = JSON.parse(await readFile('dist/feed/index.json', 'utf8'));
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const routes = [
  ['', 'Find jobs', true],
  ['jobs', 'Find jobs', false],
  ['jobs/remote', 'Remote Jobs', Boolean(feed.segments.remote?.length)],
  ['jobs/sponsorship', 'Visa Sponsorship Jobs', Boolean(feed.segments.sponsorship?.length)],
  ...[...countries].filter(([key]) => key !== 'worldwide').map(([key,label]) => ['jobs/' + key, 'Jobs in ' + label, Boolean(feed.segments[key]?.length)]),
  ['apply','Apply',true], ['application-tracker','Tracker',true],
];
const sitemap = [];
for (const [route, title, indexed] of routes) {
  const href = '/' + (route ? route + '/' : '');
  const canonical = origin ? origin + (route === 'jobs' ? '/' : href) : '';
  const metadata = (indexed ? '' : '<meta name="robots" content="noindex,follow">')
    + (canonical ? '<link rel="canonical" href="' + escape(canonical) + '"><meta property="og:url" content="' + escape(canonical) + '">' : '');
  const fullTitle = escape(title + ' | CareerKit');
  const segment = route === '' || route === 'jobs' ? 'worldwide' : route.split('/')[1];
  const firstPage = route === '' || /^jobs(?:\/|$)/.test(route) ? feed.segments[segment]?.[0] : undefined;
  const staticListings = firstPage
    ? JSON.parse(await readFile('dist/feed/' + firstPage, 'utf8')).slice(0, 10).filter(job => safeHttps(job.applyUrl) && !isExpired(job)).map(job =>
      '<li><a rel="noreferrer" href="' + escape(job.applyUrl) + '">' + escape(job.title) + '</a> · ' + escape(job.company) + ' · ' + escape(job.location) + ' · ' + escape(job.source) + '</li>').join('')
    : '';
  const summary = staticListings ? '<h2>Recent listings</h2><ul>' + staticListings + '</ul>' : '';
  const html = index.replace(/<title>.*?<\/title>/, '<title>' + fullTitle + '</title>' + metadata)
    .replace(/<meta property="og:title"[^>]*>/, '<meta property="og:title" content="' + fullTitle + '">')
    .replace('<div id="root"></div>', '<div id="root"><main><h1>' + escape(title) + '</h1><p>Find remote jobs, prepare applications and track your progress in this browser.</p>' + summary + '<nav><a href="/jobs/">Jobs</a> · <a href="/apply/">Apply</a> · <a href="/application-tracker/">Tracker</a></nav></main></div>');
  const folder = route ? 'dist/' + route : 'dist';
  await mkdir(folder, { recursive: true });
  await writeFile(folder + '/index.html', html);
  if (canonical && indexed) sitemap.push('<url><loc>' + escape(canonical) + '</loc></url>');
}
await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\nDisallow: /feed/\n' + (origin ? 'Sitemap: ' + origin + '/sitemap.xml\n' : ''));
if (origin) await writeFile('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + sitemap.join('') + '</urlset>');

// Keep existing public bookmarks useful without publishing the old tools.
const moved = {
  '/apply/': ['resume-tools','resume-builder','resume-match','ats-checker','career-profile','autofill-extension','autopilot'],
  '/': ['career-resources','salary-tools','interview-preparation','about','faq','contact','sponsor-us'],
  '/#privacy': ['privacy'],
};
const redirects = Object.entries(moved).flatMap(([destination, names]) =>
  names.flatMap(name => ['/' + name, '/' + name + '/'].map(from => from + ' ' + destination + ' 302')));
await writeFile('dist/_redirects', redirects.join('\n') + '\n');

const styles = index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join('') ?? '';
await writeFile('dist/404.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page unavailable | CareerKit</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg">${styles}</head>
<body><header><div class="wrap header"><a class="logo" href="/">CareerKit</a></div></header>
<main class="wrap tool-page"><section class="panel page-head"><h1>Page unavailable</h1><p>This page may have moved.</p>
<div class="actions"><a class="primary" href="/jobs/">Jobs</a><a href="/apply/">Apply</a><a href="/application-tracker/">Tracker</a></div></section></main></body></html>`);
