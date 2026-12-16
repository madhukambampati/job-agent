import {countries, matchesJob, roleOptions} from './jobs.mjs';
import {activeProfile, readProfiles} from './profiles.mjs';

const split = value => [...new Set((value || '').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean))].slice(0,10);
const byCountry = new Map([...countries].map(([key,label])=>[label.toLowerCase(),key]));
const byRole = new Map(roleOptions.map(([key,label])=>[label.toLowerCase(),key]));
for (const [name,key] of [['usa','united-states'],['us','united-states'],['uk','united-kingdom'],['uae','united-arab-emirates']]) {
  byCountry.set(name,key);
}

// Seed only search fields an applicant can inspect and change. A residence,
// qualification or screening answer is not a job preference. No auto-start.
export function profileSuggestions() {
  let details;
  try { details=activeProfile(readProfiles()).details; } catch { return []; }
  const titles=split(details.titles).filter(value=>value.length<=300);
  const places=split(details.locations).filter(value=>value.length<=100);
  const choices=[];
  if (titles.length) {
    const options=titles.map(label=>{
      const role=byRole.get(label.toLowerCase()) || roleOptions.find(([id])=>matchesJob({title:label},{role:id}))?.[0];
      return {label,fields:{role:role || '',query:role && !/^sdet$/i.test(label) ? '' : label}};
    });
    choices.push({title:'Preferred role',options});
  }
  const locations=[],workplaces=[],regions=[];
  for (const label of places) {
    const place=label.toLowerCase();
    const country=byCountry.get(place);
    if (country) regions.push({label,fields:{country}});
    else if (['remote','hybrid','onsite'].includes(place)) workplaces.push({label,fields:{workplace:place}});
    else locations.push({label,fields:{location:label}});
  }
  if (regions.length) choices.push({title:'Preferred country',options:regions});
  if (locations.length) choices.push({title:'Preferred city or region',options:locations});
  if (workplaces.length) choices.push({title:'Preferred workplace',options:workplaces});
  return choices;
}
