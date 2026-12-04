import { applicationUrl, fieldPlan, fields } from './lib.mjs';
const find = id => document.getElementById(id);
const status = message => { find('status').textContent = message; };
let reviewed;

find('options').onclick = () => chrome.runtime.openOptionsPage();
find('scan').onclick = async () => {
  reviewed = null;
  find('fill').hidden = true;
  find('plan').replaceChildren();
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = applicationUrl(tab?.url);
    const { origins = [], profile = {} } = await chrome.storage.local.get(['origins', 'profile']);
    if (!tab?.id || !url || !origins.includes(new URL(url).origin)) {
      status('Approve a permitted form origin in CareerKit before scanning.'); return;
    }
    const [{ result, documentId }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: fieldPlan, args: [null, url] });
    if (result.blocked) { status('Complete authentication or verification manually, then scan again.'); return; }
    const choices = [];
    for (const mapping of result.matches) {
      const value = profile[mapping.key];
      if (!value) continue;
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      label.append(checkbox, fields[mapping.key] + ' · ' + mapping.label + ' · ' + value);
      find('plan').append(label);
      choices.push({ mapping, value, checkbox });
    }
    reviewed = { tabId: tab.id, documentId, url, choices };
    find('fill').hidden = choices.length === 0;
    status((choices.length ? 'Select the entries to share.' : 'No supported empty contact fields match your profile.') + (result.manual.length ? ' Required fields for manual review: ' + result.manual.join(', ') : ''));
  } catch { status('This page cannot be scanned.'); }
};

find('fill').onclick = async () => {
  if (!reviewed) return;
  const { tabId, documentId, url, choices } = reviewed;
  const approved = choices.filter(choice => choice.checkbox.checked).map(({ mapping, value }) => ({ ...mapping, value }));
  if (!approved.length) { status('Choose at least one field.'); return; }
  reviewed = null;
  find('fill').hidden = true;
  try {
    const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
    const { origins = [] } = await chrome.storage.local.get('origins');
    if (current.id !== tabId || applicationUrl(current.url) !== url || !origins.includes(new URL(url).origin) || !documentId) throw new Error();
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId, documentIds: [documentId] }, func: fieldPlan, args: [approved, url] });
    status(result.blocked ? 'Form changed or requires manual verification.' : 'Review the highlighted fields and complete the form on the employer page.' + (result.manual.length ? ' Manual review: ' + result.manual.join(', ') : ''));
  } catch { status('The page changed or is unavailable. Scan it again.'); }
};
