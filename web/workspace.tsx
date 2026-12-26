import React,{useEffect,useRef,useState} from 'react';
import { LayoutDashboard, Search, Zap, Columns3, FileText, Mail, MessagesSquare, UserRound, Settings2, Menu, PanelLeftOpen, X, ShieldCheck, Bookmark, Puzzle, Moon, Sun } from 'lucide-react';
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

type WorkspaceProps = {
  path:string, theme:string, setTheme:(theme:string)=>void,
  saved:boolean, showJobs?:(saved:boolean)=>void
};

function ProfileIcon() {
  const profile=readLocal('profile',{});
  const name=profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' ');
  const initials=typeof name==='string' && name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase();
  return <a className="profile-link" aria-label="Open profile" href="/profile/">{initials||<UserRound size={18}/>}</a>;
}

export function Workspace({path,theme,setTheme,saved,showJobs}:WorkspaceProps) {
  const [slim,setSlim]=useState(()=>readLocal('compactNav',false)===true);
  const mobile=useRef<HTMLDialogElement>(null);
  const [small,setSmall]=useState(()=>matchMedia('(max-width:1080px)').matches);
  useEffect(()=>{
    const media=matchMedia('(max-width:1080px)');
    const sync=()=>{mobile.current?.close();setSmall(media.matches);};
    media.addEventListener('change',sync);return ()=>media.removeEventListener('change',sync);
  },[]);
  const current=path==='/apply'?'/autopilot':tools.some(([url])=>url===path)?path:!path||path==='/'||path.startsWith('/jobs/')?'/jobs':path;
  const title=path==='/apply'?'Apply':tools.find(([href])=>href===current)?.[1] ?? (path==='/one-tap'?'1-tap Apply':'Help & information');
  const brand=<a className="logo" href="/" aria-label="AspirantsForYou home"><img src="/favicon.svg" alt="" width="40" height="38"/><span>AspirantsFor<b>You</b></span></a>;
  const themeToggle=<button className="icon theme-toggle" aria-label={theme==='light'?'Use dark mode':'Use light mode'} onClick={()=>setTheme(theme==='light'?'dark':'light')}>
    {theme==='light'?<Moon size={21}/>:<Sun size={21}/>}</button>;
  const paired=oneTapKey();
  const links=<nav aria-label={small?'Workspace':'Main navigation'}>
    {paired && <a href="/one-tap/" title="1-tap Apply" aria-label="1-tap Apply" aria-current={current==='/one-tap'?'page':undefined}><Zap size={21}/><span>1-tap Apply</span></a>}
    {tools.map(([href,label,Icon],i)=><React.Fragment key={href}>
      {i===4 && <span aria-hidden="true" className="rail-title">Career tools</span>}
      <a href={href==='/application-tracker'?href+'/#board':href+'/'} title={label} aria-label={label} aria-current={current===href?'page':undefined}><Icon size={21}/><span>{i===6?'Interview Prep':label}</span></a>
    </React.Fragment>)}
  </nav>;
  const destinations=[
    ['Jobs','/jobs',Search],['Saved','/jobs/#saved',Bookmark],paired?['1-tap','/one-tap',Zap] as const:['Apply','/apply',Zap] as const,
    ['Tracker','/application-tracker',Columns3],['Profile','/profile',UserRound],
  ] as const;
  if(small) return <header className="site-header"><div className="wrap header small-top">
    {brand}
    {themeToggle}
    <button className="icon" aria-label="Open workspace" onClick={()=>mobile.current?.showModal()}><Menu size={22}/></button>
    <nav aria-label="Main navigation">{destinations.map(([label,href,Icon],i)=>{
      const selected=i<2 ? current==='/jobs' && saved===(i===1) : href==='/apply'?current==='/autopilot':current===href;
      return <a key={href} href={i===1?href:href+'/'} aria-current={selected?'page':undefined} onClick={e=>{
        if(i>1||!showJobs||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
        e.preventDefault();showJobs(i===1);
      }}><Icon size={21}/>{label}</a>;
    })}</nav>
    <dialog className="rail mobile-rail" aria-label="AspirantsForYou workspace" ref={mobile}>
      <div className="rail-head">{brand}<button className="icon" aria-label="Close workspace" onClick={()=>mobile.current?.close()}><X size={20}/></button></div>
      {links}
    </dialog>
  </div></header>;
  return <>
    <aside className={'rail desktop-rail'+(slim?' slim':'')} aria-label="AspirantsForYou workspace">
      {brand}
      {links}
      <a className="rail-bottom" href="/privacy/" title="Private by default"><ShieldCheck size={18}/><span>Private by default</span></a>
    </aside>
    <header className="workspace-bar"><div className="wrap">
      <div className="bar-title">
        <button className="icon" onClick={()=>{saveLocal('compactNav',!slim);setSlim(!slim);}} aria-label={slim?'Expand sidebar':'Collapse sidebar'}>
          {slim?<PanelLeftOpen size={20}/>:<Menu size={20}/>}</button>{title}
      </div>
      <div><ExtensionTools path={path}/>{themeToggle}<ProfileIcon/></div>
    </div></header>
  </>;
}
