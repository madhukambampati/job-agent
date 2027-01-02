// Server-side pilot only. The release has no Monid client or billable default.
// A separately authorized broker must inspect current pricing/terms, validate
// the employer-domain pairing, enforce a real budget and normalize the result.
import {searchPlan,teamContacts} from '../web/lib/team-contacts.mjs';

const scope='crustdata /person/search';
const ttl=120000;
function requireApproval(valid){
  if(!valid)throw Error('Search unavailable. Review provider rights, domain, consent and spending limit.');
}
export function hiringTeamPilot({authorize,runOnce}={}) {
  const requests=new WeakMap();
  return {
    async preview({domain,company,role}) {
      const input=searchPlan(domain,role);
      requireApproval(input && typeof company==='string' && company.trim() && company.length<=120 &&
        typeof role==='string' && role.length<=180 && typeof authorize==='function' && typeof runOnce==='function');
      const host=input.filters.conditions[0].value;
      const request={provider:'crustdata',endpoint:'/person/search',input};
      const rights=await authorize({company,host,scope,limit:input.limit});
      requireApproval(rights?.permitted===true && rights.professionalDiscovery===true &&
        rights.domain===host && rights.company===company && rights.scope===scope &&
        typeof rights.revision==='string' && rights.revision.length>0 &&
        Number.isSafeInteger(rights.expiresAt) && rights.expiresAt>Date.now() &&
        Number.isSafeInteger(rights.maxMicrosUSD) && rights.maxMicrosUSD>=0);
      const issued=Date.now();
      const ticket=Object.freeze({company,host,scope,limit:input.limit,roles:Object.freeze(input.filters.conditions[1].value.slice()),
        maxMicrosUSD:rights.maxMicrosUSD,expiresAt:Math.min(issued+ttl,rights.expiresAt)});
      requests.set(ticket,{issued,request,role,revision:rights.revision});
      return ticket;
    },
    async review(ticket,consent) {
      const saved=requests.get(ticket);
      requests.delete(ticket);
      requireApproval(saved && consent===true && Date.now()>=saved.issued && Date.now()<ticket.expiresAt);
      const {company,host,limit,maxMicrosUSD}=ticket;
      const rights=await authorize({company,host,scope,limit});
      requireApproval(rights?.permitted===true && rights.professionalDiscovery===true &&
        rights.company===company && rights.domain===host && rights.scope===scope &&
        rights.revision===saved.revision && rights.maxMicrosUSD===maxMicrosUSD &&
        Number.isSafeInteger(rights.expiresAt) && rights.expiresAt>Date.now() &&
        Date.now()>=saved.issued && Date.now()<ticket.expiresAt);
      // Never forward the resume, role text, application ID or applicant inputs.
      // Only the broker may unwrap provider output. Never retry a failed call.
      const result=await runOnce(saved.request,{maxMicrosUSD,revision:saved.revision,
        expiresAt:Math.min(ticket.expiresAt,rights.expiresAt),operation:crypto.randomUUID()});
      requireApproval(typeof result==='string' && result.length<=256000);
      let profiles;
      try{profiles=JSON.parse(result)?.profiles;}catch{}
      requireApproval(Array.isArray(profiles)&&profiles.length<=limit);
      return teamContacts(result,company,saved.role,host);
    }
  };
}
