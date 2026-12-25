import { partners, fixture } from './partners.mjs';
import { resolveEmployer, validatePartners } from './employer-target.mjs';
import { dailyBudget } from './reviews.mjs';
import { duplicate, grantTime, postingOf, readEpoch, sendBatch } from './delivery.mjs';

const byId=id=>document.getElementById(id);
const element=(tag,text)=>{
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
};
const consent=byId('authorize'), packets=byId('packets'), limit=byId('company-limit');
let registry=[], epoch='', generation=0, controller=null, choices=[];
const status=text=>{byId('status').textContent=text;};
const selected=()=>choices.filter(({checkbox})=>checkbox.checked).map(({target})=>target);
function controls(reset=false) {
  const running=!!controller;
  if (reset || running) consent.checked=false;
  consent.disabled=running || !selected().length || !limit.validity.valid;
  limit.disabled=running;
  packets.disabled=running;
  for (const {checkbox,tracked} of choices) checkbox.disabled=running || !!tracked;
  byId('start').disabled=consent.disabled || !consent.checked;
  byId('start').textContent=selected().length?'Authorize and send ('+selected().length+')':'Authorize and send';
  byId('pause').disabled=byId('stop').disabled=!running;
  byId('mode').textContent=running?'Batch active':'Off';
}
function reset() {
  generation++;
  choices=[];
  packets.value='';
  byId('candidates').replaceChildren();
  controls(true);
}
async function history() {
  const {queue=[],session={opened:0,limit:5},daily,paused,interview}=await chrome.storage.local.get(['queue','session','daily','paused','interview']);
  const budget=dailyBudget(daily);
  byId('limits').textContent=(interview?'Interview pause is on. ':paused?'The queue is paused. ':'')+
    budget.attempts.length+' of '+budget.limit+' attempts in 24 hours · '+session.opened+' of '+session.limit+' this session. Shared with the review queue.';
  for (const choice of choices) {
    if (choice.tracked || !duplicate(queue,choice.target)) continue;
    choice.tracked=true;
    choice.checkbox.disabled=true;
    choice.checkbox.parentElement.append(' · Already tracked');
    if (!controller) {
      choice.checkbox.checked=false;
      controls(true);
    }
  }
  const rows=queue.filter(row=>row.delivery).reverse();
  byId('records').hidden=!rows.length;
  byId('history').replaceChildren(...rows.map(row=>element('li',
    row.company+' · '+row.title+' · '+new Date(row.attemptAt).toLocaleString()+' · '+
    (row.receipt?'Confirmed · '+row.receipt:row.status==='confirmed'?'Confirmed by you':'Unverified'))));
}
function preview(target) {
  const {title,company,profile,resumeText,letterText,resumeVersion}=target.application;
  const checkbox=document.createElement('input');
  checkbox.type='checkbox';
  checkbox.autocomplete='off';
  checkbox.onchange=()=>controls(true);
  const label=element('label','');
  label.append(checkbox,' '+title+' · '+company);
  const details=document.createElement('details');
  details.append(element('summary','Check both documents · '+resumeVersion),
    element('h3','Resume'),element('pre',resumeText),element('h3','Cover letter'),element('pre',letterText));
  const card=document.createElement('article');
  card.append(label,element('small',postingOf(target)),element('p',Object.values(profile).join(' · ')),details);
  choices.push({target,checkbox});
  return card;
}
async function loadFiles() {
  if (controller) return;
  const files=[...packets.files];
  reset();
  const revision=generation;
  byId('progress').hidden=true;
  if (!files.length || files.length>10) return status('Choose 1 to 10 application files.');
  status('Checking application files locally…');
  const {queue=[]}=await chrome.storage.local.get('queue');
  const seen=[...queue],cards=[];
  for (const file of files) {
    let packet;
    try {
      if (!file.size || file.size>700000) throw new Error();
      packet=JSON.parse(await file.text());
    } catch {
      cards.push(element('p','Choose a valid application JSON file up to 700 KB.'));
      continue;
    }
    if (revision!==generation) return;
    try {
      const target=resolveEmployer(registry,packet);
      if (duplicate(seen,target)) {
        cards.push(element('p',target.application.title+' · Already tracked or selected. Check the original outcome.'));
        continue;
      }
      seen.push({...target.application,url:postingOf(target),assisted:true});
      cards.push(preview(target));
    } catch (error) {
      cards.push(element('p',error instanceof TypeError?'Invalid application file.':error.message));
    }
  }
  if (revision!==generation) return;
  byId('candidates').replaceChildren(...cards);
  controls(true);
  status(choices.length?'Select the applications you want to send.':'No eligible applications. Use the manual application flow.');
}

function interrupt(clear) {
  controller?.abort();
  if (clear) reset();
  else controls(true);
}
async function start(event) {
  if (!event.isTrusted || controller || !epoch || !consent.checked || consent.disabled || !limit.validity.valid) return;
  const targets=selected().map(({application,partner,job})=>{
    const {source,...pack}=application;
    // A pause consumes any previous preflight. Another explicit approval always
    // starts from a fresh target and checks the live job again.
    return resolveEmployer(registry,{...pack,kind:'careerkit-application',version:2,sourceUrl:partner.origin+'/jobs/'+job});
  });
  if (!targets.length || targets.length>10) return;
  const list=targets.map(({application:a,partner})=>a.title+' · '+a.company+' ('+partner.origin+')').join('\n');
  if (!confirm('Send '+targets.length+' application(s) automatically?\n\n'+list+
      '\n\nEach employer will receive your contact details and both documents. You cannot undo a submission.')) {
    controls(true);
    return;
  }
  const grant={epoch,since:Date.now(),companyLimit:limit.valueAsNumber};
  const run=new AbortController();
  controller=run;
  controls(true);
  const timeout=setTimeout(()=>run.abort(),grantTime);
  const log=new Map(targets.map(target=>[target,element('li','')]));
  function update(target,text) {
    const entry=log.get(target);
    entry.textContent=target.application.title+' · '+target.application.company+' · '+text;
    if (text.startsWith('Manual · Verification') || text.startsWith('Manual · The employer needs')) {
      const link=element('a','Open original posting');
      link.href=postingOf(target);
      link.target='_blank';
      link.rel='noopener noreferrer';
      entry.append(' ',link);
    }
  }
  for (const target of targets) update(target,'Waiting');
  byId('activity').replaceChildren(...log.values());
  byId('progress').hidden=false;
  status('Running with your approval. Leave this tab open.');
  try {
    const summary=await sendBatch(targets,grant,run.signal,update);
    status(summary);
  } catch {
    status('Stopped. Check your local outcomes and verify uncertain attempts before continuing.');
  } finally {
    clearTimeout(timeout);
    for (const [target,entry] of log) if (entry.textContent.endsWith(' · Waiting')) update(target,'Not sent.');
    controller=null;
    for (const {checkbox} of choices) checkbox.checked=false;
    controls(true);
    await history();
  }
}

async function init() {
  await chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  registry=validatePartners(partners,fixture);
  if (fixture) {
    const banner=element('strong','Controlled test only · Synthetic applications · No employer contacted');
    banner.className='lab';
    document.querySelector('main').prepend(banner);
  }
  const active=registry.filter(row=>Date.parse(row.expires)>Date.now());
  byId('availability').textContent=active.length?
    'Only jobs at the following destinations can qualify. AspirantsForYou checks current permission before each send.':
    'No approved employers in this version. Automatic submission is unavailable. You can still prepare documents and use supported autofill.';
  byId('employers').replaceChildren(...active.map(row=>element('li',row.company+' · '+row.origin+' · through '+new Date(row.expires).toLocaleString())));
  byId('fallback').hidden=!!active.length;
  await history();
  if (!active.length) return;
  epoch=await readEpoch();
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area!=='local') return;
    if (changes.deliveryEpoch || changes.paused?.newValue || changes.interview?.newValue) {
      epoch=changes.deliveryEpoch?.newValue || '';
      interrupt(true);
      byId('activity').replaceChildren();
      status('Approval ended. Reload to review new applications.');
    }
    if (changes.queue || changes.daily || changes.session || changes.interview || changes.paused) void history();
  });
  if (chrome.runtime.getManifest().background?.service_worker) {
    const offered=await chrome.runtime.sendMessage({kind:'claim-review'}).catch(()=>null);
    if (offered?.packet) {
      try {
        const target=resolveEmployer(registry,offered.packet);
        const {queue=[],deliveryEpoch,paused,interview}=await chrome.storage.local.get(['queue','deliveryEpoch','paused','interview']);
        if (!epoch || epoch!==offered.epoch || epoch!==deliveryEpoch || paused || interview) {
          status('Review cancelled. Check the current queue or recover your file in Tracker.');
        } else if (duplicate(queue,target)) status('Already tracked. Check the original outcome.');
        else {
          byId('candidates').replaceChildren(preview(target));
          status('Draft received from AspirantsForYou. Check the documents, then select and approve to send. Choosing files replaces this draft.');
        }
      } catch {status('This draft is no longer eligible. Check the original posting.');}
    }
  }
  byId('setup').hidden=false;
  controls(true);
  packets.onchange=()=>loadFiles().catch(()=>{reset();status('Unable to read these files. Check local storage.');});
  limit.oninput=()=>controls(true);
  consent.onchange=event=>controls(!event.isTrusted);
  byId('start').onclick=event=>start(event).catch(()=>{
    interrupt(true);
    status('Review failed or permission expired. Reload before checking applications again.');
  });
  byId('stop').onclick=()=>interrupt(true);
  byId('pause').onclick=()=>interrupt(false);
  addEventListener('pagehide',()=>interrupt(true));
}
init().catch(()=>{
  byId('setup').hidden=true;
  byId('availability').textContent='Could not check employer permissions or storage. Continue manually.';
});
