// Employer host only. Connect the reviewed route to one shared, durable store.
// This creates no network listener, account, identity key, ledger or grant.
import {createLeverIntake} from './lever-intake.mjs';
import {exactRecord} from '../extension/employer-target.mjs';

export function createLeverPilot({store,allow,checkCandidate,authorizeDispatch,authorizeReceipt,...route}) {
  const required=[allow,checkCandidate,authorizeDispatch,route.scan,route.lookup,store?.paused,
    store?.reserve,store?.claimDispatch,store?.record,store?.setPaused];
  if (authorizeReceipt!==undefined) required.push(authorizeReceipt,store?.getReceipt);
  if (required.some(fn=>typeof fn!=='function') ||
      ['record','reserve','beforeDispatch','claimDispatch','getReceipt','onPostingThrottle'].some(key=>Object.hasOwn(route,key)))
    throw new Error('Incomplete or conflicting employer controls.');

  // Snapshot caller-supplied policy and expected identifiers for this route.
  const {job,postingId,title,lookup,scan}=route;
  // A read authorized just before the proof expires can finish after it.
  // Associate the ledger window with its unique request, never a public ID.
  const windows=new WeakMap();
  const current=({signal})=>!signal.aborted && store.paused(signal)===false;
  return createLeverIntake({
    ...route,
    onPostingThrottle:()=>store.setPaused(true),
    async lookup(request) {
      const form=await lookup(request);
      return current(request)?form:null;
    },
    async scan(upload) {
      return current(upload) && await scan(upload)===true && current(upload);
    },
    async allow(request) {
      if (request.operation==='receipt') {
        // A pause can leave receipt lookup available under an independent
        // read-only authorization. Revocation of the general policy wins.
        const window=windows.get(request.signal);
        if (!authorizeReceipt || await allow(request)!==true || await authorizeReceipt(request)!==true) return false;
        if (!window) return true;
        const now=Date.now();
        return now>=window.start && now<window.end;
      }
      return current(request) && await allow(request)===true && current(request);
    },
    async reserve(application) {
      const {email,signal}=application;
      // The employer must check other intake channels. Neither proof nor
      // documents are needed to check candidate eligibility or duplicates.
      return current(application) && await checkCandidate({job,postingId,email,signal})===true &&
        current(application) && store.reserve(application)===true;
    },
    async beforeDispatch(attempt) {
      if (!current(attempt)) return false;
      const {fields,signal}=attempt;
      const fresh=await lookup({job,postingId,signal,method:'POST',operation:'submit'});
      if (!current(attempt) || !exactRecord(fresh,['postingId','title','step','fields']) ||
          fresh.step!=='ready' || fresh.title!==title || fresh.postingId!==postingId ||
          !Array.isArray(fresh.fields) || fresh.fields.length!==fields.length ||
          !fields.every((field,i)=>field===fresh.fields[i])) return false;
      // Only the host can enforce the global vendor quota and revocation
      // across its other systems. The ledger also serializes local claims.
      return await authorizeDispatch({...attempt,fields:[...fields]})===true && current(attempt);
    },
    claimDispatch:attempt=>current(attempt) && store.claimDispatch(attempt),
    record:outcome=>store.record(outcome),
    getReceipt:authorizeReceipt ? async query=>{
      const result=await store.getReceipt({...query,withWindow:true});
      // A bare string cannot establish whether the proof is still current
      // after asynchronous authorization. An employer may impose a shorter window.
      if (!result) return null;
      if (!exactRecord(result,['receipt','start','end']) || !Number.isSafeInteger(result.start) ||
          !Number.isSafeInteger(result.end) || result.start<0 || result.end<=result.start ||
          result.end-result.start>86_400_000) return null;
      windows.set(query.signal,{start:result.start,end:result.end});
      return result.receipt;
    } : undefined,
  });
}
