import {portalFor} from './portals.mjs';

export const employerSites = ['https://jobs.lever.co/*','https://jobs.eu.lever.co/*','https://*.myworkdayjobs.com/*'];

// Portals the owner's own Chrome handles. Lever refuses cloud browsers. Workday
// needs the owner's sign-in for each employer.
export function laptopTarget(value) {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  let path = url.pathname.replace(/\/$/,'');
  if (['jobs.lever.co','jobs.eu.lever.co'].includes(url.hostname)) {
    if (!path.endsWith('/apply')) path += '/apply';
    const link = url.origin + path, portal = portalFor(link);
    if (!portal || portal.unsupported || portal.name !== 'lever') return null;
    return {provider:'lever',url:link,key:'lever:' + path.split('/')[1].toLowerCase() + ':' + portal.job.toLowerCase()};
  }
  const tenant = url.hostname.match(/^([a-z\d][a-z\d-]{0,62})\.wd\d{1,4}\.myworkdayjobs\.com$/)?.[1];
  const job = path.match(/^((?:\/[a-z]{2}-[A-Z]{2})?\/[\w-]+\/job\/(?:[^/]+\/)?[^/]*_([A-Za-z\d-]{2,40}))(?:\/apply(?:\/\w+)?)?$/);
  if (!tenant || !job) return null;
  return {provider:'workday',url:url.origin + job[1],key:'workday:' + tenant + ':' + job[2].toLowerCase()};
}
