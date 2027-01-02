// Finding the hiring manager and a first message. The searches open on public
// sites in the applicant's own browser. Nothing is guessed or sent here.
const line = (value,max) => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}"“”]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,max) : '';

// Who usually owns the role. Search terms only, never a claim about a person.
const teams = [
  [/\b(?:sdet|qa|quality|test(?:er|ing)?|in test|automation)\b/i,['QA Manager','Head of Quality','Engineering Manager']],
  [/\b(?:data|analytics|machine learning|ml|ai|bi)\b/i,['Data Manager','Head of Data','Analytics Manager']],
  [/\b(?:product manager|product owner|product)\b/i,['Head of Product','Director of Product','Product Lead']],
  [/\b(?:design|designer|ux|ui)\b/i,['Design Manager','Head of Design']],
  [/\b(?:devops|sre|site reliability|cloud|infrastructure|platform)\b/i,['Infrastructure Manager','Platform Engineering Manager','Head of Infrastructure']],
  [/\b(?:security|cyber)\b/i,['Security Manager','Head of Security']],
  [/\b(?:sales|account executive|business development)\b/i,['Sales Manager','Head of Sales']],
  [/\b(?:marketing|content|seo)\b/i,['Marketing Manager','Head of Marketing']],
  [/\b(?:finance|accountant|accounting|financial)\b/i,['Finance Manager','Controller']],
  [/\b(?:developer|engineer|software|architect|programmer)\b/i,['Engineering Manager','Director of Engineering','Head of Engineering']],
];
export const managerTitles = title => teams.find(([pattern]) => pattern.test(title ?? ''))?.[1] ?? ['Hiring Manager','Head of Department','Team Lead'];
const recruiterTitles = ['Recruiter','Talent Acquisition'];

/** @param {{title?:string,company?:string}} job @param {{name:string,title:string}|null} [contact] */
export function peopleSearches({title,company},contact = null) {
  const employer = line(company,120), managers = managerTitles(line(title,240));
  if (!employer || /^unknown company$/i.test(employer)) return [];
  const any = names => '(' + names.map(name => '"' + name + '"').join(' OR ') + ')';
  const linkedin = names => 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent('"' + employer + '" ' + any(names));
  const web = names => 'https://www.google.com/search?q=' + encodeURIComponent('site:linkedin.com/in "' + employer + '" ' + any(names));
  const stated = contact?.name ? '"' + line(contact.name,80) + '" "' + employer + '"' : contact?.title ? '"' + employer + '" ' + line(contact.title,90) : '';
  return [
    ...(stated ? [{label:(contact.name ? line(contact.name,80) : line(contact.title,90)) + ' on LinkedIn',url:'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent(stated)}] : []),
    {label:'Hiring manager on LinkedIn',url:linkedin(managers)},
    {label:'Recruiter on LinkedIn',url:linkedin(recruiterTitles)},
    {label:'Hiring manager on Google',url:web(managers)},
  ];
}

export const noteLimit = 300;
// Uses only the saved title, company, names and date. A LinkedIn note has a hard limit.
/** @param {{title?:string,company?:string,person?:string,name?:string,date?:string,skills?:string[]}} item @param {string} [kind] */
export function followUpMessage({title,company,person = '',name = '',date = '',skills = []},kind = 'note') {
  // Only skills the applicant's own resume shows and the posting asks for.
  const shared = skills.map(item => line(item,40)).filter(Boolean).slice(0,3);
  const mine = shared.length > 1 ? shared.slice(0,-1).join(', ') + ' and ' + shared.at(-1) : shared[0] ?? '';
  const role = line(title,120), employer = line(company,120), hello = 'Hi ' + (line(person,80).split(' ')[0] || 'there') + ',';
  const me = line(name,80), when = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-CA',{month:'long',day:'numeric',timeZone:'UTC'}) : '';
  if (kind === 'email') return [hello,'',
    'I applied for the ' + role + ' role at ' + employer + (when ? ' on ' + when : '') + ' and would like to learn more about the team and the work.' + (mine ? ' My background includes ' + mine + ', which the posting asks for.' : ''),
    '','If you are not the right contact for this role, could you point me to the person who is?','','Thank you for your time.',...(me ? ['',me] : [])].join('\n');
  const full = hello + ' I applied for the ' + role + ' role at ' + employer + '. I’d be glad to hear about the team, or who the right contact is. Thank you!' + (me ? ' ' + me : '');
  return [...(mine ? [hello + ' I applied for the ' + role + ' role at ' + employer + '. My background includes ' + mine + '. I’d be glad to hear about the team, or who the right contact is. Thank you!' + (me ? ' ' + me : '')] : []),full,hello + ' I applied for the ' + role + ' role and would be glad to hear about the team. Thank you!',hello + ' I recently applied to your team and would be glad to connect. Thank you!']
    .find(text => text.length <= noteLimit);
}

// A profile link or a short name typed by the applicant. Never a guess.
export function personName(contact) {
  const text = line(contact,120).replace(/https?:\/\/\S+/g,'').split(/[,·|(–—]| - /)[0].trim();
  return /^[\p{L}\p{M}'’. -]{2,60}$/u.test(text) ? text : '';
}

// Only offer display names the applicant has already read in linked mail.
// Header text is unverified. Never derive names from addresses or bodies.
export function reviewedRecruiterNames(messages,id) {
  if(!id || !Array.isArray(messages)) return [];
  const names = new Set();
  for(const message of messages) {
    if(message?.applicationId!==id || message.category!=='Recruiter' || message.read!==true) continue;
    const sender=message.sender;
    if(typeof sender!=='string' || sender.length>512 || /[\p{C}\p{Zl}\p{Zp}]|no[._ -]?reply|do[._ -]?not[._ -]?reply|mailer[._-]?daemon/iu.test(sender)) continue;
    const match=/^(?:"([^"<>]+)"|([^"<>]+)) <[^<>\s@,]+@[^<>\s@,]+>$/u.exec(sender);
    const name=(match?.[1]||match?.[2]||'').trim();
    if(!/^\p{L}[\p{L}\p{M}’'-]+(?: \p{L}[\p{L}\p{M}’'-]+){1,3}$/u.test(name) || name.length>60 ||
       /\b(?:team|careers?|recruitment|recruiting|jobs?|hiring|recruiters?|talent|support|notifications?|staffing|resources|updates?|automated|alerts?|mailbox|system)\b/i.test(name)) continue;
    names.add(name);
    if(names.size===3) break;
  }
  return [...names];
}

// Five weekdays after the application, or after today when no date is saved.
export function followUpDate(applied,today) {
  const day = new Date((/^\d{4}-\d{2}-\d{2}$/.test(applied) ? applied : today) + 'T12:00:00Z');
  for (let left = 5; left > 0;) { day.setUTCDate(day.getUTCDate() + 1); if (![0,6].includes(day.getUTCDay())) left--; }
  const value = day.toISOString().slice(0,10);
  return value > today ? value : followUpDate('',today);
}

// A date to suggest while an application has no reply, no date and no follow-up yet.
// Nothing is sent on that date. The applicant decides.
/** @param {{status?:string,date?:string,followup?:string,timeline?:{kind:string,at:string}[]}} item */
export function suggestedFollowUp({status,date = '',followup = '',timeline = []}) {
  if (status !== 'Applied' || followup || !/^\d{4}-\d{2}-\d{2}$/.test(date) || lastFollowUp({timeline})) return '';
  return followUpDate(date,date);
}
/** @param {{timeline?:{kind:string,at:string}[]}} item */
export const lastFollowUp = ({timeline = []}) => timeline.findLast(event => event.kind === 'followup')?.at ?? '';

// Opens the applicant's own mail app with a draft. They check it and press Send.
export const mailDraft = (email,title,text) => 'mailto:' + encodeURIComponent(email).replace('%40','@') + '?subject=' + encodeURIComponent('Application for ' + line(title,120)) + '&body=' + encodeURIComponent(text);

// Calendar history is retained. Only explicit reminders on active records
// belong on the action list. Suggested dates have not been scheduled.
export function followUpAgenda(calendar,today) {
  return calendar.filter(({kind,date,item})=>kind==='Follow-up' && date &&
    !['Rejected','Withdrawn','Closed'].includes(item.status))
    .map(event=>({...event,when:event.date<today?'Overdue':event.date===today?'Today':'Upcoming'}));
}
