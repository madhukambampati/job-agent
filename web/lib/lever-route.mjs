import {leverLinks} from './lever-links.mjs';

// Never infer a vacancy from a similar title or an employer's board slug.
const form=/^https:\/\/jobs(?:\.eu)?\.lever\.co\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function buildLeverDirectory(entries) {
  const byPosting=new Map(),byIntake=new Map();
  for(const entry of entries) {
    const {posting,intake,approval,expires}=entry ?? {};
    if (!entry || Object.keys(entry).length!==4 || typeof posting!=='string' || !form.test(posting) ||
        typeof intake!=='string' || !/^https:\/\/[a-z0-9.-]+\/jobs\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(intake) ||
        !URL.canParse(intake) || new URL(intake).href!==intake ||
        typeof approval!=='string' || !approval.trim() || typeof expires!=='string' ||
        !Number.isFinite(Date.parse(expires)) || new Date(expires).toISOString()!==expires ||
        byPosting.has(posting) || byIntake.has(intake)) throw new Error('Invalid Lever intake binding.');
    const binding=Object.freeze({...entry});
    byPosting.set(posting,binding);
    byIntake.set(intake,binding);
  }
  return Object.freeze({
    forPosting(url) { return typeof url==='string' ? byPosting.get(url.replace(/\/apply\/?$|\/$/,'')) : undefined; },
    forIntake(url) { return byIntake.get(url); },
    // Expiry revokes access but never releases a prior duplicate hold.
    identity(url) { return byIntake.get(url)?.posting ?? byPosting.get(url)?.posting ?? url; },
  });
}
export const leverDirectory=buildLeverDirectory(leverLinks);

// Both entries must come from the same published release. A stale index,
// duplicate alias or changed vacancy is a manual fallback, never a send.
export async function publishedOpening(binding,feed,read,eligible) {
  const candidates=(await read(feed.indexes.worldwide)).filter(job=>job.applyUrl===binding.intake);
  const [compact]=candidates;
  if(candidates.length!==1 || !feed.segments.worldwide.includes(compact.detailPath)) return;
  const matches=(await read(compact.detailPath)).filter(job=>job.applyUrl===binding.intake || job.id===compact.id);
  const [job]=matches;
  if(matches.length!==1 || !job.id ||
      ['id','source','sourceId','company','title','applyUrl','verified'].some(key=>compact[key]!==job[key]) ||
      !eligible(job)) return;
  return job;
}
