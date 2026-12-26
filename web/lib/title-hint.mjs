import { matchesJob, roleOptions } from './jobs.mjs';

// With no description, a title is the only local hint. It orders a list and
// never creates a score or removes a listing. Nothing leaves this device.
const words = text => (typeof text==='string' ? text.normalize('NFKC').toLowerCase() : '').match(/[\p{L}\d+#]{2,}/gu) ?? [];
const rolesOf = title => roleOptions.map(([id])=>id).filter(role=>role && matchesJob({title},{role}));

export function titleHint(resume) {
  const text = typeof resume==='string' ? resume : '';
  const known = new Set(words(text));
  // A shared field named in the resume headline outranks common words. A
  // tester who mentions security is still closer to a testing title.
  const headline = text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,5).filter(line=>line.length<=160)
    .map(line=>line.split('|')[0]).map(rolesOf).find(list=>list.length) ?? [];
  return title => {
    const unique = [...new Set(words(title))];
    if (!unique.length) return 0;
    const shared = headline.length && rolesOf(title).some(role=>headline.includes(role));
    return Number(!!shared) + unique.filter(word=>known.has(word)).length/unique.length;
  };
}
