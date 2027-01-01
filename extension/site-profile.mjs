// Copies the applicant's own saved details from the AspirantsForYou website into
// this extension, after they ask for it in the popup on that site.
import {resumeTypes} from './application.mjs';
import {ownAnswer} from './any-form.mjs';
import {fields,validateProfile} from './lib.mjs';

// Runs in the website tab. Reads only the active profile and the approved file.
export function readSiteProfile(origin) {
  if (location.origin !== origin || window !== window.top) return null;
  const read = key => { try { return JSON.parse(localStorage.getItem('careerkit:' + key)); } catch { return null; } };
  const directory = read('profiles'), active = directory?.items?.find(item => item.id === directory.activeId), setup = read('oneTap');
  // A setup made for another profile does not belong to this one.
  const own = !setup?.binding || setup.binding.profileId === (active?.id ?? 'local');
  return {label:active?.label,bank:read('profile'),details:active?.details,person:own ? setup?.person : null,answers:own ? setup?.answers : null,file:own ? read('oneTapResume') : null};
}

const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const line = (value,max) => typeof value === 'string' && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim() : '';
export const extraFields = {street:'Street address',province:'Province',postalCode:'Postal code'};
export const readExtras = value => Object.fromEntries(Object.keys(extraFields).flatMap(key => { const text = line(object(value)[key],240); return text ? [[key,text]] : []; }));

export function siteProfile(raw) {
  const bank = object(raw?.bank), details = object(raw?.details), person = object(raw?.person);
  const picked = Object.fromEntries(Object.keys(fields).flatMap(key => { const text = line(bank[key],240) || line(person[key],240); return text ? [[key,text]] : []; }));
  if (!picked.name && picked.givenName && picked.familyName) picked.name = picked.givenName + ' ' + picked.familyName;
  const profile = validateProfile(picked), extras = readExtras({...details,province:details.province || person.province});
  const answers = new Map(), add = (question,value) => {
    const asked = line(question,400), list = [].concat(value).map(item => typeof item === 'string' && item.length <= 2000 ? item.trim() : '');
    if (asked && list.length && list.every(Boolean) && !ownAnswer(asked) && answers.size < 200) answers.set(asked,Array.isArray(value) ? list : list[0]);
  };
  for (const row of String(bank.screening ?? '').slice(0,12000).split(/\r?\n/)) { const [question,value,...rest] = row.split('|'); if (value && !rest.length) add(question,value); }
  for (const item of Array.isArray(raw?.answers) ? raw.answers : []) add(item?.question,item?.answer);
  const file = object(raw?.file), type = line(file.name,150).toLowerCase().split('.').at(-1);
  const resume = Object.hasOwn(resumeTypes,type) && typeof file.bytes === 'string' && file.bytes.length <= 1_400_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(file.bytes)
    ? {id:'website',name:line(file.name,150),type,bytes:file.bytes} : null;
  return Object.keys(profile).length ? {label:line(raw.label,64),profile,extras,answers:[...answers].map(([question,value]) => ({question,value})),resume} : null;
}

const say = text => { document.getElementById('copy-site-status').textContent = text; };
export async function offerSiteProfile(tab, origin) {
  const box = id => document.getElementById(id);
  box('copy-site').hidden = false;
  box('copy-site-review').hidden = true;
  box('copy-site-read').onclick = async () => {
    box('copy-site-review').hidden = true;
    try {
      const [{result}] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:readSiteProfile,args:[origin]}), found = siteProfile(result);
      if (!found) { say('No saved profile in this browser. Save your details under Profile on this site first.'); return; }
      const names = {...fields,...extraFields}, rows = [...Object.entries({...found.profile,...found.extras}).map(([key,value]) => names[key] + ': ' + value),
        found.answers.length + (found.answers.length === 1 ? ' saved answer' : ' saved answers'),found.resume ? 'Resume: ' + found.resume.name : 'No resume file. Add one under Profile, origins and queue.'];
      box('copy-site-list').replaceChildren(...rows.map(text => { const item = document.createElement('li'); item.textContent = text; return item; }));
      box('copy-site-review').hidden = false;
      say('');
      box('copy-site-save').onclick = async () => {
        try {
          const {resumes = []} = await chrome.storage.local.get('resumes'), others = resumes.filter(item => item.id !== 'website');
          if (found.resume && others.length >= 5) { say('Remove a resume under Profile, origins and queue first.'); return; }
          await chrome.storage.local.set({profile:found.profile,formExtras:found.extras,formAnswers:found.answers,...(found.resume && {resumes:[found.resume,...others]})});
          box('copy-site-review').hidden = true;
          say('Saved in this extension. Open an employer’s form and choose Read this form.');
        } catch { say('Could not save. Check the extension storage and try again.'); }
      };
    } catch { say('Your website profile could not be read. Reload this page and try again.'); }
  };
}
