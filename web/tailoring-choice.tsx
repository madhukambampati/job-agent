import React from 'react';
import './tailoring-choice.css';

export type Tailoring = 'off'|'honest'|'aggressive';
const modes:Record<Tailoring,string>={
  off:'Your resume stays exactly as it is.',
  honest:'Moves the skills and work this job asks for to the top.',
  aggressive:'Also reorders your summary for this job and names more matching skills and work in it. Nothing is made up. If your resume has nothing more to add, it matches Honest.'
};
export function TailoringChoice({mode,change,disabled=false}:{mode:Tailoring,change:(mode:Tailoring)=>void,disabled?:boolean}) {
  return <fieldset className="tailoring-choice" disabled={disabled}>
    <legend>Resume tailoring</legend>
    <div>{(Object.keys(modes) as Tailoring[]).map(key=>
      <button key={key} type="button" aria-pressed={mode===key} onClick={()=>{if(mode!==key) change(key);}}>
        {key[0].toUpperCase()+key.slice(1)}
      </button>)}</div>
    <small>{modes[mode]} The cover letter is written for this job in every mode.</small>
  </fieldset>;
}
