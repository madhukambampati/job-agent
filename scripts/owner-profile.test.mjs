import test from 'node:test';
import assert from 'node:assert/strict';
import {greenhouse,person,resume} from './cloud-fixtures.mjs';
import {readLocal,saveLocal} from '../web/lib/local.mjs';
import {activeProfile,editProfile,newProfile,readProfiles,saveProfiles} from '../web/lib/profiles.mjs';
import {apply,profileSetup,pruneProfileSetup,readResume,readSetup,requestFor,saveAnswers,saveSetup,
  setupBelongsToProfile,setupReady} from '../web/lib/one-tap.mjs';

const job={title:'Test Engineer',company:'FixtureCo',applyUrl:greenhouse.url,countries:['canada']};
const answer={question:'Which testing tool do you use?',answer:'Playwright'};
const original={id:'first',name:'QA',text:'Fixture QA engineer with experience testing applications.'};
function profile(t) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), data=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)
  }});
  t.after(()=>{
    if(old) Object.defineProperty(globalThis,'localStorage',old);
    else delete globalThis.localStorage;
  });
  const {province,location,...contact}=person;
  const current={...newProfile('Fixture','a'),resumes:[original],defaultResumeId:original.id,
    details:{minSalary:'75000',currency:'CAD'},
    bank:{...contact,salary:'CAD 95000',notice:'Three weeks',authorization:'Private note',sponsorship:'Private note'}};
  return activeProfile(saveProfiles({version:1,activeId:current.id,items:[current]},readProfiles()));
}

test('Profile setup uses exact approved contacts, pay and notice without inferring declarations or uploading local metadata',t=>{
  const current=profile(t);
  const facts={source:'Career fair',province:'Ontario',salary:'75000',start:'Today',extra:'not approved'};
  const setup=profileSetup(current,facts);
  assert.equal(saveSetup(resume,setup),true);
  assert.equal(setupBelongsToProfile(),true);
  assert.equal(setupReady(),false);
  assert.deepEqual(setup.facts,{salary:'CAD 95000',start:'Three weeks',source:'Career fair'});
  const approved=profileSetup(current,{...facts,workCanada:'Yes',sponsorship:'No'},true);
  assert.equal(saveSetup(resume,approved),true);
  assert.doesNotMatch(localStorage.getItem('careerkit:oneTap'),/Private note|Fixture QA engineer/);
  assert.equal(setupReady(),true);
  const request=requestFor(job);
  assert.deepEqual(request.person,{...person,location:'Toronto, Ontario, Canada'});
  assert.deepEqual(request.facts,{...setup.facts,workCanada:'Yes',sponsorship:'No'});
  assert.deepEqual(request.resume,resume);
  assert.deepEqual(request.answers,[]);
  assert.doesNotMatch(JSON.stringify(request),/binding|Private note|Fixture QA engineer/);
});

test('Changing active person hides the original and answers, blocks stale sends and preserves the original approval on return',async t=>{
  const first=profile(t);
  const setup=profileSetup(first,{workCanada:'Yes'},true);
  assert.equal(saveSetup(resume,setup),true);
  assert.equal(saveAnswers([answer,{question:'Do you need sponsorship?',answer:'No'}]),true);
  assert.equal(setupBelongsToProfile(),true);
  assert.deepEqual(profileSetup(first).answers,[answer]);
  const directory=readProfiles();
  const other={...first,id:'b',label:'Second person',bank:{...first.bank,email:'different@example.org'}};
  const next=saveProfiles(editProfile(directory,other),directory);
  pruneProfileSetup(next);
  assert.equal(setupReady(),false);
  assert.equal(setupBelongsToProfile(),false);
  assert.equal(readSetup().approved,false);
  assert.equal(readSetup().person.email,other.bank.email);
  assert.equal(readResume(),null);
  assert.deepEqual(readSetup().facts,{});
  assert.deepEqual(readSetup().answers,[]);
  assert.deepEqual(profileSetup(other).answers,[]);
  assert.equal(saveAnswers([answer]),false);
  assert.equal(saveSetup(resume,setup),false);
  assert.throws(()=>requestFor(job,setup,resume),/setup/);
  const network=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected request');});
  await assert.rejects(apply(job),/setup/);
  assert.equal(network.mock.callCount(),0);
  saveProfiles({...next,activeId:first.id},next);
  assert.equal(setupReady(),true);
  assert.deepEqual(requestFor(job).answers,[answer]);
});

test('Profile approval follows the exact reviewed default and fields, independent of browsing filters',t=>{
  const first=profile(t);
  assert.throws(()=>profileSetup({...first,resumes:[],defaultResumeId:''}),/default resume/);
  assert.equal(saveSetup(resume,profileSetup(first,{},true)),true);
  saveLocal('jobPreferences',{role:'qa',currency:'CAD',minSalary:'80000'});
  assert.equal(setupReady(),true);
  for(const change of [{salary:'CAD 123000'},{notice:'Now'},{email:'other@example.org'},{authorization:'Changed'}]) {
    saveLocal('profile',{...first.bank,...change});
    assert.equal(setupReady(),false);
    saveLocal('profile',first.bank);
  }
  const second={...original,id:'second'};
  saveLocal('resumes',[original,second]);
  assert.equal(setupReady(),true);
  saveLocal('defaultResumeId',second.id);
  assert.equal(setupReady(),false);
  saveLocal('defaultResumeId',original.id);
  saveLocal('resumes',[{...original,text:'An unrelated resume from a backup with reused IDs.'}]);
  assert.equal(setupReady(),false);
  saveLocal('resumes',[original]);
  assert.equal(setupReady(),true);
  localStorage.setItem('careerkit:profiles','unreadable');
  assert.equal(setupReady(),false);
});

test('Standalone approvals stay independent and cannot seed an owner Profile with old reusable answers',t=>{
  const first=profile(t);
  const standalone={person,facts:{adult:'Yes'},answers:[answer],approved:true};
  assert.equal(saveSetup(resume,standalone),true);
  pruneProfileSetup(null);
  assert.equal(setupReady(),true);
  assert.equal(setupBelongsToProfile(),false);
  assert.deepEqual(readSetup(),standalone);
  const bound=profileSetup(first,{},true);
  assert.deepEqual(bound.answers,[]);
  assert.equal(bound.facts.adult,undefined);
  assert.equal(saveSetup(resume,bound),true);
  assert.equal(setupBelongsToProfile(),true);
  const updated={...readSetup(),facts:{...readSetup().facts,source:'Referral'}};
  assert.equal(saveSetup(resume,updated),true);
  assert.equal(requestFor(job).facts.source,'Referral');
  assert.equal(readLocal('oneTapAuto',null),null);
});

test('Removing a bound resume, replacing its text or deleting its owner also removes the 1-tap original and answers',t=>{
  const first=profile(t);
  const second={...original,id:'second'};
  const changed={...original,text:'Different resume with a reused ID'};
  for (const replacement of [[],[second],[changed],null]) {
    const approved=profileSetup(first,{},true);
    assert.equal(saveSetup(resume,approved),true);
    const directory=readProfiles();
    const updated=replacement===null ? null : editProfile(directory,{...first,resumes:replacement,defaultResumeId:''});
    pruneProfileSetup(saveProfiles(updated,directory));
    assert.equal(readLocal('oneTap',null),null);
    assert.equal(readLocal('oneTapResume',null),null);
    saveProfiles(directory,readProfiles());
    assert.equal(setupReady(),false);
  }
});
