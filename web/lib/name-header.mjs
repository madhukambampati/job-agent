// "Sam F" on a resume and "Sam Fixture" in the profile are one person.
export function expandsInitial(short, full) {
  const a = short.replace(/\.$/,'').split(/\s+/), b = full.split(/\s+/);
  return a.length > 1 && a.length === b.length && /^\p{Lu}$/u.test(a.at(-1)) && b.at(-1).length > 1 &&
    b.at(-1).toLowerCase().startsWith(a.at(-1).toLowerCase()) && a.slice(0,-1).every((part,i)=>part.toLowerCase()===b[i].toLowerCase());
}

const profiles = [
  ['LinkedIn', 'linkedin', /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+\/?$/i],
  ['GitHub', 'github', /^(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/?$/i],
];
// A contact line sometimes says only "LinkedIn | GitHub", because the link
// was lost when the resume was saved as text. Put the applicant's own saved
// address there. Without one the word stays, and the caller can ask for it.
export function linkHeader(lines, saved = {}) {
  const missing = [], changed = [];
  const next = [...lines];
  for (let i=0; i<Math.min(6,lines.length); i++) {
    const parts = next[i].split(/(\s*[|•·,]\s*|\s{2,}|\t)/);
    // Only a line of separate contact fields, never a sentence about a tool.
    if (next[i].length>300 || /[.!?]$/.test(next[i].trim()) || i===0 && parts.length===1) continue;
    for (const [label,key,pattern] of profiles) {
      const at = parts.findIndex(part=>part.trim().toLowerCase()===label.toLowerCase());
      if (at<0) continue;
      const address = String(saved[key] ?? '').trim();
      if (!pattern.test(address)) { missing.push(label); continue; }
      parts[at] = parts[at].replace(/\S+/,()=>address.replace(/^https?:\/\/(?:www\.)?|^www\./i,'').replace(/\/$/,''));
      if (!changed.includes(i)) changed.push(i);
    }
    next[i] = parts.join('');
  }
  return {lines:next,missing,changed};
}
