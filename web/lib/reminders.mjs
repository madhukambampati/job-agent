import {localDateKey} from './calendar.mjs';
import {guard} from './records.mjs';
import {suggestedFollowUp} from './follow-up.mjs';
import {readLocal,saveLocal} from './local.mjs';

// Only counts reach the operating system. Never include names, employer
// domains, answers or application IDs, even in a notification tag.
export function reminderCounts(rows,settings,now=new Date()) {
  const date=localDateKey(now), budget=guard(rows,settings,now);
  const result={interviews:0,followups:0,verification:0,reviews:0,confirmed:0,failed:0,unverified:0,limit:0};
  for(const row of rows) {
    if(row.interview===date && row.status==='Interview scheduled') result.interviews++;
    if((row.followup||suggestedFollowUp(row))===date && !['Rejected','Closed','Withdrawn'].includes(row.status)) result.followups++;
    if(row.status==='Human verification required') result.verification++;
    if(row.status==='Ready for review') result.reviews++;
    if(row.status==='Applied' && row.date===date && row.pack?.confirmation) result.confirmed++;
    if(row.status==='Failed') result.failed++;
    if(row.status==='Submission unverified') result.unverified++;
  }
  result.limit=Number(budget.used>=budget.cap);
  return result;
}
const labels={interviews:'Interviews today',followups:'Follow-ups today',verification:'Verification required',
  reviews:'Ready for review',confirmed:'Confirmed today',failed:'Failed',unverified:'Unverified',limit:'Daily limit reached'};
export function reminderSummary(counts,previous={}) {
  return Object.entries(labels).filter(([key])=>counts[key]>(previous[key]||0))
    .map(([key,label])=>key==='limit'?label:label+' · '+counts[key]).join('  •  ');
}
export function checkReminders() {
  if(document.visibilityState!=='visible'||readLocal('reminders',false)!==true ||
    !('Notification' in window) || Notification.permission!=='granted') return;
  const old=readLocal('reminderCounts',{}), date=localDateKey();
  const counts=reminderCounts(readLocal('tracker',[]),readLocal('autopilot',{})?.filters);
  const previous=old?.date===date?old.counts:undefined;
  if (previous && JSON.stringify(counts)===JSON.stringify(previous)) return;
  const body=reminderSummary(counts,previous??{});
  if (!saveLocal('reminderCounts',{date,counts})||!body) return;
  try {
    const note=new Notification('AspirantsForYou · Tracker',{body,tag:'careerkit-tracker'});
    note.onclick=()=>{window.focus();note.close();};
  } catch { /* The in-page Tracker remains available on mobile. */ }
}
