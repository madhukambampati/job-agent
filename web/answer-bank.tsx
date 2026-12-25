import React, {useState} from 'react';
import {ChevronDown, ContactRound} from 'lucide-react';
import {bankFields,reviewAnswers} from './lib/records.mjs';
import {readLocal, saveLocal, download} from './lib/local.mjs';

type Data = Record<string,string>;
export function AnswerBank() {
  const [data,setData] = useState<Data>(()=>readLocal('profile',{}));
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  function change(key:string,value:string) {
    setData({...data,[key]:value}); setError(''); setNotice('');
  }
  function save() {
    try {
      reviewAnswers(data);
      if (!saveLocal('profile',data)) throw new Error('Browser storage is full or disabled.');
      setError(''); setNotice('Saved on this device. Open a new draft to review these answers.');
    } catch (e) {setError((e as Error).message);}
  }
  async function restore(file?:File) {
    if (!file) return;
    try {
      if (file.size>100000) throw new Error();
      const values = JSON.parse(await file.text());
      if (!values || Object.getPrototypeOf(values)!==Object.prototype ||
        Object.entries(values).some(([key,value])=>!(Object.hasOwn(bankFields,key)||['years','screening'].includes(key))||typeof value!=='string')) throw new Error();
      reviewAnswers(values);setData(values);setError('');setNotice('Check the imported answers, then save.');
    } catch { setError('Choose a valid AspirantsForYou answer bank JSON file under 100 KB.'); }
  }
  return <details className="panel apply-option answer-bank">
    <summary><ContactRound size={18}/>Answer bank<small>Optional</small><ChevronDown size={17}/></summary>
    <p>Save only what you want to reuse on this device. Other people using this browser profile can read it. Leave out passwords, IDs, financial details and sensitive information.</p>
    <div className="columns">
      {Object.entries(bankFields).map(([key,label])=><label key={key}>{label}
        <input autoComplete="off" maxLength={240} value={data[key]||''} onChange={e=>change(key,e.target.value)}/>
      </label>)}
    </div>
    <p className="muted">Work authorization and sponsorship are for manual review only. Check your permit conditions, expiry and employer restrictions. Relocation support alone says nothing about an LMIA.</p>
    <label>Years per skill<textarea rows={3} maxLength={12000} placeholder="One per line, e.g. Python | 3" value={data.years||''} onChange={e=>change('years',e.target.value)}/></label>
    <label>Reusable screening answers<textarea rows={3} maxLength={12000} placeholder="Exact question | Your answer" value={data.screening||''} onChange={e=>change('screening',e.target.value)}/></label>
    <p className="muted">Up to 25 skills and questions in total. Review individual answers before sharing. Keep legal declarations for the employer form.</p>
    <div className="actions">
      <button className="primary" onClick={save}>Save answers</button>
      <button onClick={()=>download('aspirantsforyou-answers.json',JSON.stringify(data),'application/json')}>Export answers</button>
      <button onClick={()=>{if(confirm('Delete your answer bank in this browser? Existing application records stay in Tracker.')){
        localStorage.removeItem('careerkit:profile');setData({});setError('');setNotice('Answer bank removed.');
      }}}>Delete answers</button>
    </div>
    <label>Import answer bank<input type="file" accept=".json" onChange={e=>{void restore(e.target.files?.[0]);e.target.value='';}}/></label>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </details>;
}
export function savedAnswers() {
  try {return {...reviewAnswers(readLocal('profile',{})),error:''};}
  catch {return {profile:{},answers:[],manual:[],error:'Check saved values in Apply → Answer bank before sharing.'};}
}
