import React from 'react';

export const answered=value=>Array.isArray(value)?value.length>0:Boolean(value?.trim());

export function QuestionFields({questions,values,setValues}) {
  const set=(i,value)=>setValues({...values,[i]:value});
  return questions.map((item,i)=>item.type==='many' ? <fieldset key={i}><legend>{item.question}</legend>{item.options.map(option=>
      <label className="check" key={option}><input type="checkbox" checked={(values[i]??[]).includes(option)} onChange={e=>{const now=values[i]??[];set(i,e.target.checked?[...now,option]:now.filter(x=>x!==option));}}/>{option}</label>)}</fieldset>
    : <label key={i}>{item.question}{item.options ? <select value={values[i]??''} onChange={e=>set(i,e.target.value)}><option value="">Choose</option>{item.options.map(option=><option key={option}>{option}</option>)}</select>
      : item.type==='long' ? <textarea rows={4} maxLength={5000} value={values[i]??''} onChange={e=>set(i,e.target.value)}/>
      : <input maxLength={2000} value={values[i]??''} onChange={e=>set(i,e.target.value)}/>}</label>);
}
