// No runtime board discovery. This allowlist is intentionally empty until a
// maintainer documents a specific commercial publication grant in JOB_SOURCES.
export const approvedEmployerBoards = Object.freeze([]);
const approved = new WeakSet();
const platforms = {
  greenhouse:['Greenhouse','job-boards.greenhouse.io', id=>'https://boards-api.greenhouse.io/v1/boards/'+id+'/jobs?content=true'],
  lever:['Lever','jobs.lever.co', id=>'https://api.lever.co/v0/postings/'+id+'?mode=json&limit=100'],
  ashby:['Ashby','jobs.ashbyhq.com', id=>'https://api.ashbyhq.com/posting-api/job-board/'+id],
};
export function employerSource(grant) {
  const { platform, board, company, rights, reviewed, minMinutes } = grant ?? {};
  // Require an explicit per-board record. No arbitrary endpoints, tokens,
  // custom apply domains, automatic enablement or billing credentials.
  if (grant?.enabled !== true || grant.commercialReuse !== true || grant.staticSnapshots !== true
    || !Object.hasOwn(platforms, platform) || typeof board !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(board)
    || typeof company !== 'string' || !company.trim() || company.length>120 || /[<>\p{Cc}]/u.test(company)
    || typeof rights !== 'string' || !/^https:\/\/[a-z0-9.-]+\/[a-z0-9_./#-]*$/i.test(rights)
    || !/^\d{4}-\d{2}-\d{2}$/.test(reviewed) || !Number.isFinite(Date.parse(reviewed)) || new Date(reviewed).toISOString().slice(0,10) !== reviewed
    || !Number.isSafeInteger(minMinutes) || minMinutes < 120)
    throw new Error('Missing or invalid employer publication approval');
  const [label,host,endpoint] = platforms[platform];
  const row = Object.freeze({
    id:platform+'-'+board, platform, board, company, rights, reviewed, minMinutes,
    name:company+' via '+label+' ('+board+')', host, endpoint:endpoint(board), maxPages:1, siteOnly:true,
  });
  approved.add(row);
  return row;
}

export const approvedSource = source => approved.has(source);

export function validEmployerPosting(source, id, url) {
  if (!approved.has(source) || typeof url !== 'string') return false;
  const base = 'https://' + source.host + '/' + source.board + '/';
  if (source.platform === 'greenhouse') return /^\d{1,20}$/.test(id) && url === base+'jobs/'+id;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return false;
  const form = source.platform === 'lever' ? '/apply' : '/application';
  return url === base+id || url === base+id+form;
}
