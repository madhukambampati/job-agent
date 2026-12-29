import React,{useEffect,useState} from 'react';
import {Ellipsis,Check,ChevronDown,Scale,SkipForward,Zap,BookmarkPlus,Link2} from 'lucide-react';
import {readLocal,saveLocal} from './lib/local.mjs';
import {countries,isExpired,sponsorshipLabels} from './lib/jobs.mjs';
import {greenhouseRequest} from './lib/greenhouse.mjs';
import {portalName} from './lib/listing-display.mjs';
import {activeProfile,readProfiles} from './lib/profiles.mjs';
import {readPresets,skillFit,preferenceReview} from './lib/insights.mjs';
import {employmentLabel,employmentType} from './lib/employment.mjs';
import {addToQueue} from './lib/auto-session';
import {isTracked} from './lib/track-job.mjs';
import {reviewDestination,approvedIntakeUrl} from './lib/partner-route.mjs';
import {directDestination} from '../extension/direct.mjs';
import {bridgeStatus} from './use-employer';
import {oneTapJob} from './lib/one-tap.mjs';
import './job-actions.css';

export function SearchPresets({value,defaults,restore}) {
  const [name,setName]=useState('');
  const [message,setMessage]=useState('');
  const [items,setItems]=useState(()=>readPresets(readLocal('searchPresets',[]),defaults,countries));
  function update(next) {
    if(!saveLocal('searchPresets',next)) {setMessage('Storage is full or unavailable.');return false;}
    setItems(next);setMessage('');return true;
  }
  return <details className="ck-presets"><summary aria-label="Saved searches" title="Saved searches"><BookmarkPlus size={15}/>Saved searches{items.length?' ('+items.length+')':''} <ChevronDown size={14}/></summary>
    <div className="panel">
      <p className="muted">Save your search and filters in this browser. Each search uses your current resume.</p>
      {items.map((p,i)=><div className="ck-line" key={i}><button onClick={()=>{restore(p);setMessage('Search restored.');}}>{p.name} · {countries.get(p.country)}</button>
        <button aria-label={'Delete search '+p.name} onClick={()=>update(items.filter((_,n)=>n!==i))}>Remove</button></div>)}
      <form className="ck-line" onSubmit={event=>{
        event.preventDefault();
        if(!name.trim()||items.length>=15||items.some(p=>p.name===name.trim())) {setMessage('Use a unique search name. You can keep up to 15 searches.');return;}
        if(Object.values(value.filter).some(v=>typeof v==='string'&&v.length>500)||value.excluded.length>500) {setMessage('Keep each filter under 500 characters.');return;}
        if(update([{...value,name:name.trim()},...items])) {setMessage('Search saved.');setName('');}
      }}>
        <input aria-label="Saved search name" autoComplete="off" placeholder="Name this search" value={name} maxLength={60} onChange={e=>setName(e.target.value)}/>
        <button disabled={!name.trim()}>Save search</button>
      </form><span role="status">{message}</span>
    </div>
  </details>;
}
export function useConnection(){
  const [state,setState]=useState(bridgeStatus);
  useEffect(()=>{const check=()=>setState(bridgeStatus());check();document.addEventListener('careerkit:connected',check);window.addEventListener('focus',check);
    return ()=>{document.removeEventListener('careerkit:connected',check);window.removeEventListener('focus',check);};},[]);
  return state;
}
export function Connection({status}){
  return <a className="ck-connection" href="/help/#extension" target="_blank" rel="noopener noreferrer"><Link2 size={15}/>
    {status==='ready'?'Extension connected':status==='old'?'Update desktop extension':'Desktop extension'}</a>;
}
export function getHidden(){
  const list=readLocal('skipped',[]);
  return Array.isArray(list)?list.filter(k=>typeof k==='string').slice(0,500):[];
}
function skillCount(fit) {
  return fit.hits.length+' of '+(fit.hits.length+fit.gaps.length)+' listed skills found';
}
export function JobTools({job,match,estimate,status,records,skip,compare,selected,country,queued,notice}) {
  const fit=skillFit(job,match);
  const record=records.find(row=>isTracked(job,[row]));
  const destination=reviewDestination(job);
  const portal=portalName(destination);
  const form=destination && directDestination(destination)?.form;
  const canFill=form && status==='ready';
  const expired=isExpired(job);
  return <div className="ck-job-tools">
    <div className="ck-signal">
      {job.metadataOnly && !oneTapJob(job) && <span>{greenhouseRequest(job)?'Load description on Apply':'Add description for a score'}</span>}
      <span>{oneTapJob(job) ? '1-tap Apply available' : approvedIntakeUrl(job) ? 'Approved employer · Review required' : destination
        ? 'Prepare only · '+(canFill?'Review form in extension':portal)
        : 'External listing — no direct apply'}</span>
      {record&&<a href="/application-tracker/">{record.status}</a>}
    </div>
    <details className="job-menu">
      <summary title="More job actions" aria-label="More job actions"><Ellipsis size={19}/></summary>
      <div className="ck-choices">
      {destination && <button disabled={expired||queued} onClick={()=>notice(addToQueue(job,country).message)}>{queued?<Check size={14}/>:<Zap size={14}/>}{queued?'Queued':'Add to Autopilot'}</button>}
      <button onClick={()=>compare(job)} aria-pressed={selected}><Scale size={14}/> Compare</button>
      <button onClick={()=>skip(job.id)}><SkipForward size={14}/> Skip</button>
    </div>
      <strong>Source &amp; eligibility</strong>
      {estimate==null && fit && <p>{skillCount(fit)}</p>}
      {estimate==null && !fit && match && !job.metadataOnly && <p>No comparable skills listed</p>}
    {fit && <p className="ck-evidence">{!!fit.hits.length&&<>Found · {fit.hits.slice(0,4).join(', ')} </>}
      {!!fit.gaps.length&&<>{fit.hits.length?' · ':''}Unverified · {fit.gaps.slice(0,3).join(', ')}</>}</p>}
      <div>{job.source}{portal?' · '+portal:''} · {job.directEmployer?'Snapshot':'Verified'} {Number.isFinite(Date.parse(job.verified))?new Date(job.verified).toLocaleString():'unknown'}</div>
      <div>Sponsorship · {sponsorshipLabels[job.sponsorship.status]}</div>
      {job.metadataOnly ? <div>Only listing details are available. Confirm requirements with the employer.</div>
        : job.sponsorship.status==='unknown' && <div>Support is unclear from the listing. Check with the employer.</div>}
      {job.sponsorship.evidence&&<p>{job.sponsorship.evidence}</p>}
    </details>
  </div>;
}
export function PreferenceCheck({job}){
  const checks=React.useMemo(()=>{
    try{
      const current=activeProfile(readProfiles());
      return preferenceReview(job,current.details,current.bank);
    }catch{return [];}
  },[job]);
  if(!checks.length) return null;
  return <details className="ck-preferences"><summary>Compare with my preferences</summary>
    {checks.map(([title,note])=><p key={title}><b>{title}</b> · {note}</p>)}
    <small>These local checks are separate from the resume match estimate.</small>
  </details>;
}
export function Comparison({jobs,clear,match}){
  if(!jobs.length) return null;
  return <section className="panel ck-comparison"><div className="ck-line"><b>{jobs.length===1?'Select one more listing to compare':'Compare jobs'}</b>
    <button onClick={clear}>Clear comparison</button></div>
    <div className="columns">{jobs.map(job=>{
      const fit=skillFit(job,match);
      return <div key={job.id}><strong>{job.company} · {job.title}</strong>
      <p>{job.location} · {job.workplace||'Workplace unknown'} · {employmentLabel(employmentType(job))||'Hours unknown'}</p>
      {job.salaryText || 'Pay unknown'} · {sponsorshipLabels[job.sponsorship.status]} sponsorship
      <p>{fit && skillCount(fit)+' · '}{job.skills?.join(', ')||'Check requirements on the posting'}</p></div>;})}</div>
  </section>;
}
