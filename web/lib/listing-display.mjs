// Keep source URLs intact. Only describe a board when the destination matches.
const boards = new Map([
  ['himalayas.app','Himalayas'], ['jobicy.com','Jobicy'],
  ['remoteok.com','Remote OK'], ['remotive.com','Remotive'],
  ['weworkremotely.com','We Work Remotely'], ['remotefirstjobs.com','Remote First Jobs'],
]);
export function boardName(url) {
  if (!url) return '';
  try {
    const {hostname, protocol}=new URL(url);
    return protocol==='https:' ? boards.get(hostname.replace(/^www\./,'')) ?? '' : '';
  } catch { return ''; }
}

// The Himalayas catalog uses comma-separated ISO names. Preserve embedded
// commas in names such as “Bonaire, Sint Eustatius and Saba” and “Virgin Islands, British”.
export function locationSummary({location,source}) {
  if (!location) return '';
  const places=location.split(/,\s+(?!Sint Eustatius and Saba\b|British(?:,|$)|U\.S\.(?:,|$)|Democratic Republic of the\b|Islamic Republic of\b|Republic of\b|United Republic of\b|Plurinational State of\b|Bolivarian Republic of\b|Federated States of\b|Province of China\b|State of\b)/);
  if (places.length<=3 || (source!=='Himalayas' && location.length<90)) return location;
  return places.slice(0,3).join(', ')+' +'+(places.length-3)+' more';
}
