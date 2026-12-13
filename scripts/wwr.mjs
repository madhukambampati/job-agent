import { createHash } from 'node:crypto';

const feed = 'https://weworkremotely.com/remote-jobs.rss';
const fields = new Set(['title', 'region', 'country', 'state', 'skills', 'category', 'type', 'description', 'pubDate', 'expires_at', 'guid', 'link']);
const metadata = new Set(['title', 'link', 'description', 'language', 'ttl']);
const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'" };

function requireValid(condition) {
  if (!condition) throw new Error('Invalid or unsupported We Work Remotely feed');
}

// Only predefined XML entities and numeric characters. No DTD, resolver, or
// recursive expansion. Read HTML in descriptions as inert text only.
function decode(text) {
  return text.replace(/&(?:(amp|lt|gt|quot|apos|#\d{1,7}|#x[\da-fA-F]{1,6});)?/g, (_, entity) => {
    requireValid(entity);
    if (Object.hasOwn(entities, entity)) return entities[entity];
    const code = Number(entity[1] === 'x' ? '0' + entity.slice(1) : entity.slice(1));
    requireValid([9,10,13].includes(code) || (code >= 32 && code < 0xd800)
      || (code > 0xdfff && code < 0xfffe) || (code >= 0x10000 && code <= 0x10ffff));
    return String.fromCodePoint(code);
  });
}

// Dates in this channel use RFC 822 UTC. Round-trip the date to reject
// rollover, wrong weekdays, and timestamps with missing timezone information.
function timestamp(value) {
  if (!value || value.length > 32) return null;
  const canonical = value.replace(/ \+0000$/, ' GMT');
  const date = new Date(canonical);
  return Number.isFinite(date.getTime()) && date.toUTCString() === canonical ? date.toISOString() : null;
}

function excerpt(html) {
  if (/<(?:script|style|iframe|object|svg)\b/i.test(html)) return '';
  const text = html
    .replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, '\n')
    .replace(/<[^<>]{1,4096}>/g, ' ')
    .replace(/&nbsp;|&#160;|&#x0*a0;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/https?:\/\/\S+/gi, '').replace(/[\w.+-]{1,100}@[\w.-]{1,128}\.[a-z]{2,24}\b/gi, '[email on source page]')
    .split('\n').map(line => line.trim().replace(/\s+/g, ' '))
    .filter(line => line && !/^(headquarters|url|to apply):/i.test(line)).join('\n');
  return text.length > 1400 ? text.slice(0, 1400).replace(/\s+\S*$/, '').trimEnd() : text;
}

function record(item) {
  const { guid, link, title = '', country = '', region = '' } = item;
  requireValid(/^https:\/\/weworkremotely\.com\/remote-jobs\/[a-z0-9-]{1,240}$/.test(guid));
  requireValid(link === guid || (link?.startsWith(guid + '?')
    && /^utm_source=rss&utm_medium=feed&utm_campaign=[a-z0-9-]{1,120}$/.test(link.slice(guid.length + 1))));
  const separator = title.indexOf(':');
  const company = title.slice(0, separator).trim();
  const role = title.slice(separator + 1).trim();
  requireValid(separator > 0 && company && role && company.length <= 240 && role.length <= 240
    && !/[<>\r\n]/.test(title) && !/[<>\r\n]/.test(country + region));
  const expiresAt = timestamp(item.expires_at);
  requireValid(!item.expires_at || expiresAt);
  // The state field can identify a company's headquarters. Some listings
  // with the generic "Anywhere in the World" region explicitly limit the
  // eligible countries in the description. Do not claim worldwide access.
  const location = country.replace(/[\p{Regional_Indicator}]{2}\s*/gu, '')
    .replaceAll('United Kingdom of Great Britain and Northern Ireland', 'United Kingdom')
    .replaceAll('United States of America', 'United States')
    || (region === 'Anywhere in the World' ? '' : region);
  requireValid(location.length <= 2000);
  return {
    id: BigInt('0x' + createHash('sha256').update(guid).digest('hex').slice(0, 24)).toString(),
    title:role, company_name:company, url:link, candidate_required_location:location,
    job_type:item.type ?? '', category:item.category ?? '', tags:[item.skills ?? ''],
    description:excerpt(item.description ?? ''), descriptionTruncated:true,
    publication_date:timestamp(item.pubDate), expiresAt,
  };
}

// WWR emits a flat RSS 2.0 subset with XML-escaped text. Only accept its
// known structure, stopping at unexpected markup rather than skipping rows.
export function parseWwr(xml) {
  requireValid(typeof xml === 'string' && Buffer.byteLength(xml) <= 4_000_000
    && !/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]|<!|\]\]>/.test(xml));
  let cursor = 0;
  function consume(pattern) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(xml);
    if (match) cursor = pattern.lastIndex;
    return match;
  }
  function element(row, allowed) {
    const token = consume(/\s*<([a-zA-Z_]{1,16})>([^<]{0,60000})<\/\1>/uy);
    requireValid(token && allowed.has(token[1]) && !Object.hasOwn(row, token[1]));
    row[token[1]] = decode(token[2]).trim();
  }
  consume(/\s*<\?xml version="1\.0" encoding="UTF-8"\?>/y);
  requireValid(consume(/\s*<rss version="2\.0"(?: xmlns:[a-z]+="[^"<>]{1,120}")*>\s*<channel>/y));
  const header = {};
  while (!consume(/\s*(?=<item>)/y)) element(header, metadata);
  requireValid(header.link === feed && header.title?.startsWith('We Work Remotely'));
  const jobs = new Map();
  let count = 0;
  do {
    requireValid(++count <= 250 && consume(/<item>/y));
    consume(/\s*<media:content\s+[^<>]{1,2048}\/>/y);
    const item = {};
    while (!consume(/\s*<\/item>/y)) element(item, fields);
    const job = record(item);
    const previous = jobs.get(job.id);
    if (previous) {
      requireValid(previous.title === job.title && previous.company_name === job.company_name
        && previous.publication_date === job.publication_date && previous.expiresAt === job.expiresAt);
      if (previous.candidate_required_location !== job.candidate_required_location) {
        previous.candidate_required_location = [previous.candidate_required_location, job.candidate_required_location].filter(Boolean).join(', ');
        requireValid(previous.candidate_required_location.length <= 2000);
      }
    } else jobs.set(job.id, job);
  } while (consume(/\s*(?=<item>)/y));
  requireValid(consume(/\s*<\/channel>\s*<\/rss>\s*$/y));
  return [...jobs.values()];
}
