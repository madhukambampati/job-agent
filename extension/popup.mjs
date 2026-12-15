import { claimReview, jobPath, priorReview, recordOutcome } from './reviews.mjs';
import { siteOrigin } from './generated/site.js';
import { applicationUrl, fieldPlan, fields, permitsScan, readSharedApplication, selectedJobText } from './lib.mjs';
import { documentAttachment, readApplication } from './application.mjs';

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
  for (const id of ['import-job','import-origin','import-resume','import-letter','import-expiry']) find(id).textContent = '';
  reviewed = null;
  find('review').hidden = true;
  find('plan').replaceChildren();
  find('verify').checked = false;
  status('');
}

async function loadDocuments() {
  resetReview();
  const { application } = await chrome.storage.session.get('application');
  const { resumes = [] } = await chrome.storage.local.get('resumes');
  find('packet').hidden = !application;
  find('job').textContent = application ? application.title + ' · ' + application.company : '';
  find('source').textContent = application ? 'Source · ' + application.source : '';
  find('resume').textContent = application?.resumeText ?? '';
  find('letter').textContent = application?.letterText ?? '';
  find('resume-choice').hidden = !resumes.length;
  find('version').replaceChildren(
    ...(application ? [new Option('Tailored resume · DOCX','tailored')] : []),
    new Option('No resume', ''),
    ...resumes.map(item => new Option(item.name, item.id)),
  );
}

const onCareerKit = url => Boolean(siteOrigin && applicationUrl(url) && new URL(url).origin === siteOrigin);
const employerPermitted = (url, origins) => !onCareerKit(url) && permitsScan(url, origins);
const expired = 'No current share found. Choose Share with extension on CareerKit, then import within one minute.';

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

find('import-site').onclick = async () => {
  resetReview();
  const attempt = generation;
  try {
    const packet = await readCareerKitTab();
    if (attempt !== generation) return;
    pending = packet;
    const { application } = packet;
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
    await chrome.storage.session.remove('posting');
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
    const application = await readApplication(file);
    await chrome.storage.session.remove('posting');
    await chrome.storage.session.set({ application });
    await loadDocuments();
    status('Application ready for review. Scan the employer form when ready.');
  } catch (error) {
    status(error.message);
  }
};
find('clear-application').onclick = async () => {
  resetReview();
  await chrome.storage.session.remove(['application','posting']);
  await loadDocuments();
  status('Application cleared from this browser session.');
};

// Each entry keeps a lazy getter, so only checked fields generate documents
// or pass values to the isolated script.
function fieldValue(mapping, profile, resume, application) {
  if (mapping.key === 'resume') {
    if (resume) return { label:resume.name, read:() => ({ name:resume.name, type:resume.type, bytes:resume.bytes }) };
    if (application && find('version').value === 'tailored') {
      return { label:'Tailored Resume.docx', read:() => documentAttachment(application.resumeText, 'resume') };
    }
  } else if (mapping.key === 'letter' && application) {
    return mapping.kind === 'file'
      ? { label:'Cover-Letter.docx', read:() => documentAttachment(application.letterText, 'letter') }
      : { label:'Cover letter text', read:() => application.letterText };
  } else if (Object.hasOwn(fields, mapping.key) && profile[mapping.key]) {
    return { label:profile[mapping.key], read:() => profile[mapping.key] };
  }
}

function updateApproval() {
  find('select-all').textContent = reviewed.choices.every(({ checkbox }) => checkbox.checked) ? 'Clear selection' : 'Select all shown';
  const needed = reviewed.auto || reviewed.choices.some(({ mapping, checkbox }) => checkbox.checked && ['file','letterText'].includes(mapping.kind));
  find('verify-label').hidden = !needed;
  if (!needed) find('verify').checked = false;
}

find('select-all').onclick = () => {
  find('verify').checked = false;
  const all = reviewed.choices.every(({ checkbox }) => checkbox.checked);
  for (const { checkbox } of reviewed.choices) checkbox.checked = !all;
  updateApproval();
};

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

let outcome;
async function showAssistance() {
  const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
  const { application, posting } = await chrome.storage.session.get(['application','posting']);
  const { origins = [], queue = [] } = await chrome.storage.local.get(['origins','queue']);
  const url = applicationUrl(tab?.url);
  const origin = url && new URL(url).origin;
  const previous = priorReview(queue, url, application, posting);
  outcome = previous?.assisted ? previous : queue.find(row => row.assisted && row.status === 'review');
  find('assist').hidden = !application || !url || !employerPermitted(url, [origin]) || Boolean(previous || outcome);
  find('assist-title').textContent = !find('assist').hidden ? application.title + ' · ' + application.company : '';
  find('assist-destination').textContent = origin;
  find('once-label').hidden = origins.includes(origin);
  find('once').checked = false;
  find('outcome').hidden = !outcome;
  if (!outcome) return;
  find('outcome-title').textContent = outcome.title + ' · ' + outcome.company;
  find('outcome-state').textContent = {
    review:'Review pending. Check the employer page and submit there only if you approve. Reopen CareerKit to record the result.',
    unverified:'Submission unverified. Do not repeat it. Check with the employer before updating this result.',
    confirmed:'Employer confirmation recorded by you. Repeat filling is blocked.',
  }[outcome.status];
  find('result').value = '';
  find('result-label').hidden = find('record').hidden = outcome.status === 'confirmed';
  find('record').disabled = true;
  find('export-outcome').hidden = outcome.status === 'review';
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
  const { title, url, status:state } = outcome;
  const data = { version:1, kind:'careerkit-extension-outcomes', outcomes:[{ title,url,status:state }] };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
  link.download = 'careerkit-application-outcome.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  status('Import this file in Tracker. The job link must match.');
};

find('scan').onclick = () => scanTab(false);
find('auto').onclick = () => scanTab(true);
async function scanTab(auto) {
  resetReview();
  const scan = generation;
  try {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    const url = applicationUrl(tab?.url) ? tab.url : '';
    const { origins = [], profile = {}, resumes = [] } = await chrome.storage.local.get(['origins','profile','resumes']);
    const { application, posting } = await chrome.storage.session.get(['application','posting']);
    const once = auto && find('once').checked && !find('once-label').hidden && url && new URL(url).origin === find('assist-destination').textContent;
    if ((auto && !application) || !tab?.id || !employerPermitted(url, once ? [new URL(url).origin] : origins)) {
      status('Approve a permitted form origin in CareerKit before scanning.'); return;
    }
    const { queue = [] } = await chrome.storage.local.get('queue');
    if (priorReview(queue, url, application, posting)) {
      status('Already tracked. Check your outcome before applying again.'); return;
    }
    const [{ result, documentId }] = await chrome.scripting.executeScript({ target:{ tabId:tab.id }, func:fieldPlan, args:[null, url] });
    if (generation !== scan) return;
    if (result.blocked) { status('Complete authentication or verification manually, then scan again.'); return; }
    const resume = resumes.find(item => item.id === find('version').value);
    const choices = [];
    for (const mapping of result.matches) {
      const value = fieldValue(mapping, profile, resume, application);
      if (!value) {
        if (mapping.required) result.manual.push(mapping.label);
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
    reviewed = { tabId:tab.id, documentId, url, choices, auto, application, posting, once };
    find('local-review').hidden = !auto;
    find('local-review').textContent = auto ? 'Filling starts a local review for ' + application.title + ' at ' + application.company +
      '. Tracker link · ' + (posting || jobPath(url)) : '';
    find('destination').textContent = new URL(url).origin;
    find('review').hidden = choices.length === 0;
    updateApproval();
    if (auto && choices.length) find('review').scrollIntoView();
    status((choices.length ? 'Select the entries to share.' : 'No supported empty fields match your profile or documents.') +
      (result.manual.length ? ' Required fields for manual review: ' + result.manual.join(', ') : ''));
  } catch { status('This page cannot be scanned.'); }
};

find('fill').onclick = async () => {
  if (!reviewed) return;
  const { tabId, documentId, url, choices, auto, application, posting, once } = reviewed;
  const checked = choices.filter(choice => choice.checkbox.checked);
  if (!checked.length) { status('Choose at least one field.'); return; }
  if (!find('verify-label').hidden && !find('verify').checked) {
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
        !employerPermitted(url, once && find('once').checked ? [new URL(url).origin] : origins) || !documentId) throw new Error();
    const problem = await claimReview({ url, application, posting, auto });
    if (problem) { status(problem); return; }
    const [active] = await chrome.tabs.query({active:true, currentWindow:true});
    if (scan !== generation || active?.id !== tabId || active.url !== url) throw new Error();
    const [{ result }] = await chrome.scripting.executeScript({ target:{ tabId, documentIds:[documentId] }, func:fieldPlan, args:[approved, url] });
    if (result.blocked) { status('Form changed or requires manual verification. Review fields on the employer page.'); return; }
    const manual = new Set([...result.manual, ...approved.filter(field => !result.filled.includes(field.index)).map(field => field.label)]);
    status('Filled ' + result.filled.length + ' of ' + approved.length + ' selected fields. Review the form and submit yourself on the employer page.' +
      (manual.size ? ' Complete manually: ' + [...manual].join(', ') : ''));
    if (auto) find('outcome').scrollIntoView();
  } catch { status('Could not complete the fill. Check your review and the employer form before continuing.'); }
};

await chrome.storage.local.setAccessLevel({ accessLevel:'TRUSTED_CONTEXTS' });
chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === 'session' && changes.application) || (area === 'local' && changes.resumes)) void loadDocuments();
  else if (area === 'local' && (changes.profile || changes.origins)) resetReview();
  if (changes.application || changes.origins || changes.queue) void showAssistance();
});
await loadDocuments();
const [active] = await chrome.tabs.query({ active:true, currentWindow:true });
const paired = onCareerKit(active?.url);
find('site').hidden = !paired;
find('employer-selection').hidden = paired;
find('scan').hidden = paired;

await showAssistance();
