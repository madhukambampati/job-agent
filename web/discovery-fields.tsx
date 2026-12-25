import React from 'react';
import { sponsorshipLabels } from './lib/jobs.mjs';
import { discoveryOptions, supportCoverage } from './lib/discovery.mjs';

const labels = {destination:'Application site',commitment:'Commitment',companySize:'Company size',companyStage:'Company stage',language:'Language mentioned',bilingual:'Bilingual requirement',permit:'Work permit support',lmia:'LMIA support',payPeriod:'Pay period'};
type Values = Record<string, string|boolean>;
export default function DiscoveryFields({value,set}:{value:Values,set:(key:string,value:string)=>void}) {
  const comparisonId=React.useId();
  const select = (key:string) => <label key={key}>{labels[key]}<select value={String(value[key]||'')} onChange={e=>set(key,e.target.value)}>
    <option value="">{key==='payPeriod'?'Any · annual for amounts':'Any'}</option>
    {discoveryOptions[key].map(([code,label])=><option key={code} value={code}>{label}</option>)}
  </select></label>;
  const period=String(value.payPeriod||'year');
  const unit=discoveryOptions.payPeriod.find(([code])=>period===code)?.[1].toLowerCase()||'annual';
  return <>
    <label>{unit==='annual'?'Annual salary currency':'Salary currency'}<input value={String(value.currency)} maxLength={3} pattern="[A-Za-z]{3}" placeholder="USD, CAD, EUR…" onChange={e=>set('currency',e.target.value.toUpperCase())}/></label>
    {select('payPeriod')}
    <label>Advertised pay range<select value={String(value.payRange||'')} onChange={e=>set('payRange',e.target.value)}>
      <option value="">Any overlap with my limits</option>
      <option value="within">Entire range within my limits</option>
    </select></label>
    {['minSalary','maxSalary'].map((key,i)=><label key={key}>{i?'Maximum':'Minimum'} {unit} pay<input
      type="number" min="0" step="any" aria-describedby={comparisonId} disabled={!/^[A-Z]{3}$/.test(String(value.currency))} value={String(value[key])} onChange={e=>set(key,e.target.value)}/></label>)}
    <small id={comparisonId} className="muted filter-explanation">
      {!/^[A-Z]{3}$/.test(String(value.currency)) && 'Enter a three-letter currency first. '}
      {value.payRange==='within' ? 'The advertised minimum must meet your minimum. The maximum must stay within your upper limit.'
        : 'Any overlap includes a job if its highest advertised pay reaches your minimum, even if its starting pay is lower.'}
      {' '}Only monthly CAD is converted to annual pay (×12). No exchange rates are assumed.
    </small>
    <label>My years of experience<input type="number" min="0" max="80" value={String(value.experience)} placeholder="Any minimum" onChange={e=>set('experience',e.target.value)}/></label>
    {Object.keys(labels).filter(key=>key!=='payPeriod').map(select)}
    {[['hasDescription','Job description included'],['excludeAgencies','Hide agency postings'],['excludeGhosts','Hide evergreen, undated and older listings']].map(([key,label])=>
      <label key={key} className="check"><input type="checkbox" checked={!!value[key]} onChange={e=>set(key,e.target.checked?'yes':'')}/>{label}</label>)}
    <small className="muted filter-explanation">Experience uses stated minimums. Hiding older listings also removes postings over 90 days old and those without verification in the past 24 hours. Check support and eligibility with the employer.</small>
  </>;
}


// A partially loaded page cannot establish the coverage of the collection.
// The caller supplies the complete, active regional index or null.
export function SupportCoverage({jobs,canada}:{jobs:unknown[]|null,canada:boolean}) {
  const coverage=jobs?.length ? supportCoverage(jobs) : null;
  const support=coverage?.sponsorship;
  return <small className="muted filter-explanation">
    {coverage && support && <><strong>Sponsorship across {coverage.total} {coverage.total===1?'listing':'listings'} before filters</strong>
      <br/>{support.available} offered · {support.conditional} conditional · {support.unavailable} unavailable · {support.unknown} unknown.
      {canada && (coverage.permit.available || coverage.permit.conditional || coverage.lmia.available || coverage.lmia.conditional
        ? <> Work permit support · {coverage.permit.available} offered, {coverage.permit.conditional} conditional. LMIA support · {coverage.lmia.available} offered, {coverage.lmia.conditional} conditional.</>
        : ' No work permit or LMIA offers found in the available text.')}
      <br/></>}
    AspirantsForYou checks the wording in each listing. Unknown or unspecified means the available text leaves support unclear. Check the original posting.
  </small>;
}

type SupportJob = {
  countries?:string[], metadataOnly?:boolean, hasDescription?:boolean, descriptionTruncated?:boolean,
  sponsorship:{status:string,evidence?:string}, discovery?:{permit?:string,lmia?:string}
};
const supportLabel = (status?:string)=>discoveryOptions.permit.find(([key])=>key===status)?.[1] || 'Unspecified';

export function SupportDetails({job}:{job:SupportJob}) {
  const {sponsorship,discovery}=job;
  const canada=job.countries?.includes('canada');
  return <>
    <p>Visa sponsorship · {sponsorshipLabels[sponsorship.status]}</p>
    {sponsorship.evidence && <blockquote>{sponsorship.evidence}</blockquote>}
    {(canada||discovery?.permit||discovery?.lmia) && <p>Work permit support · {supportLabel(discovery?.permit)}
      {(canada||discovery?.lmia) && <><br/>LMIA support · {supportLabel(discovery?.lmia)}</>}</p>}
    {sponsorship.status==='unknown' && <p className="muted">
      {job.metadataOnly || job.hasDescription===false ? 'The feed has no description for this job.' :
        job.descriptionTruncated ? 'The feed contains only part of this posting.' : 'The listing does not establish whether this employer sponsors applicants for this job.'}
      {' '}Confirm requirements with the employer before relying on sponsorship.
    </p>}
  </>;
}
