import React from 'react';

export function OwnerFacts({facts,setFacts}) {
  const tick=(key,value,text)=><label className="check"><input type="checkbox" checked={facts[key]===value} onChange={e=>setFacts({...facts,[key]:e.target.checked?value:undefined})}/>{text}</label>;
  return <>
    {tick('workCanada','Yes','I am legally authorized to work in Canada')}
    {tick('anyEmployer','Yes','I can work full time for any employer in Canada (citizen, permanent resident or open work permit)')}
    {tick('sponsorship','No','I do not need visa sponsorship in Canada, now or in the future')}
    {tick('livesCanada','Yes','I live in Canada')}
    {tick('adult','Yes','I am 18 or older')}
    {tick('workedBefore','No','I have never worked for the employers I apply to')}
    {tick('referred','No','Nobody at these employers referred me')}
    {tick('consent',true,'Accept required privacy notices and “my answers are accurate” statements for me')}
    {tick('dataConsent',true,'When a form requires it, agree that the employer may store and process my data for that application')}
  </>;
}
