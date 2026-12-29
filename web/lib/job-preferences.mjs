import {countries,roleOptions} from './jobs.mjs';
import {employmentOptions} from './employment.mjs';
import {discoveryOptions} from './discovery.mjs';
import {readLocal} from './local.mjs';

// The active profile's search preferences live separately from its answers.
// Changing a filter must never write a resume, application, or raw query.
export const jobFields={
  jobCountry:'Job country', role:'Role family', workplace:'Work mode', type:'Employment type',
  minSalary:'Minimum pay',currency:'Pay currency',payPeriod:'Pay period',
};
/** @type {[string,string][]} */
export const workModes=[['remote','Remote'],['hybrid','Hybrid'],['flexible','Remote or hybrid'],['onsite','Onsite']];
const options={jobCountry:countries,role:new Map(roleOptions),workplace:new Map(workModes),
  type:new Set(employmentOptions),payPeriod:new Map(discoveryOptions.payPeriod)};

export function checkJobFields(details) {
  for (const [key,choices] of Object.entries(options)) {
    if (details[key] && !choices.has(details[key])) throw new Error('Check '+jobFields[key].toLowerCase()+'.');
  }
  if (details.currency && !/^[A-Z]{3}$/.test(details.currency)) throw new Error('Use a three-letter pay currency, such as CAD.');
  if (details.minSalary && (!/^\d{1,12}(?:\.\d{1,4})?$/.test(details.minSalary) || !details.currency)) {
    throw new Error('Enter a valid minimum pay amount and three-letter currency.');
  }
}

export function splitJobFields(details) {
  const jobs={},other={};
  for(const [key,value] of Object.entries(details)) {
    (Object.hasOwn(jobFields,key) ? jobs : other)[key]=value;
  }
  return {jobs,other};
}

export function activeJobFields() {
  const data=readLocal('jobPreferences',{});
  const focus=readLocal('focusCountry','');
  const jobs={};
  if (data && typeof data==='object' && !Array.isArray(data)) {
    for (const key of Object.keys(jobFields)) if(typeof data[key]==='string') jobs[key]=data[key];
  }
  if (countries.has(focus)) jobs.jobCountry=focus;
  try { checkJobFields(jobs);return jobs; } catch { return {}; }
}

export function readJobPreferences() {
  const prefs=activeJobFields();
  const directory=readLocal('profiles',null);
  const details=Array.isArray(directory?.items) && directory.items.find(item=>item?.id===directory.activeId)?.details;
  const first=value=>typeof value==='string'?value.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean):[];
  const query=first(details?.titles).find(value=>value.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(value))||'';
  const locations=first(details?.locations).map(value=>value.toLowerCase());
  const region=locations.map(place=>[...countries].find(([,label])=>label.toLowerCase()===place)?.[0]).find(Boolean);
  if(!Object.keys(prefs).length && !query && !region) return null;
  const {jobCountry,role='',workplace='',type='',minSalary='',currency='',payPeriod=''}=prefs;
  return {country:jobCountry||region||'worldwide',role,workplace,type,minSalary,currency,payPeriod,query};
}

// Search changes are independent of the profiles directory, so tabs with
// unsaved documents won't reload. Keep the existing dashboard key in sync.
export function saveJobPreferences(country, filter) {
  if(!countries.has(country) || !filter) return false;
  const next=activeJobFields();
  next.jobCountry=country;
  for(const key of Object.keys(jobFields)) {
    if(key!=='jobCountry' && typeof filter[key]==='string') next[key]=filter[key];
  }
  try {
    checkJobFields(next);
    const before=localStorage.getItem('careerkit:jobPreferences');
    localStorage.setItem('careerkit:jobPreferences',JSON.stringify(next));
    try { localStorage.setItem('careerkit:focusCountry',JSON.stringify(country)); }
    catch {
      if(before===null) localStorage.removeItem('careerkit:jobPreferences');
      else localStorage.setItem('careerkit:jobPreferences',before);
      return false;
    }
    return true;
  } catch { return false; }
}

// Free text to show for review only. Never infer a declaration, turn text
// into a checkbox or use a search floor as the answer to a pay question.
export function readApplicationPreferences() {
  const bank=readLocal('profile',{});
  const field=key=>typeof bank[key]==='string' && bank[key].length<=240 && !/[\p{Cc}\p{Cf}]/u.test(bank[key]) ? bank[key].trim() : '';
  return {salary:field('salary'),notice:field('notice'),authorization:field('authorization'),sponsorship:field('sponsorship')};
}
