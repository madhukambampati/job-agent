import {useEffect,useRef,useState} from 'react';
import {connectedJob} from '../extension/direct.mjs';
import {isExpired} from './lib/jobs.mjs';
import {employerMatches} from './lib/employer-name.mjs';
import type {ApplicationJob} from './apply';

type Action='read'|'prepare'|'review';
const unavailable='The desktop connection is unavailable. Check the extension or continue manually with the same documents.';
const normalized=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,' ').trim();
export function bridgeStatus() {
  const data=document.documentElement.dataset;
  if(location.origin!==import.meta.env.CAREERKIT_SITE || data.careerkitBridge!=='1') return 'absent';
  return /^0\.6\.\d+$/.test(data.careerkitVersion??'')?'ready':'old';
}
function connected() {return bridgeStatus()==='ready';}

// The bridge can deliver plain job text once to this sheet. No website event
// can submit a form, retrieve an extension profile or change a Tracker outcome.
export function useEmployer(job:ApplicationJob,receive:((text:string,company:string)=>void)|null) {
  const [paired,setPaired]=useState(connected);
  const target=job.directEmployer && paired ? connectedJob(job.applyUrl) : null;
  const [phase,setPhase]=useState<'idle'|'waiting'|'shared'|'reading'|'received'|'sharing'|'failed'>('idle');
  const [notice,setNotice]=useState('');
  const request=useRef<{kind:Action,id:string,timeout:number}|null>(null);
  const [deadline,setDeadline]=useState<number|null>(null);
  function reset() {
    const last=request.current;
    if (!last) return;
    clearTimeout(last.timeout);
    if (last.kind==='read') document.dispatchEvent(new CustomEvent('careerkit:cancel',{detail:last.id}));
    request.current=null;
  }
  function fail(message=unavailable) {
    reset(); setPhase('failed');setNotice(message);
  }
  function cancel() {
    reset();setPhase('idle');setNotice('');
  }
  useEffect(()=>{
    const check=()=>setPaired(connected());
    document.addEventListener('careerkit:connected',check); check();
    return ()=>{document.removeEventListener('careerkit:connected',check);reset();};
  },[]);
  useEffect(()=>{
    function reply(event:Event) {
      const current=request.current;
      if (!current) return;
      let data;
      try {data=JSON.parse((event as CustomEvent).detail);} catch{return;}
      if (!data || data.id!==current.id || data.kind!==current.kind) return;
      if (!data.accepted) {fail();return;}
      clearTimeout(current.timeout);
      if (current.kind==='read') {
        setPhase('waiting');
        current.timeout=window.setTimeout(()=>fail('Job import timed out. Request the posting again or paste the description.'),600000);
      } else {
        request.current=null;
        setPhase('shared');
      }
    }
    function posting(event:Event) {
      const current=request.current;
      if (!target || !receive || current?.kind!=='read' || isExpired(job)) return;
      let data;
      try {data=JSON.parse((event as CustomEvent).detail);} catch{return;}
      if (data?.id!==current.id || data.link!==target.link || data.kind!=='careerkit-return-job') return;
      const {description,title,company,validUntil}=data;
      if (typeof title!=='string' || title.length>240 || normalized(title)!==normalized(job.title) ||
          typeof company!=='string' || company.length>240 || company && !employerMatches(company,job.company,target.link) ||
          /[\p{Cc}\p{Cf}]/u.test(company) ||
          typeof description!=='string' || description.trim().length<30 || description.length>100000 ||
          /[\u0000\u202a-\u202e\u2066-\u2069]/.test(description) ||
          !(validUntil===null || (Number.isFinite(validUntil)&&validUntil>Date.now()))) {
        fail('The employer’s listing differs from this job or may have closed. Verify the posting before continuing.');return;
      }
      event.preventDefault();
      clearTimeout(current.timeout);request.current=null;
      setNotice('');setPhase('received');setDeadline(validUntil);
      receive(description,company.trim());
    }
    document.addEventListener('careerkit:reply',reply);
    document.addEventListener('careerkit:posting',posting);
    return ()=>{document.removeEventListener('careerkit:reply',reply);document.removeEventListener('careerkit:posting',posting);};
  });
  const canReview=paired && document.documentElement.dataset.careerkitReview==='1';
  function start(button:HTMLButtonElement,kind:Action,packet?:unknown) {
    if ((kind==='review' ? !canReview : !target) || isExpired(job) || (deadline && deadline<=Date.now()) || !connected()) {fail();return;}
    reset();
    const id=crypto.randomUUID(), until=Date.now()+8000;
    const payload=kind==='read' ? {kind,id,until,url:job.applyUrl,title:job.title,company:job.company}
      : {kind,id,until,packet};
    request.current={kind,id,timeout:window.setTimeout(()=>fail(),10000)};
    setNotice(''); setPhase(kind==='read'?'reading':'sharing');
    // Only the isolated script armed by this same trusted click can accept.
    if (button.dispatchEvent(new CustomEvent('careerkit:offer',{detail:JSON.stringify(payload),cancelable:true}))) fail();
  }
  return {target,phase,notice,cancel,canReview,start,deadline,expired:()=>deadline!==null&&deadline<=Date.now()};
}
