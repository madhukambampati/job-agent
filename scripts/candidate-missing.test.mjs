import assert from 'node:assert/strict';
import test from 'node:test';
import {candidatePrompts, withMissingQuestions} from '../web/lib/candidate-form.mjs';
import {reviewAnswers} from '../web/lib/records.mjs';

const prompt=(n,label,type='input_text')=>({label,field:'question_'+n,type,required:true});
const years='How many years of experience do you have with Playwright?';
const available='When are you available to start?';

test('imported factual questions reuse exact answers and add empty, draft-only fields',()=>{
  const bank=Object.freeze(reviewAnswers({years:'Python | 4'}).answers);
  const questions=Object.freeze([
    prompt(1,years),prompt(2,'How MANY years of experience do you have with  Python?'),
    {...prompt(3,available,'textarea'),required:false},prompt(4,'Notice period'),
    {label:'First Name',field:'first_name',type:'input_text',required:true},
  ].map(Object.freeze));
  const draft=withMissingQuestions(questions,bank);
  assert.deepEqual(draft,[bank[0],{question:years,value:''},{question:available,value:''}]);
  assert.equal(bank.length,1);
  const rows=candidatePrompts(questions,draft);
  assert.deepEqual(rows.slice(0,3).map(q=>q.index),[1,0,2]);
  assert.equal(rows[2].required,false);
  assert.deepEqual(rows.slice(3).map(q=>q.key),['notice','givenName']);
  draft[1].value='0';
  assert.deepEqual(withMissingQuestions(questions,draft),draft);
  assert.ok(!JSON.stringify(questions).includes('value'));
});

test('only recognized complete skill and start date prompts create draft slots',()=>{
  for (const label of ['What is your earliest available start date?', 'When can you start?', 'Available start date',
    'Years of professional experience in SQL', 'How many years of experience do you have with QA automation?']) {
    assert.deepEqual(withMissingQuestions([prompt(1,label)],[]),[{question:label,value:''}]);
  }
  for (const label of ['Are you authorized to work?', 'Will you need sponsorship?', 'Do you consent?',
    'Background check', 'Date of birth', 'Work permit', 'Do you have relatives here?', 'Do you speak French?',
    'How many years of experience do you have with a medical condition?', 'Which tool do you use?',
    'How many years of experience do you have with SQL and Docker?', years+' Enter your ID.',
    'When can you start? Agree to the terms', years+'\u202e', available+' <script>', 'Start date\nInclude salary']) {
    assert.deepEqual(withMissingQuestions([prompt(1,label)],[]),[]);
  }
});

test('ambiguous prompts, duplicate bank entries and unsupported fields stay manual',()=>{
  for (const questions of [
    [prompt(1,years),prompt(2,years.toUpperCase().replace(' ','   '))],
    [prompt(3,years),prompt(3,available)],
    [prompt(4,available,'multi_value_single_select'),prompt(5,years,'input_file')],
    [prompt(0,years),{...prompt(7,available),field:'first_name'}],
  ]) assert.deepEqual(withMissingQuestions(questions,[]),[]);
  const bank=[{question:years,value:'2'},{question:years.toLowerCase(),value:'3'}];
  const draft=withMissingQuestions([prompt(1,years)],bank);
  assert.deepEqual(draft,bank);
  assert.equal(candidatePrompts([prompt(1,years)],draft)[0].index,undefined);
});

test('adding unanswered questions preserves the bank’s 25 answer limit',()=>{
  const bank=reviewAnswers({screening:Array.from({length:24},(_,i)=>'Example '+i+' | Sample').join('\n')}).answers;
  const questions=[{...prompt(2,available),required:false},prompt(1,years)];
  const draft=withMissingQuestions(questions,bank);
  assert.equal(draft.length,25);
  assert.deepEqual(draft[24],{question:years,value:''});
  assert.equal(candidatePrompts(questions,draft)[0].index,undefined);
});
