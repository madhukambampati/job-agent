import React from 'react';
import './tailoring-choice.css';

export type Tailoring = 'off'|'honest'|'aggressive';
const modes:Record<Tailoring,string>={
  off:'Your resume stays exactly as you wrote it, including your name and links.',
  honest:'Moves the skills and work this job asks for to the top.',
  aggressive:'Also puts the matching tools first in each skill row. If your summary has three or more sentences, the closest ones move up. The cover letter uses up to five of your examples. Nothing is made up.'
};
export function TailoringChoice({mode,change,disabled=false}:{mode:Tailoring,change:(mode:Tailoring)=>void,disabled?:boolean}) {
  return <fieldset className="tailoring-choice" disabled={disabled}>
    <legend>Resume tailoring</legend>
    <div>{(Object.keys(modes) as Tailoring[]).map(key=>
      <button key={key} type="button" aria-pressed={mode===key} onClick={()=>{if(mode!==key) change(key);}}>
        {key[0].toUpperCase()+key.slice(1)}
      </button>)}</div>
    <small>{modes[mode]} {mode!=='aggressive' && 'The cover letter is written for this job, with up to three of your examples.'}</small>
  </fieldset>;
}
