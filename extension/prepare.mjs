import { publicPosting } from './posting.mjs';
import { directDestination } from './direct.mjs';
import { savedResumeLabel } from './resume-name.mjs';
import { permitsScan } from './lib.mjs';
import { validateApplication } from './application.mjs';
import { scoreResume, extractResume, prepareApplication, exportApplicationDocx } from './generated/kit.js';

const find = id => document.getElementById(id);
const value = id => find(id).value.trim();
const status = text => { find('source-status').textContent = text; };
const result = text => { find('result').textContent = text; };
let target, captured;
let versionName = 'Pasted resume';
function showMatch(text) {
  const { score, breakdown, reasons } = scoreResume(text,value('description'),value('title'));
  find('match-score').textContent = score===null ? 'Insufficient detail' : score+'%';
  find('match-reasons').textContent = reasons.join(' ') || 'Based on the skills and qualifications recognized in this description.';
  find('match-evidence').replaceChildren(...breakdown.map(row=>{
    const entry=document.createElement('li');
    const label=row.mandatory?'Must-have':row.required?'Criterion':'Preferred';
    const proof=row.evidence || (row.mention ? 'Mentioned but unverified · '+row.mention : 'Unverified in this resume');
    entry.textContent=label+' · '+(row.matchedChoice ?? row.skill)+' · '+proof;
    return entry;
  }));
  find('recalculate').hidden = true;
}
find('recalculate').onclick=()=>showMatch(value('resume-draft'));

function resetApproval() {
  find('approve').checked = false;
  find('transfer').disabled = true;
  find('draft-evidence').hidden = true;
  find('draft-lines').replaceChildren();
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
find('letter-draft').oninput = resetApproval;
find('resume-draft').oninput = () => {
  resetApproval();
  find('match-score').textContent = 'Resume edited';
  find('match-reasons').textContent = 'Recalculate to check your revised draft.';
  find('match-evidence').replaceChildren();
  find('skills').textContent = '';
  find('recalculate').hidden = false;
};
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
  const { origin, description, expires, start } = pending;
  const direct=directDestination(pending.link);
  const applying=Boolean(direct?.form && direct.link===pending.link && pending.provider===direct.provider &&
    (start==='form' || (start==='posting' && direct.form!==direct.link)));
  if (!Number.isFinite(expires) || expires <= Date.now() || typeof description !== 'string' ||
      (!description.trim() && !applying) || (start!==undefined && !applying) || description.length > 100_000 || !URL.canParse(origin) ||
      new URL(origin).origin !== origin || !origin.startsWith('https://') || new URL(origin).port ||
      (!pending.provider && !permitsScan(origin, origins))) {
    status('The selection expired or its origin is no longer approved. Paste the job description manually.');
    return;
  }
  if (pending.provider) {
    const {title,company,link,provider,sourceTab,validUntil,version} = pending;
    const destination = publicPosting(link);
    if (typeof title!=='string' || (!title.trim() && !applying) || title.length>240 ||
        typeof company!=='string' || company.length>240 ||
        !['Greenhouse','Lever','Ashby','Workday','SmartRecruiters','iCIMS'].includes(provider) ||
        (validUntil!==null && !(Number.isFinite(validUntil) && validUntil>Date.now())) ||
        (link && (!destination || destination.link!==link || destination.provider!==provider ||
          destination.origin!==origin || !Number.isInteger(sourceTab)))) {
      status('These details are invalid or expired. Check the original posting.'); return;
    }
    captured={sourceTab,link,validUntil,start};
    find('intro').textContent = 'Imported a public posting from '+provider+'. Check the title, company and description before sharing anything. The employer has not received any documents.';
    find('title').value=title;
    find('company').value=company;
    find('description').value=description;
    find('url').value=link || origin;
    if (applying) {
      const {profile={}}=await chrome.storage.local.get('profile');
      const name=profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' ');
      if (name && name.length<=240) find('name').value=name;
      if (!description) find('intro').textContent='No complete job description is visible here. Paste the employer’s public description and check the title and company before preparing drafts.';
    }
    if (version && (applying || find('saved').options.length===2) &&
        Array.from(find('saved').options).some(item=>item.value===version)) {
      find('saved').value=version;
      if (!await importResume(savedFile(version))) return;
      if (company && title && description) { find('sources').requestSubmit(); return; }
    }
    status(!description ? 'Paste the public job description to continue.' :
      !title ? 'Enter the job title shown by the employer.' :
      !company ? 'Enter the company name shown on the employer’s site.' : 'Review the imported details and add your resume.');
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
  const selectedLabel = find('saved').value ? find('saved').selectedOptions[0].text : '';
  find('generate').disabled = find('file').disabled = find('saved').disabled = true;
  find('resume').readOnly = true;
  status('Reading the resume on this device…');
  try {
    const selected = await file;
    find('resume').value = await extractResume(selected);
    versionName = selectedLabel || selected.name || 'Imported resume';
    status('Review the imported resume text for extraction errors.');
    return true;
  } catch (error) {
    status('Import failed. The resume text is unchanged. ' + error.message);
  } finally {
    find('generate').disabled = find('file').disabled = false;
    find('resume').readOnly = false;
    find('saved').disabled = find('saved').options.length < 2;
  }
}

find('resume').oninput = () => { versionName='Edited resume'; };
find('saved').onchange = event => {
  const id = event.target.value;
  if (id) void importResume(savedFile(id));
  event.target.value = '';
};
find('file').onchange = event => {
  const file = event.target.files[0];
  if (file) { find('saved').value=''; void importResume(file); }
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
  if (captured?.validUntil && captured.validUntil<=Date.now()) {
    status('This posting has expired. Check for a current opening.'); return;
  }
  try {
    const drafts = prepareApplication({ title, company, description, resume:find('resume').value, name:value('name'), tailoring:value('tailoring') });
    const posting = captured?.link===url.href ? captured.link : '';
    target = { kind:'careerkit-application', title, company, sourceUrl:posting || url.origin,
      ...(captured ? { version:2,jobId:crypto.randomUUID(),template:'classic',resumeVersion:versionName.slice(0,240),answers:[],profile:{} } : {version:1}) };
    find('transfer-help').textContent = (directDestination(posting)?.form
      ? 'You can review eligible fields on this employer form if it permits filling.'
      : 'Prepare only. Copy the text or download the files to complete this application manually.')+
      ' Approving replaces any previous drafts for this browser session.';
    find('transfer').textContent = !posting ? 'Use drafts in AspirantsForYou' :
      captured.start==='posting' ? 'Use drafts and open application form' : 'Use drafts and return to employer';
    find('resume-draft').value = drafts.resumeText;
    find('letter-draft').value = drafts.letterText;
    find('draft-evidence').hidden = !drafts.changeEvidence.length;
    find('draft-lines').replaceChildren(...drafts.changeEvidence.map(({change,line,evidence})=>{
      const item = document.createElement('li');
      item.textContent = change + ' · Resume line ' + line + ' · ' + evidence;
      return item;
    }));
    find('target').textContent = title + ' · ' + company + ' · ' + target.sourceUrl;
    showMatch(value('resume'));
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
      const doc = await exportApplicationDocx(find(kind + '-draft').value, kind);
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
  if (captured?.validUntil && captured.validUntil<=Date.now()) {
    result('This posting has expired. Check for a current opening.'); return;
  }
  const posting=captured?.link===job.sourceUrl ? captured.link : '';
  let application;
  try {
    application = validateApplication({ ...job, resumeText:find('resume-draft').value, letterText:find('letter-draft').value });
  } catch {
    result('Check that both drafts contain text and remove unsupported characters before approving them again.');
    return;
  }
  try {
    await chrome.storage.session.remove('posting');
    await chrome.storage.session.set({ application,...(posting ? {posting} : {}) });
    if (target === job) result(directDestination(posting)?.form
      ? 'Drafts ready in AspirantsForYou. Return to the employer’s form and open the extension. Review the fields before filling, then submit on the employer’s page.'
      : 'Drafts ready in AspirantsForYou. Prepare only. Attach your reviewed files manually on the employer page.');
  } catch { result('Could not store the drafts for this session. Copy the text or download the files to apply manually.'); return; }
  if (posting && target===job) {
    try {
      const tab=await chrome.tabs.get(captured.sourceTab);
      const route=directDestination(posting);
      const expected=captured.start==='form' ? route?.form : posting;
      if (target!==job || !expected || (captured.start ? tab.url!==expected : publicPosting(tab.url)?.link!==posting)) throw new Error();
      if (captured.start==='posting') {
        if (!route?.form) throw new Error();
        await chrome.tabs.create({url:route.form,windowId:tab.windowId,active:true});
      } else await chrome.tabs.update(tab.id,{active:true});
    } catch { result('Drafts ready. The original tab closed or changed. Open the correct employer posting yourself and check the role before applying.'); }
  }
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.resumes) void loadResumes();
});
await chrome.storage.local.setAccessLevel({ accessLevel:'TRUSTED_CONTEXTS' });
await loadResumes();
await loadSelectedJob();
