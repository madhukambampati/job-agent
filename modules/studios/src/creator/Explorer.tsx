import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocale } from "@platform/i18n/react";
import { LOCALES, type Locale } from "@platform/i18n";
import { Button, inputClass, useToolText } from "@platform/ui";
import { niches, platforms, type Hook, type Niche } from "./library";
import { discover, goals, guide, industries, tones, type Brief } from "./brief";
import { Icon } from "./icons";
import Art from "./Art";
import { Reel } from "./Reel";
import "./explorer.css";

const Finder = lazy(()=>import("./Finder").then(m=>({default:m.Finder})));
const options=[industries,tones,goals,platforms];
const labels=["Niche","Tone","Objective","Platform"];
const modes=["Grid view","List view","Swipe view"];
const defaultFilters=["","","",""];

type Props={
  stars:string[]; toggle:(id:string)=>void;
  query:string; search:(q:string)=>void; filters:string[]; setFilters:(f:string[])=>void;
  starred:boolean; filterStars:(b:boolean)=>void;
  brief:Brief|null; changeBrief:(b:Brief|null,s:string)=>void; idea:string;
  customized:Record<string,string>; customize:(next:Record<string,string>)=>void;
  copy:(s:string)=>Promise<boolean>; create:(h:Hook,text:string,full:boolean)=>boolean;
};

export function Explorer(p:Props) {
  const {brief,filters,query,starred,stars}=p;
  const {locale,setLocale}=useLocale(), tx=useToolText();
  const [expanded,expand]=useState(false);
  const [finder,find]=useState(false),[preview,show]=useState<Hook|null>(null);
  const [view,mode]=useState(()=>matchMedia("(max-width: 600px)").matches?2:0);
  const [pageSize,more]=useState(6),[editing,edit]=useState(""),[copied,notify]=useState("");
  const [originals,compare]=useState(false),[paused,pause]=useState(false);
  const [inView,see]=useState(false), [finished,finish]=useState(false);
  const deck=useRef<HTMLUListElement>(null),hero=useRef<HTMLDivElement>(null),results=useRef<HTMLDivElement>(null);
  const [position,positionAt]=useState(0);
  useEffect(()=>{
    const el=hero.current!;
    let visible=false;
    const check=()=>see(visible&&!document.hidden);
    const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;check();});
    observer.observe(el);document.addEventListener("visibilitychange",check);
    return ()=>{observer.disconnect();document.removeEventListener("visibilitychange",check);};
  },[]);
  const items=discover(query,filters,starred?stars:null,tx,brief,p.customized);
  const activeFilters=filters.some(Boolean)||!!query||starred;
  const cards=items.slice(0,pageSize);
  const jump=(index:number)=>{
    const el=deck.current?.children[index] as HTMLElement|undefined;
    if(el&&deck.current){
      const track=deck.current;
      const step=el.offsetWidth+16;
      const sign=getComputedStyle(track).direction==="rtl"?-1:1;
      const left=index<position&&position===cards.length-1?Math.max(0,Math.abs(track.scrollLeft)-step):index*step;
      track.scrollTo({left:sign*left,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
    }
  };
  const reset=()=>{
    more(6);positionAt(0);edit("");notify("");
    deck.current?.scrollTo({left:0});
  };
  const clear=()=>{
    p.search("");p.setFilters(defaultFilters);p.filterStars(false);reset();
  };
  const text=(h:Hook)=>p.customized[h[0]]??tx(h[5]);
  const start=(h:Hook)=>{if(p.create(h,text(h),true))show(null);};
  const openFinder=()=>find(true);
  const viewChanger=<div className="ch-switch">{(["grid","list","reel"] as const).map((name,i)=>
    <button key={name} type="button" aria-label={tx(modes[i])} title={tx(modes[i])} aria-pressed={i===view}
      onClick={()=>{mode(i);positionAt(0);deck.current?.scrollTo({left:0});}}><Icon name={name}/></button>)}</div>;
  return <section className="ch-explorer">
    <div ref={hero} className="ch-hero" data-rest={paused||!inView||!!preview||finder}>
      <div className="ch-intro">
        <h2>{tx("Hook Explorer")}</h2>
        <p>{tx("Find your opening line. Turn it into a shoot-ready script.")}</p>
        <button type="button" className="ch-find" onClick={openFinder}><Icon name="spark"/>{tx("Find hooks for my brand")}<Icon name="next"/></button>
      </div>
      <div className="ch-stack" aria-hidden="true">
        {(["creator","kitchen","travel"] as const).map(kind=><div key={kind}><div onAnimationEnd={()=>{if(kind==="travel")finish(true);}}><Art kind={kind}/><span/><i/></div></div>)}
      </div>
      {!finished&&<button type="button" className="ch-motion" aria-label={tx(paused?"Resume motion":"Pause motion")} onClick={()=>pause(!paused)}><Icon name={paused?"play":"pause"} fill/></button>}
    </div>
    {brief&&<div className="ch-match">
      <div className="min-w-0 flex-1"><p className="mb-1 text-xs font-semibold">{brief.platform} · {tx(brief.goal)} · <bdi>{brief.product}</bdi></p>
        <p dir="auto">{p.idea}</p><p className="mt-1 text-sm">{tx("Audience")} · <bdi>{brief.audience}</bdi></p></div>
      <Button onClick={openFinder}>{tx("Edit brief")}</Button>
      <Button onClick={()=>{p.changeBrief(null,"");clear();}}>{tx("Clear brief")}</Button>
    </div>}
    <div className="ch-toolbar" ref={results} tabIndex={-1}>
      <label className="ch-search"><Icon name="search"/><input type="search" className={inputClass} placeholder={tx("Search hooks")} aria-label={tx("Search hooks")} value={query}
        onChange={e=>{p.search(e.target.value);reset();}}/></label>
      <Button aria-pressed={starred} variant={starred?"primary":"secondary"} onClick={()=>{p.filterStars(!starred);reset();}}>
        <Icon name="heart" fill={starred}/>{tx(starred?"Show all hooks":"Favorites only")}</Button>
      {viewChanger}
    </div>
    <div className="ch-filters" data-expanded={expanded}>
      <Button className="ch-toggle" aria-expanded={expanded} aria-controls="hook-filters" onClick={()=>expand(!expanded)}><Icon name="filter"/>{tx("Filters")}{filters.some(Boolean)?" ("+filters.filter(Boolean).length+")":""}</Button>
      <div id="hook-filters">
      {options.map((values,i)=><select key={labels[i]} className={inputClass} value={filters[i]} aria-label={tx(labels[i])} onChange={e=>{
        p.setFilters(filters.map((s,j)=>i===j?e.target.value:s));reset();
      }}><option value="">{tx(labels[i])} · {tx("All")}</option>
        {values.map(s=><option value={s} key={s}>{tx(i?s:niches[s as Niche][0])}</option>)}</select>)}
      </div>
      <select aria-label={tx("Hook language")} value={locale} className={inputClass} onChange={e=>{
        const l=e.target.value as Locale;
        setLocale(l);compare(false);reset();
      }}>{LOCALES.map(l=><option key={l.code} value={l.code}>{l.nativeName}</option>)}</select>
    </div>
    <div className="ch-count">
      <p className="font-semibold" role="status">{tx("{count} hooks",{count:items.length})}</p>
      {activeFilters&&<Button variant="ghost" onClick={clear}>{tx("Clear filters")}</Button>}
      {locale!=="en"&&<label className="inline-flex items-center gap-2"><input type="checkbox" className="size-4" checked={originals} onChange={e=>compare(e.target.checked)}/>{tx("Show English originals")}</label>}
      {view===2&&cards.length>0&&<div className="ms-auto flex items-center gap-2" dir="ltr">
        <button type="button" disabled={!position} aria-label={tx("Previous hook")} onClick={()=>jump(position-1)}><Icon name="prev"/></button>
        <span>{Math.min(cards.length,position+1)} / {cards.length}</span>
        <button type="button" disabled={position>=cards.length-1} aria-label={tx("Next hook")} onClick={()=>jump(position+1)}><Icon name="next"/></button></div>}
    </div>
    {!items.length&&<p className="rounded-xl border bg-card p-6">{tx("No matching hooks. Try a different topic or clear the filters.")}</p>}
    <ul ref={deck} className={["ch-grid","ch-list","ch-swipe"][view]} onScroll={e=>{
      if(view!==2)return;
      const track=e.currentTarget, step=(track.firstElementChild as HTMLElement)?.offsetWidth+16;
      if(step){
        const x=Math.abs(track.scrollLeft);
        positionAt(x+track.clientWidth>=track.scrollWidth-2?cards.length-1:Math.round(x/step));
      }
    }}>
      {cards.map((h,i)=>{
        const [id,niche,tone,objective]=h, saved=stars.includes(id), active=editing===id, line=text(h), advice=guide(h,tx);
        return <li key={id} className="ch-card">
          <div className="ch-visual">
            <button type="button" disabled={!line.trim()} onClick={()=>show(h)} aria-label={tx("{action}: {name}",{action:tx("Reel preview"),name:line})}>
              <Art kind={niche} variant={i<12?0:1+i%2}/>
              <span className="ch-label">{tx(niches[niche][0])}</span>
              <span className="ch-play"><Icon name="play" fill/>{tx("Preview")}</span>
            </button>
            <button type="button" aria-label={tx("{action}: {name}",{action:tx("Favorite"),name:line})} title={tx(saved?"Saved":"Save")} className="ch-save" aria-pressed={saved} onClick={()=>{p.toggle(id);if(starred)reset();}}>
              <Icon name="heart" fill={saved}/></button>
          </div>
          <div className="ch-body">
            <p className="ch-tone">{tx(tone)} <span>·</span> {tx(objective)}</p>
            {active?<label>{tx("Customize hook")}<textarea dir="auto" className={inputClass} value={line} rows={4} maxLength={1000}
              onChange={e=>{p.customize({...p.customized,[id]:e.target.value});notify("");}}/></label>:
              <h3 dir="auto">{line}</h3>}
            {originals&&locale!=="en"&&line!==h[5]&&<p className="text-sm text-muted-foreground" lang="en" dir="ltr">{h[5]}</p>}
            <details>
              <summary>{tx("Why it works")}</summary>
              <p>{advice.why}</p>
              <p><strong>{tx("Best for")}</strong> · {advice.use}</p>
              <p><strong>{tx("Sample CTA")}</strong> · {advice.cta}</p>
            </details>
            <div className="ch-actions">
              <Button variant="primary" disabled={!line.trim()} onClick={()=>{if(active)p.create(h,line,false);else start(h);}}>{tx(active?"Use hook":"Create script")}<Icon name="next"/></Button>
              <Button aria-label={tx(active?"Done":"Customize")} title={tx(active?"Done":"Customize")} onClick={()=>edit(active?"":id)}>{active?tx("Done"):<Icon name="edit"/>}</Button>
              <Button aria-label={tx("Copy")} title={tx("Copy")} disabled={!line.trim()} onClick={async()=>notify(await p.copy(line)?id:"failed:"+id)}><Icon name="copy"/></Button>
            </div>
            {(copied===id||copied==="failed:"+id)&&<p role="status">{tx(copied===id?"Copied.":"Copy was unavailable. Select the text and copy it manually.")}</p>}
          </div>
        </li>;
      })}
    </ul>
    {items.length>pageSize&&<div className="mt-4 text-center"><Button onClick={()=>{more(n=>n+6);if(view===2)requestAnimationFrame(()=>jump(pageSize));}}>{tx("Show more")}</Button></div>}
    {locale!=="en"&&<p className="mt-4 text-sm text-muted-foreground">{tx("Translations are drafts. Check the wording before recording.")}</p>}
    {finder&&<Suspense fallback={<p role="status">{tx("Loading…")}</p>}><Finder brief={brief} close={()=>find(false)} apply={(b,s)=>{
      clear();p.changeBrief(b,s);p.setFilters([b.niche,"",b.goal,b.platform]);expand(true);find(false);
      requestAnimationFrame(()=>{results.current?.focus({preventScroll:true});results.current?.scrollIntoView({block:"center"});});
    }}/></Suspense>}
    {preview&&<Reel item={preview} line={text(preview)} close={()=>show(null)} create={()=>start(preview)}/>}
  </section>;
}
