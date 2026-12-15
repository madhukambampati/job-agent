import React,{useState} from 'react';
import {ArrowRight} from 'lucide-react';
import AutoApply from './auto-apply';
import {readLocal} from './lib/local.mjs';
import {preferredResume} from './resume-start';
import type {Version} from './apply';

export default function AutopilotPage() {
  const [versions]=useState<Version[]>(()=>readLocal('resumes',[]));
  const [base,setBase]=useState(()=>preferredResume(versions));
  return <div className="wrap apply-page" spellCheck={false}>
    <div className="apply-heading"><h1>Autopilot</h1><a className="pilot-tracker" href="/application-tracker/">Tracker <ArrowRight size={16}/></a></div>
    <AutoApply versions={versions} base={base} setBase={setBase}/>
  </div>;
}
