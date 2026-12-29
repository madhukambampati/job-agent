import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileKeys, newProfile, readProfiles, saveProfiles, activeProfile, editProfile,
  deleteProfile, validateProfiles, exportProfiles, importProfiles } from '../web/lib/profiles.mjs';
import { readLocal, saveLocal } from '../web/lib/local.mjs';
import {readApplicationPreferences,readJobPreferences,saveJobPreferences} from '../web/lib/job-preferences.mjs';
import { reviewAnswers } from '../web/lib/records.mjs';

const resume = {id:'resume-1',name:'Application resume',text:'Synthetic candidate\nSkills\nSQL and Python'};
const first = {
  ...newProfile('Engineering','local'),bank:{name:'Alex Example',email:'alex@example.test',tel:'+1 416 555 0111',
    linkedin:'https://www.linkedin.com/in/fixture-example',city:'Toronto',country:'Canada',
    notice:'Two weeks',salary:'CAD 70,000',authorization:'Verify manually',sponsorship:'Check with employer',
    years:'SQL | 2',screening:'Preferred shift? | Morning'},
  details:{skills:'SQL',employment:'Example role',education:'Example school',titles:'QA engineer',
    locations:'Toronto',languages:'English',certifications:'Synthetic certificate',relocation:'Local only',availability:'Next month'},
  resumes:[resume],defaultResumeId:resume.id,
};
const second={...newProfile('Teaching','second'),bank:{name:'Morgan Example',email:'morgan@example.test'}};
function device(t) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const values=new Map();
  const storage={
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(()=>{
    if (old) Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  });
  return values;
}

test('legacy answers and resumes open without writes and active-only values stay in Apply', t=>{
  const values=device(t);
  saveLocal('resumes',[resume]);saveLocal('defaultResumeId',resume.id);saveLocal('profile',first.bank);
  const bytes=new Map(values);
  const initial=readProfiles();
  assert.deepEqual(values,bytes);
  assert.equal(activeProfile(initial).bank.email,first.bank.email);
  const saved=saveProfiles(editProfile(initial,first),initial);
  assert.equal(saved.items.length,1);
  const meta=JSON.parse(values.get('careerkit:profiles'));
  for(const field of ['bank','resumes','defaultResumeId']) assert.equal(Object.hasOwn(meta.items[0],field),false);
  assert.deepEqual(readLocal('profile',{}),first.bank);
  const {manual,answers,profile}=reviewAnswers(readLocal('profile',{}));
  assert.equal(answers.length,2);
  assert.equal(manual.length,2);
  for (const key of ['authorization','sponsorship','skills','employment','education','availability']) assert.ok(!(key in profile));
});

test('switching preserves each set of answers, default and versions including edits and deletions in Apply', t=>{
  device(t);
  let current=readProfiles();
  current=saveProfiles(editProfile(current,first),current);
  current=saveProfiles(editProfile(current,second),current);
  assert.equal(current.activeId,second.id);
  assert.deepEqual(readLocal('profile',{}),second.bank);
  assert.deepEqual(readLocal('resumes',[]),[]);
  assert.equal(readLocal('defaultResumeId',''),'');
  const edited={...second.bank,city:'Montreal'};
  saveLocal('profile',edited);
  current=readProfiles();
  current=saveProfiles({...current,activeId:first.id},current);
  assert.equal(readLocal('defaultResumeId',''),resume.id);
  assert.deepEqual(readLocal('resumes',[]),first.resumes);
  assert.deepEqual(activeProfile(current),first);
  localStorage.removeItem('careerkit:profile');
  saveLocal('resumes',[]);
  current=readProfiles();
  current=saveProfiles({...current,activeId:second.id},current);
  assert.deepEqual(readLocal('profile',{}),edited);
  current=saveProfiles({...current,activeId:first.id},current);
  assert.deepEqual(activeProfile(current).bank,{});
  assert.deepEqual(activeProfile(current).resumes,[]);
  assert.equal(activeProfile(current).defaultResumeId,'');
});

test('a reviewed backup restores all profiles while deleting one or all leaves other storage alone', t=>{
  device(t);
  localStorage.setItem('careerkit:tracker','[{"id":"keep"}]');
  localStorage.setItem('unrelated','keep');
  const both={version:1,activeId:first.id,items:[first,second]};
  const imported=importProfiles(exportProfiles(both));
  assert.deepEqual(imported,both);
  assert.equal(localStorage.getItem('careerkit:profiles'),null);
  let current=saveProfiles(imported,readProfiles());
  current=saveProfiles(deleteProfile(current,first.id),current);
  assert.deepEqual(activeProfile(current),second);
  assert.equal(current.items.length,1);
  assert.equal(localStorage.getItem('careerkit:profiles').includes(first.bank.email),false);
  saveProfiles(deleteProfile(current,second.id),current);
  for (const key of profileKeys) assert.equal(localStorage.getItem('careerkit:'+key),null);
  assert.equal(localStorage.getItem('unrelated'),'keep');
  assert.equal(localStorage.getItem('careerkit:tracker'),'[{"id":"keep"}]');
});

test('backup import rejects unsupported fields, invalid answers, unsafe links, duplicate IDs and unavailable defaults', t=>{
  const values=device(t);
  const backup={version:1,kind:'careerkit-profiles',activeId:first.id,items:[first]};
  for (const changes of [
    {label:''},{id:'../bad'},{bank:{passport:'no'}},{bank:{email:'bad'}},{bank:{github:'javascript:alert(1)'}},
    {bank:{screening:'Do you require sponsorship? | Yes'}},{bank:{years:'Python | unknown'}},
    {details:{employment:'x'.repeat(12001)}},{details:{unexpected:true}},{details:{skills:'unsafe\u202e'}},
    {resumes:[resume,resume]}, {resumes:[{...resume,text:'a\u0000b'}]}, {resumes:[{...resume,payload:'file'}]},
    {defaultResumeId:'missing'},
  ]) {
    assert.throws(()=>importProfiles(JSON.stringify({...backup,items:[{...first,...changes}]})));
  }
  for (const payload of [null,'[]','{','{"kind":"careerkit-profiles","__proto__":{}}',JSON.stringify({...backup,version:2})]) {
    assert.throws(()=>importProfiles(payload));
  }
  assert.throws(()=>validateProfiles({version:1,activeId:first.id,items:[first,{...second,label:'engineering'}]}));
  assert.throws(()=>validateProfiles({version:1,activeId:first.id,items:[first,first]}));
  assert.equal(values.size,0);
});

test('stale saves and storage failures leave the previous local data intact', t=>{
  const values=device(t);
  const current=readProfiles();
  const saved=saveProfiles(editProfile(current,first),current);
  const before=new Map(values);
  assert.throws(()=>saveProfiles(null,current),/another tab/);
  assert.deepEqual(values,before);
  const write=localStorage.setItem;
  localStorage.setItem=(key,value)=>{
    if (key==='careerkit:profiles') throw new Error('Storage limit');
    write(key,value);
  };
  assert.throws(()=>saveProfiles(editProfile(saved,second),saved),/storage is full/);
  assert.deepEqual(values,before);
  assert.deepEqual(readProfiles(),saved);
});

test('job preferences follow one profile and never turn a pay floor into a salary answer',t=>{
  const store=device(t);
  assert.equal(readJobPreferences(),null);
  const search={role:'qa',workplace:'flexible',type:'full-time',minSalary:'85000',currency:'CAD',payPeriod:'year'};
  assert.equal(saveJobPreferences('canada',{...search,query:'Unstored text',salary:'Unstored answer'}),true);
  assert.equal(readLocal('focusCountry',''),'canada');
  assert.equal(store.has('careerkit:profiles'),false);
  assert.doesNotMatch(JSON.stringify([...store]),/Unstored/);
  assert.deepEqual(readJobPreferences(),{...search,country:'canada',query:''});
  assert.equal(readApplicationPreferences().salary,'');
  const saved=readProfiles();
  let current=saveProfiles(editProfile(saved,{...first,details:{...first.details,...activeProfile(saved).details}}),saved);
  assert.deepEqual(readJobPreferences(),{...search,country:'canada',query:'QA engineer'});
  assert.deepEqual(readApplicationPreferences(),{salary:first.bank.salary,notice:first.bank.notice,
    authorization:first.bank.authorization,sponsorship:first.bank.sponsorship});
  assert.equal(saveJobPreferences('canada',{minSalary:'100000'}),true);
  assert.equal(readApplicationPreferences().salary,first.bank.salary);
  assert.throws(()=>saveProfiles(current,current),/another tab/);
  current=readProfiles();
  current=saveProfiles(editProfile(current,second),current);
  assert.equal(readJobPreferences(),null);
  assert.equal(readApplicationPreferences().authorization,'');
  const backup=importProfiles(exportProfiles(current));
  current=saveProfiles({...backup,activeId:first.id},current);
  assert.deepEqual(readJobPreferences(),{...search,country:'canada',query:'QA engineer',minSalary:'100000'});
  saveProfiles(null,current);
  assert.equal(readJobPreferences(),null);
});

test('invalid search settings cannot corrupt active or imported profiles',t=>{
  const storage=device(t);
  assert.equal(saveJobPreferences('canada',{role:'qa'}),true);
  const before=new Map(storage);
  for(const invalid of [{role:'Nonexistent'},{workplace:'unknown'},{type:'classified'},{minSalary:'10000'},
    {currency:'USD',minSalary:'-1'},{currency:'CANADA'},{payPeriod:'unknown'}]) {
    assert.equal(saveJobPreferences('canada',invalid),false);
    assert.throws(()=>importProfiles(JSON.stringify({kind:'careerkit-profiles',version:1,activeId:first.id,
      items:[{...first,details:invalid}]})));
  }
  assert.deepEqual(storage,before);
  const write=localStorage.setItem;
  localStorage.setItem=(key,value)=>{
    if(key==='careerkit:focusCountry') throw new Error('Full');
    write(key,value);
  };
  assert.equal(saveJobPreferences('india',{role:'cloud'}),false);
  assert.deepEqual(storage,before);
});
