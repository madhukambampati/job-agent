import { alertsEnabled, disableAlerts, enableAlerts, notifyCount } from './alerts.mjs';
import { savedResumeLabel } from './resume-name.mjs';
import { siteOrigin } from './generated/site.js';
import { connect, disconnect, laptopSites } from './laptop.mjs';
import { budgetError, countAttempt, dailyBudget, exportOutcome, guardKeys, jobPath, outcomeFields, priorReview } from './reviews.mjs';
import { progressText, queueAllowed, vacancy } from './attempts.mjs';
import { resumeTypes } from './application.mjs';
import { applicationUrl, fields, validateProfile } from './lib.mjs';
const find = id => document.getElementById(id);
const status = message => { find('status').textContent = message; };
const controls = {};
await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
let { pastFills = [], interview = false, checks = [], daily, profile = {}, origins = [], queue = [], paused = false, resumes = [], session = { opened:0, limit:5 } } = await chrome.storage.local.get(['profile','origins','resumes','pastFills',...guardKeys]);
for (const [key, name] of Object.entries(fields)) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.maxLength = 240;
  if (key === 'email') input.type = 'email';
  if (key === 'tel') input.type = 'tel';
  if (['linkedin','portfolio','github'].includes(key)) input.type = 'url';
  controls[key] = input;
  label.append(name + ' ', input);
  find('fields').append(label);
}
function showProfile() {
  for (const [key, input] of Object.entries(controls)) input.value = profile[key] ?? '';
}
function action(label, handler, disabled = false) {
  const button = document.createElement('button');
  button.textContent = label;
  button.disabled = disabled;
  button.onclick = async () => {
    try { await handler(); } catch { status('AspirantsForYou could not update local data.'); }
  };
  return button;
}
function showOrigins() {
  const items = origins.map(origin => {
    const item = document.createElement('li');
    item.append(origin + ' ', action('Revoke', async () => {
      origins = origins.filter(value => value !== origin);
      await chrome.storage.local.set({ origins });
      showOrigins();
    }));
    return item;
  });
  find('origins').replaceChildren(...items);
}
function downloadResume(resume) {
  const bytes = Uint8Array.from(atob(resume.bytes), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type:resumeTypes[resume.type] }));
  const link = document.createElement('a');
  link.href = url; link.download = savedResumeLabel(resume,resumes); link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
function resumeChoices(selector, selected, blank = 'Choose later') {
  const empty = document.createElement('option');
  empty.value = ''; empty.textContent = blank;
  selector.replaceChildren(empty, ...resumes.map(resume => {
    const option = document.createElement('option');
    option.value = resume.id; option.textContent = savedResumeLabel(resume,resumes);
    return option;
  }));
  selector.value = resumes.some(resume => resume.id === selected) ? selected : '';
}
function showResumes() {
  resumeChoices(find('queue-resume'), find('queue-resume').value);
  find('resumes').replaceChildren(...resumes.map(resume => {
    const row = document.createElement('li');
    row.append(savedResumeLabel(resume,resumes) + ' ', action('Download', () => downloadResume(resume)), action('Delete', async () => {
      if (!confirm('Delete this resume from the extension, including its use by queued jobs?')) return;
      const saved = await chrome.storage.local.get('resumes');
      resumes = (saved.resumes ?? []).filter(item => item.id !== resume.id);
      await chrome.storage.local.set({ resumes });
      showResumes(); showQueue();
    }));
    return row;
  }));
}
find('resume-import').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  try {
    const type = file.name.toLowerCase().split('.').at(-1);
    if (!Object.hasOwn(resumeTypes,type) || !file.size || file.size > 1_000_000) throw new Error('Choose a PDF, DOCX, or text resume of 1 MB or less.');
    const name = file.name.replace(/[\u0000-\u001f]/g, '').slice(0, 150);
    if (!confirm('Store this resume locally for application review?')) return;
    resumes = (await chrome.storage.local.get('resumes')).resumes ?? [];
    if (resumes.length >= 5) throw new Error('Remove a stored resume before importing another.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    resumes = [...resumes, { id:crypto.randomUUID(), name, type, bytes:btoa(binary) }];
    await chrome.storage.local.set({ resumes });
    showResumes(); showQueue(); status('Approved resume stored on this device.');
  } catch (error) { status(error.message); }
};
// Always merge into the current queue under the popup's review lock. A stale
// settings tab must not erase pending or uncertain outcomes on a concurrent edit.
async function editWaiting(change) {
  return navigator.locks.request('careerkit-review-queue', async () => {
    const current = (await chrome.storage.local.get('queue')).queue ?? [];
    queue = change(current);
    await chrome.storage.local.set({ queue });
    showQueue();
  });
}

// A portal can publish one vacancy under a detail page, an application
// form and a second board hostname. Older records may retain either URL.
const queueKey = url => vacancy(url) || jobPath(url);
const queueKeys = items => new Set(items.flatMap(item => [queueKey(item.url),queueKey(item.employerPath)]).filter(Boolean));
async function enqueue(items) {
  await editWaiting(current => {
    const existing = queueKeys(current);
    for (const item of items) {
      const key = queueKey(item.url);
      if (existing.has(key)) throw new Error('This application is already tracked in the queue.');
      existing.add(key);
    }
    if (current.filter(item => item.status === 'queued').length + items.length > 10 || current.length + items.length > 300) {
      throw new Error('The queue is at its local limit.');
    }
    return [...current, ...items];
  });
}
function showQueue() {
  const counts = Object.groupBy(queue, item => item.status);
  const budget = dailyBudget(daily);
  find('interview').checked = interview;
  find('queue-summary').textContent = (interview ? 'Interview pause. ' : paused ? 'Paused. ' : 'Ready. ') +
    budget.attempts.length + '/' + budget.limit + ' in the last 24 hours. ' + session.opened + '/' + session.limit + ' reviews opened this session. ' + queue.length + ' entries. ' +
    (counts.review?.length ?? 0) + ' awaiting review, ' + checks.length + ' awaiting verification, ' + (counts.confirmed?.length ?? 0) + ' confirmed, ' + (counts.unverified?.length ?? 0) + ' unverified.';
  find('attempt-log').replaceChildren(...pastFills.slice().reverse().map(record => {
    const item = document.createElement('li');
    item.textContent = [record.title,record.company,record.progress.portal,new Date(record.progress.at).toLocaleString(),progressText(record.progress)].join(' · ');
    return item;
  }));
  find('past-attempts').hidden = !pastFills.length;
  find('queue').replaceChildren(...queue.map(item => {
    const row = document.createElement('li');
    const itemUrl = applicationUrl(item.url);
    row.append(item.title + ' · ' + (itemUrl ? new URL(itemUrl).origin : 'Invalid URL') + ' · ' + item.status + ' ');
    if (item.progress && item.status==='review') row.append(progressText(item.progress)+' ');
    if (item.delivery) {
      row.append(item.receipt ? 'Employer reference ' + item.receipt + ' ' :
        item.status === 'unverified' ? 'Automatic attempt. Verify with the employer and do not send again. ' : '');
    }
    if (item.status === 'verification') row.append('Open AspirantsForYou from the toolbar to recheck or cancel this reminder.');
    if (!item.assisted && (item.status === 'queued' || item.status === 'review')) {
      const label = document.createElement('label');
      const selection = document.createElement('select');
      resumeChoices(selection, item.resumeId);
      label.append('Resume for ' + item.title + ' ', selection);
      selection.onchange = async () => {
        await navigator.locks.request('careerkit-review-queue', async () => {
          const current = (await chrome.storage.local.get('queue')).queue ?? [];
          queue = current.map(entry => entry.url === item.url ? { ...entry, resumeId:selection.value } : entry);
          await chrome.storage.local.set({ queue });
        });
      };
      row.append(label);
      const resume = resumes.find(entry => entry.id === item.resumeId);
      if (resume && item.status === 'review') row.append(action('Download selected resume', () => downloadResume(resume)));
    }
    if (item.status==='queued' && !queueAllowed(itemUrl,siteOrigin)) row.append('External listing — no direct apply. ');
    if (item.status === 'queued' && queueAllowed(itemUrl,siteOrigin)) row.append(action('Open for review', async () => {
      const claimed = await navigator.locks.request('careerkit-review-queue', async () => {
        const state = await chrome.storage.local.get(['origins',...guardKeys]);
        const { origins:liveOrigins = [], queue:liveQueue = [] } = state;
        if (budgetError(state) || !itemUrl || !liveOrigins.includes(new URL(itemUrl).origin) ||
            !liveQueue.some(entry => entry.url === item.url && entry.status === 'queued')) return false;
        // Check again inside the lock in case another tab recorded an
        // outcome after rendering, or a legacy queue has duplicate links.
        if (priorReview(liveQueue,itemUrl)) return 'duplicate';
        queue = liveQueue.map(entry => entry.url === item.url && entry.status === 'queued' ? { ...entry, status:'review' } : entry);
        await chrome.storage.local.set({ queue, ...countAttempt(state) });
        showQueue();
        return true;
      });
      if (claimed==='duplicate') { status('This job already has a review or outcome. Check the original application before continuing.'); return; }
      if (!claimed) { status('Finish the current review, check the session and daily limits, resume the queue, or verify the approved origin.'); return; }
      try { await chrome.tabs.create({ url: itemUrl }); } catch {
        await setQueueStatus({ ...item, status:'review' }, 'queued');
        status('The page could not be opened. Try again.');
      }
    }, paused || interview));
    if (item.status === 'review' || item.status === 'unverified') {
      row.append(action('Record employer confirmation', async () => {
        if (confirm('Did you see a confirmation from the employer for this application?')) await setQueueStatus(item, 'confirmed');
      }));
    }
    if (item.status === 'review') row.append(action('Record unverified outcome', () => setQueueStatus(item, 'unverified')));
    if (item.status === 'queued') row.append(action('Skip', () => setQueueStatus(item, 'skipped')));
    if (item.status === 'skipped' && queueAllowed(itemUrl,siteOrigin)) row.append(action('Requeue', () => setQueueStatus(item, 'queued')));
    if (['queued','skipped'].includes(item.status)) row.append(action('Remove', async () => {
      await editWaiting(current => current.filter(entry =>
        entry.url !== item.url || !['queued','skipped'].includes(entry.status)));
    }));
    return row;
  }));
}
async function setQueueStatus(item, state) {
  await navigator.locks.request('careerkit-review-queue', async () => {
    const current = (await chrome.storage.local.get('queue')).queue ?? [];
    if (!current.some(entry => entry.url === item.url && entry.status === item.status)) return;
    queue = current.map(entry => entry.url === item.url && entry.status === item.status ? { ...entry, ...outcomeFields(state) } : entry);
    await chrome.storage.local.set({ queue });
    showQueue();
    if (state === 'confirmed') await notifyCount('confirmed',1);
  });
}

find('profile').onsubmit = async event => {
  event.preventDefault();
  try {
    profile = validateProfile(Object.fromEntries(Object.entries(controls).map(([key, input]) => [key, input.value])));
    await chrome.storage.local.set({ profile });
    status('Profile saved on this device.');
  } catch (error) { status(error.message); }
};
find('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, profile }, null, 2)], { type:'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'aspirantsforyou-profile.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
find('import').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 25_000) throw new Error('Profile file is too large.');
    const data = JSON.parse(await file.text());
    if (data.version !== 1) throw new Error('Unsupported backup format.');
    const next = validateProfile(data.profile);
    if (!confirm('Replace your local contact profile?')) return;
    await chrome.storage.local.set({ profile: next });
    profile = next; showProfile(); status('Contact profile imported.');
  } catch { status('The profile backup could not be imported.'); }
};
find('delete').onclick = async () => {
  if (!confirm('Delete your extension contact profile?')) return;
  await chrome.storage.local.remove(['profile','formExtras','formAnswers']); profile = {}; showProfile();
};
find('origin-form').onsubmit = async event => {
  event.preventDefault();
  const url = applicationUrl(find('origin').value);
  if (!url || new URL(url).pathname !== '/' || new URL(url).search) { status('Enter the origin only, including the HTTPS scheme.'); return; }
  const origin = new URL(url).origin;
  if (!origins.includes(origin)) {
    if (origins.length >= 30) { status('Remove an approved origin before adding another.'); return; }
    origins = [...origins, origin];
    await chrome.storage.local.set({ origins });
  }
  find('origin').value = ''; showOrigins(); status('Origin approved.');
};
find('queue-form').onsubmit = async event => {
  event.preventDefault();
  const url = applicationUrl(find('url').value);
  const title = find('title').value.trim();
  if (!url || !title || !origins.includes(new URL(url).origin)) { status('Enter a title and an application URL on an authorized origin.'); return; }
  if (!queueAllowed(url,siteOrigin)) { status('Only direct employer portal links can be queued.'); return; }
  try { await enqueue([{ title, url, status:'queued', resumeId:find('queue-resume').value }]); }
  catch (error) { status(error.message); return; }
  event.target.reset(); showQueue(); status('Application queued.');
};
find('import-jobs').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 50_000) throw new Error('Job file is too large.');
    const data = JSON.parse(await file.text());
    if (data.version !== 1 || !Array.isArray(data.jobs) || !data.jobs.length || data.jobs.length > 10) throw new Error('This job file is invalid.');
    queue = (await chrome.storage.local.get('queue')).queue ?? [];
    const keys = queueKeys(queue);
    const candidates = [];
    for (const entry of data.jobs) {
      const url = typeof entry?.url === 'string' && entry.url.length <= 2000 ? applicationUrl(entry.url) : '';
      if (!url || typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 160) throw new Error('The job file contains an invalid entry.');
      if (!queueAllowed(url,siteOrigin)) throw new Error('Only direct employer portal links can be queued.');
      if (!origins.includes(new URL(url).origin)) throw new Error('Approve the permitted origin before importing this job.');
      const key = queueKey(url);
      if (keys.has(key)) continue;
      keys.add(key);
      candidates.push({ url, title: entry.title.trim(), status:'queued' });
    }
    if (!candidates.length) throw new Error('These jobs are already tracked.');
    if (queue.filter(item => item.status === 'queued').length + candidates.length > 10 || queue.length + candidates.length > 300) throw new Error('The job file would exceed the queue limit.');
    if (!confirm('Add ' + candidates.length + ' job(s) to the local review queue?')) return;
    await enqueue(candidates);
    status('Jobs added to the local review queue.');
  } catch (error) { status(error.message); }
};
find('export-results').onclick = () => {
  const outcomes = queue.filter(item => ['confirmed','unverified'].includes(item.status)).map(exportOutcome);
  if (!outcomes.length) { status('There are no recorded outcomes to export.'); return; }
  const blob = new Blob([JSON.stringify({ version:1, kind:'careerkit-extension-outcomes', outcomes })], { type:'application/json' });
  if (blob.size > 8_000_000) { status('Export individual outcomes from the extension popup. Combined private drafts exceed 8 MB.'); return; }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = 'aspirantsforyou-application-outcomes.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
find('day-limit').value = String(dailyBudget(daily).limit);
find('session-limit').value = String(session.limit);
find('session-form').onsubmit = async event => {
  event.preventDefault();
  const limit = Number(find('session-limit').value);
  const dayLimit = Number(find('day-limit').value);
  if (!Number.isInteger(dayLimit) || dayLimit < 1 || dayLimit > 50 || !Number.isInteger(limit) || limit < 1 || limit > 10) return;
  await navigator.locks.request('careerkit-review-queue', async () => {
    const current = (await chrome.storage.local.get('queue')).queue ?? [];
    if (current.some(item => item.status === 'review')) { status('Record the current application outcome before starting a new session.'); return; }
    session = { opened:0, limit };
    paused = false;
    daily = { ...dailyBudget((await chrome.storage.local.get('daily')).daily), limit:dayLimit };
    await chrome.storage.local.set({ session, paused, daily, deliveryEpoch:crypto.randomUUID() });
    showQueue(); status('New local review session started.');
  });
};
// Any change that can interrupt an authorized batch revokes its one-time grant,
// including a pause immediately followed by resume in another options tab.
function changeControls(patch) {
  return navigator.locks.request('careerkit-review-queue', () =>
    chrome.storage.local.set({...patch,deliveryEpoch:crypto.randomUUID()}));
}
find('interview').onchange = async () => {
  interview = find('interview').checked;
  await changeControls({interview});
  showQueue();
};
find('stop').onclick = async () => {
  await chrome.storage.session.remove('simulate');
  find('simulation').checked = false;
  await changeControls({paused:true});
  await editWaiting(current => current.filter(item => !['queued','skipped'].includes(item.status)));
  status('Stopped. Pending reviews and outcomes preserved.');
};
if (siteOrigin === 'http://127.0.0.1:4173') {
  find('simulation-label').hidden = false;
  find('simulation').checked = (await chrome.storage.session.get('simulate')).simulate === true;
  find('simulation').onchange = async () => {
    const simulate = find('simulation').checked && confirm('Simulate submission in local .test fixtures only? Use synthetic applications only.');
    find('simulation').checked = simulate;
    await chrome.storage.session.set({simulate});
  };
}
if (siteOrigin && chrome.alarms) {
  const say = message => { find('laptop-status').textContent = message; };
  const showLaptop = async () => {
    const { laptop = {} } = await chrome.storage.local.get('laptop');
    // The website no longer offers this queue. A connected laptop can still turn it off.
    find('laptop-queue').hidden = laptop.on !== true && location.hash !== '#laptop-queue';
    find('laptop-form').hidden = laptop.on === true;
    find('laptop-off').hidden = laptop.on !== true;
    say(laptop.on ? 'On. Keep Chrome running to receive jobs.' : laptop.error ?? 'Off.');
  };
  find('laptop-form').onsubmit = async event => {
    event.preventDefault();
    const link = find('laptop-link').value;
    try {
      // Chrome needs the click itself for this prompt, so ask before anything else.
      if (!await chrome.permissions.request({origins:laptopSites()})) { say('Chrome access was not allowed. The laptop queue is off.'); return; }
      say('Connecting…');
      await connect(link);
      find('laptop-link').value = '';
      await showLaptop();
    } catch (error) { say(error.message); }
  };
  find('laptop-off').onclick = async () => { await disconnect(); await showLaptop(); };
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.laptop) void showLaptop(); });
  await showLaptop();
}
const alerts = find('desktop-alerts');
alerts.checked = await alertsEnabled().catch(()=>false);
alerts.disabled = false;
alerts.onchange = async event => {
  if (!event.isTrusted) return;
  alerts.disabled = true;
  const requested = alerts.checked;
  try {
    if (requested) alerts.checked = await enableAlerts();
    else await disableAlerts();
    find('alert-status').textContent = alerts.checked ? 'Desktop notifications enabled.' :
      requested ? 'Permission was not granted. Desktop notifications are off.' : 'Desktop notifications disabled.';
  } catch {
    alerts.checked = await alertsEnabled().catch(()=>false);
    find('alert-status').textContent = 'Could not change desktop notification settings. Check Chrome permissions.';
  } finally { alerts.disabled = false; }
};
chrome.permissions.onRemoved.addListener(change => {
  if (change.permissions?.includes('notifications')) alerts.checked = false;
});
find('erase').onclick = async () => {
  if (!confirm('Delete all extension data including duplicate protection? Check your application history before applying again.')) return;
  await navigator.locks.request('careerkit-review-queue', async () => {
    await disableAlerts();
    await chrome.storage.session.clear();
    await chrome.storage.local.clear();
    await chrome.action.setBadgeText({text:''});
  });
  location.reload();
};
find('pause').onclick = async () => { paused = true; await changeControls({ paused }); showQueue(); };
find('resume').onclick = async () => { paused = false; await changeControls({ paused }); showQueue(); };
find('clear-queue').onclick = async () => {
  if (!confirm('Remove queued and skipped entries? Review and outcome records stay saved.')) return;
  await changeControls({});
  await editWaiting(current => current.filter(item => !['queued','skipped'].includes(item.status)));
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.interview) { interview = !!changes.interview.newValue; showQueue(); }
  if (changes.daily) { daily = changes.daily.newValue; find('day-limit').value = String(dailyBudget(daily).limit); showQueue(); }
  if (changes.desktopAlerts) alerts.checked = changes.desktopAlerts.newValue === true;
  if (changes.checks) { checks = changes.checks.newValue ?? []; showQueue(); }
  if (changes.pastFills) { pastFills = changes.pastFills.newValue ?? []; showQueue(); }
  if (changes.queue) { queue = changes.queue.newValue ?? []; showQueue(); }
  if (changes.paused) { paused = changes.paused.newValue ?? false; showQueue(); }
  if (changes.origins) { origins = changes.origins.newValue ?? []; showOrigins(); }
  if (changes.resumes) { resumes = changes.resumes.newValue ?? []; showResumes(); showQueue(); }
  if (changes.session) { session = changes.session.newValue ?? { opened:0, limit:5 }; showQueue(); }
});
showProfile(); showOrigins(); showResumes(); showQueue();
