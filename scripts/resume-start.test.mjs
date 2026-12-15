import test from 'node:test';
import assert from 'node:assert/strict';
import { clearCareerKit, readLocal, saveLocal, validateLocal } from '../web/lib/local.mjs';

test('default resume preference accepts only a bounded local ID', () => {
  for (const invalid of [null,42,{},'',[], 'file.pdf','a'.repeat(129),'\n','test@example.test']) {
    assert.equal(validateLocal('defaultResumeId',invalid,''),'');
  }
  for (const valid of ['version-1',crypto.randomUUID()]) {
    assert.equal(validateLocal('defaultResumeId',valid,''),valid);
  }
});

test('removing the selected resume and clearing site data forget the default', t => {
  for (const key of ['localStorage','sessionStorage']) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    const storage={
      getItem(key){return this[key] ?? null;},
      setItem(key,value){this[key]=value;},
      removeItem(key){delete this[key];},
    };
    Object.defineProperty(globalThis,key,{configurable:true,value:storage});
    t.after(()=>{
      if (previous) Object.defineProperty(globalThis,key,previous);
      else delete globalThis[key];
    });
  }
  const one={id:'one',name:'First',text:'Synthetic SQL experience'};
  const two={id:'two',name:'Second',text:'Synthetic testing experience'};
  assert.ok(saveLocal('resumes',[one,two]));
  assert.ok(saveLocal('defaultResumeId',one.id));
  assert.ok(saveLocal('resumes',[one]));
  assert.equal(readLocal('defaultResumeId',''),one.id);
  assert.ok(saveLocal('resumes',[]));
  assert.equal(localStorage.getItem('careerkit:defaultResumeId'),null);

  localStorage.setItem('unrelated','keep');
  assert.ok(saveLocal('resumes',[two]));
  assert.ok(saveLocal('defaultResumeId',two.id));
  clearCareerKit();
  assert.equal(localStorage.getItem('careerkit:defaultResumeId'),null);
  assert.equal(localStorage.getItem('careerkit:resumes'),null);
  assert.equal(localStorage.getItem('unrelated'),'keep');
});
