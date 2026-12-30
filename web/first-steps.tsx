import React from 'react';
import {Check, ShieldCheck} from 'lucide-react';
import {readLocal} from './lib/local.mjs';
import {oneTapKey,setupReady} from './lib/one-tap.mjs';
import {readJobPreferences} from './lib/job-preferences.mjs';
import {preferredResume} from './lib/resume-choice.mjs';

function PairedSteps(){
  const [ready,setReady]=React.useState(setupReady);
  React.useEffect(()=>{
    const update=()=>setReady(setupReady());
    const sync=(event:StorageEvent)=>{
      if(!event.key || ['careerkit:oneTap','careerkit:oneTapResume','careerkit:profiles','careerkit:profile','careerkit:resumes','careerkit:defaultResumeId'].includes(event.key)) update();
    };
    window.addEventListener('storage',sync);
    window.addEventListener('pageshow',update);
    return ()=>{
      window.removeEventListener('storage',sync);
      window.removeEventListener('pageshow',update);
    };
  },[]);
  return <section className="first-steps tap-steps" aria-label="Apply from Jobs">
    <div>
      <strong>{ready?'Apply directly from Jobs':'Apply in one tap'}</strong>
      <small>{ready?'Tap 1-tap Apply on a supported job to submit with your saved resume and answers.':'Save your resume and answers once to apply from Greenhouse and Ashby job cards.'}</small>
    </div>
    {ready?<a href="/application-tracker/">Check Tracker</a>:<a href="/profile/#resume">Complete Profile</a>}
  </section>;
}

export function FirstSteps({home=false,resume=preferredResume(readLocal('resumes',[])),preferences=!!readJobPreferences()}){
  const bank=readLocal('profile',{}),paired=!!oneTapKey();
  const percent=[bank.name||bank.givenName&&bank.familyName,bank.email,bank.tel,bank.city||bank.country,resume?.text].filter(Boolean).length*20;
  const reviewed=readLocal('recent',[]).length>0;
  const sent=readLocal('tracker',[]).some(item=>item.status==='Applied');
  if(paired) return <PairedSteps/>;
  if(resume && preferences && reviewed && sent) return null;
  const steps=[
    ['Add resume','/profile/#resume',!!resume],
    ['Set preferences','/profile/#preferences',preferences],
    ['Review matching jobs',home?'#openings':'/jobs/#openings',reviewed],
    ['Open employer form',home?'#openings':'/jobs/#openings',sent],
  ] as const;
  return <section className="first-steps" aria-label="Get started">
    <div><strong>Your next steps</strong><small><ShieldCheck size={14}/> Profile {percent}% · No account needed</small>
      {import.meta.env.VITE_OWNER_SIGN_IN==='true'&&<a href="/profile/#owner">Site owner · Enable direct Apply</a>}
    </div>
    <ol>{steps.map(([name,href,done],i)=><li key={name}><a href={href} className={done?'done':''}>
      <span>{done?<><Check size={16}/><span className="rs-accessible">Complete</span></>:i+1}</span>{name}
    </a></li>)}</ol>
  </section>;
}
