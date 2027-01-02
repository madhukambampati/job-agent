import React,{useCallback,useLayoutEffect,useRef,useState} from 'react';
import {Check,Send} from 'lucide-react';

const plane=<g>
  <path className="plane-wing" d="M30 0-24-20-13 0Z"/>
  <path className="plane-wing" d="M30 0-24 20-13 0Z"/>
  <path className="plane-fold" d="M30 0-13 0-18 9Z"/>
</g>;

// The home page heading and its sample ticket. The ticket fills in, the stub
// tears off and a paper plane flies from it to the end of the heading.
// Everything is decorative and already in place when motion is reduced.
export default function Hero() {
  const landing=useRef<HTMLSpanElement>(null),stub=useRef<HTMLDivElement>(null);
  const [flight,setFlight]=useState({run:0,path:''}),[landed,setLanded]=useState(false);
  const fly=useCallback(()=>{
    const end=landing.current,front=end?.closest('.search-banner');
    const start=stub.current?.offsetParent ? stub.current : front?.querySelector('.search .primary');
    if (!end?.offsetParent || !start || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const a=start.getBoundingClientRect(),b=end.getBoundingClientRect();
    const x=Math.round(a.left+a.width/2-b.left-b.width/2),y=Math.round(a.top+a.height*.4-b.top-b.height/2);
    // A wide pass over the ticket with one loop, or a short climb on phones.
    // Both end on the angle the plane rests at.
    const path=x>300 ?
      `M${x} ${y}C${x+34} ${y-90} ${x-60} -128 ${x-210} -112C${x-330} -100 196 -70 170 -4C150 48 96 34 104 -10C112 -58 190 -44 168 4C150 50 110 64 50 58C4 54 -34 38 -26 14C-23 5 -14 6 0 0` :
      `M${x} ${y}C${x-6} ${y-52} ${x-40} 74 40 62C10 52 -30 40 -24 14C-21 5 -14 6 0 0`;
    setLanded(false);
    setFlight(last=>({run:last.run+1,path}));
  },[]);
  useLayoutEffect(()=>{
    let live=true;
    // Measure once the heading's own font sets its width.
    void document.fonts.ready.then(()=>live&&fly());
    return ()=>{live=false;};
  },[fly]);
  const state=(flight.path?' flying':'')+(landed?' landed':'');
  return <>
    <div className="flight-title">
      <h1>Find a job worth applying <span className="hero-end">for<span ref={landing} className={'hero-plane'+state} aria-hidden="true">
        <svg key={flight.run} viewBox="-32 -32 64 64" onAnimationEnd={event=>event.animationName==='fly'&&setLanded(true)}>
          {flight.path && <>
            <mask id="hero-trail" maskUnits="userSpaceOnUse" x="-100" y="-400" width="1800" height="900"><path d={flight.path} pathLength="1"/></mask>
            <path className="plane-trail" d={flight.path} mask="url(#hero-trail)"/></>}
          <g className="plane" style={flight.path?{offsetPath:`path('${flight.path}')`}:undefined}>{plane}</g>
        </svg></span></span></h1>
      <p>Add your resume once. Choose a role, review your drafts and submit on the employer’s site. Free, with no account.</p>
    </div>
    <div key={flight.run} className={'hero-pass'+state} aria-hidden="true" onPointerEnter={()=>landed&&fly()}>
      <div><b>QA Engineer</b><small>Example job in Toronto</small>
        <ul><li><Check size={22}/>Resume fitted to the role</li><li><Check size={22}/>Cover letter drafted</li><li><Check size={22}/>Answers ready to check</li></ul></div>
      <div ref={stub} className="hero-stub"><Send size={26}/><span>Apply</span></div>
    </div>
  </>;
}
