import { applicationUrl, fields, validateProfile } from './lib.mjs';
const find = id => document.getElementById(id);
const status = message => { find('status').textContent = message; };
const controls = {};
await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
let { profile = {}, origins = [], queue = [], paused = false } = await chrome.storage.local.get(['profile','origins','queue','paused']);
for (const [key, name] of Object.entries(fields)) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.maxLength = 240;
  if (key === 'email') input.type = 'email';
  if (key === 'tel') input.type = 'tel';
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
    try { await handler(); } catch { status('CareerKit could not update local data.'); }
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
function showQueue() {
  const counts = Object.groupBy(queue, item => item.status);
  find('queue-summary').textContent = (paused ? 'Paused. ' : 'Ready. ') + queue.length + ' entries. ' +
    (counts.review?.length ?? 0) + ' awaiting review, ' + (counts.confirmed?.length ?? 0) + ' confirmed by you, ' + (counts.unverified?.length ?? 0) + ' unverified.';
  find('queue').replaceChildren(...queue.map(item => {
    const row = document.createElement('li');
    const itemUrl = applicationUrl(item.url);
    row.append(item.title + ' · ' + (itemUrl ? new URL(itemUrl).origin : 'Invalid URL') + ' · ' + item.status + ' ');
    if (item.status === 'queued') row.append(action('Open for review', async () => {
      const claimed = await navigator.locks.request('careerkit-review-queue', async () => {
        const { origins: liveOrigins = [], paused: livePaused = false, queue: liveQueue = [] } = await chrome.storage.local.get(['origins','paused','queue']);
        if (livePaused || !itemUrl || !liveOrigins.includes(new URL(itemUrl).origin)
          || liveQueue.some(entry => entry.status === 'review') || !liveQueue.some(entry => entry.url === item.url && entry.status === 'queued')) return false;
        queue = liveQueue.map(entry => entry.url === item.url ? { ...entry, status:'review' } : entry);
        await chrome.storage.local.set({ queue });
        showQueue();
        return true;
      });
      if (!claimed) { status('Finish the current review, resume the queue, or check this tab’s approved origin.'); return; }
      try { await chrome.tabs.create({ url: itemUrl }); } catch {
        await setQueueStatus({ ...item, status:'review' }, 'queued');
        status('The page could not be opened. Try again.');
      }
    }, paused));
    if (item.status === 'review' || item.status === 'unverified') {
      row.append(action('Record employer confirmation', async () => {
        if (confirm('Did you see a confirmation from the employer for this application?')) await setQueueStatus(item, 'confirmed');
      }));
    }
    if (item.status === 'review') row.append(action('Record unverified outcome', () => setQueueStatus(item, 'unverified')));
    if (item.status === 'queued') row.append(action('Skip', () => setQueueStatus(item, 'skipped')));
    if (item.status === 'skipped') row.append(action('Requeue', () => setQueueStatus(item, 'queued')));
    if (['queued','skipped'].includes(item.status)) row.append(action('Remove', async () => {
      queue = queue.filter(entry => entry.url !== item.url);
      await chrome.storage.local.set({ queue });
      showQueue();
    }));
    return row;
  }));
}
async function setQueueStatus(item, state) {
  await navigator.locks.request('careerkit-review-queue', async () => {
    const current = (await chrome.storage.local.get('queue')).queue ?? [];
    queue = current.map(entry => entry.url === item.url && entry.status === item.status ? { ...entry, status: state } : entry);
    await chrome.storage.local.set({ queue });
    showQueue();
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
  link.href = url; link.download = 'careerkit-profile.json'; link.click();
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
  await chrome.storage.local.remove('profile'); profile = {}; showProfile();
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
  queue = (await chrome.storage.local.get('queue')).queue ?? [];
  if (queue.some(item => item.url === url || item.url.split('?')[0] === url.split('?')[0])) { status('This application is already tracked in the queue.'); return; }
  if (queue.filter(item => item.status === 'queued').length >= 10 || queue.length >= 300) { status('The queue is at its local limit.'); return; }
  queue = [...queue, { title, url, status:'queued' }];
  await chrome.storage.local.set({ queue });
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
    const keys = new Set(queue.map(item => item.url.split('?')[0]));
    const candidates = [];
    for (const entry of data.jobs) {
      const url = typeof entry?.url === 'string' && entry.url.length <= 2000 ? applicationUrl(entry.url) : '';
      if (!url || typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 160) throw new Error('The job file contains an invalid entry.');
      if (!origins.includes(new URL(url).origin)) throw new Error('Approve the permitted origin before importing this job.');
      const key = url.split('?')[0];
      if (keys.has(key)) continue;
      keys.add(key);
      candidates.push({ url, title: entry.title.trim(), status:'queued' });
    }
    if (!candidates.length) throw new Error('These jobs are already tracked.');
    if (queue.filter(item => item.status === 'queued').length + candidates.length > 10 || queue.length + candidates.length > 300) throw new Error('The job file would exceed the queue limit.');
    if (!confirm('Add ' + candidates.length + ' job(s) to the local review queue?')) return;
    queue = [...queue, ...candidates];
    await chrome.storage.local.set({ queue });
    showQueue(); status('Jobs added to the local review queue.');
  } catch (error) { status(error.message); }
};
find('export-results').onclick = () => {
  const outcomes = queue.filter(item => ['confirmed','unverified'].includes(item.status)).map(({ title,url,status }) => ({ title,url,status }));
  if (!outcomes.length) { status('There are no recorded outcomes to export.'); return; }
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version:1, kind:'careerkit-extension-outcomes', outcomes }, null, 2)], { type:'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'careerkit-application-outcomes.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
find('pause').onclick = async () => { paused = true; await chrome.storage.local.set({ paused }); showQueue(); };
find('resume').onclick = async () => { paused = false; await chrome.storage.local.set({ paused }); showQueue(); };
find('clear-queue').onclick = async () => {
  if (!confirm('Remove queued and skipped entries? Review and outcome records stay saved.')) return;
  queue = queue.filter(item => !['queued','skipped'].includes(item.status));
  await chrome.storage.local.set({ queue }); showQueue();
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.queue) { queue = changes.queue.newValue ?? []; showQueue(); }
  if (changes.paused) { paused = changes.paused.newValue ?? false; showQueue(); }
  if (changes.origins) { origins = changes.origins.newValue ?? []; showOrigins(); }
});
showProfile(); showOrigins(); showQueue();
