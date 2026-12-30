import React from 'react';
import './tailoring-choice.css';

export type Tailoring = 'off'|'honest'|'aggressive';
const modes:Record<Tailoring,string>={
  off:'Keep the original resume wording. Still draft a cover letter.',
  honest:'Prioritize relevant skills and experience from your resume.',
  aggressive:'Also highlight up to two relevant work examples in your summary. No extra claims.'
};
export function TailoringChoice({mode,change,disabled=false}:{mode:Tailoring,change:(mode:Tailoring)=>void,disabled?:boolean}) {
  return <fieldset className="tailoring-choice" disabled={disabled}>
    <legend>Resume tailoring</legend>
    <div>{(Object.keys(modes) as Tailoring[]).map(key=>
      <button key={key} type="button" aria-pressed={mode===key} onClick={()=>{if(mode!==key) change(key);}}>
        {key[0].toUpperCase()+key.slice(1)}
      </button>)}</div>
    <small>{modes[mode]}</small>
  </fieldset>;
}
