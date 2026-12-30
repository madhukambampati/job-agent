import React,{useEffect,useId,useRef,useState} from 'react';
import { LayoutDashboard, Search, Zap, Columns3, FileText, Mail, MessagesSquare, UserRound, Settings2, Menu, ChevronDown, X, ShieldCheck, Bookmark, Puzzle, Moon, Sun, CalendarDays, ChartColumn } from 'lucide-react';
import {readLocal} from './lib/local.mjs';
import {useConnection} from './job-actions';
import {oneTapKey,watchDevice} from './lib/one-tap.mjs';
import './workspace.css';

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
  return <>{initials||<UserRound size={18}/>}</>;
}

// These are disclosure buttons with regular links, so keyboard users can
// tab through the destinations without a separate menu navigation mode.
function NavDisclosure({label,trigger,active,children}:{
  label:string,trigger:React.ReactNode,active:boolean,children:React.ReactNode
}) {
  const [open,setOpen]=useState(false);
  const id=useId();
  const root=useRef<HTMLDivElement>(null);
  const button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    function dismiss(event:Event) {
      if(!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('focusin',dismiss);
    return ()=>{
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('focusin',dismiss);
    };
  },[open]);
  return <div ref={root} className="nav-disclosure" onKeyDown={event=>{
    if(event.key==='Escape' && open) {
      setOpen(false);
      button.current?.focus();
    }
  }}>
    <button ref={button} type="button" className={active?'section-active':undefined}
      aria-label={label} aria-controls={id} aria-expanded={open} onClick={()=>setOpen(!open)}>{trigger}</button>
    <div id={id} hidden={!open} className="nav-destinations">{children}</div>
  </div>;
}

type Tool=typeof tools[number];
function GroupLinks({items,current}:{items:readonly Tool[],current:string}) {
  return <>{items.map(([href,label,Icon])=>
    <a key={href} href={href+'/'} aria-current={current===href?'page':undefined}><Icon size={18}/>{label}</a>)}</>;
}

const documents=tools.slice(4,7);
function PlanningLinks(){
  return <><a href="/application-tracker/#calendar"><CalendarDays size={18}/>Calendar</a>
    <a href="/dashboard/#insights"><ChartColumn size={18}/>Insights</a></>;
}

function DesktopActions({path,current,themeToggle}:{path:string,current:string,themeToggle:React.ReactNode}) {
  const status=useConnection();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const fail=()=>setFailed(true);
    document.addEventListener('careerkit:test-unavailable',fail);
    return ()=>document.removeEventListener('careerkit:test-unavailable',fail);
  },[]);
  const onBridge=path==='/'||path==='/jobs'||path.startsWith('/jobs/')||path==='/apply'||path==='/autopilot';
  const demo=/^0\.6\.(?:[5-9]|[1-9]\d+)$/.test(document.documentElement.dataset.careerkitVersion??'');
  const ready=onBridge && status==='ready' && demo;
  return <div className="nav-actions">
    {ready && <button id="careerkit-test-bridge" type="button" onClick={()=>setFailed(false)} title="Run a private test using example data">
      <Puzzle size={16}/> Test autofill
    </button>}
    {failed && <span className="bridge-error" role="alert">Reload the extension and this tab to reconnect.</span>}
    {themeToggle}
    <a className="profile-avatar" href="/profile/" aria-label="Open profile"><ProfileIcon/></a>
    {onBridge && ready && <span className="rs-accessible">Extension connected</span>}
  </div>;
}

export function Workspace({path,theme,setTheme,saved,showJobs}:WorkspaceProps) {
  const mobile=useRef<HTMLDialogElement>(null);
  const [small,setSmall]=useState(()=>matchMedia('(max-width:1080px)').matches);
  useEffect(()=>{
    const media=matchMedia('(max-width:1080px)');
    const sync=()=>{mobile.current?.close();setSmall(media.matches);};
    media.addEventListener('change',sync);return ()=>media.removeEventListener('change',sync);
  },[]);
  const current=path==='/apply'?'/apply':tools.some(([url])=>url===path)?path:!path||path==='/'||path.startsWith('/jobs/')?'/jobs':path;
  const brand=<a className="logo" href="/" aria-label="AspirantsForYou home"><img src="/favicon.svg" alt="" width="40" height="38"/><span>AspirantsFor<b>You</b></span></a>;
  const themeToggle=<button className="icon theme-toggle" aria-label={theme==='light'?'Use dark mode':'Use light mode'} onClick={()=>setTheme(theme==='light'?'dark':'light')}>
    {theme==='light'?<Moon size={21}/>:<Sun size={21}/>}</button>;
  const paired=React.useSyncExternalStore(watchDevice,oneTapKey);
  const links=<nav aria-label="Workspace">
    {paired && <a href="/one-tap/" title="1-tap Apply" aria-label="1-tap Apply" aria-current={current==='/one-tap'?'page':undefined}><Zap size={21}/><span>1-tap Apply</span></a>}
    {tools.map(([href,label,Icon],i)=>paired&&href==='/autopilot'?null:<React.Fragment key={href}>
      {i===4 && <span aria-hidden="true" className="rail-title">Career tools</span>}
      <a href={href==='/application-tracker'?href+'/#board':href+'/'} title={label} aria-label={label} aria-current={current===href?'page':undefined}><Icon size={21}/><span>{i===6?'Interview Prep':label}</span></a>
    </React.Fragment>)}
    <PlanningLinks/>
  </nav>;
  const destinations=[
    ['Jobs','/jobs',Search],['Saved','/jobs/#saved',Bookmark],paired?['1-tap','/one-tap',Zap] as const:['Apply','/apply',Zap] as const,
    ['Tracker','/application-tracker',Columns3],['Profile','/profile',UserRound],
  ] as const;
  if(small) return <header className="site-header"><div className="wrap header small-top">
    {brand}
    {themeToggle}
    <button className="more-tools" aria-label="More tools" onClick={()=>mobile.current?.showModal()}><Menu size={18}/>More tools</button>
    <nav aria-label="Main navigation">{destinations.map(([label,href,Icon],i)=>{
      const selected=i<2 ? current==='/jobs' && saved===(i===1) : current===href;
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
  return <header className="workspace-bar"><div className="wrap">
    {brand}
    <nav className="nav-primary" aria-label="Main navigation">
      {destinations.map(([label,href],i)=>{
        const selected=i<2 ? current==='/jobs' && saved===(i===1) : current===href;
        return <a key={href} href={i===1?href:href+'/'} aria-current={selected?'page':undefined} onClick={e=>{
          if(i>1||!showJobs||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
          e.preventDefault();showJobs(i===1);
        }}>{i===2 && paired?'1-tap Apply':label}</a>;
      })}
      <NavDisclosure label="More tools" trigger={<>More tools <ChevronDown size={16}/></>}
        active={[...documents,tools[0],tools[2],tools[8]].some(([url])=>current===url)}>
        <GroupLinks items={[tools[0],...(!paired?[tools[2]]:[]),...documents,tools[8]]} current={current}/>
        <PlanningLinks/>
        <a className="ext-pill" href="/help/#extension"><Puzzle size={18}/>Check extension</a>
        <a href="/privacy/"><ShieldCheck size={18}/>Private by default</a>
      </NavDisclosure>
    </nav>
    <DesktopActions path={path} current={current} themeToggle={themeToggle}/>
  </div></header>;
}
