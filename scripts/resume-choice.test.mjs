import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readLocal,saveLocal} from '../web/lib/local.mjs';
import {activeProfileId,preferredResume,queueResume,queueResumeId,saveDefaultResume,withDefaultUpload} from '../web/lib/resume-choice.mjs';
import {activeProfile,exportProfiles,importProfiles,newProfile,readProfiles,saveProfiles} from '../web/lib/profiles.mjs';
import {profileSuggestions} from '../web/lib/profile-suggestions.mjs';

function device(t) {
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const values=new Map();
  const storage={
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(()=>{
    if (descriptor) Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  });
  return values;
}
const temp={id:'',name:'QA baseline',text:'Synthetic Applicant\nSkills\nPython and SQL'};

test('a default follows the profile across reviews and only an alternate saved choice pins a queue', t=>{
  const values=device(t);
  assert.equal(queueResume([], '', temp),temp);
  assert.equal(queueResume([], '', null).text,'');
  assert.equal(values.size,0);
  const one=saveDefaultResume(temp,temp.name,[],activeProfileId());
  assert.deepEqual([...values.keys()].sort(),['careerkit:defaultResumeId','careerkit:resumes']);
  assert.equal(queueResumeId(one.resumes,one.next),'');
  assert.equal(readLocal('defaultResumeId',''),one.next.id);
  const two=saveDefaultResume({...temp,text:'Second example'},'DevOps',one.resumes,activeProfileId());
  const versions=readLocal('resumes',[]);
  const preferred=preferredResume(versions);
  assert.deepEqual(preferred,two.next);
  assert.deepEqual(queueResume(versions,'',preferred),two.next);
  assert.equal(queueResumeId(versions,one.next),one.next.id);
  assert.deepEqual(queueResume(versions,one.next.id,preferred),one.next);
  assert.equal(queueResume(versions,one.next.id,temp),temp);
  assert.deepEqual(queueResume(versions,'deleted',preferred),preferred);
  const restore=activeProfile(importProfiles(exportProfiles(readProfiles())));
  assert.deepEqual(restore.resumes,two.resumes);
  assert.ok(restore.resumes.every(item=>Number.isSafeInteger(item.updatedAt)));
  assert.equal(restore.defaultResumeId,two.next.id);
  assert.throws(()=>saveDefaultResume(temp,'stale',one.resumes,activeProfileId()),/changed/);
  const again=saveDefaultResume(one.next,'unused',two.resumes,activeProfileId());
  assert.deepEqual(again.next,one.next);
  assert.equal(again.resumes.length,2);
  assert.equal(readLocal('defaultResumeId',''),one.next.id);
});

test('invalid dates, invalid text or failed storage cannot replace a saved default', t=>{
  const values=device(t);
  const original=saveDefaultResume(temp,temp.name,[],activeProfileId());
  const backup=JSON.parse(exportProfiles(readProfiles()));
  for (const updatedAt of ['2026',-1,1.5,null,8.64e15+1]) {
    backup.items[0].resumes[0].updatedAt=updatedAt;
    assert.throws(()=>importProfiles(JSON.stringify(backup)),/update date/);
  }
  const before=new Map(values);
  assert.throws(()=>saveDefaultResume({...temp,text:'\u0001broken'},temp.name,original.resumes,activeProfileId()));
  assert.deepEqual(values,before);
  const write=localStorage.setItem;
  localStorage.setItem=(key,value)=>{
    if(key==='careerkit:resumes') throw new Error('storage full');
    write(key,value);
  };
  assert.throws(()=>saveDefaultResume(temp,'Copy',original.resumes,activeProfileId()),/storage is full/);
  assert.deepEqual(values,before);
});

test('profile defaults use explicit role and location fields only, never the last applicant or a private answer',t=>{
  device(t);
  const first={...newProfile('First'),bank:{city:'Toronto',salary:'CAD 100,000',authorization:'Private'},details:{
    titles:'QA Engineer, DevOps Engineer\nSDET, Power systems designer',locations:'Canada, Vancouver, Remote, UK',
  }};
  const second=newProfile('Second');
  saveProfiles({version:1,activeId:first.id,items:[first,second]},readProfiles());
  const [roles,countries,locations,workplace]=profileSuggestions();
  assert.deepEqual(roles.options.map(option=>option.fields.role),['qa','devops','qa','design']);
  assert.equal(roles.options[2].fields.query,'SDET');
  assert.deepEqual(countries.options.map(option=>option.fields.country),['canada','united-kingdom']);
  assert.deepEqual(locations.options,[{label:'Vancouver',fields:{location:'Vancouver'}}]);
  assert.deepEqual(workplace.options,[{label:'Remote',fields:{workplace:'remote'}}]);
  assert.doesNotMatch(JSON.stringify(profileSuggestions()),/Toronto|CAD|Private/);
  saveProfiles({...readProfiles(),activeId:second.id},readProfiles());
  assert.deepEqual(profileSuggestions(),[]);
  assert.throws(()=>saveDefaultResume(temp,temp.name,[],first.id),/changed/);
  assert.equal(readLocal('defaultResumeId',''),'');
  saveLocal('profiles',{broken:true});
  assert.deepEqual(profileSuggestions(),[]);
});

test('a legacy resume save never creates a profile directory or rewrites the answer bank in another tab',t=>{
  const values=device(t);
  const bank='{ "name" : "Synthetic Applicant" }';
  const old={id:'previous',name:'Previous',text:'Example applicant'};
  values.set('careerkit:profile',bank);
  saveLocal('resumes',[old]);
  const result=saveDefaultResume(temp,'QA',[old],activeProfileId());
  assert.deepEqual(readLocal('resumes',[]),result.resumes);
  assert.equal(activeProfile(readProfiles()).defaultResumeId,result.next.id);
  assert.equal(values.has('careerkit:profiles'),false);
  assert.equal(values.get('careerkit:profile'),bank);
});

test('one owner save binds the selected version without persisting an unapproved draft',t=>{
  const values=device(t);
  const initial=newProfile('Synthetic');
  const next=withDefaultUpload(initial,temp);
  assert.equal(next.defaultResumeId,next.resumes[0].id);
  assert.equal(initial.resumes.length,0);
  const changed=withDefaultUpload(next,{...temp,text:'New content with the same filename'});
  assert.equal(changed.resumes.length,2);
  assert.notEqual(changed.defaultResumeId,next.defaultResumeId);
  const reused=withDefaultUpload(changed,temp);
  assert.equal(reused.defaultResumeId,next.defaultResumeId);
  assert.equal(reused.resumes.length,2);
  const full={...next,resumes:Array.from({length:20},(_,i)=>({...temp,id:String(i),name:'Version '+i}))};
  assert.throws(()=>withDefaultUpload(full,temp),/20 saved resumes/);
  assert.equal(values.size,0);
});
