import { roleOptions, countries } from './jobs.mjs';

// The build and browser use the same fixed route definitions. Never construct
// a URL or an index request from somebody's search terms.
const cities = [
  ['canada','Toronto','Vancouver','Montreal','Ottawa','Calgary','Edmonton','Winnipeg','Mississauga'],
  ['united-states','San Francisco','Seattle','New York City','Chicago','Austin','Boston','Atlanta','Los Angeles'],
  ['united-kingdom','London','Manchester','Edinburgh'],
  ['australia','Sydney','Melbourne','Brisbane'],
  ['india','Bengaluru','Bangalore','Hyderabad','Chennai','Mumbai','Pune','Delhi'],
  ['germany','Berlin','Munich','Hamburg'], ['ireland','Dublin'], ['netherlands','Amsterdam'],
  ['switzerland','Zurich','Geneva'], ['malaysia','Kuala Lumpur'], ['united-arab-emirates','Dubai','Abu Dhabi'],
  ['new-zealand','Auckland','Wellington'], ['south-africa','Cape Town','Johannesburg'],
];
const routes = new Map();
const defaults = {query:'', role:'', location:'', country:'worldwide'};
for (const [role, label] of roleOptions) {
  routes.set('/jobs/role/' + role, {...defaults,role,title:label + ' jobs'});
}
routes.set('/jobs/role/sdet',{...defaults,query:'SDET',title:'SDET jobs'});
routes.set('/jobs/canada/sdet',{...defaults,query:'SDET',country:'canada',title:'SDET jobs in Canada'});
routes.set('/jobs/canada/qa',{...defaults,role:'qa',country:'canada',title:'QA and software testing jobs in Canada'});
for (const [country,...names] of cities) {
  for (const location of names) {
    const slug = location.toLowerCase().replaceAll(' ','-');
    routes.set('/jobs/city/' + slug, {...defaults,country,location,title:'Jobs in ' + location + ', ' + countries.get(country)});
  }
}
export const jobLandingPaths = [...routes.keys()];
/** @returns {{query:string,role:string,location:string,country:string,title:string} | undefined} */
export const jobLanding = path => routes.get(path.replace(/\/+$/,''));
