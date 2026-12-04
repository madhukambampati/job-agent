export function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('careerkit:' + key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key, value) {
  try {
    localStorage.setItem('careerkit:' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearCareerKit() {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith('careerkit:')) storage.removeItem(key);
  }
}

export function download(name, content, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement('a');
  anchor.download = name;
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function csvCell(input) {
  const value = String(input ?? '');
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
