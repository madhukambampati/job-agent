import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeLabel, promptType } from '../extension/applicant.mjs';

const field = {key:'answer',kind:'text',required:true};

test('one-use questions allow only familiar factual fields and years, without guessing',()=>{
  for (const label of ['Years of QA experience?', 'How many years of experience do you have with Playwright?', 'Years of experience in .NET']) {
    assert.equal(promptType({...field,label}),'years');
  }
  for (const label of ['Preferred shift?', 'When can you start?', 'Notice period in days', 'How did you hear about us?']) {
    assert.equal(promptType({...field,label}),'text');
  }
  assert.equal(promptType({...field,key:'email',label:'Email'}),'email');
  assert.equal(promptType({...field,key:'email',label:'Email',required:false}),'');
  assert.equal(promptType({...field,key:'notice',label:'Notice period'}),'text');
});

test('credentials, legal declarations, salary, choices and ambiguous labels stay on the form',()=>{
  for (const label of ['Are you bilingual?', 'Do you have a non-compete?', 'Years of work authorization?',
    'Years of experience with immigration status', 'OTP', 'What is your salary?', 'I consent',
    'Years of experience\u202e', 'Tell us about yourself', 'When can you start? Enter your password']) {
    assert.equal(promptType({...field,label}), '', label);
  }
  for (const kind of ['file','select','radio','checkbox']) assert.equal(promptType({...field,kind,label:'Preferred office?'}),'');
  assert.equal(promptType({...field,key:'salary',label:'Expected salary'}),'');
});

test('only a confirmed observed receipt gets the Sent label',()=>{
  assert.equal(outcomeLabel({status:'confirmed',confirmation:{kind:'observed'}}),'Sent');
  assert.equal(outcomeLabel({status:'confirmed',confirmation:{kind:'applicant'}}),'Confirmed by you');
  assert.equal(outcomeLabel({status:'unverified'}),'Submission unverified');
  assert.equal(outcomeLabel({status:'review',progress:{reason:'manual'}}),'Needs input');
  assert.equal(outcomeLabel({status:'review',progress:{status:'failed'}}),'Fill interrupted');
  assert.equal(outcomeLabel({status:'review',progress:{status:'filled'}}),'Awaiting your review');
});
