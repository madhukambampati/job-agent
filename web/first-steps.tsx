import React from 'react';
import {Check, ShieldCheck} from 'lucide-react';
import {readLocal} from './lib/local.mjs';
import {oneTapKey} from './lib/one-tap.mjs';
import {readJobPreferences} from './lib/job-preferences.mjs';
import {preferredResume} from './lib/resume-choice.mjs';

export function FirstSteps({home=false,resume=preferredResume(readLocal('resumes',[])),preferences=!!readJobPreferences()}){
  const bank=readLocal('profile',{}),paired=!!oneTapKey();
  const percent=[bank.name||bank.givenName&&bank.familyName,bank.email,bank.tel,bank.city||bank.country,resume?.text].filter(Boolean).length*20;
  const reviewed=readLocal('recent',[]).length>0;
  const sent=readLocal('tracker',[]).some(item=>item.status==='Applied');
  if(resume && preferences && reviewed && sent) return null;
  const steps=[
    ['Add resume','/profile/#resume',!!resume],
    ['Set preferences','/profile/#preferences',preferences],
    ['Review matching jobs',home?'#openings':'/jobs/#openings',reviewed],
    ['Tap Apply',paired?'/one-tap/':'/apply/',sent],
  ] as const;
  return <section className="first-steps" aria-label="Get started">
    <div><strong>Your next steps</strong><small><ShieldCheck size={14}/> Profile {percent}%{paired?' · Device paired':' · No account needed'}</small></div>
    <ol>{steps.map(([name,href,done],i)=><li key={name}><a href={href} className={done?'done':''}>
      <span>{done?<><Check size={16}/><span className="rs-accessible">Complete</span></>:i+1}</span>{name}
    </a></li>)}</ol>
  </section>;
}
