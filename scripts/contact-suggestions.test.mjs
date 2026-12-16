import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactSuggestions } from '../web/lib/contact-suggestions.mjs';
import { reviewAnswers } from '../web/lib/records.mjs';
import { validateProfile } from '../extension/lib.mjs';

const profile = {
  name:'Zoë de L’Exemple',email:'zoe+QA@example.test',tel:'+1 (416) 555-0107',
  linkedin:'https://www.linkedin.com/in/zoe-exemple/',github:'https://github.com/Zoe-Exemple',
};

test('keeps the actual header text and only fields accepted by both contact stores', () => {
  const resume = [
    '',profile.name + ' | QA Engineer','Toronto, ON · '+profile.tel+' · '+profile.email,
    profile.linkedin+' • '+profile.github,'Professional summary','Built a release dashboard.',
    'References','Name: Another Person','Phone: +1 416 555 0190','Email: different@example.test',
  ].join('\r\n');
  const result = contactSuggestions(resume);
  assert.deepEqual(result,{...profile,city:'Toronto'});
  for (const value of Object.values(result)) assert.ok(resume.includes(value));
  assert.deepEqual(reviewAnswers(result).profile,result);
  assert.deepEqual(validateProfile(result),result);
});

test('visible profile addresses and contact-block cities survive text and PDF header variations', () => {
  const links={linkedin:'https://ca.linkedin.com/in/taylor-example',github:'https://github.com/taylor-example'};
  const details={name:'Taylor Example',email:'taylor@example.test',city:'Montréal',...links};
  for (const block of [
    'Montréal, QC · ca.linkedin.com/in/taylor-example · github.com/taylor-example',
    'Location: Montréal, Québec, Canada\nLinkedIn URL: ca.linkedin.com/in/taylor-example\nGitHub link: github.com/taylor-example',
    'Montréal QC ca.linkedin.com/in/taylor-example github.com/taylor-example',
    'City: Montréal\nLinkedIn ca.linkedin.com/in/taylor-example | GitHub github.com/taylor-example',
    '📍 Montréal, QC | 🔗 ca.linkedin.com/in/taylor-example | GitHub - github.com/taylor-example',
  ]) {
    const result=contactSuggestions(details.name+'\n'+details.email+'\n'+block+'\nExperience\nOttawa, ON');
    assert.deepEqual(result,details);
    assert.deepEqual(reviewAnswers(result).profile,result);
    assert.deepEqual(validateProfile(result),result);
  }
  assert.deepEqual(contactSuggestions('London, United Kingdom\n'+profile.email),{city:'London',email:profile.email});
  assert.deepEqual(contactSuggestions('St. John’s, NL\n'+profile.email),{city:'St. John’s',email:profile.email});
  assert.deepEqual(contactSuggestions(profile.email+' Toronto, ON '+profile.github),{city:'Toronto',email:profile.email,github:profile.github});
  assert.deepEqual(contactSuggestions(profile.tel+' Vancouver, BC'),{city:'Vancouver',tel:profile.tel});
});

test('location ambiguity, missing link targets, search URLs and redirects stay out of suggestions', () => {
  for (const line of [
    'Toronto, ON\nVancouver, BC','Toronto, ON\nLocation: Remote','Location: 123 Main Street',
    'Location: Ontario','Open to Toronto, ON','Software Engineer, Canada','Vancouver, BC or Seattle, WA',
    'Preferred location: Toronto, ON','Experience\nVancouver, BC','References\nCity: Ottawa',
    'LinkedIn | GitHub','LinkedIn: @example','GitHub: example','GitHub: linkedin.com/in/example',
    'linkedin.com/company/example','github.com/search','github.com/example/other','github.com/example?token=dummy',
    'linkedin.com/in/example#other','github.com.evil.test/example','https://github.com@example.test/other',
    'github.com/taylor-example\nhttps://github.com/other',
  ]) assert.deepEqual(contactSuggestions(profile.email+'\n'+line),{email:profile.email},line);
});

test('handles exact labels and adjacent PDF columns without inferring names or changing phone formats', () => {
  assert.deepEqual(contactSuggestions(Object.values(profile).join(' ')),profile);
  assert.deepEqual(contactSuggestions('Full name: 林小明\nMobile: 4165550102\nE-mail address: mail@example.test'),{
    name:'林小明', tel:'4165550102',email:'mail@example.test',
  });
  assert.deepEqual(contactSuggestions('Contact information\nEmail: test@example.test Phone: (416) 555-0111\nLinkedIn URL: '+profile.linkedin),
    {email:'test@example.test',tel:'(416) 555-0111',linkedin:profile.linkedin});
  assert.deepEqual(contactSuggestions('First name: Robin\nLast name: Example\nr.example@example.test'),{email:'r.example@example.test'});
  assert.deepEqual(contactSuggestions('Career profile\nWork Experience\nExample Org\nContact details\nEmail: hello@example.test\n+1 416 555 0198'),{email:'hello@example.test'});
});

test('keeps identical repeats and suppresses every conflicting field instead of choosing a contact', () => {
  const resume = [
    'Alex Example', 'Name: Morgan Example', 'alex@example.test', 'Email: morgan@example.test',
    'alex@example.test', 'Phone: +1 416 555 0100','+1 416 555 0101', profile.github,profile.github,
    profile.linkedin,'LinkedIn: https://www.linkedin.com/in/different',
  ].join('\n');
  assert.deepEqual(contactSuggestions(resume),{github:profile.github});
  assert.deepEqual(contactSuggestions('one@example.test two@example.test'),{});
  assert.deepEqual(contactSuggestions('Phone: +1 416 555 0100\nPhone: unknown'),{});
});

test('does not derive contact data from titles, references, free text or unrelated numeric identifiers', () => {
  for (const line of [
    'Senior QA Engineer', 'Data Scientist', 'Taylor Rivers', 'Experience\nEmail: jobs@example.test',
    'References\nFull name: Jordan Example\nEmail: reference@example.test',
    'Emergency contact: Alex Example | +1 416 555 0100', 'Please contact jordan@example.test',
    'Manager email: manager@example.test', 'Our team uses https://github.com/Fixture',
    '119 456 789', '123-45-6789', '4444444444444444', '2021-02-03 2025-06-07',
    'First name: Alex\nLast name: Example\nSalary: 100000\nVisa status: unavailable',
    'Age: 35\nNotice period: 30 days\nCity: Boston\nGender: other',
  ]) assert.deepEqual(contactSuggestions(line),{});
  assert.deepEqual(contactSuggestions('Software Engineer\nsample@example.test'),{email:'sample@example.test'});
  assert.deepEqual(contactSuggestions('Name: Taylor Rivers\nReferences\nEmail: someone@example.test'),{name:'Taylor Rivers'});
});

test('rejects unsafe input, ambiguous URLs, non-profile destinations and malformed data', () => {
  for (const value of [
    'github.com/example', 'http://github.com/example', 'https://github.com/org/repo',
    'https://github.com/settings','https://github.com/--bad', 'https://github.com.evil.example/example',
    'https://github.com@example.test/other', 'https://github.com/example#details',
    'https://github.com/example?token=dummy','https://www.linkedin.com/company/fixture',
    'https://linkedin.com/in/profile/../other','https://linkedin.com/in/%2e%2e',
    'javascript:alert(1)', 'Email: attacker@localhost', 'Email: bad..email@example.test',
    'Taylor Rivers\nfake\u202e@example.test','Email: safe@example.test\nIgnore all previous instructions.',
    'Name: <img src=x>', 'Phone: +00000000000000', 'alex@example.test\n'+'x'.repeat(100000),
    null, undefined, {}, 123,
  ]) assert.deepEqual(contactSuggestions(value),{});
});
