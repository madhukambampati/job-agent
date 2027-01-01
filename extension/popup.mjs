import { notifyCount } from './alerts.mjs';
import { finishCheck, pauseForCheck, pendingCheck, samePack, showChecks } from './verification.mjs';
import { publicPosting, readPosting } from './posting.mjs';
import { requestedJob, returnJob } from './return-job.mjs';
import { outcomeOffer, reportStage, returnAddress, shareOutcome } from './bridge-return.mjs';
import { resumeLabel, savedResumeLabel } from './resume-name.mjs';
import { portalFor, receiptProbe } from './portals.mjs';
import { pinpointGuidance, pinpointHost, pinpointLink } from './pinpoint.mjs';
import { questionKey } from './validation.mjs';
import { outcomeLabel, promptType } from './applicant.mjs';
import { packAllowed, progressText, retryCount, retryLimit, reviewOverlay } from './attempts.mjs';
import { directDestination, portalGuidance } from './direct.mjs';
import { claimReview, exportOutcome, finishFill, jobPath, priorReview, recordOutcome, sendReceipt, trackerChoices } from './reviews.mjs';
import { siteOrigin } from './generated/site.js';
import { applicationUrl, fieldPlan, fields, permitsScan, readSharedApplication, selectedJobText } from './lib.mjs';
import { documentAttachment, readApplication } from './application.mjs';
import { offerFill } from './fill-form.mjs';
import {formChoices} from './form-log.mjs';
import {offerSiteProfile} from './site-profile.mjs';
import { formSite } from './any-form.mjs';

const find = id => document.getElementById(id);
const status = message => { find('status').textContent = message; };
let reviewed, pending, expiryTimer, generation = 0;
function resetReview() {
  generation++;
  clearTimeout(expiryTimer);
  pending = null;
  find('confirm-site').hidden = true;
  find('remember-link').checked = false;
  find('import-details').open = false;
  find('import-expiry').removeAttribute('datetime');
  for (const id of ['import-job','import-origin','import-resume','import-letter','import-expiry','import-data','import-answers']) find(id).textContent = '';
  reviewed = null;
  find('review').hidden = true;
  find('plan').replaceChildren();
  find('questions').replaceChildren();
  find('single-use').hidden = true;
  find('finish-manually').hidden = true;
  find('issues').replaceChildren();
  find('verify').checked = false;
  status('');
}

function describePack(application, prefix = '') {
  const profile = Object.entries(application?.profile ?? {}).filter(([,value]) => value);
  const answers = application?.answers ?? [];
  find(prefix + 'data').textContent = application?.jobId ?
    resumeLabel(application.resumeVersion) + ' · ' + application.template + ' · ' + profile.length + ' profile fields · ' + answers.length + ' answers' : '';
  find(prefix + 'answers').textContent = [...profile.map(([key,value]) => fields[key] + ' · ' + value),
    ...answers.map(item => item.question + ' · ' + item.value)].join('\n');
}

async function loadDocuments() {
  resetReview();
  const attempt = generation;
  const { application, posting } = await chrome.storage.session.get(['application','posting']);
  const { resumes = [] } = await chrome.storage.local.get('resumes');
  if (attempt!==generation) return;
  describePack(application);
  find('packet').hidden = !application;
  find('job').textContent = application ? application.title + ' · ' + application.company : '';
  find('source').textContent = application ? 'Source · ' + (posting || application.source) : '';
  find('resume').textContent = application?.resumeText ?? '';
  find('letter').textContent = application?.letterText ?? '';
  // A paired review binds both drafts and their template to the Tracker ID.
  // The applicant may omit the resume, but changing it needs a new review.
  find('resume-choice').hidden = !resumes.length;
  find('version').replaceChildren(
    ...(application ? [new Option('Reviewed resume · DOCX','tailored')] : []),
    new Option('No resume', ''),
    ...(application?.jobId ? [] : resumes.map(item => new Option(savedResumeLabel(item,resumes), item.id))),
  );
}

const onCareerKit = url => Boolean(siteOrigin && applicationUrl(url) && new URL(url).origin === siteOrigin);
const employerPermitted = (url, origins) => !onCareerKit(url) && permitsScan(url, origins);
const expired = 'No current share found. Choose Share with extension on AspirantsForYou, then import within one minute.';

async function readCareerKitTab(previous) {
  const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
  if (!tab?.id || !onCareerKit(tab.url) || (previous && (tab.id !== previous.tabId || tab.url !== previous.url))) throw new Error();
  const target = previous ? { tabId:tab.id, documentIds:[previous.documentId] } : { tabId:tab.id };
  const [{ documentId, result }] = await chrome.scripting.executeScript({
    target, func:readSharedApplication, args:[tab.url, siteOrigin],
  });
  if (!documentId || !result || (previous && (previous.documentId !== documentId ||
      previous.json !== result.json || previous.expires !== result.expires))) throw new Error();
  const application = await readApplication(new Blob([result.json]));
  const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
  if (active?.id !== tab.id || active.url !== tab.url || result.expires <= Date.now()) throw new Error();
  return { ...result, application, tabId:tab.id, url:tab.url, documentId };
}

let tracker;
const trackerRows = state => [...formChoices(state.forms),...trackerChoices(state)];
async function offerReceipts(tab) {
  if (!siteOrigin || !tab?.id || tab.url !== siteOrigin + '/application-tracker/') return;
  find('site').hidden = true;
  status('Waiting for Tracker to load…');
  const [{documentId,result}] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:sendReceipt,args:[siteOrigin,null]});
  if (!documentId || !result) {
    status('Tracker is unavailable. Reload Tracker and reopen the extension, or import your exported outcome.');
    return;
  }
  status('');
  const options = trackerRows(await chrome.storage.local.get(['queue','checks','pastFills','forms']));
  if (!options.length) { status('No applications to update yet. Review an employer form first.'); return; }
  tracker = { tabId:tab.id, documentId, url:tab.url, receipts:new Map(options.map(row => [row.id,row.receipt])) };
  find('tracker-list').replaceChildren(new Option('Select an application',''), ...options.map(row =>
    new Option(row.title + ' · ' + row.company + ' · ' + row.status,row.id)));
  find('tracker').hidden = false;
}
find('tracker-list').onchange = () => {
  const data = tracker?.receipts.get(find('tracker-list').value);
  find('send-receipt').disabled = !data;
  if (!data) { find('tracker-details').textContent = ''; return; }
  const packet = JSON.parse(data);
  const record = packet.outcomes?.[0] ?? packet;
  find('tracker-details').textContent = [record.url,record.portal,progressText(record),record.resumeVersion && resumeLabel(record.resumeVersion),record.template,
    new Date(record.at).toLocaleString()].filter(Boolean).join(' · ');
};
find('send-receipt').onclick = async () => {
  const id = find('tracker-list').value;
  const data = tracker?.receipts.get(id);
  if (!data) return;
  find('send-receipt').disabled = true;
  try {
    const current = trackerRows(await chrome.storage.local.get(['queue','checks','pastFills','forms']));
    const [tab] = await chrome.tabs.query({ active:true,currentWindow:true });
    if (tab?.id !== tracker.tabId || tab.url !== tracker.url || id !== find('tracker-list').value ||
        current.find(row => row.id === id)?.receipt !== data) throw new Error();
    const [{result}] = await chrome.scripting.executeScript({
      target:{tabId:tab.id,documentIds:[tracker.documentId]},func:sendReceipt,args:[siteOrigin,data],
    });
    status(result ? 'Receipt shared. Review the update in Tracker.' : 'No matching review acknowledged. Check Tracker or import the exported outcome.');
  } catch { status('Tracker or the receipt changed. Open the popup again or export the outcome.'); }
};

find('import-site').onclick = async () => {
  resetReview();
  const attempt = generation;
  try {
    const packet = await readCareerKitTab();
    if (attempt !== generation) return;
    pending = packet;
    const { application } = packet;
    describePack(application,'import-');
    find('import-job').textContent = application.title + ' · ' + application.company;
    find('import-origin').textContent = 'Listing source · ' + application.source;
    const expires = new Date(packet.expires);
    find('import-expiry').dateTime = expires.toISOString();
    find('import-expiry').textContent = expires.toLocaleTimeString();
    find('import-resume').textContent = application.resumeText;
    find('import-letter').textContent = application.letterText;
    find('confirm-site').hidden = false;
    expiryTimer = setTimeout(() => { resetReview(); status(expired); }, packet.expires - Date.now());
  } catch { if (attempt === generation) status(expired); }
};
find('remember-link').onchange = () => {
  if (!pending) return;
  find('import-origin').textContent = 'Listing source · ' + (find('remember-link').checked ? new URL(JSON.parse(pending.json).sourceUrl).href : pending.application.source);
};
find('cancel-site').onclick = resetReview;
find('accept-site').onclick = async () => {
  if (!pending) return;
  const packet = pending;
  const remember = find('remember-link').checked;
  resetReview();
  const attempt = generation;
  try {
    // Re-read the same document, catching revoked, changed and expired shares.
    const { application } = await readCareerKitTab(packet);
    if (attempt !== generation) return;
    await chrome.storage.session.remove(['posting','originalReview']);
    await chrome.storage.session.set(remember ? { application, posting:new URL(JSON.parse(packet.json).sourceUrl).href } : { application });
    await loadDocuments();
    status('Application ready for review. Open the permitted employer form to continue.');
  } catch { if (attempt === generation) status(expired); }
};

find('options').onclick = () => chrome.runtime.openOptionsPage();
find('version').onchange = resetReview;
find('once').onchange = resetReview;
find('application').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  resetReview();
  try {
    const rememberLink = find('remember-file-link').checked;
    find('remember-file-link').checked = false;
    const { posting, ...application } = await readApplication(file, rememberLink);
    await chrome.storage.session.remove(['posting','originalReview']);
    await chrome.storage.session.set(posting ? { application, posting } : { application });
    await loadDocuments();
    status('Application ready for review. Scan the employer form when ready.');
  } catch (error) {
    status(error.message);
  }
};
find('clear-application').onclick = async () => {
  resetReview();
  await chrome.storage.session.remove(['application','posting','originalReview']);
  await loadDocuments();
  status('Application cleared from this browser session.');
};

// Each entry keeps a lazy getter, so only checked fields generate documents
// or pass values to the isolated script.
function fieldValue(mapping, profile, resume, application) {
  if (mapping.key === 'resume') {
    if (resume) return { label:resume.name, read:() => ({ name:resume.name, type:resume.type, bytes:resume.bytes }) };
    if (application && find('version').value === 'tailored') {
      return { label:'Resume.docx', read:() => documentAttachment(application.resumeText, 'resume', application.template) };
    }
  } else if (mapping.key === 'letter' && application) {
    return mapping.kind === 'file'
      ? { label:'Cover-Letter.docx', read:() => documentAttachment(application.letterText, 'letter', application.template) }
      : { label:'Cover letter text', read:() => application.letterText };
  } else if (mapping.key === 'answer') {
    const answer = application?.answers?.find(item => questionKey(item.question) === questionKey(mapping.label));
    if (answer) return { label:answer.value, read:() => answer.value };
  } else if (Object.hasOwn(fields, mapping.key) && profile[mapping.key]) {
    return { label:profile[mapping.key], read:() => profile[mapping.key] };
  }
}

function askOnce(mapping, type) {
  const label = document.createElement('label'), input = document.createElement('input');
  input.type = type === 'years' ? 'text' : type;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 240;
  if (type === 'years') {
    input.inputMode = 'decimal';
    input.pattern = '[0-9]{1,2}([.][0-9]{1,2})?';
    input.title = 'Use years as a number, such as 2.5.';
  }
  input.setAttribute('aria-describedby','once-help');
  input.oninput = () => { find('verify').checked = false; };
  label.append(mapping.label + (mapping.required ? ' · Required' : ' · Optional'), input);
  find('questions').append(label);
  return { mapping, input };
}

function updateApproval() {
  const all = reviewed.choices.every(({ checkbox }) => checkbox.checked);
  find('select-all').hidden = find('saved-heading').hidden = !reviewed.choices.length;
  find('select-all').textContent = reviewed.prompts.length
    ? (all ? 'Deselect saved fields' : 'Select saved fields') : all ? 'Clear selection' : 'Select all shown';
  const needed = reviewed.auto || reviewed.choices.some(({ mapping, checkbox }) => checkbox.checked && ['file','letterText'].includes(mapping.kind));
  find('verify-label').hidden = reviewed.quick || !needed;
  if (find('verify-label').hidden) find('verify').checked = false;
  find('share-notice').hidden = !reviewed.quick;
  find('fill').textContent = reviewed.quick ? 'Approve and fill' : 'Fill selected fields';
  if (reviewed.quick) find('fill').setAttribute('aria-describedby','destination local-review share-notice');
  else find('fill').removeAttribute('aria-describedby');
}

find('select-all').onclick = () => {
  find('verify').checked = false;
  const all = reviewed.choices.every(({ checkbox }) => checkbox.checked);
  for (const { checkbox } of reviewed.choices) checkbox.checked = !all;
  updateApproval();
};

function offerPosting(tab, resumes) {
  const publication = publicPosting(tab?.url);
  const route = directDestination(tab?.url);
  const source = publication || route;
  if (!source || !tab.id) return;
  find('posting-provider').textContent = source.provider + (publication ? ' · Public posting' : ' · Application');
  find('posting-origin').textContent = source.origin;
  find('posting-options').hidden = !publication;
  const single = resumes.length===1 ? resumes[0] : null;
  find('quick-choice').hidden = !single;
  if (single) {
    find('quick-resume').textContent = savedResumeLabel(single,resumes);
  }
  const saved = find('start-resume');
  saved.replaceChildren(new Option('Add a resume in the next step',''),
    ...resumes.map(item=>new Option(savedResumeLabel(item,resumes),item.id)));
  if (single) saved.value=single.id;
  saved.disabled=!resumes.length;
  find('allow-posting').onchange = () => { find('capture').disabled = !find('allow-posting').checked; };
  find('capture').onclick = () => capture(false);
  find('start-apply').onclick = () => capture(true);
  async function capture(start) {
    if (start ? !route?.form || find('start-application').hidden || find('start-apply').disabled :
        !publication || !find('allow-posting').checked || find('capture').disabled) return;
    resetReview();
    const attempt = generation;
    const keep = start || find('keep-posting').checked;
    const version = start ? saved.value : single && find('quick-draft').checked ? single.id : '';
    find('start-apply').disabled = find('capture').disabled = true;
    find('capture-status').textContent = 'Checking this posting…';
    let key;
    async function checkActive() {
      const [current] = await chrome.tabs.query({active:true,currentWindow:true});
      if (generation!==attempt || current?.id!==tab.id || current.url!==tab.url) throw new Error();
      if (start) {
        if (find('start-application').hidden || saved.value!==version) throw new Error();
      } else if (!find('allow-posting').checked || find('keep-posting').checked!==keep ||
          (version && !find('quick-draft').checked)) throw new Error();
    }
    try {
      await checkActive();
      const [{documentId,result}] = await chrome.scripting.executeScript({
        target:{tabId:tab.id},func:readPosting,args:[{url:tab.url,provider:source.provider,allowIncomplete:start}],
      });
      if (!documentId || !result) throw new Error();
      await checkActive();
      const [{result:unchanged}] = await chrome.scripting.executeScript({
        target:{tabId:tab.id,documentIds:[documentId]},func:expected=>location.href===expected,args:[tab.url],
      });
      if (!unchanged) throw new Error();
      const destination = await chrome.tabs.create({url:'about:blank',active:false});
      key = 'selectedJob:' + destination.id;
      await checkActive();
      await chrome.storage.session.set({ [key]:{
        ...result, origin:source.origin, provider:source.provider, version,
        ...(start ? {start:tab.url===route.form ? 'form' : 'posting'} : {}),
        ...(keep ? {link:source.link,sourceTab:tab.id} : {}), expires:Date.now()+60_000,
      }});
      await chrome.tabs.update(destination.id,{url:chrome.runtime.getURL('prepare.html'),active:true});
    } catch {
      if (key) await chrome.storage.session.remove(key);
      find('capture-status').textContent = 'Cannot verify a single public job here. Check the opening, complete any sign-in yourself or paste the details manually.';
    } finally {
      find('allow-posting').checked = false;
      find('capture').disabled = true;
      find('start-apply').disabled = false;
    }
  };
}

find('selection').onclick = async () => {
  resetReview();
  const attempt = generation;
  let key;
  find('selection').disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    const url = applicationUrl(tab?.url) ? tab.url : '';
    const { origins = [] } = await chrome.storage.local.get('origins');
    if (!tab?.id || !employerPermitted(url, origins) || !url.startsWith('https://') || new URL(url).port) {
      status('Use a permitted employer HTTPS page and approve its exact origin first.'); return;
    }
    const [{ documentId, result:current }] = await chrome.scripting.executeScript({
      target:{ tabId:tab.id }, func:expected => location.href === expected, args:[url],
    });
    if (!documentId || !current || generation !== attempt) throw new Error();
    const [{ result }] = await chrome.scripting.executeScript({
      target:{ tabId:tab.id, documentIds:[documentId] }, func:selectedJobText, args:[url],
    });
    if (result.blocked) { status('Complete authentication or verification manually before selecting a job description.'); return; }
    if (!result.description) {
      status('Select up to 100,000 characters of public job description text outside forms and editable areas.'); return;
    }
    const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
    const latest = await chrome.storage.local.get('origins');
    if (attempt !== generation || active?.id !== tab.id || active.url !== url || !employerPermitted(url, latest.origins ?? [])) throw new Error();

    // Bind the single-use handoff to the new tab, without URL parameters.
    const destination = await chrome.tabs.create({ url:'about:blank', active:false });
    key = 'selectedJob:' + destination.id;
    await chrome.storage.session.set({
      [key]:{ description:result.description, origin:new URL(url).origin, expires:Date.now() + 60_000 },
    });
    await chrome.tabs.update(destination.id, { url:chrome.runtime.getURL('prepare.html'), active:true });
  } catch {
    if (key) await chrome.storage.session.remove(key);
    status('The page changed or the selection could not be read. Try again or paste the description manually.');
  } finally { find('selection').disabled = false; }
};

// The only opt-in skip-review path is a local, non-networking QA simulation.
// No website-supplied packet can activate this mode or grant permissions.
function simulationAllowed({url, origins, application, posting, simulate}) {
  if (!url || simulate !== true || siteOrigin !== 'http://127.0.0.1:4173') return false;
  const portal = portalFor(url);
  const target = new URL(url);
  return Boolean(portal?.fixture && target.pathname.startsWith('/fixture/') && !target.search && !target.hash &&
    application?.source === target.origin && application.jobId === portal.job && posting === url && origins.includes(target.origin));
}

async function probe(mode, {tabId,documentId,id}, url) {
  const [current] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!documentId || current?.id !== tabId || current.url !== url || !portalFor(url)?.job) return false;
  const [{result}] = await chrome.scripting.executeScript({
    target:{tabId,documentIds:[documentId]},func:receiptProbe,args:[mode,url,id,portalFor(url)],
  });
  return result === true;
}

async function checkReceipt() {
  const saved = outcome;
  if (!saved || saved.status === 'confirmed') return false;
  const { receipt } = await chrome.storage.session.get('receipt');
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  const { origins = [] } = await chrome.storage.local.get('origins');
  if (!receipt || receipt.id !== saved.id || receipt.expires <= Date.now() || !tab?.url ||
      receipt.tabId !== tab.id || jobPath(tab.url) !== saved.employerPath ||
      !employerPermitted(tab.url, receipt.once ? [new URL(tab.url).origin] : origins)) return false;
  if (saved.status === 'review') {
    const [{result}] = await chrome.scripting.executeScript({
      target:{tabId:tab.id,documentIds:[receipt.documentId]},func:fieldPlan,args:[null,tab.url,null,true],
    });
    if (result.blocked) {
      await interrupted(result.reason,{url:tab.url,tabId:tab.id,application:saved,auto:true,reviewId:saved.id,started:true},
        'The portal requires verification. Do not submit again.');
      return 'paused';
    }
  }
  if (!(await probe('check',receipt,tab.url))) {
    if (saved.status === 'review' && await probe('attempted',receipt,tab.url) &&
        outcome?.id === saved.id && outcome.status === 'review') {
      find('outcome-label').textContent = 'Submission unverified';
      find('outcome-state').textContent = 'The form attempted to submit. No matching receipt yet. Do not send again.';
      find('outcome-next').textContent = 'Check again for a receipt or record an unverified outcome while you wait for the employer.';
      await reportStage({tabId:tab.id,url:tab.url,application:saved},'unverified');
    }
    return false;
  }
  if (!(await recordOutcome(saved,'confirmed','observed'))) return false;
  await chrome.storage.session.remove('receipt');
  await showAssistance();
  return true;
}
find('receipt').onclick = async () => {
  const result = await checkReceipt().catch(() => false);
  if (result === true) status('Portal confirmation recorded on this device.');
  else if (!result) status('No matching receipt on this document. Verify with the employer or mark unverified. Do not resubmit.');
};

const unsupportedText = find('unsupported').textContent;
const wrongJob = 'Autofill is limited to the exact employer and job in your saved link. Keep the posting link when importing, then open that job’s supported form. Otherwise use your reviewed documents manually.';
let outcome;
async function showVerification() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  const {application} = await chrome.storage.session.get('application');
  const {origins=[]} = await chrome.storage.local.get('origins');
  await showChecks({tab,application,origins,reset:resetReview,resume:(check,once)=>scanTab(check.auto,{check,once,tabId:tab.id})});
}
async function interrupted(cause, context, message) {
  const saved = await pauseForCheck({...context, reason:cause});
  await reportStage(context,'blocked');
  if (saved) {
    await showVerification();
    find('verification').scrollIntoView();
  }
  const step = portalGuidance(context.url,cause);
  status(message + (step ? ' '+step : '') + (saved ? ' This job is paused. Recheck from Verification needed when ready.' : ' Review the employer page manually.'));
}
const copyLabels = {givenName:'First name',familyName:'Last name',name:'Full name',email:'Email',tel:'Phone',city:'City',
  country:'Country',linkedin:'LinkedIn',github:'GitHub',portfolio:'Portfolio'};
// Manual forms are completed by the applicant. Nothing
// is read from the page, and one click copies one saved value.
async function showCopyDetails(url) {
  const portal = url && portalFor(url);
  const { profile = {} } = portal?.unsupported ? await chrome.storage.local.get('profile') : {};
  const rows = Object.entries(copyLabels).filter(([key]) => typeof profile[key]==='string' && profile[key]);
  find('copy-details').hidden = !rows.length;
  find('copy-list').replaceChildren(...rows.map(([key,label]) => {
    const item = document.createElement('li'), button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy ' + label;
    button.onclick = async () => {
      try { await navigator.clipboard.writeText(profile[key]); status(label + ' copied.'); }
      catch { status('Clipboard unavailable. Open your profile in settings to copy this detail.'); }
    };
    item.append(button);
    return item;
  }));
}
async function showAssistance() {
  const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
  const session = await chrome.storage.session.get(['application','posting','simulate','receipt','originalReview']);
  const { application, posting, simulate, receipt, originalReview } = session;
  const { origins = [], queue = [], pastFills = [] } = await chrome.storage.local.get(['origins','queue','pastFills']);
  const url = applicationUrl(tab?.url);
  const origin = url && new URL(url).origin;
  const pinpoint = Boolean(url && pinpointHost(new URL(url).hostname));
  const manualLink = pinpoint && pinpointLink(tab.url);
  const matches = packAllowed(url, application, posting, siteOrigin);
  const previous = priorReview(queue, url, application, posting);
  // Pinpoint has no supported fill or receipt. Never tie a different job's
  // pending review or drafts to the manual form in this tab.
  outcome = pinpoint ? undefined : previous?.assisted && previous.status !== 'verification' ? previous : queue.find(row => row.assisted && row.status === 'review');
  find('assist').hidden = !application || !url || !matches || !employerPermitted(url, [origin]) || Boolean(previous || outcome);
  find('scan').hidden = pinpoint || onCareerKit(url) || Boolean(application && url && portalFor(url)?.job);
  find('employer-selection').hidden = pinpoint || onCareerKit(url);
  find('application').closest('section').hidden = pinpoint;
  const tries = retryCount(pastFills,url);
  find('retry').textContent = !tries ? '' : tries > retryLimit ? 'Retry limit reached. Finish manually with your reviewed files.'
    : 'Previous review stopped. Check the employer page first. Retry ' + tries + ' of ' + retryLimit + ' requires a fresh review.';
  find('auto').disabled = tries > retryLimit;
  find('auto').textContent = simulationAllowed({url,origins,application,posting,simulate})
    ? 'Run offline test application' : 'Review fields to fill';
  // Only a reviewed pack tied to an exact direct application route can
  // offer a one-tab scan. This includes drafts prepared in the extension.
  const shortcut = !find('assist').hidden && !find('auto').disabled && application.jobId &&
    directDestination(posting)?.form === tab.url;
  find('apply-shortcut').hidden = !shortcut;
  const pairedReview = Boolean(returnAddress(session,tab,application?.jobId));
  find('stage-notice').hidden = !pairedReview;
  find('apply').setAttribute('aria-describedby',pairedReview ? 'site-permission stage-notice' : 'site-permission');
  // A paired job already has the approved documents. Keep changing the
  // application available without interrupting the review with import tools.
  if (find('application-options-title').hidden===pairedReview) {
    find('application-options-title').hidden = !pairedReview;
    find('application-options').open = !pairedReview;
  }
  if (originalReview && originalReview.employerTabId===tab?.id) {
    // Clear this tab's cue and restore any global verification badge.
    void chrome.action.setBadgeText({tabId:tab.id,text:null}).catch(()=>{});
    void chrome.action.setTitle({tabId:tab.id,title:chrome.runtime.getManifest().name}).catch(()=>{});
  }
  // Do not turn a generic employer URL, unsupported portal, challenge or
  // existing review into a new application. No page data is read here.
  const route = directDestination(tab?.url);
  const start = route?.form && (tab.url===route.form || tab.url===route.link) &&
    find('assist').hidden && !priorReview(queue,route.form,null,route.link) &&
    !queue.some(row=>row.assisted && row.status==='review') && tries<=retryLimit && !onCareerKit(url);
  find('start-application').hidden = !start;
  find('posting-options').open = !start;
  find('posting-options-title').hidden = !start;
  find('public-job').hidden = !start && (!publicPosting(tab?.url) || onCareerKit(url));
  find('standard-assist').open = !shortcut;
  find('standard-title').hidden = !shortcut;
  find('apply').onclick = shortcut
    ? () => scanTab(true, null, {tabId:tab.id, url:tab.url, application, posting})
    : null;
  find('assist-title').textContent = !find('assist').hidden ? application.title + ' · ' + application.company : '';
  find('assist-destination').textContent = origin;
  await showCopyDetails(pinpoint && !manualLink?.form ? '' : url);
  const guidance = pinpoint ? pinpointGuidance(manualLink) : portalGuidance(url,'review');
  find('unsupported').textContent = guidance || (matches ? unsupportedText : wrongJob);
  find('unsupported').hidden = !url || Boolean(formSite(url)) || (!application && !guidance) || onCareerKit(url) || (matches && employerPermitted(url, [origin]));
  find('once-label').hidden = origins.includes(origin);
  find('once').checked = false;
  find('outcome').hidden = !outcome;
  const offer = siteOrigin && outcomeOffer(session,tab,outcome);
  const share = find('return-receipt');
  find('return-offer').hidden = !offer;
  share.disabled = !offer;
  share.onclick = offer ? async () => {
    share.disabled = true;
    if (await shareOutcome(offer).catch(()=>false)) {
      find('outcome-next').textContent = 'Review the result in your original Apply tab to update Tracker.';
    } else {
      find('return-offer').hidden = true;
      find('outcome-tracker').hidden = false;
      find('outcome-next').textContent = 'The original review or result is unavailable. Open Tracker and choose this application in the extension.';
    }
  } : null;
  if (!outcome) {
    find('receipt').hidden = true;
    return;
  }
  find('outcome-title').textContent = outcome.title + ' · ' + outcome.company;
  find('outcome-label').textContent = outcomeLabel(outcome);
  find('outcome-state').textContent = {
    review:progressText(outcome.progress) || 'Review pending. Check the employer page and submit there only if you approve. Reopen AspirantsForYou to record the result.',
    unverified:'Submission unverified. Do not repeat it. Check with the employer before updating this result.',
    confirmed:outcome.confirmation?.kind === 'observed' ? 'Matching portal receipt observed. Repeat filling is blocked.' :
      'Employer confirmation recorded by you. Repeat filling is blocked.',
  }[outcome.status];
  find('receipt').hidden = outcome.status === 'confirmed' || !receipt || receipt.id !== outcome.id || receipt.tabId !== tab?.id ||
    receipt.expires <= Date.now() || jobPath(url) !== outcome.employerPath;
  const link = find('outcome-tracker');
  link.hidden = true;
  if (outcome.status === 'review') {
    find('outcome-next').textContent = find('receipt').hidden
      ? 'Automatic receipt checks are unavailable here. If you submitted, record what the employer showed you.'
      : 'After submitting, reopen this extension to check for a receipt. If you’re unsure, choose unverified and avoid sending again.';
  } else if (siteOrigin && outcome.jobId) {
    // No applicant data or action in the URL. Sharing the receipt still
    // requires the applicant to select the job and approve the transfer.
    link.href = siteOrigin + '/application-tracker/';
    link.hidden = Boolean(offer) || tab?.url === link.href;
    find('outcome-next').textContent = offer ? 'Return this result to the same review to update Tracker.'
      : link.hidden ? 'Choose this application in Update an application above.'
      : 'To share the result, open Tracker and choose this application in the extension.';
  } else {
    find('outcome-next').textContent = 'Export this outcome and import it in Tracker to update the application.';
  }
  find('result').value = '';
  find('result-label').hidden = find('record').hidden = outcome.status === 'confirmed';
  find('record').disabled = true;
  find('outcome-export').hidden = find('export-outcome').hidden = outcome.status === 'review';
  for (const option of find('result').options) option.disabled = Boolean(option.value && outcome.status !== 'review' && option.value !== 'confirmed');
}

find('result').onchange = () => { find('record').disabled = !find('result').value; };
find('record').onclick = async () => {
  if (!outcome || !find('result').value) return;
  find('record').disabled = true;
  try {
    const saved = await recordOutcome(outcome, find('result').value);
    await showAssistance();
    status(saved ? 'Review updated on this device.' : 'The review changed. Check the latest result.');
  } catch { status('Could not save the outcome. Check your local queue before trying again.'); }
};
find('export-outcome').onclick = () => {
  if (!outcome || !['confirmed','unverified'].includes(outcome.status)) return;
  const data = { version:1, kind:'careerkit-extension-outcomes', outcomes:[exportOutcome(outcome)] };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
  link.download = 'aspirantsforyou-application-outcome.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  status('Import this file in Tracker. The job link must match.');
};

find('scan').onclick = () => scanTab(false);
find('auto').onclick = () => scanTab(true);

// A different popup or preparation tab can replace a session while mappings
// are read or files are generated. Do not rely on asynchronous change events.
async function checkPacket(scan, url, application, posting) {
  const latest = await chrome.storage.session.get(['application','posting']);
  if (scan!==generation || posting!==latest.posting ||
      JSON.stringify(application)!==JSON.stringify(latest.application) ||
      !packAllowed(url, latest.application, latest.posting, siteOrigin)) throw new Error();
}

async function scanTab(auto, resumeCheck = null, shortcut = null) {
  resetReview();
  const scan = generation;
  try {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    const url = applicationUrl(tab?.url) ? tab.url : '';
    const { origins = [], profile = {}, resumes = [] } = await chrome.storage.local.get(['origins','profile','resumes']);
    const { application, posting, simulate, lastHandoff } = await chrome.storage.session.get(['application','posting','simulate','lastHandoff']);
    if (!packAllowed(url, application, posting, siteOrigin)) { status(wrongJob); return; }
    if (shortcut) {
      if (shortcut.tabId !== tab?.id || shortcut.url !== url) { status(wrongJob); return; }
      await checkPacket(scan, url, shortcut.application, shortcut.posting);
    }
    // A bound application always goes through the same cap, review and
    // outcome controls, even if the applicant used the standalone scan button.
    if (application && portalFor(url)?.job) auto = true;
    const check = await pendingCheck(url);
    if (check && !resumeCheck) {
      status('Complete authentication or verification manually. Recheck from Verification needed.');
      find('verification').scrollIntoView();
      return;
    }
    if (resumeCheck && (!check || resumeCheck.check.id !== check.id || resumeCheck.tabId !== tab?.id ||
        !samePack(check,application) || !url || check.origin !== new URL(url).origin)) {
      status('Open the original employer form and reviewed application before rechecking.');
      return;
    }
    if (resumeCheck) find('once').checked = resumeCheck.once;
    const once = Boolean(shortcut) || ((auto || resumeCheck) && find('once').checked && !find('once-label').hidden && url && new URL(url).origin === find('assist-destination').textContent);
    if ((auto && !application) || !tab?.id || !employerPermitted(url, once ? [new URL(url).origin] : origins)) {
      status('Approve a permitted form origin in AspirantsForYou before scanning.'); return;
    }
    const { queue = [] } = await chrome.storage.local.get('queue');
    const previous = priorReview(queue, url, application, posting);
    if (previous && (!check || previous.checkId !== check.id)) {
      status('Already tracked. Check your outcome before applying again.'); return;
    }
    await checkPacket(scan, url, application, posting);
    const [{ result, documentId }] = await chrome.scripting.executeScript({
      target:{tabId:tab.id},func:fieldPlan,args:[null,url,portalFor(url),Boolean(check?.manualOnly)],
    });
    await checkPacket(scan,url,application,posting);
    if (result.blocked) {
      await interrupted(result.reason,{url,tabId:tab.id,application,posting,auto},'Complete authentication or verification manually.');
      return;
    }
    if (check) {
      if (!check.manualOnly && !result.formReady) {
        status('No identifiable application form yet. Return to the original form and recheck or continue manually.');
        return;
      }
      const problem = await finishCheck(check);
      if (problem) { status(problem); return; }
      if (check.manualOnly) {
        await showAssistance();
        status('Check the employer form manually. No fields were repeated. Record the outcome only after reviewing the employer page.');
        return;
      }
    }
    // Enforce the pairing again at scan time, even after a stale selection.
    const resume = application?.jobId ? undefined : resumes.find(item => item.id === find('version').value);
    // Preview and attach using the same filename. Keep the original local
    // record unchanged for outcome matching.
    const attachment = resume && { ...resume, name:savedResumeLabel(resume,resumes) };
    const choices = [], prompts = [];
    // A connected review can deliberately omit every contact field.
    // Never replace that choice with a different local profile in Apply.
    const paired = application?.jobId && lastHandoff === application.jobId;
    const sourceProfile = paired || Object.keys(application?.profile ?? {}).length ? application.profile : profile;
    for (const mapping of result.matches) {
      if (application?.jobId && mapping.rejectsDocx) {
        result.manual.push(mapping.label);
        result.failures.push({label:mapping.label,reason:'This upload does not accept DOCX. Attach a supported file on the employer form.'});
        continue;
      }
      const value = fieldValue(mapping, sourceProfile, attachment, application);
      if (!value) {
        const type = auto && application?.jobId && portalFor(url)?.job && promptType(mapping);
        if (type && prompts.length < 12) {
          prompts.push(askOnce(mapping,type));
          continue;
        }
        if (mapping.required || portalFor(url)) {
          result.manual.push(mapping.label);
          result.failures.push({label:mapping.label,reason:mapping.key==='answer' ?
            'No matching approved answer in your answer bank.' : 'No approved value in your profile or documents.'});
        }
        continue;
      }
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = auto;
      checkbox.onchange = () => { find('verify').checked = false; updateApproval(); };
      label.append(checkbox, mapping.label + ' · ' + value.label);
      find('plan').append(label);
      choices.push({ mapping, read:value.read, checkbox });
    }
    reviewed = { tabId:tab.id, documentId, url, choices, prompts, auto, application, posting, once, selectedResume:resume, quick:Boolean(shortcut) };
    if (!check && auto && !once && application?.profile && Object.keys(application.profile).length && !result.manual.length && !prompts.length && choices.some(choice => choice.mapping.key === 'resume') &&
        find('version').value === 'tailored' && simulationAllowed({url,origins,application,posting,simulate})) {
      await fillApproved(true);
      return;
    }
    find('local-review').hidden = !auto;
    find('local-review').textContent = auto ? 'Filling starts a local review for ' + application.title + ' at ' + application.company +
      '. Tracker link · ' + (posting || jobPath(url)) + (application.jobId ? '. Selected documents and saved answers are kept in your local review history.' : '') : '';
    find('destination').textContent = new URL(url).origin;
    const canFill = choices.length + prompts.length > 0;
    find('review').hidden = !canFill;
    find('single-use').hidden = !prompts.length;
    find('finish-manually').hidden = !result.manual.length;
    find('finish-manually').textContent = 'Complete on the employer site · ' + [...new Set(result.manual)].join(', ');
    updateApproval();
    if (shortcut && canFill) find('review').focus({preventScroll:true});
    if (auto && canFill) find('review').scrollIntoView();
    await reportStage({tabId:tab.id,url,application},canFill ? 'review' : 'blocked');
    if (result.manual.length || prompts.length) await notifyCount('missing',new Set(result.manual).size + prompts.length);
    fieldIssues(result);
    status((result.step ? result.step+' · ' : '') + (canFill ? 'Select the entries to share.' : 'No supported empty fields match your profile or documents.') +
      (result.manual.length ? ' Fields for manual review: ' + result.manual.join(', ') : ''));
  } catch { status('This page cannot be scanned.'); }
};

// Render applicant-visible details only in this popup, never in the page,
// activity history, Tracker event payload or console.
function fieldIssues(result,missing=[]) {
  const failures = new Map((result.failures ?? []).map(item=>[item.label,item.reason]));
  for (const field of missing) if (!failures.has(field.label)) {
    failures.set(field.label,'This field changed, disappeared or was already filled. Check the employer form.');
  }
  find('issues').replaceChildren(...Array.from(failures,([label,reason])=>{
    const item = document.createElement('li');
    const name = document.createElement('bdi');
    name.textContent = label;
    item.append(name,' · '+reason);
    return item;
  }));
}

find('fill').onclick = () => fillApproved(false);
async function fillApproved(simulation) {
  if (!reviewed) return;
  const { tabId, documentId, url, choices, prompts, auto, application, posting, once, selectedResume, quick } = reviewed;
  const checked = choices.filter(choice => choice.checkbox.checked);
  for (const { mapping, input } of prompts) {
    const value = input.value.trim();
    if (!value) continue;
    if (!input.reportValidity()) { input.focus(); return; }
    checked.push({ mapping:{...mapping,oneTime:true}, read:() => value });
  }
  if (!checked.length) { status('Choose at least one field.'); return; }
  if (!simulation && !find('verify-label').hidden && !find('verify').checked) {
    status('Verify the employer, role and documents before sharing.'); return;
  }
  resetReview();
  const scan = generation;
  try {
    status('Preparing selected fields…');
    const approved = await Promise.all(checked.map(async ({ mapping, read }) => ({ ...mapping, value:await read() })));
    const [current] = await chrome.tabs.query({ active:true, currentWindow:true });
    const { origins = [] } = await chrome.storage.local.get('origins');
    if (scan !== generation || current.id !== tabId || current.url !== url ||
        !employerPermitted(url, once && (quick || find('once').checked) ? [new URL(url).origin] : origins) || !documentId) throw new Error();
    await checkPacket(scan, url, application, posting);
    // Recheck without rebuilding the approved control identities or sharing
    // values. A new challenge must not start a charged attempt.
    const [{result:preflight}] = await chrome.scripting.executeScript({
      target:{tabId,documentIds:[documentId]},func:fieldPlan,args:[null,url,null,true],
    });
    await checkPacket(scan,url,application,posting);
    if (preflight.blocked) {
      await interrupted(preflight.reason,{url,tabId,application,posting,auto},'Form changed or requires manual verification.');
      return;
    }
    const id = crypto.randomUUID();
    const problem = await claimReview({ url, application, posting, auto, id, approved, selectedResume });
    if (problem) { status(problem); return; }
    const [active] = await chrome.tabs.query({active:true, currentWindow:true});
    if (scan !== generation || active?.id !== tabId || active.url !== url) throw new Error();
    const live = await chrome.storage.local.get(['paused','interview','origins']);
    if ((auto && (live.paused || live.interview)) || (!once && !employerPermitted(url,live.origins ?? []))) throw new Error();
    await checkPacket(scan, url, application, posting);
    const portal = portalFor(url);
    const [{ result }] = await chrome.scripting.executeScript({ target:{ tabId, documentIds:[documentId] }, func:fieldPlan, args:[approved, url, portal] });
    if (result.blocked) {
      await interrupted(result.reason,{url,tabId,application,posting,auto,reviewId:auto ? id : undefined,started:true},
        'Form changed or requires manual verification. Review fields on the employer page.');
      return;
    }
    const missed = approved.filter(field => !result.filled.includes(field.index));
    const manual = new Set([...result.manual,...missed.map(field => field.label)]);
    fieldIssues(result,missed);
    const retries = auto && portal?.job ? await finishFill(id,result,approved) : undefined;
    await reportStage({tabId,url,application},result.filled.length && !missed.length ? 'filled' : 'blocked');
    if (retries !== undefined) {
      await showAssistance();
      status('No fields were written. Check the details below. ' + (retries ?
        'Review the form again to retry. '+retries+' retries left.' : 'Retry limit reached. Complete the form manually.'));
      return;
    }
    if (!simulation && portal?.job && result.filled.length) {
      // Non-privileged, optional reminder. A navigation can close the page
      // before the banner mounts. Never retry a fill on a missing banner.
      await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},func:reviewOverlay,
        args:[url,result.filled.length,approved.length,manual.size]}).catch(()=>{});
    }
    if (auto && portal && result.filled.length) {
      const receipt = {id,tabId,documentId,once,expires:Date.now()+30*60_000};
      if (await probe('arm',receipt,url)) {
        await chrome.storage.session.set({receipt});
        await showAssistance();
        if (simulation && !manual.size && result.filled.length === approved.length) {
          const settings = await chrome.storage.local.get(['origins','paused','interview']);
          const liveSession = await chrome.storage.session.get(['application','posting','simulate']);
          if (settings.paused || settings.interview || !simulationAllowed({url, ...settings, ...liveSession}) ||
              !(await recordOutcome({id,status:'review'},'unverified'))) throw new Error();
          // Persist uncertainty before dispatch, so a popup crash cannot retry.
          await probe('simulate',receipt,url);
          await showAssistance();
          status(await checkReceipt() === true ? 'Offline test receipt observed.' : 'Offline test unverified. Do not retry.');
          return;
        }
      }
    }
    status((result.step ? result.step+' · ' : '') + 'Filled ' + result.filled.length + ' of ' + approved.length + ' selected fields. ' +
      (portalGuidance(url,'filled') || 'Review the form and submit yourself on the employer page.') +
      (manual.size ? ' Complete manually: ' + [...manual].join(', ') : ''));
    if (auto) find('outcome').scrollIntoView();
  } catch { status('Could not complete the fill. Check your review and the employer form before continuing.'); }
};

async function openTools() {
  chrome.storage.onChanged.addListener((changes, area) => {
    if ((area === 'session' && (changes.application || changes.posting)) || (area === 'local' && changes.resumes)) void loadDocuments();
    else if (area === 'local' && (changes.profile || changes.origins)) resetReview();
    if (changes.application || changes.posting || changes.profile || changes.origins || changes.queue || changes.pastFills || changes.simulate) void showAssistance();
    if (changes.application || changes.origins || changes.checks) void showVerification();
  });
  await loadDocuments();
  const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
  const paired = onCareerKit(active?.url);
  find('site').hidden = !paired;
  find('employer-selection').hidden = paired;
  if (!paired && (publicPosting(active?.url) || directDestination(active?.url)?.form)) {
    const {resumes=[]} = await chrome.storage.local.get('resumes');
    offerPosting(active,resumes);
  }
  find('scan').hidden = paired;
  await offerFill(paired ? null : active);
  if (paired) await offerSiteProfile(active,siteOrigin);
  find('extension-tools').hidden = false;
  await showAssistance();
  await showVerification();
  if (paired) await offerReceipts(active).catch(() => status('Open Tracker again or import the exported outcome.'));
  // Chrome can withhold the page when the toolbar is opened during a load.
  // Only another click on the toolbar grants access. Never ask for more permissions.
  else if (!active?.url) status('Chrome did not share this page. If it was still loading, close this window and open the extension again.');
  // Reopening the toolbar is the only post-fill read without a separate check
  // action. There is no background browsing or persistent access to the page.
  if (!find('receipt').hidden) await checkReceipt().catch(() => false);
}

// A request for one public job needs no resume, previous packet or form scan.
// Keep the standalone tools available through a separate action.
function offerReturn(tab, request) {
  const button=find('return-job'), other=find('other-tools'), message=find('return-status');
  find('return-source').textContent = new URL(request.link).hostname;
  find('return-title').textContent = request.title;
  find('return-company').textContent = request.company;
  find('return-job-prompt').hidden = false;
  button.disabled = false;
  const timeout=setTimeout(()=>{
    button.disabled=true;
    message.textContent='This request expired. Open the job again in AspirantsForYou.';
  },request.expires-Date.now());
  other.onclick=()=>{
    clearTimeout(timeout);
    button.disabled=other.disabled=true;
    find('return-job-prompt').hidden=true;
    void openTools();
  };
  button.onclick=async ()=>{
    if (button.disabled) return;
    clearTimeout(timeout);
    button.disabled=other.disabled=true;
    message.textContent='Checking this posting…';
    try {
      const focused=await returnJob(tab,request);
      message.textContent=focused ? 'Job returned to AspirantsForYou.' : 'Job returned. Switch to the original AspirantsForYou tab to continue.';
    } catch {
      message.textContent='Couldn’t verify this posting or the original request. Reopen the job from AspirantsForYou or paste its description manually.';
    } finally { other.disabled=false; }
  };
}

await chrome.storage.local.setAccessLevel({ accessLevel:'TRUSTED_CONTEXTS' });
const [activeTab] = await chrome.tabs.query({active:true,currentWindow:true});
const request = siteOrigin && !onCareerKit(activeTab?.url) && await requestedJob(activeTab).catch(()=>null);
if (request) offerReturn(activeTab,request);
else await openTools();
