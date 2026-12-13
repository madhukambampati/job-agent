import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWwr } from './wwr.mjs';

const item = `<item>
<media:content url="https://example.invalid/image.png" type="image/png"/>
<title>Test &amp; Co: QA Engineer: Automation</title>
<region>Anywhere in the World</region><country>🇨🇦 Canada</country><state>California</state>
<skills>Playwright, SQL</skills><category>Programming</category><type>Full-Time</type>
<description>&lt;p&gt;Headquarters: HQ&lt;/p&gt;&lt;p&gt;Selenium &amp;amp; SQL &#x2014; contact test@example.invalid&lt;/p&gt;
&lt;p&gt;To apply: https://example.invalid&lt;/p&gt;</description>
<pubDate>Sun, 13 Dec 2026 18:31:35 +0000</pubDate>
<expires_at>Tue, 12 Jan 2027 18:31:35 +0000</expires_at>
<guid>https://weworkremotely.com/remote-jobs/test-qa</guid>
<link>https://weworkremotely.com/remote-jobs/test-qa?utm_source=rss&amp;utm_medium=feed&amp;utm_campaign=remote-programming-jobs</link>
</item>`;
function rss(items) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss"><channel>
<title>We Work Remotely</title>
<link>https://weworkremotely.com/remote-jobs.rss</link>
<ttl>60</ttl>${items}</channel></rss>`;
}

test('WWR extracts attribution, role and eligibility without following remote HTML links', () => {
  const [job] = parseWwr(rss(item));
  assert.match(job.id, /^\d+$/);
  assert.equal(job.company_name, 'Test & Co');
  assert.equal(job.title, 'QA Engineer: Automation');
  assert.equal(job.publication_date, '2026-12-13T18:31:35.000Z');
  assert.equal(job.expiresAt, '2027-01-12T18:31:35.000Z');
  assert.equal(job.url, 'https://weworkremotely.com/remote-jobs/test-qa?utm_source=rss&utm_medium=feed&utm_campaign=remote-programming-jobs');
  assert.equal(job.candidate_required_location, 'Canada');
  assert.equal(job.description, 'Selenium & SQL — contact [email on source page]');
  assert.equal(job.descriptionTruncated, true);
  assert.equal(job.job_type, 'Full-Time');
  assert.equal(job.category, 'Programming');
  assert.deepEqual(job.tags, ['Playwright, SQL']);
  assert.equal(parseWwr(rss(item.replace('🇨🇦 Canada','')))[0].candidate_required_location, '');
  assert.equal(parseWwr(rss(item.replace('🇨🇦 Canada','').replace('Anywhere in the World','USA Only')))[0].candidate_required_location, 'USA Only');
});

test('WWR merges identical GUIDs in multiple locations and rejects contradictory identity', () => {
  const one = parseWwr(rss(item))[0];
  const many = parseWwr(rss(item + item.replace('🇨🇦 Canada', '🇵🇱 Poland')));
  assert.equal(many.length, 1);
  assert.equal(many[0].id, one.id);
  assert.equal(many[0].candidate_required_location, 'Canada, Poland');
  assert.throws(() => parseWwr(rss(item + item.replace('QA Engineer','Analyst'))));
});

test('WWR has no date fallback or executable markup and limits excerpt length', () => {
  const [unknown] = parseWwr(rss(item.replace('Sun, 13', 'Sun, 35')));
  assert.equal(unknown.publication_date, null);
  const payload = item.replace('Selenium', '&lt;script&gt;bad()&lt;/script&gt;');
  assert.equal(parseWwr(rss(payload))[0].description, '');
  assert.ok(parseWwr(rss(item.replace('Selenium', 'Test '.repeat(500))))[0].description.length <= 1400);
  assert.throws(() => parseWwr(rss(item.replace('Tue, 12', 'Tue, 45'))));
});

test('WWR rejects external entities, nested fields, oversized or invalid XML, unsafe and mismatched links', () => {
  for (const payload of [
    '<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///tmp/bogus">]>' + rss(item),
    rss(item.replace('Test &amp; Co','&unknown;')), rss(item.replace('SQL','&#0;')),
    rss(item.replace('Test &amp; Co', '<x>Test</x>')),
    rss(item.replace('</item>', '<title>Other</title></item>')),
    rss(''), rss(item).slice(0,-4), rss(item.repeat(251)), 'x'.repeat(4000001),
    rss(item.replaceAll('weworkremotely.com','weworkremotely.com.invalid')),
    rss(item.replace('<link>https://', '<link>javascript://')),
    rss(item.replace('test-qa?', 'wrong-qa?')), rss(item.replace('utm_source=rss','redirect=invalid')),
  ]) assert.throws(() => parseWwr(payload), /We Work Remotely/);
});
