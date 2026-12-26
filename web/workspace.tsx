import React,{useEffect,useRef,useState} from 'react';
import { LayoutDashboard, Search, Zap, Columns3, FileText, Mail, MessagesSquare, UserRound, Settings2, Menu, PanelLeftClose, PanelLeftOpen, X, LockKeyhole, HelpCircle, Puzzle, Moon, Sun } from 'lucide-react';
import {readLocal,saveLocal} from './lib/local.mjs';
import {useConnection} from './job-actions';
import {oneTapKey} from './lib/one-tap.mjs';
import './workspace.css';

function ExtensionTools({path}:{path:string}) {
  const status=useConnection();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const fail=()=>setFailed(true);
    document.addEventListener('careerkit:test-unavailable',fail);
    return ()=>document.removeEventListener('careerkit:test-unavailable',fail);
  },[]);
  const onBridge=path==='/'||path==='/jobs'||path.startsWith('/jobs/')||path==='/apply'||path==='/autopilot';
  if(!onBridge) return <a className="ext-pill" href="/autopilot/"><Puzzle size={15}/>Check extension</a>;
  const demo=/^0\.6\.(?:[5-9]|[1-9]\d+)$/.test(document.documentElement.dataset.careerkitVersion??'');
  return <>
    {failed && <span role="alert">Reload the extension and this tab to reconnect.</span>}
    <a className="ext-pill" target="_blank" rel="noopener noreferrer" href="/help/#extension"><Puzzle size={15}/>
      {status==='ready' && demo?'Extension connected':status==='absent'?'Install extension':'Update extension'}</a>
    {status==='ready' && demo && <button id="careerkit-test-bridge" type="button" onClick={()=>setFailed(false)} title="Run a private test using example data">Test autofill</button>}
  </>;
}


export const tools = [
  ['/dashboard','Dashboard',LayoutDashboard],['/jobs','Find Jobs',Search],
  ['/autopilot','Autopilot',Zap],['/application-tracker','Applications',Columns3],
  ['/resume-studio','Resume Studio',FileText],['/cover-letters','Cover Letters',Mail],
  ['/interview-preparation','Interview Preparation',MessagesSquare],['/profile','Profile',UserRound],['/settings','Settings',Settings2],
] as const;

export function Workspace({path,theme,setTheme}:{path:string,theme:string,setTheme:(theme:string)=>void}) {
  const [slim,setSlim]=useState(()=>readLocal('compactNav',false)===true);
  const mobile=useRef<HTMLDialogElement>(null);
  const [small,setSmall]=useState(()=>matchMedia('(max-width:1080px)').matches);
  useEffect(()=>{
    const media=matchMedia('(max-width:1080px)');
    const sync=()=>{mobile.current?.close();setSmall(media.matches);};
    media.addEventListener('change',sync);return ()=>media.removeEventListener('change',sync);
  },[]);
  const current=path==='/apply'?'/autopilot':tools.some(([url])=>url===path)?path:!path||path==='/'||path.startsWith('/jobs/')?'/jobs':path;
  const brand=<a className="logo" href="/" aria-label="AspirantsForYou home"><img src="/favicon.svg" alt="" width="33" height="33"/><span>AspirantsForYou</span></a>;
  const themeToggle=<button className="icon theme-toggle" aria-label={theme==='light'?'Use dark mode':'Use light mode'} onClick={()=>setTheme(theme==='light'?'dark':'light')}>
    {theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button>;
  const links=<nav aria-label={small?'Workspace':'Main navigation'}>
    {oneTapKey() && <a href="/one-tap/" title="1-tap Apply" aria-label="1-tap Apply" aria-current={current==='/one-tap'?'page':undefined}><Zap size={18}/><span>1-tap Apply</span></a>}
    {tools.map(([href,title,Icon],i)=><React.Fragment key={href}>
      {[0,4,7].includes(i)&&<span aria-hidden="true" className="rail-title">{i===0?'Workspace':i===4?'Preparation':'Personal'}</span>}
      <a href={href+'/'} title={title} aria-label={title} aria-current={current===href?'page':undefined}><Icon size={18}/><span>{title}{href==='/autopilot' && <small className="apply-hint">One job or review queue</small>}</span></a>
    </React.Fragment>)}
  </nav>;
  if(small) return <header className="site-header"><div className="wrap header small-top">
    <button className="icon" aria-label="Open workspace" onClick={()=>mobile.current?.showModal()}><Menu size={20}/></button>
    {brand}
    <nav aria-label="Main navigation">{[['Jobs','/jobs'],oneTapKey()?['1-tap','/one-tap']:['Apply','/apply'],['Tracker','/application-tracker']].map(([text,href])=>
      <a key={href} href={href+'/'} aria-current={(href==='/apply'?current==='/autopilot':current===href)?'page':undefined}>{text}</a>)}</nav>
    {themeToggle}
    <dialog className="rail mobile-rail" aria-label="AspirantsForYou workspace" ref={mobile}>
      <div className="rail-head"><strong>AspirantsForYou</strong><button className="icon" aria-label="Close workspace" onClick={()=>mobile.current?.close()}><X size={20}/></button></div>
      {links}
    </dialog>
  </div></header>;
  return <>
    <aside className={'rail desktop-rail'+(slim?' slim':'')} aria-label="AspirantsForYou workspace">
      {brand}
      {links}
      <div className="rail-bottom">
        <a href="/help/" title="Help and installation" aria-label="Help and installation"><HelpCircle size={18}/><span>Help &amp; installation</span></a>
        <button onClick={()=>{saveLocal('compactNav',!slim);setSlim(!slim);}} aria-label={slim?'Expand sidebar':'Collapse sidebar'}>
          {slim?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}<span>Collapse sidebar</span></button>
      </div>
    </aside>
    <header className="workspace-bar"><div className="wrap"><div><LockKeyhole size={14}/> Private workspace <span>·</span> On this device</div><div><ExtensionTools path={path}/>{themeToggle}</div></div></header>
  </>;
}
