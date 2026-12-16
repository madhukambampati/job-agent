import test from 'node:test';
import assert from 'node:assert/strict';
import {candidatePrompts} from '../web/lib/candidate-form.mjs';

const prompt=(field,label,type='input_text')=>({field,label,type,required:true});
const manual=row=>assert.ok(row.key===undefined && row.index===undefined && row.document===undefined);

test('application details use explicit contact keys and identify requested documents',()=>{
  const list=candidatePrompts([
    prompt('first_name','First Name'),prompt('last_name','Last name'),
    prompt('email','Email address','input_email'),prompt('phone','Phone','input_tel'),
    prompt('question_17','LinkedIn Profile'),prompt('question_31','Portfolio URL'),
    prompt('resume','Résumé/CV','input_file'),prompt('cover_letter_text','Cover letter','textarea'),
  ],[]);
  assert.deepEqual(list.slice(0,6).map(q=>q.key),['givenName','familyName','email','tel','linkedin','portfolio']);
  assert.deepEqual(list.slice(6).map(q=>q.document),['resume','letter']);
  assert.ok(list.every(q=>q.required===true));
});

test('screening matches only a unique text prompt and references local data without copying it',()=>{
  const answer=Object.freeze({question:'How many years of experience do you have with SQL?',value:'LOCAL_MARKER'});
  const publicData=Object.freeze([
    Object.freeze(prompt('question_31','How many years of experience do you have with SQL Server?')),
    Object.freeze({...prompt('question_32','How many years of EXPERIENCE do you have with   SQL?','textarea'),required:false}),
  ]);
  const [other,exact]=candidatePrompts(publicData,[answer]);
  manual(other);
  assert.equal(exact.index,0);
  assert.equal(exact.required,false);
  assert.equal(JSON.stringify(exact).includes(answer.value),false);
  candidatePrompts(publicData,[answer,answer]).forEach(manual);
  candidatePrompts([prompt('question_33',answer.question,'multi_value_single_select')],[answer]).forEach(manual);
});

test('unknown, sensitive, conflicting and duplicate questions stay manual',()=>{
  for (const label of [
    'Are you authorized to work?', 'Do you accept the terms?', 'What is your tax ID?', 'Verification code',
    'What is your gender?', 'Do you consent?', 'Do you need sponsorship?', 'Current immigration status',
    'Copy your password', 'Upload <img>','Applicant\u202E', 'Are you eligible?', 'LinkedIn profile',
  ]) candidatePrompts([prompt('question_33',label)],[{question:label,value:'IGNORE'}]).forEach(manual);
  for (const set of [
    [prompt('unknown','New question'), prompt('first_name','Last name'), prompt('phone','Contact email')],
    [prompt('phone','Phone','input_file'), prompt('resume','Other file','input_file')],
    [prompt('email','Email'),prompt('email','Email address')],
    [prompt('question_20','GitHub'),prompt('question_21','GitHub profile URL')],
    [prompt('question_24','What is your availability?'),prompt('question_25','What is your availability?')],
    [prompt('__proto__','City'),prompt('constructor','Country')],
  ]) candidatePrompts(set,[{question:'What is your availability?',value:'IGNORE'}]).forEach(manual);
});
