// A voluntarily imported, licensed Crustdata Person Search export. Never join
// employer from one job to a title held elsewhere by the same person.
export const teamFileLimit=256_000;
const clean=(s,n=100)=>typeof s==='string' && s.length<=n && !/[\p{C}<>@:/\\]/u.test(s) ? s.trim() : '';
const normalized=s=>clean(s,180).normalize('NFKC').toLowerCase().replace(/[\s.,]+/gu,' ').trim();
const domains=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
function domain(value) {
  if(typeof value!=='string'||value.length>260) return '';
  const key=value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,'').replace(/^www\./,'');
  return domains.test(key)?key:'';
}
const qa=/\b(?:qa|sdet|quality (?:assurance|engineering)|test(?:ing)?(?: automation)?)\b/i;
const software=/\b(?:engineering|software|development|developer|devops|cloud|backend|frontend|sdet|qa)\b/i;
const leader=/\b(manager|lead|head|director|vp|vice president)\b/i;
function strength(role,title){
  if (/\b(recruiter|recruiting|talent acquisition)\b/i.test(title)) return [1,'Recruiting contact'];
  if (!leader.test(title)) return;
  if (qa.test(role)&&qa.test(title)) return [3,'Testing team lead'];
  if ((software.test(role)||qa.test(role))&&software.test(title)&&!qa.test(title)) return [2,'Engineering lead'];
}
export function teamContacts(text,company,role,website) {
  const host=domain(website), employer=normalized(company);
  if(!host||!employer||/^unknown( company)?$/.test(employer)) throw Error('Check the company name and enter its official website domain.');
  let profiles;
  try { if(typeof text==='string' && text.length<=teamFileLimit) profiles=JSON.parse(text)?.profiles; }catch{}
  if(!Array.isArray(profiles)||profiles.length>100) throw Error('Choose a Person Search JSON file with up to 100 profiles.');
  const contacts=new Map();
  for(const person of profiles) {
    const name=clean(person?.basic_profile?.name,80);
    const current=person?.experience?.employment_details?.current;
    if(!/^[\p{L}][\p{L}\p{M} .’'-]*$/u.test(name)||!Array.isArray(current)||current.length>20) continue;
    for(const job of current) {
      if(normalized(job?.name)!==employer || domain(job?.company_website)!==host ||
          job?.end_date || job?.is_current===false) continue;
      const title=clean(job.title);
      const result=strength(role,title);
      if(!result || /\b(former|retired|ex-|previous)\b/i.test(title)) continue;
      const [score,label]=result,key=normalized(name);
      if((contacts.get(key)?.score??0)<score) contacts.set(key,{name,title,score,label,host});
    }
  }
  return [...contacts.values()].sort((a,b)=>b.score-a.score).slice(0,3);
}

// Generate a bounded Person Search request for review. No provider account,
// browser key or service request is involved. Only fixed role selectors and
// the domain explicitly supplied by the applicant can appear in this output.
export function searchPlan(website,role) {
  const host=domain(website);
  if(!host || /^(?:\d+\.){3}\d+$/.test(host)) return null;
  const titles=['Recruiter','Talent Acquisition Manager'];
  if(qa.test(role)) titles.unshift('QA Manager','Quality Engineering Manager','Head of QA','Test Lead');
  if(qa.test(role)||software.test(role)) titles.push('Engineering Manager','Director of Engineering');
  const current='experience.employment_details.current.';
  return {
    filters:{op:'and',conditions:[
      {field:current+'company_website_domain',type:'=',value:host},
      {field:current+'title',type:'in',value:titles}
    ]},
    fields:['basic_profile.name',current+'name',current+'title',current+'company_website'],
    limit:3
  };
}
