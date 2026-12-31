// Offline rehearsal only. Inputs are fixture identifiers, never posting URLs,
// candidate files or imported application records. No network or clock timers.
import {hasTerm} from '../web/lib/jobs.mjs';
import {classifyEmail} from '../web/lib/inbox.mjs';
import {jobs,resumes,matchFor,draftFor} from './fixtures.mjs';

export const maxRuns=100;
const hour=3600000;
export const start=Date.parse('2026-12-30T13:50:00Z');
export const defaults=Object.freeze({
  role:'QA',country:'Canada',workplace:'',employment:'',include:'',exclude:'',companies:'',avoid:'',
  resume:'qa',tailoring:'honest',minimum:70,cap:5,companyCap:2,
  zone:'America/Toronto',times:'09:00, 14:00',review:true,interviews:true,offers:true,
});
export const zones=['America/Toronto','America/Vancouver','America/New_York','America/Chicago',
  'Europe/London','Asia/Kolkata','Asia/Singapore','Australia/Sydney','UTC'];
export const answers=['Available immediately','Two weeks','Four weeks'];
export const phases={
  review:'Ready for review',question:'Needs an answer',verification:'Human check required',
  manual:'Manual only',receipt:'Mock receipt',unknown:'Unverified',failed:'Mock rejection',
  skipped:'Skipped',cancelled:'Cancelled',expired:'Outside run window',
};
const text=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const words=s=>s.split(',').map(text).filter(Boolean);
const known=new Set(['receipt','lost','unknown','question','manual','failed','verification']);
const options={
  role:['','QA','Development'],country:['','Canada','United States'],
  workplace:['','Remote','Hybrid','Onsite'],employment:['','Full-time','Contract'],
  resume:resumes.map(r=>r.id),tailoring:['off','honest','aggressive'],zone:zones,
};
export function validate(s) {
  if(!s || Object.keys(s).length!==Object.keys(defaults).length ||
      Object.keys(defaults).some(k=>!Object.hasOwn(s,k))) return 'Choose a complete practice plan.';
  for(const [key,values] of Object.entries(options)) if(!values.includes(s[key])) return 'Check '+key+'.';
  for(const key of ['review','interviews','offers']) if(typeof s[key]!=='boolean')return 'Check your review and pause choices.';
  for(const key of ['include','exclude','companies','avoid','times']) {
    if(typeof s[key]!=='string' || s[key].length>160 || /[\p{Cc}\p{Cf}]/u.test(s[key])) return 'Use short lists of sample terms.';
  }
  for(const [key,min,max] of [['minimum',0,100],['cap',1,50],['companyCap',1,10]]) {
    if(!Number.isInteger(s[key]) || s[key]<min || s[key]>max)return 'Use whole numbers for match (0–100), daily limit (1–50) and company limit (1–10).';
  }
  for(const key of ['include','exclude','companies','avoid']) {
    if (s[key].trim() && s[key].split(',').some(term=>!text(term)))
      return 'Remove empty terms between commas, or clear the filter.';
  }
  const times=s.times.split(',').map(t=>t.trim());
  if(times.length>4 || new Set(times).size!==times.length ||
     !times.every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))return 'Use 1–4 different 24-hour times, like 09:00, 14:00.';
  return '';
}

const formatters=new Map();
function wall(ms,zone) {
  if(!formatters.has(zone))formatters.set(zone,new Intl.DateTimeFormat('en-CA',{
    timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',
  }));
  const p=Object.fromEntries(formatters.get(zone).formatToParts(ms).map(v=>[v.type,v.value]));
  return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute;
}
// A skipped spring slot does not run. A repeated fall slot runs once.
// All supported zones use offsets in 15-minute increments at fixture dates.
export function nextSlot(settings,now,used=[]) {
  if(validate(settings)||!Number.isSafeInteger(now))return null;
  const slots=words(settings.times);
  const offsets=[...new Set(slots.map(s=>Number(s.slice(3))%15))].sort((a,b)=>a-b);
  const quantum=15*60000;
  for(let t=Math.floor(now/quantum)*quantum;t<=now+52*hour;t+=quantum){
    for(const offset of offsets){
      const at=t+offset*60000;
      if(at<=now)continue;
      const stamp=wall(at,settings.zone);
      if(slots.includes(stamp.slice(-5))&&!used.includes(settings.zone+'|'+stamp))return {at,stamp};
    }
  }
  return null;
}
export const initial=()=>({phase:'off',now:start,settings:defaults,searches:[],runs:[],rows:[],slots:[],session:0});
export const jobFor=id=>jobs.find(j=>j.id===id);
export const age=(job,now)=>job.ageHours+(now-start)/hour;
const company=j=>text(j.company);
const identity=j=>j.postingId||j.id;
const actualDay=(at,s)=>wall(at,s.zone).slice(0,10);
const liveDraft=r=>['review','question','verification'].includes(r.status);
const jobStage=job=>jobs.find(j=>company(j)===company(job)&&j.stage)?.stage;
const fitCache=new Map();
function fitFor(j,resume){
  const key=resume+'|'+j.id;
  if(!fitCache.has(key))fitCache.set(key,Object.freeze(matchFor(j,resume)));
  return fitCache.get(key);
}
export function daily(state,settings=state.settings) {
  const day=actualDay(state.now,settings);
  return state.rows.filter(row=>row.attemptAt && actualDay(row.attemptAt,settings)===day);
}
export function limit(state,job) {
  // Preserve the per-job flow's same-company master resume rule across
  // plan changes. A cancelled draft without an attempt does not bind it.
  if(state.rows.some(r=>r.attempt && company(jobFor(r.id))===company(job) && r.baseId!==state.settings.resume))
    return 'Use the previous resume for this company';
  const attempts=daily(state);
  if(attempts.length>=state.settings.cap)return 'Daily limit reached';
  if(attempts.filter(r=>company(jobFor(r.id))===company(job)).length>=state.settings.companyCap)
    return 'Company limit reached';
  return '';
}
function rule(s,j,fit) {
  const hay=text([j.title,j.description,...j.skills].join(' '));
  const qa=/\b(?:sdet|qa|quality assurance|test(?:ing)?|automation tester)\b/i.test(j.title);
  if(s.role==='QA'&&!qa || s.role==='Development'&&(qa||!/developer|software engineer/i.test(j.title)))return 'Role filter';
  if(s.country&&s.country!==j.country)return 'Country filter';
  if(s.workplace&&s.workplace!==j.mode)return 'Workplace filter';
  if(s.employment&&s.employment!==j.type)return 'Employment filter';
  const target=words(s.companies);
  if(target.length&&!target.includes(company(j)))return 'Outside selected companies';
  if(words(s.avoid).includes(company(j)))return 'Excluded company';
  if(words(s.exclude).some(w=>hasTerm(hay,w)))return 'Excluded term';
  if(words(s.include).some(w=>!hasTerm(hay,w)))return 'Required term absent';
  const stage=jobStage(j);
  if(stage==='Interview'&&s.interviews)return 'Interview hold';
  if(stage==='Offer'&&s.offers)return 'Offer hold';
  if(!Number.isFinite(fit.score)||fit.score<s.minimum)return 'Below match threshold';
  return '';
}
export function preview(state,s=state.settings){
  if(validate(s))return [];
  const seen=new Set();
  return jobs.filter(j=>age(j,state.now)>=0&&age(j,state.now)<=168).map(job=>{
    const fit=fitFor(job,s.resume);
    let reason=rule(s,job,fit);
    if(!reason && seen.has(identity(job)))reason='Duplicate listing';
    if(!reason)seen.add(identity(job));
    if(!reason && state.rows.some(row=>row.key===identity(job)&&row.status!=='cancelled'))reason='Already in simulation history';
    const recent=age(job,state.now)<=48;
    const blocked=reason || (!recent?'Older than 48 hours':limit({...state,settings:s},job));
    return {job,fit,reason,blocked,recent};
  }).sort((a,b)=>Number(!!a.blocked)-Number(!!b.blocked)||b.fit.score-a.fit.score||a.job.ageHours-b.job.ageHours);
}

// The only "provider" is this closed set of in-memory scenarios. No
// transport, URL, user-provided result, or live receipt format is accepted.
function mockReceipt(row) {
  const j=jobFor(row.id);
  if(!row.attemptAt || !['receipt','lost','question','verification'].includes(j.outcome))return null;
  return {key:identity(j),attempt:row.attempt,reference:'DEMO-'+row.attempt};
}
export function matchesReceipt(row,proof) {
  return !!(row?.attempt && row.attemptAt && proof && row.key===proof.key &&
    proof.attempt===row.attempt && proof.reference==='DEMO-'+row.attempt);
}
function attempt(state,row,approved) {
  const j=jobFor(row.id);
  if(state.phase!=='on'||row.session!==state.session||row.status!=='review'||row.attempt||
     state.rows.some(r=>r!==row&&r.key===row.key&&r.attempt)||
     (state.settings.review&&!approved)||!known.has(j.outcome)||j.outcome==='manual'||
     (j.outcome==='verification'&&!row.verified)||(j.outcome==='question'&&!answers.includes(row.answer)))return;
  if(!row.documents?.resume || !row.documents?.cover || row.documents!==draftFor(j,state.settings.resume,state.settings.tailoring))return;
  if(age(j,state.now)>48){row.status='expired';return;}
  const blocked=limit(state,j);
  if(blocked)return;
  row.note='';
  row.attempt=String(row.run).padStart(2,'0')+'-'+j.id.toUpperCase();
  row.attemptAt=state.now;
  row.approval=approved?'Reviewed individually':'Automatic simulation consent';
  row.status='unknown'; // reserve first, including mock failures and lost responses
  if(j.outcome==='failed'){row.status='failed';row.note='The fictional form rejected this attempt. No retry.';return;}
  if(j.outcome==='lost'||j.outcome==='unknown'){row.note='No matching receipt yet. Check once without resending.';return;}
  const proof=mockReceipt(row);
  if(matchesReceipt(row,proof)){row.status='receipt';row.reference=proof.reference;}
}
function run(state,scheduled){
  if(state.phase!=='on'||state.runs.length>=maxRuns)return;
  if(scheduled){
    const slot=nextSlot(state.settings,state.now,state.slots);
    if(!slot)return;
    state.now=slot.at;
    state.slots.push(state.settings.zone+'|'+slot.stamp);
    for(const row of state.rows)if(liveDraft(row)&&age(jobFor(row.id),state.now)>48)row.status='expired';
  }
  const n=state.runs.length+1;
  const decisions=[];
  for(const {job:j,fit,blocked,recent} of preview(state)){
    if(!recent)continue;
    const reason=blocked||limit(state,j);
    decisions.push({id:j.id,reason});
    if(reason)continue;
    const status=!known.has(j.outcome)||j.outcome==='manual'?'manual':
      ['question','verification'].includes(j.outcome)?j.outcome:'review';
    const documents=draftFor(j,state.settings.resume,state.settings.tailoring);
    const row={id:j.id,key:identity(j),status,baseId:state.settings.resume,score:fit.score,documents,session:state.session,run:n,checks:0};
    state.rows.push(row);
    if(!state.settings.review)attempt(state,row,false);
  }
  state.runs.push({n,at:state.now,scheduled,plan:state.settings,decisions});
}
export function stats(state,runNumber){
  const rows=state.rows.filter(r=>!runNumber||r.run===runNumber);
  return {attempts:rows.filter(r=>r.attempt).length,checks:rows.reduce((n,r)=>n+r.checks,0),
    waiting:rows.filter(liveDraft).length,receipts:rows.filter(r=>r.reference).length,
    uncertain:rows.filter(r=>r.status==='unknown').length,failed:rows.filter(r=>r.status==='failed').length};
}

// Fictional messages are projections only. Deliberately include a generic
// acknowledgement on a lost reply to show why email cannot prove a receipt.
export function inbox(state){
  return state.rows.flatMap(row=>{
    const j=jobFor(row.id);
    let subject,body;
    if(j.outcome==='lost' && row.attempt){
      subject='Thank you for applying';
      body='This sample acknowledgement has no application reference. Use the receipt check for evidence.';
    }else if(row.reference){
      subject='Application received';
      body='Sample reference '+row.reference+'. This message follows a matching mock receipt.';
    }else if(row.status==='verification'){
      subject='Verify your identity';
      body='A human step is pending. No application has been attempted.';
    }else if(row.status==='question'){
      subject='Reminder to complete your draft';
      body=j.question;
    }else return [];
    return [{row,subject,body,category:classifyEmail(subject,body)}];
  });
}

export function step(current,event){
  // Return the old object for stale, replayed or unauthorized actions.
  if (event.session!==current.session) return current;
  const state={...current,rows:current.rows.map(r=>({...r})),slots:[...current.slots],runs:[...current.runs]};
  switch(event.type){
    case 'save': {
      if(state.phase!=='off'||validate(event.settings))return current;
      const copy=Object.freeze({...event.settings});
      return {...state,searches:[copy,...state.searches.filter(s=>JSON.stringify(s)!==JSON.stringify(copy))].slice(0,8)};
    }
    case 'review': {
      if(state.phase!=='off'||validate(event.settings))return current;
      return {...state,settings:Object.freeze({...event.settings}),phase:'summary',session:state.session+1};
    }
    case 'enable':
      if(state.phase!=='summary'||event.consent!==true||
        (!state.settings.review&&event.automaticConsent!==true))return current;
      return {...state,phase:'on'};
    case 'pause':return current.phase==='on'?{...state,phase:'paused'}:current;
    case 'resume':return current.phase==='paused'?{...state,phase:'on'}:current;
    case 'stop':
      if(state.phase==='off')return current;
      for(const r of state.rows)if(liveDraft(r)){r.status='cancelled';r.note='Simulation stopped before an attempt.';}
      return {...state,phase:'off'};
    case 'now':case 'next':
      if(state.phase!=='on'||state.runs.length>=maxRuns)return current;
      run(state,event.type==='next');
      return state;
    case 'row': {
      const row=state.rows.find(r=>r.run===event.run&&r.id===event.id);
      if(!row)return current;
      if(event.action==='lookup'&&row.status==='unknown'&&row.checks===0){
        row.checks++;
        const proof=mockReceipt(row);
        if(matchesReceipt(row,proof)){
          row.reference=proof.reference;row.status='receipt';row.note='Recovered by a simulated read. No resend.';
        } else row.note='No receipt found. Keep unverified and do not resend.';
        return state;
      }
      if(state.phase!=='on'||row.session!==state.session||!liveDraft(row))return current;
      if(event.action==='skip'){row.status='skipped';return state;}
      if(event.action==='answer'&&row.status==='question'&&answers.includes(event.answer)){
        row.answer=event.answer;row.status='review';return state;
      }
      if(event.action==='verify'&&row.status==='verification'){
        row.verified=true;row.status='review';return state;
      }
      if(event.action==='approve'&&row.status==='review'){attempt(state,row,true);return state;}
      return current;
    }
    default:return current;
  }
}
