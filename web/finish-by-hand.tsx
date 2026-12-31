import React from 'react';
import {applyTarget,readSetup} from './lib/one-tap.mjs';
import {recallReview} from './lib/reviewed-send.mjs';

// The reviewed files stay in this tab for an hour, so a form can be finished by hand with them.
export const reviewed=job=>{try{return recallReview(job);}catch{return undefined;}};
export function ReviewedFiles({job}) {
  const review=reviewed(job);
  if(!review) return null;
  const save=file=>{
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.bytes),c=>c.charCodeAt(0))],{type:file.type}));
    Object.assign(document.createElement('a'),{href:url,download:file.name}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <><button type="button" onClick={()=>save(review.resume)}>Download this resume</button>
    {review.cover&&<button type="button" onClick={()=>save(review.cover)}>Download this cover letter</button>}</>;
}

// A human check belongs to the applicant. The app never answers it or asks for the code.
export const humanCheck=job=>!job.laptop&&!job.stopped&&['captcha','code'].includes(job.state);
export function FinishByHand({job}) {
  const review=reviewed(job),answers=review?.jobAnswers??[],email=readSetup().person.email;
  return <div className="finish-by-hand">
    <p>{job.attempted?'The employer asked for a human check after Submit, so this was probably not sent.':'The employer asked for a human check. Nothing was sent.'} The last step is yours.</p>
    <ol>
      {job.attempted&&<li>Check your email{email&&<> (<b>{email}</b>)</>}. If the employer already confirmed your application, stop here.</li>}
      <li>{review?<>Save the files we prepared. <span className="actions"><ReviewedFiles job={job}/></span></>
        :'Have your resume ready. The copy prepared for this job is no longer in this tab.'}</li>
      <li>Fill in the employer form and attach the file. <span className="actions"><a href={applyTarget(job.url)?.url} target="_blank" rel="noopener noreferrer">Open form</a></span>
        {!!answers.length&&<details><summary>Your answers for this job</summary><dl>{answers.map(({question,answer})=><React.Fragment key={question}><dt>{question}</dt><dd>{[answer].flat().join(', ')}</dd></React.Fragment>)}</dl></details>}</li>
      <li>{job.state==='code'?'Press Submit. If the form asks for a code, type the newest one from your email. Enter it only on the employer form.':'Complete the human check and press Submit.'}</li>
      <li>When the employer thanks you for applying, mark this job as applied in <a href="/application-tracker/">Tracker</a>.</li>
    </ol>
  </div>;
}
