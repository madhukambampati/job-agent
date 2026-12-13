import { applicationUrl, fieldPlan, fields, permitsScan, selectedJobText } from './lib.mjs';
import { documentAttachment, readApplication } from './application.mjs';

const find = id => document.getElementById(id);
const status = message => { find('status').textContent = message; };
let reviewed, generation = 0;
function resetReview() {
  generation++;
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

find('options').onclick = () => chrome.runtime.openOptionsPage();
find('version').onchange = resetReview;
find('application').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  resetReview();
  try {
    const application = await readApplication(file);
    await chrome.storage.session.set({ application });
    await loadDocuments();
    status('Application ready for review. Scan the employer form when ready.');
  } catch (error) {
    status(error.message);
  }
};
find('clear-application').onclick = async () => {
  resetReview();
  await chrome.storage.session.remove('application');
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
  const needed = reviewed.choices.some(({ mapping, checkbox }) => checkbox.checked && ['file','letterText'].includes(mapping.kind));
  find('verify-label').hidden = !needed;
  if (!needed) find('verify').checked = false;
}

find('select-all').onclick = () => {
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
    if (!tab?.id || !permitsScan(url, origins) || !url.startsWith('https://') || new URL(url).port) {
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
    if (attempt !== generation || active?.id !== tab.id || active.url !== url || !permitsScan(url, latest.origins ?? [])) throw new Error();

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

find('scan').onclick = async () => {
  resetReview();
  const scan = generation;
  try {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    const url = applicationUrl(tab?.url) ? tab.url : '';
    const { origins = [], profile = {}, resumes = [] } = await chrome.storage.local.get(['origins','profile','resumes']);
    const { application } = await chrome.storage.session.get('application');
    if (!tab?.id || !permitsScan(url, origins)) {
      status('Approve a permitted form origin in CareerKit before scanning.'); return;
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
      checkbox.onchange = updateApproval;
      label.append(checkbox, mapping.label + ' · ' + value.label);
      find('plan').append(label);
      choices.push({ mapping, read:value.read, checkbox });
    }
    reviewed = { tabId:tab.id, documentId, url, choices };
    find('destination').textContent = new URL(url).origin;
    find('review').hidden = choices.length === 0;
    updateApproval();
    status((choices.length ? 'Select the entries to share.' : 'No supported empty fields match your profile or documents.') +
      (result.manual.length ? ' Required fields for manual review: ' + result.manual.join(', ') : ''));
  } catch { status('This page cannot be scanned.'); }
};

find('fill').onclick = async () => {
  if (!reviewed) return;
  const { tabId, documentId, url, choices } = reviewed;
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
    if (scan !== generation || current.id !== tabId || current.url !== url || !permitsScan(url, origins) || !documentId) throw new Error();
    const [{ result }] = await chrome.scripting.executeScript({ target:{ tabId, documentIds:[documentId] }, func:fieldPlan, args:[approved, url] });
    if (result.blocked) { status('Form changed or requires manual verification. Review fields on the employer page.'); return; }
    const manual = new Set([...result.manual, ...approved.filter(field => !result.filled.includes(field.index)).map(field => field.label)]);
    status('Filled ' + result.filled.length + ' of ' + approved.length + ' selected fields. Review the form and submit yourself on the employer page.' +
      (manual.size ? ' Complete manually: ' + [...manual].join(', ') : ''));
  } catch { status('Could not complete the fill. Review the form and attach files manually, or scan again.'); }
};

await chrome.storage.local.setAccessLevel({ accessLevel:'TRUSTED_CONTEXTS' });
chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === 'session' && changes.application) || (area === 'local' && changes.resumes)) void loadDocuments();
  else if (area === 'local' && (changes.profile || changes.origins)) resetReview();
});
await loadDocuments();
