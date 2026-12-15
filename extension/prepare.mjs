import { savedResumeLabel } from './resume-name.mjs';
import { permitsScan } from './lib.mjs';
import { validateApplication } from './application.mjs';
import { extractResume, prepareApplication, exportApplicationDocx } from './generated/kit.js';

const find = id => document.getElementById(id);
const value = id => find(id).value.trim();
const status = text => { find('source-status').textContent = text; };
const result = text => { find('result').textContent = text; };
let target;

function resetApproval() {
  find('approve').checked = false;
  find('transfer').disabled = true;
  result('');
}

function resetDrafts() {
  resetApproval();
  if (target) status('Job or resume changed. Prepare your drafts again before review.');
  target = null;
  find('review').hidden = true;
  find('resume-draft').value = find('letter-draft').value = '';
}

find('sources').oninput = resetDrafts;
find('resume-draft').oninput = find('letter-draft').oninput = resetApproval;
find('approve').onchange = event => { find('transfer').disabled = !target || !event.target.checked; };
find('profile-name').onclick = async () => {
  const { profile = {} } = await chrome.storage.local.get('profile');
  const name = profile.name || [profile.givenName, profile.familyName].filter(Boolean).join(' ');
  if (!name || name.length > 240) { status('Enter your preferred signature or add a name in your profile.'); return; }
  resetDrafts();
  find('name').value = name;
  status('Check the name from your local profile.');
};

async function loadSelectedJob() {
  const tab = await chrome.tabs.getCurrent();
  if (!tab?.id) return;
  const key = 'selectedJob:' + tab.id;
  const session = await chrome.storage.session.get([key, 'application']);
  const pending = session[key];
  if (!pending) return;
  await chrome.storage.session.remove(key);
  const { origins = [] } = await chrome.storage.local.get('origins');
  const { origin, description, expires } = pending;
  if (!Number.isFinite(expires) || expires <= Date.now() || typeof description !== 'string' ||
      !description.trim() || description.length > 100_000 || !URL.canParse(origin) ||
      new URL(origin).origin !== origin || !origin.startsWith('https://') || new URL(origin).port ||
      !permitsScan(origin, origins)) {
    status('The selection expired or its origin is no longer approved. Paste the job description manually.');
    return;
  }
  find('url').value = origin;
  find('description').value = description;
  status('Check the selected text, then enter the title, company and resume.' +
    (session.application ? ' Your previous application stays in the popup until you approve new drafts or clear it.' : ''));
}

async function loadResumes() {
  const { resumes = [] } = await chrome.storage.local.get('resumes');
  const saved = find('saved');
  saved.replaceChildren(new Option(resumes.length ? 'Choose a resume' : 'No saved resumes', ''));
  for (const resume of resumes) saved.add(new Option(savedResumeLabel(resume,resumes), resume.id));
  saved.disabled = !resumes.length;
}

async function savedFile(id) {
  const { resumes = [] } = await chrome.storage.local.get('resumes');
  const entry = resumes.find(resume => resume.id === id);
  if (!entry || entry.bytes.length > 1_333_336) throw new Error('Select a valid saved resume.');
  const bytes = Uint8Array.from(atob(entry.bytes), character => character.charCodeAt(0));
  return new File([bytes], 'resume.' + entry.type);
}

async function importResume(file) {
  resetDrafts();
  find('generate').disabled = find('file').disabled = find('saved').disabled = true;
  find('resume').readOnly = true;
  status('Reading the resume on this device…');
  try {
    find('resume').value = await extractResume(await file);
    status('Review the imported resume text for extraction errors.');
  } catch (error) {
    status('Import failed. The resume text is unchanged. ' + error.message);
  } finally {
    find('generate').disabled = find('file').disabled = false;
    find('resume').readOnly = false;
    find('saved').disabled = find('saved').options.length < 2;
  }
}

find('saved').onchange = event => {
  const id = event.target.value;
  if (id) void importResume(savedFile(id));
  event.target.value = '';
};
find('file').onchange = event => {
  const file = event.target.files[0];
  if (file) void importResume(file);
  event.target.value = '';
};

find('sources').onsubmit = event => {
  event.preventDefault();
  if (find('generate').disabled) return;
  resetDrafts();
  const title = value('title'), company = value('company'), description = value('description');
  if (!title || !company || !description) { status('Enter the job title, company and job description.'); return; }
  const url = URL.canParse(value('url')) ? new URL(value('url')) : null;
  if (url?.protocol !== 'https:' || url.port || url.username || url.password) {
    status('Use an HTTPS job posting URL without credentials or a custom port.');
    return;
  }
  try {
    const drafts = prepareApplication({ title, company, description, resume:value('resume'), name:value('name') });
    target = { version:1, kind:'careerkit-application', title, company, sourceUrl:url.origin };
    find('resume-draft').value = drafts.resumeText;
    find('letter-draft').value = drafts.letterText;
    find('target').textContent = title + ' · ' + company + ' · ' + url.origin;
    find('skills').textContent = drafts.matchedSkills.length
      ? 'Skills mentioned in both texts · ' + drafts.matchedSkills.join(', ')
      : 'No shared skills recognized. Review the description and adjust the drafts yourself.';
    status('');
    find('review').hidden = false;
    find('review-title').focus();
  } catch (error) { status(error.message); }
};

for (const kind of ['resume', 'letter']) {
  find(kind + '-download').onclick = async () => {
    try {
      const doc = await exportApplicationDocx(value(kind + '-draft'), kind);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(doc);
      link.download = kind === 'resume' ? 'Resume.docx' : 'Cover-Letter.docx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    } catch (error) { result(error.message); }
  };
}

find('transfer').onclick = async () => {
  if (!target || !find('approve').checked) return;
  const job = target;
  resetApproval();
  let application;
  try {
    application = validateApplication({ ...job, resumeText:value('resume-draft'), letterText:value('letter-draft') });
  } catch {
    result('Check that both drafts contain text and remove unsupported characters before approving them again.');
    return;
  }
  try {
    await chrome.storage.session.remove('posting');
    await chrome.storage.session.set({ application });
    if (target === job) result('Drafts ready in CareerKit. Return to the employer’s form and open the extension. Review the fields before filling, then submit on the employer’s page.');
  } catch { result('Could not store the drafts for this session. Copy the text or download the files to apply manually.'); }
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.resumes) void loadResumes();
});
await chrome.storage.local.setAccessLevel({ accessLevel:'TRUSTED_CONTEXTS' });
await Promise.all([loadResumes(), loadSelectedJob()]);
