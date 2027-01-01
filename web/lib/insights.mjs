import {rankListings} from './discovery.mjs';
import {localDateKey} from './calendar.mjs';
import {canonicalSkill, isExpired, postedTime} from './jobs.mjs';
import {indexMatcher,listingMatcher} from './scoring.mjs';

const outcomes=new Set(['Applied','Assessment','Interview scheduled','Interview completed','Offer received']);
const interviews=new Set(['Interview scheduled','Interview completed','Offer received']);
const response=new Set(['Assessment','Recruiter contacted','Rejected',...interviews]);
const confirmed = item=>!['Submission unverified','Failed','Human verification required','Ready for review'].includes(item.status) &&
  (['applicant','observed'].includes(item.pack?.confirmation?.kind) || item.status==='Applied' ||
    Boolean(item.date && (outcomes.has(item.status) || Array.isArray(item.timeline) && item.timeline.some(event=>event?.status==='Applied'))));
export function activity(records,now=new Date()) {
  const count=status=>records.filter(row=>row.status===status).length;
  const sent=records.filter(confirmed);
  const ratio=set=>sent.length ? Math.round(100*sent.filter(row=>set.has(row.status)).length/sent.length) : null;
  const days=Array.from({length:7},(_,i)=>{
    const day=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i-6);
    const key=localDateKey(day);
    return {key,label:day.toLocaleDateString(undefined,{weekday:'short'}),total:sent.filter(row=>row.date===key).length};
  });
  return {sent:sent.length,prepared:records.filter(row=>row.pack||row.status==='Ready for review').length,
    review:count('Ready for review'),unverified:count('Submission unverified'),failed:count('Failed'),
    verification:count('Human verification required'),interviews:count('Interview scheduled'),offers:count('Offer received'),
    contacted:count('Recruiter contacted'),interviewRate:ratio(interviews),responseRate:ratio(response),days};
}

// Date-only entries use local calendar days, including across DST changes.
export function upcomingEvents(records, now = new Date()) {
  const today=localDateKey(now);
  const events=[];
  for(const item of records) {
    if (['Closed','Withdrawn','Rejected'].includes(item.status)) continue;
    for (const [kind,key] of [['Interview','interview'],['Follow-up','followup']]) {
      if (kind==='Interview' && item.status!=='Interview scheduled') continue;
      const date=item[key];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date<today) continue;
      const day=new Date(date+'T12:00:00');
      if (localDateKey(day)===date) events.push({kind,date,day,item});
    }
  }
  return events.sort((a,b)=>a.date.localeCompare(b.date));
}

export function skillFit(job,match) {
  if (!match || job.metadataOnly || !Array.isArray(job.skills)) return null;
  const skills=[...new Set(job.skills.filter(term=>typeof term==='string' && term.trim()).map(canonicalSkill))];
  if (!skills.length) return null;
  return {score:match(skills),hits:skills.filter(key=>match([key])===100),gaps:skills.filter(key=>match([key])===0)};
}
export function opportunities(jobs,resume,threshold,now=new Date(),includeTop=false) {
  const qualified=[], below=[];
  const match=indexMatcher(resume), estimate=listingMatcher(resume);
  const today=localDateKey(now), gaps=new Map();
  let total=0, rated=0, strong=0, fresh=0;
  for(const job of jobs) {
    if (isExpired(job,now.getTime())) continue;
    total++;
    // Use the same weighted estimate as the job card and review queue.
    // Separate tags can help explain gaps but never establish a score.
    const score=estimate(job);
    if(score===null) continue;
    rated++;
    if(score>=threshold) {
      strong++;
      if (includeTop) qualified.push(job);
      const date=postedTime(job.posted);
      if(date<=now.getTime() && localDateKey(new Date(date))===today) fresh++;
    }
    else if (includeTop && score>0) below.push(job);
    if(score>0) for(const term of skillFit(job,match)?.gaps ?? []) gaps.set(term,(gaps.get(term)??0)+1);
  }
  // Reuse cached estimates and the job page's tie-breakers. Keep only
  // the small preview in state once the regional index is released.
  // With nothing at the target, show the closest jobs and say so.
  const top=includeTop ? rankListings(qualified.length ? qualified : below,now.getTime(),estimate,'match')
    .slice(0,3).map(job=>({job,score:estimate(job)})) : null;
  return {total,rated,strong,fresh,...(top && {top}),gaps:[...gaps].sort((a,b)=>b[1]-a[1]).slice(0,5)};
}
export const strongThreshold=value=>Number.isInteger(value) && value>=1 && value<=100 ? value : 80;
export function readPresets(list,defaults,countries) {
  if(!Array.isArray(list)) return [];
  return list.slice(0,15).flatMap(p=>{
    if(!p || typeof p.name!=='string'|| !p.name.trim() || p.name.length>60 || !countries.has(p.country)
        || !p.filter || typeof p.filter!=='object') return [];
    const filter={...defaults};
    for(const key of Object.keys(filter)) {
      const value=p.filter[key];
      if(typeof value===typeof filter[key] && (typeof value!=='string'|| value.length<=500)) filter[key]=value;
    }
    return [{name:p.name,country:p.country,filter,excluded:typeof p.excluded==='string'?p.excluded.slice(0,500):'',
      minMatch:/^(?:\d\d?|100)$/.test(p.minMatch)?String(p.minMatch):''}];
  });
}

// Compare only explicit preferences and comparable facts. This checklist
// stays outside the document score. A location match is not work eligibility.
export function preferenceReview(job,details={},bank={}) {
  const normalize=text=>String(text||'').normalize('NFKC').trim().toLowerCase();
  const entries=value=>normalize(value).split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
  const rows=[];
  for (const [key,label,value] of [['titles','Role',job.title],['locations','Location',job.location]]) {
    if (typeof details[key]!=='string' || !details[key].trim()) continue;
    const aligns=entries(details[key]).some(term=>normalize(value).includes(term));
    rows.push([label,aligns?'A saved preference appears in this listing.':'No exact preference appears. Check related titles or locations.']);
  }
  if (bank.salary) {
    const wanted=/^\s*([A-Z]{3})\s*([\d,]+)\s*(?:per\s+|\/)?(hour|year|month)\s*$/i.exec(bank.salary);
    const money=job.salary;
    let note='Check amount, pay period and currency. Use a value like CAD 85000/year for comparison.';
    if(wanted && money && wanted[1].toUpperCase()===money.currency && wanted[3].toLowerCase()===money.interval &&
        Number.isFinite(money.min) && Number.isFinite(money.max) && money.max>=money.min && money.min>0 &&
        /^(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(wanted[2])) {
      const amount=Number(wanted[2].replaceAll(',',''));
      note=amount>money.max?'The full posted range is below your expectation.':amount<=money.min?
        'The posted minimum meets your expectation.':'Your expectation falls inside this range. Check the offer.';
    }
    rows.push(['Pay',note]);
  }
  if (bank.sponsorship) {
    const note={available:'This posting explicitly offers support. Confirm your eligibility.',conditional:'Support is conditional. Ask about the conditions.',unavailable:'The employer explicitly excludes sponsorship.'};
    rows.push(['Sponsorship',note[job.sponsorship?.status]||'No clear sponsorship commitment. Ask the employer.']);
  }
  if(bank.authorization) rows.push(['Work authorization','Check your own authorization and any employer or location restrictions. Only you can answer this declaration.']);
  return rows;
}
