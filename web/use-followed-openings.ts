import {useEffect,useReducer,useState} from 'react';
import {oneTapKey} from './lib/one-tap.mjs';
import {boardJobs,companies} from './lib/one-tap-boards.mjs';
import {boardLifetime,followedOpenings} from './lib/followed-openings.mjs';
import {feedSignal} from './lib/public-feed';

const empty={rows:[] as any[],loading:false,total:0,failed:0,expired:false};

// Separate from 1-tap Jobs' markSeen and Auto-apply side effects. Only the
// employer board identifiers go to the paired service, never search filters.
export function useFollowedOpenings() {
  const [revision,refresh]=useReducer(n=>n+1,0);
  const [state,setState]=useState(empty);
  const key=oneTapKey();
  useEffect(()=>{
    const update=(event:StorageEvent)=>{
      if (!event.key || ['careerkit:oneTapCompanies','careerkit:oneTapKey'].includes(event.key)) refresh();
    };
    window.addEventListener('storage',update);
    return ()=>window.removeEventListener('storage',update);
  },[]);
  useEffect(()=>{
    const queue=key ? companies() : [];
    const total=queue.length;
    if (!total) { setState(empty);return; }
    const controller=new AbortController();
    const current=()=>!controller.signal.aborted && key===oneTapKey();
    const rows:any[]=[];
    let failed=0;
    setState({...empty,loading:true,total});
    async function readNext() {
      while (current() && queue.length) {
        const company=queue.shift();
        try {
          const jobs=await boardJobs(company,feedSignal(controller.signal));
          if (current()) rows.push(...followedOpenings(company,jobs));
        } catch { failed++; }
      }
    }
    // Publish once so results don't jump on each employer response.
    void Promise.all([readNext(),readNext(),readNext()]).then(()=>{
      if (!controller.signal.aborted) setState(current()?{...empty,total,failed,rows}:empty);
    });
    const expiry=window.setTimeout(()=>{
      controller.abort();
      setState({...empty,expired:true});
    },boardLifetime);
    return ()=>{controller.abort();window.clearTimeout(expiry);};
  },[key,revision]);
  return {...(key ? state : empty),refresh};
}
