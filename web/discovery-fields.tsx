import React from 'react';
import { discoveryOptions } from './lib/discovery.mjs';

const labels = {destination:'Application site',commitment:'Commitment',companySize:'Company size',companyStage:'Company stage',language:'Language mentioned',bilingual:'Bilingual requirement',permit:'Work permit support',lmia:'LMIA support',payPeriod:'Pay period'};
type Values = Record<string, string|boolean>;
export default function DiscoveryFields({value,set}:{value:Values,set:(key:string,value:string)=>void}) {
  const select = (key:string) => <label key={key}>{labels[key]}<select value={String(value[key]||'')} onChange={e=>set(key,e.target.value)}>
    <option value="">{key==='payPeriod'?'Any · annual for amounts':'Any'}</option>
    {discoveryOptions[key].map(([code,label])=><option key={code} value={code}>{label}</option>)}
  </select></label>;
  const period=String(value.payPeriod||'year');
  const unit=discoveryOptions.payPeriod.find(([code])=>period===code)?.[1].toLowerCase()||'annual';
  return <>
    <label>{unit==='annual'?'Annual salary currency':'Salary currency'}<input value={String(value.currency)} maxLength={3} pattern="[A-Za-z]{3}" placeholder="USD, CAD, EUR…" onChange={e=>set('currency',e.target.value.toUpperCase())}/></label>
    {select('payPeriod')}
    {['minSalary','maxSalary'].map((key,i)=><label key={key}>{i?'Maximum':'Minimum'} {unit} pay<input
      type="number" min="0" step="any" disabled={!/^[A-Z]{3}$/.test(String(value.currency))} value={String(value[key])} onChange={e=>set(key,e.target.value)}/></label>)}
    <label>My years of experience<input type="number" min="0" max="80" value={String(value.experience)} placeholder="Any minimum" onChange={e=>set('experience',e.target.value)}/></label>
    {Object.keys(labels).filter(key=>key!=='payPeriod').map(select)}
    {[['hasDescription','Job description included'],['excludeAgencies','Hide agency postings'],['excludeGhosts','Hide evergreen, undated and older listings']].map(([key,label])=>
      <label key={key} className="check"><input type="checkbox" checked={!!value[key]} onChange={e=>set(key,e.target.checked?'yes':'')}/>{label}</label>)}
    <small className="muted filter-explanation">Enter a currency first. Pay ranges must overlap. Monthly CAD is multiplied by 12 for annual comparisons. Other currencies stay separate. Experience uses stated minimums. Hiding older listings also removes postings over 90 days old and those without verification in the past 24 hours. Check support and eligibility with the employer.</small>
  </>;
}
