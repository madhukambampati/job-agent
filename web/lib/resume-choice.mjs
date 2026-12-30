import {resumeLabel} from '../../extension/resume-name.mjs';
import {readLocal} from './local.mjs';
import {activeProfile, readProfiles, saveActiveResumes} from './profiles.mjs';

export function preferredResume(versions) {
  const id = readLocal('defaultResumeId','');
  const selected = (id && versions.find(item=>item.id===id)) || (versions.length===1 ? versions[0] : null);
  return selected?.text.trim() ? selected : null;
}

export function activeProfileId() {
  return readLocal('profiles',null)?.activeId ?? 'local';
}

// Stage the exact selection for a single, explicit Profile save. Never
// attach a previously saved file just because its name matches.
export function withDefaultUpload(profile, item) {
  const resumes=profile.resumes;
  const existing=resumes.find(version=>version.name===item.name && version.text===item.text);
  if(!existing && resumes.length>=20) throw new Error('Remove a saved resume before adding another. You have 20 saved resumes.');
  const next=existing ?? {id:crypto.randomUUID(),name:item.name,text:item.text,updatedAt:Date.now()};
  return {...profile,resumes:existing ? resumes : [next,...resumes],defaultResumeId:next.id};
}

// The name and text are reviewed by the applicant. Never persist a private
// document as a side effect of importing, scanning or saving preferences.
export function saveDefaultResume(base, name, versions, expectedProfile) {
  const directory=readProfiles();
  const current=activeProfile(directory);
  const selected=base.id && current.resumes.find(item=>item.id===base.id);
  if (current.id!==expectedProfile || JSON.stringify(current.resumes)!==JSON.stringify(versions) ||
      base.id && (!selected || selected.text!==base.text)) {
    throw new Error('Your profile or saved resume changed. Reload before saving.');
  }
  if (!selected && current.resumes.length>=20) throw new Error('You have 20 saved resumes. Remove one in Apply before saving another.');
  const next=selected || {id:crypto.randomUUID(),name:resumeLabel(name,'My resume').slice(0,80),text:base.text,updatedAt:Date.now()};
  const resumes=selected ? current.resumes : [next,...current.resumes];
  // The profile writer validates the text and rolls back quota failures.
  saveActiveResumes(directory,resumes,next.id);
  return {next,resumes};
}

// A specific non-default selection stays pinned across reloads. A queue
// started with the default follows later default changes. An unsaved resume
// can be passed by the current page but never recovered from persistent data.
export function queueResume(versions, resumeId, base) {
  return (base && !base.id ? base : versions.find(item=>item.id===resumeId) ?? base)
    ?? {id:'',name:'',text:''};
}

export function queueResumeId(versions,resume) {
  return resume.id===preferredResume(versions)?.id ? '' : resume.id;
}
