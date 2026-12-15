import { roleOptions, skillVocabulary } from './jobs.mjs';

const token = /[\p{L}\p{N}]+/gu;
const fold = word => word.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const base = new Map();
function addWords(map, text) {
  for (const word of text.match(token) ?? []) {
    if (word.length < 4 || word.length > 32) continue;
    const name = fold(word);
    const entry = map.get(name);
    if (entry) entry.count++;
    else map.set(name,{word,count:1});
  }
}

addWords(base,'engineer engineers engineering developer developers development programmer architect manager management junior senior intern internship lead principal staff quality automation assurance analyst tester testing consultant designer researcher director specialist security software support assistant administrator customer systems business operations scientist network cloud frontend backend product project platform site reliability mobile fullstack accountant remote hybrid onsite healthcare recruiter finance technician coordinator nurse design sales marketing');
addWords(base,'SDET DevOps DevSecOps Cybersecurity');
for (const [,role] of roleOptions) addWords(base,role);
for (const skill of skillVocabulary) addWords(base,skill);

// Bounded optimal-string-alignment distance handles adjacent transpositions
// (enginere), insertions, substitutions and deletions.
function distance(a,b,limit) {
  if (Math.abs(a.length-b.length)>limit) return Infinity;
  let prev = Array.from({length:b.length+1},(_,i)=>i);
  let older;
  for (let i=1;i<=a.length;i++) {
    const row = [i];
    let best = i;
    for (let j=1;j<=b.length;j++) {
      const transpose = i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1];
      row[j] = Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1]),transpose ? older[j-2]+1 : Infinity);
      best = Math.min(best,row[j]);
    }
    if (best>limit) return Infinity;
    older = prev;
    prev = row;
  }
  return prev[b.length];
}

function correction(word,index) {
  const name = fold(word);
  if (name.length<4 || name.length>32 || /\d/.test(name) || index.has(name) || base.has(name)) return word;
  if (['adet','sdte','sedt','sdeet','sddet'].includes(name)) return 'SDET';
  const limit = name.length<7 ? 1 : 2;
  let best = limit+1, rank = -1, choice = '';
  for (const vocabulary of [base,index]) {
    for (const [candidate,entry] of vocabulary) {
      if (Math.abs(name.length-candidate.length)>limit || /\d/.test(candidate)) continue;
      const edits = distance(name,candidate,limit);
      if (edits>limit || edits>best) continue;
      const priority = Number(index.has(candidate))*4 + Number(base.has(candidate))*2 + Math.min(entry.count,10)/10;
      if (edits<best || priority>rank) {
        best=edits;
        rank=priority;
        choice=base.get(candidate)?.word ?? entry.word;
      } else if (priority===rank && fold(choice)!==candidate) choice='';
    }
  }
  return choice || word;
}

// Read only local public search metadata. Never look at an applicant's
// profile, documents or a third-party spelling service. The UI opts in.
export function suggestQuery(query, jobs = []) {
  if (typeof query!=='string' || query.length>120 || /[@<>]|:\/\//.test(query)) return '';
  const input = query.trim();
  const words = input.match(token) ?? [];
  if (!words.length || words.length>8 || words.every(word=>word.length<4 || base.has(fold(word)))) return '';
  const index = new Map();
  for (const job of jobs) {
    if (!job) continue;
    for (const value of [job.title,job.company,...(Array.isArray(job.skills) ? job.skills.slice(0,40) : [])]) {
      if (typeof value==='string') addWords(index,value.slice(0,220));
    }
    if (index.size>3500) break;
  }
  let changes = 0;
  const suggested = input.replace(token,word=>{
    const changed = correction(word,index);
    if (word!==changed) changes++;
    return changed;
  });
  return changes>0 && changes<=2 ? suggested : '';
}
