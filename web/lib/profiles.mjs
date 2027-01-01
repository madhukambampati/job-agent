import { bankFields, reviewAnswers } from './records.mjs';
import {activeJobFields,checkJobFields,jobFields,splitJobFields} from './job-preferences.mjs';
import { validateResumeText } from './document-input.mjs';

// Jobs and Apply keep reading the three existing keys. There is no second
// copy of the active answers or resumes that could revive a deleted value.
export const profileKeys = ['profiles','profile','resumes','defaultResumeId','jobPreferences','focusCountry'];
export const backupLimit = 8_000_000;
export const maxProfiles = 20;
export const detailFields = {
  ...jobFields,
  summary:'Professional summary', education:'Education', employment:'Employment history',
  certifications:'Certifications', skills:'Skills', languages:'Languages',
  titles:'Preferred job titles', locations:'Preferred locations', availability:'Availability',
  relocation:'Relocation preferences',
  street:'Street address', province:'Province', postalCode:'Postal code',
};
const bankKeys = [...Object.keys(bankFields),'years','screening'];
const identifier = value => typeof value==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const invalid = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd-\uffff\p{Cs}]/u;
const plain = (value,max) => typeof value==='string' && value.length<=max && !invalid.test(value) && !/[\r\n]/.test(value);

function check(condition,message='Invalid profile data. Choose a AspirantsForYou profile backup.') {
  if (!condition) throw new Error(message);
}
function fields(value,allowed) {
  check(value && Object.getPrototypeOf(value)===Object.prototype && Object.keys(value).every(key=>allowed.includes(key)));
}

export function newProfile(label='My profile',id=crypto.randomUUID()) {
  return {id,label,bank:{},details:{},resumes:[],defaultResumeId:''};
}

function validateItem(item) {
  fields(item,['id','label','bank','details','resumes','defaultResumeId']);
  const {id,label,bank,details,resumes,defaultResumeId} = item;
  check(identifier(id));
  check(plain(label,64) && label.trim(),'Enter a profile label of up to 64 characters.');
  fields(bank,bankKeys);
  for (const [key,value] of Object.entries(bank)) {
    const multiline = ['years','screening'].includes(key);
    check(typeof value==='string' && !invalid.test(value) && (multiline ? value.length<=12000 : plain(value,240)),
      'Check the answer bank for unsupported or oversized values.');
    if (value.trim() && ['linkedin','portfolio','github'].includes(key)) {
      check(/^https:\/\//i.test(value.trim()),'Enter complete HTTPS links for LinkedIn, GitHub and portfolio.');
    }
  }
  reviewAnswers(bank);
  fields(details,Object.keys(detailFields));
  for (const value of Object.values(details)) {
    check(typeof value==='string' && value.length<=12000 && !invalid.test(value),'Keep each career field within 12,000 characters.');
  }
  checkJobFields(details);
  check(Array.isArray(resumes) && resumes.length<=20,'Use up to 20 saved resumes per profile.');
  const ids = new Set();
  for (const resume of resumes) {
    fields(resume,['id','name','text','updatedAt']);
    if (resume.updatedAt!==undefined) check(Number.isSafeInteger(resume.updatedAt) && resume.updatedAt>0 &&
      resume.updatedAt<=8.64e15,'Check the saved resume update date.');
    check(identifier(resume.id) && !ids.has(resume.id) && plain(resume.name,240) && resume.name.trim() &&
      typeof resume.text==='string' && resume.text.length<=100000,'Check each saved resume name, ID and text.');
    validateResumeText(resume.text);
    ids.add(resume.id);
  }
  check(defaultResumeId==='' || ids.has(defaultResumeId),'Choose a default resume saved in this profile.');
  return {id,label:label.trim(),bank,details,resumes,defaultResumeId};
}

export function validateProfiles(directory) {
  fields(directory,['version','activeId','items']);
  check(directory.version===1 && Array.isArray(directory.items) && directory.items.length>0 && directory.items.length<=maxProfiles);
  const items=directory.items.map(validateItem);
  check(new Set(items.map(item=>item.id)).size===items.length && items.some(item=>item.id===directory.activeId));
  check(new Set(items.map(item=>item.label.toLowerCase())).size===items.length,'Give each profile a different label.');
  return {version:1,activeId:directory.activeId,items};
}

export function activeProfile(directory) {
  return directory.items.find(item=>item.id===directory.activeId);
}

// Legacy answer banks and resumes are visible immediately. Nothing is
// migrated, saved or removed until the applicant takes an explicit action.
export function readProfiles() {
  const read = (key,fallback) => {
    const raw = localStorage.getItem('careerkit:'+key);
    if (raw===null) return fallback;
    try { return JSON.parse(raw); }
    catch { throw new Error('This browser has unreadable profile data. Check the saved answers and resumes in Apply.'); }
  };
  const directory = read('profiles',{version:1,activeId:'local',items:[{id:'local',label:'My profile',details:{}}]});
  fields(directory,['version','activeId','items']);
  check(Array.isArray(directory.items) && directory.items.length<=maxProfiles);
  const active = activeProfile(directory);
  fields(active,['id','label','details']);
  if(active.details && Object.getPrototypeOf(active.details)===Object.prototype) Object.assign(active.details,activeJobFields());
  active.bank=read('profile',{});
  active.resumes=read('resumes',[]);
  const id=read('defaultResumeId','');
  active.defaultResumeId=Array.isArray(active.resumes) && active.resumes.some(item=>item?.id===id) ? id : '';
  return validateProfiles(directory);
}

export function editProfile(directory,draft) {
  const exists = directory.items.some(item=>item.id===draft.id);
  check(exists || directory.items.length<maxProfiles,'Delete a profile before adding another.');
  return validateProfiles({...directory,activeId:draft.id,items:exists
    ? directory.items.map(item=>item.id===draft.id ? draft : item) : [...directory.items,draft]});
}

export function deleteProfile(directory,id) {
  const items=directory.items.filter(item=>item.id!==id);
  check(items.length<directory.items.length,'That profile no longer exists.');
  if (!items.length) return null;
  return validateProfiles({...directory,items,activeId:id===directory.activeId ? items[0].id : directory.activeId});
}

export function exportProfiles(directory) {
  const backup=JSON.stringify({kind:'careerkit-profiles',...validateProfiles(directory)});
  check(new TextEncoder().encode(backup).length<=backupLimit,'This profile backup exceeds 8 MB. Remove unused resume versions first.');
  return backup;
}
export function importProfiles(text) {
  check(typeof text==='string' && text.length<=backupLimit && new TextEncoder().encode(text).length<=backupLimit,
    'Choose a profile backup of up to 8 MB.');
  let backup;
  try { backup=JSON.parse(text); }
  catch { throw new Error('Choose a valid AspirantsForYou profile backup.'); }
  check(backup?.kind==='careerkit-profiles');
  const {kind,...directory}=backup;
  return validateProfiles(directory);
}

// Creating a directory fires a profile-switch event in other tabs. Keep a
// default change isolated even for a first-time user or legacy local store.
export function saveActiveResumes(expected,resumes,defaultResumeId) {
  validateItem({...activeProfile(expected),resumes,defaultResumeId});
  commitProfileKeys({resumes:JSON.stringify(resumes),defaultResumeId:JSON.stringify(defaultResumeId)},expected);
}

export function saveProfiles(next,expected) {
  const updated={profiles:null,profile:null,resumes:null,defaultResumeId:null,jobPreferences:null,focusCountry:null};
  if (next) {
    const directory=validateProfiles(next);
    const active=activeProfile(directory);
    const {id,label,details,bank,resumes,defaultResumeId}=active;
    const {jobs,other}=splitJobFields(details);
    if (Object.keys(jobs).length) updated.jobPreferences=JSON.stringify(jobs);
    if (jobs.jobCountry) updated.focusCountry=JSON.stringify(jobs.jobCountry);
    updated.profiles=JSON.stringify({...directory,items:directory.items.map(item=>item===active ? {id,label,details:other} : item)});
    if (Object.keys(bank).length) updated.profile=JSON.stringify(bank);
    if (resumes.length) updated.resumes=JSON.stringify(resumes);
    if (defaultResumeId) updated.defaultResumeId=JSON.stringify(defaultResumeId);
  }
  commitProfileKeys(updated,expected);
  return readProfiles();
}

// A stale settings page cannot overwrite a concurrent edit in Jobs or Apply.
// Write reductions first for browsers near quota. Restore the previous bytes
// on failure so a quota error cannot mix two people's answers and resumes.
function commitProfileKeys(updated,expected) {
  check(JSON.stringify(readProfiles())===JSON.stringify(expected),
    'Profiles changed in another tab. Reload before saving.');
  const writes=Object.keys(updated).map(key=>{
    const name='careerkit:'+key, before=localStorage.getItem(name), after=updated[key];
    return {name,before,after,delta:(after?.length ?? 0)-(before?.length ?? 0)};
  }).filter(row=>row.before!==row.after).sort((a,b)=>a.delta-b.delta);
  const write=(name,value)=>value===null ? localStorage.removeItem(name) : localStorage.setItem(name,value);
  const done=[];
  try {
    for (const row of writes) { write(row.name,row.after); done.push(row); }
  } catch {
    try { for (const row of done.reverse()) write(row.name,row.before); }
    catch { throw new Error('Storage was interrupted. Check your profiles before using Apply.'); }
    throw new Error('Browser storage is full or unavailable. No profile changes were saved.');
  }
}
