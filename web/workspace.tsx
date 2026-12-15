import React,{useEffect,useRef,useState} from 'react';
import { LayoutDashboard, Search, Sparkles, Zap, Columns3, FileText, Mail, MessagesSquare, UserRound, Settings2, Menu, PanelLeftClose, PanelLeftOpen, X, LockKeyhole, HelpCircle, Send, Moon, Sun } from 'lucide-react';
import {readLocal,saveLocal} from './lib/local.mjs';
import './workspace.css';

export const tools = [
  ['/dashboard','Dashboard',LayoutDashboard],['/jobs','Find Jobs',Search],['/jobs/matches','My Matches',Sparkles],
  ['/autopilot','Autopilot',Zap],['/application-tracker','Applications',Columns3],
  ['/apply','Apply',Send],['/resume-studio','Resume Studio',FileText],['/cover-letters','Cover Letters',Mail],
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
  const current=tools.some(([url])=>url===path)?path:!path||path==='/'||path.startsWith('/jobs/')?'/jobs':path;
  const brand=<a className="logo" href="/" aria-label="CareerKit home"><img src="/favicon.svg" alt="" width="33" height="33"/><span>CareerKit</span></a>;
  const themeToggle=<button className="icon theme-toggle" aria-label={theme==='light'?'Use dark mode':'Use light mode'} onClick={()=>setTheme(theme==='light'?'dark':'light')}>
    {theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button>;
  const links=<nav aria-label={small?'Workspace':'Main navigation'}>
    {tools.map(([href,title,Icon],i)=><React.Fragment key={href}>
      {[0,5,9].includes(i)&&<span aria-hidden="true" className="rail-title">{i===0?'Workspace':i===5?'Preparation':'Personal'}</span>}
      <a href={href+'/'} title={title} aria-label={title} aria-current={current===href?'page':undefined}><Icon size={18}/><span>{title}</span></a>
    </React.Fragment>)}
  </nav>;
  if(small) return <header className="site-header"><div className="wrap header small-top">
    <button className="icon" aria-label="Open workspace" onClick={()=>mobile.current?.showModal()}><Menu size={20}/></button>
    {brand}
    <nav aria-label="Main navigation">{[['Jobs','/jobs'],['Apply','/apply'],['Tracker','/application-tracker']].map(([text,href])=>
      <a key={href} href={href+'/'} aria-current={current===href?'page':undefined}>{text}</a>)}</nav>
    {themeToggle}
    <dialog className="rail mobile-rail" aria-label="CareerKit workspace" ref={mobile}>
      <div className="rail-head"><strong>CareerKit</strong><button className="icon" aria-label="Close workspace" onClick={()=>mobile.current?.close()}><X size={20}/></button></div>
      {links}
    </dialog>
  </div></header>;
  return <>
    <aside className={'rail desktop-rail'+(slim?' slim':'')} aria-label="CareerKit workspace">
      {brand}
      {links}
      <div className="rail-bottom">
        <a href="/help/" title="Help and installation" aria-label="Help and installation"><HelpCircle size={18}/><span>Help &amp; installation</span></a>
        <button onClick={()=>{saveLocal('compactNav',!slim);setSlim(!slim);}} aria-label={slim?'Expand sidebar':'Collapse sidebar'}>
          {slim?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}<span>Collapse sidebar</span></button>
      </div>
    </aside>
    <header className="workspace-bar"><div className="wrap"><div><LockKeyhole size={14}/> Private workspace <span>·</span> On this device</div>{themeToggle}</div></header>
  </>;
}
