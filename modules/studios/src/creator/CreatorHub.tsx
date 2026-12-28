import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { Button, inputClass, OutputFile, SendTo, useToolText } from "@platform/ui";
import { Calendar } from "./Calendar";
import { usePlanner } from "./usePlanner";
import { Prompter } from "./Prompter";
import { hooks, scripts, formats, niches, type Niche } from "./library";
import { today } from "./model";
import { Explorer } from "./Explorer";
import { brandScript, type Brief } from "./brief";
import type { Hook } from "./library";

const steps = ["Hook library", "Content ideas", "Script builder", "Storyboard", "Teleprompter", "Record & edit", "Captions", "Content calendar"] as const;
type Step = typeof steps[number];
const keys = Object.keys(niches) as Niche[];
const scriptFields = ["Hook", "Context", "Main content", "Call to action"] as const;
const directions = ["Close-up", "Wide shot", "Overhead", "Screen recording", "Talking head"];
const field = "min-w-0 space-y-1 text-sm font-medium";
const card = "min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-5";
const shot = (voice = "") => ({ voice, type: directions[0]!, duration: "5", onscreen: "", visual: "", done: false });
const buttons = "flex flex-wrap items-center gap-2";
const topicTitle = (k: Niche) => niches[k][0];

export default function CreatorHub({Production}:{Production:ComponentType<{onCaptions:()=>void; script:string}>}) {
  const tx = useToolText();
  const [step, setStep] = useState<Step>("Hook library");
  const heading = useRef<HTMLHeadingElement>(null);
  const store = usePlanner();
  const { plan, remember, change, storageWarning } = store;
  const [query, search] = useState(""), [starred, filterStars] = useState(false);
  const [filters, setFilters] = useState(["","","",""]);
  const [niche, setNiche] = useState<Niche>("creator");
  const [parts, setParts] = useState(["","","",""]);
  const [idea, setIdea] = useState(""), [caption, setCaption] = useState("");
  const [type, choose] = useState(0);
  const [day] = useState(() => Math.floor(Date.parse(today()) / 86400000));
  const [format, setFormat] = useState<number>(day % formats.length);
  const [shots, setShots] = useState([shot()]);
  const [voiceMode, setVoiceMode] = useState(false);
  const [message, say] = useState("");
  const [file, output] = useState<File | null>(null);
  const [tags, setTags] = useState("");
  const [brief, setBrief] = useState<Brief|null>(null);
  const [customized, customize] = useState<Record<string,string>>({});
  const script = parts.filter(p => p.trim()).join("\n\n");
  const template = scripts[type]!;
  const clearFor = (s: string) => !s.trim() || window.confirm(tx("Replace the current text?"));
  const goto = (next: Step) => {
    if(step==="Record & edit"&&next!==step&&!confirm(tx("Leave this workspace? Download media and projects first. Your writing stays in the Hub.")))return;
    if(next==="Teleprompter" || (next==="Record & edit" && step!=="Teleprompter")){
      setVoiceMode(shots.some(s=>s.voice.trim()) && (step==="Storyboard" || !script));
    }
    say(""); output(null); setStep(next);
  };
  // Commit focus before the user can move into a control on the new step.
  const lastStep = useRef(step);
  useLayoutEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const title = heading.current;
    title?.parentElement?.querySelector<HTMLElement>(".ch-tabs [aria-current]")?.scrollIntoView({block:"nearest",inline:"nearest"});
    title?.focus({preventScroll:true});
    title?.scrollIntoView({block:"start"});
  }, [step]);
  const copy = async (s: string) => {
    try { await navigator.clipboard.writeText(s); say("Copied."); return true; }
    catch { say("Copy was unavailable. Select the text and copy it manually."); return false; }
  };
  function changePart(i: number, v: string) {
    setParts(prev => prev.map((x,j) => j === i ? v : x)); output(null);
  }
  function create(h:Hook, line:string, full:boolean) {
    if(!clearFor(full||brief?script:parts[0]))return false;
    setNiche(h[1]);
    const next=brief && idea ? brandScript(brief,idea,line,tx) : [line,...template.slice(2,5).map(x=>tx(String(x)))];
    if(full || brief) setParts(next);
    else changePart(0,line);
    goto("Script builder");
    return true;
  }
  function moveShot(i:number,d:number) {
    const list=shots.slice();
    const target=i+d;
    if(target<0||target>=list.length)return;
    list.splice(target,0,...list.splice(i,1));
    setShots(list);output(null);
  }
  function editShot(i: number, patch: Partial<ReturnType<typeof shot>>) {
    setShots(s => s.map((x,j) => j === i ? {...x, ...patch} : x)); output(null);
  }
  function saveText(name: string, content: string) {
    output(new File([content], name + ".txt", { type: "text/plain" }));
  }
  const resultBox = file && <div className="space-y-3"><OutputFile name={file.name} blob={file} /><SendTo files={[file]} /></div>;
  const exportBox = file?.name === "creator-draft.txt" ? null : resultBox;
  const nicheChoice = <label className={field}>{tx("Niche")}<select className={inputClass} value={niche} onChange={e => setNiche(e.target.value as Niche)}>
    {keys.map(k => <option key={k} value={k}>{tx(topicTitle(k))}</option>)}
  </select></label>;
  const durationOK = shots.every(s => /^\d{1,3}$/.test(s.duration) && +s.duration > 0 && +s.duration <= 600);
  return <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
    <nav aria-label={tx("Creator workspace")} className="ch-tabs">
      {steps.map(name => <Button key={name} aria-current={step === name ? "page" : undefined} variant={step === name ? "primary" : "ghost"} className="min-w-0 [overflow-wrap:anywhere]" onClick={e => { e.currentTarget.scrollIntoView({inline:"nearest",block:"nearest"}); goto(name); }}>{tx(name)}</Button>)}
    </nav>
    <h2 ref={heading} tabIndex={-1} className={(step==="Hook library"?"sr-only ":"")+"scroll-mt-36 text-2xl font-semibold tracking-tight"}>{tx(step)}</h2>
    {storageWarning && <p role="alert" className="text-destructive">{tx(storageWarning)}</p>}
    {step === "Hook library" && <Explorer {...{query, search, starred, filterStars, filters, setFilters, brief, idea, customized, customize, copy, create}}
      stars={plan.stars} toggle={id => {
        const favorite = !plan.stars.includes(id);
        void change(current => {
          const stars = current.stars.filter(s => s !== id);
          return { ...current, stars: favorite ? [...stars, id] : stars };
        });
      }}
      changeBrief={(b,s)=>{setBrief(b);if(b){setNiche(b.niche);setIdea(s);}else setIdea("");}}/>}
    {step!=="Hook library"&&<p className="text-sm text-muted-foreground">{tx("Draft scripts and shots stay in this page only. Download them before leaving.")}</p>}
    {step === "Content ideas" && <div className={card}>
      {nicheChoice}
      <h3 className="text-lg font-semibold">{tx("Today’s idea")} · {tx(formats[format]!)}</h3>
      <p dir="auto">{tx(niches[niche][2])}</p>
      <div className={buttons}>
        <Button onClick={() => setFormat((format+1)%formats.length)}>{tx("Next format")}</Button>
        <Button onClick={() => { if (clearFor(idea)) setIdea(tx(formats[format]!)+" — "+tx(niches[niche][2])); }}>{tx("Customize idea")}</Button>
      </div>
      <label className="block text-sm">{tx("Your idea")}<textarea className={inputClass} dir="auto" value={idea} rows={3} maxLength={360} onChange={e => { setIdea(e.target.value); output(null); }} /></label>
      <div className={buttons}>
        <Button variant="primary" onClick={() => { setFilters([niche,"","",""]); filterStars(false); search(""); goto("Hook library"); }}>{tx("Find a hook")}</Button>
        <Button onClick={() => goto("Content calendar")}>{tx("Plan a post")}</Button>
      </div>
    </div>}
    {step === "Script builder" && <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className={card}>
        {idea && <p dir="auto" className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{idea}</p>}
        {parts.map((part,i) => <label key={scriptFields[i]} className="block space-y-1 text-sm font-medium">{tx(scriptFields[i]!)}
          <textarea dir="auto" className={inputClass} rows={i===2?5:2} maxLength={5000} value={part} onChange={e => changePart(i,e.target.value)} /></label>)}
        <div className={buttons}>
          <Button variant="primary" disabled={!script} onClick={() => goto("Teleprompter")}>{tx("Open teleprompter")}</Button>
          <Button disabled={!script} onClick={() => {
            if (shots.some(s => s.voice || s.onscreen || s.visual || s.done) && !confirm(tx("Replace the existing shots with script scenes?"))) return;
            const scenes=parts.filter(v=>v.trim());
            setShots(scenes.map((v,i)=>({...shot(v),duration:String(Math.floor(template[1]/scenes.length)+Number(i<template[1]%scenes.length)),
              type:directions[[4,1,0,4][i]],visual:i===0?tx(template[5]):"",onscreen:i===0||i===scenes.length-1?v:""})));
            goto("Storyboard");
          }}>{tx("Create storyboard")}</Button>
          <Button disabled={!script} onClick={() => saveText("script", script)}>{tx("Export script")}</Button>
          <Button disabled={!script} onClick={() => void copy(script)}>{tx("Copy")}</Button>
        </div>{exportBox}
      </div>
      <aside className={card+" self-start"}>
        <label className={field}>{tx("Script library")}<select className={inputClass} value={type} onChange={e => choose(+e.target.value)}>{scripts.map(([name],i) => <option value={i} key={name}>{tx(name)}</option>)}</select></label>
        <p className="font-semibold text-primary">{tx("Suggested length: {seconds} seconds",{seconds:template[1]})}</p>
        <p dir="auto" className="text-sm">{tx(template[5])}</p>
        <p className="text-sm text-muted-foreground">{tx("Editable examples. Replace brackets with your own details.")}</p>
        <Button onClick={() => {
          if (!clearFor(parts.slice(1).join(""))) return;
          setParts([parts[0] || tx(hooks.find(h => h[1] === niche)![5]), ...template.slice(2,5).map(x => tx(String(x)))]); output(null);
        }}>{tx("Apply template")}</Button>
      </aside>
    </div>}
    {step === "Captions" && <div className={card}>
      {nicheChoice}
      <div className={buttons}>{["What changed when I tried [idea]? Here’s the part I’d repeat.", "Save these steps for [task]. Which one would you try first?", "Behind the scenes of [project]. One detail took longer than expected."].map((s,i) =>
        <Button key={s} onClick={() => { if (clearFor(caption)) { setCaption(tx(s)); output(null); } }}>{tx(["Story","Tutorial","Behind the scenes"][i]!)}</Button>)}</div>
      <label className="block">{tx("Caption")}<textarea dir="auto" className={inputClass} rows={5} value={caption} maxLength={4000} onChange={e => { setCaption(e.target.value); output(null); }} /></label>
      <p dir="ltr">{niches[niche][1]}</p>
      {script&&<Button onClick={()=>{
        if(clearFor(caption)){setCaption([parts[0],idea||parts[1],parts[3]].filter(Boolean).join("\n\n").slice(0,4000));output(null);}
      }}>{tx("Use script for caption")}</Button>}
      <Button onClick={() => { if (clearFor(tags)) { setTags(niches[niche][1]); output(null); } }}>{tx("Use suggested tags")}</Button>
      <label className="block">{tx("Hashtags")}<input dir="auto" className={inputClass} maxLength={500} value={tags} onChange={e => { setTags(e.target.value); output(null); }} /></label>
      <div className={buttons}>
        <Button onClick={()=>goto("Content calendar")}>{tx("Plan a post")}</Button>
        <Button disabled={!(caption+tags).trim()} onClick={() => void copy([caption,tags].join("\n").trim())}>{tx("Copy")}</Button><Button disabled={!(caption+tags).trim()} onClick={() => saveText("caption",[caption,tags].join("\n").trim())}>{tx("Export caption")}</Button></div>
      {exportBox}
    </div>}
    {step === "Storyboard" && <div className="space-y-4">
      <p role="status" className="font-semibold">{durationOK ? tx("{done} of {total} recorded · {seconds} seconds", {done:shots.filter(s => s.done).length,total:shots.length,seconds:shots.reduce((n,s) => n+Number(s.duration),0)}) : tx("Enter 1 to 600 whole seconds for each scene.")}</p>
      <h3 className="text-xl font-semibold">{tx("Shot planner")}</h3>
      {durationOK&&<ol className="flex flex-wrap gap-1">{shots.map((s,i)=><li key={i} style={{flexGrow:Number(s.duration)}}><a href={"#shot-"+i} className="block rounded-lg border bg-accent p-3 text-sm text-accent-foreground">{i+1} · {tx(s.type)} · {s.duration} s {s.done?"✓":""}</a></li>)}</ol>}
      {shots.map((s,i) => <fieldset id={"shot-"+i} className={card+" scroll-mt-40"} key={i}>
        <legend className="px-2 font-semibold">{tx("Scene {number}", { number:i+1 })}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>{tx("Shot type")}<select className={inputClass} value={s.type} onChange={e => editShot(i,{type:e.target.value})}>{directions.map(d => <option key={d} value={d}>{tx(d)}</option>)}</select></label>
          <label className={field}>{tx("Seconds")}<input className={inputClass} inputMode="numeric" maxLength={3} value={s.duration} aria-invalid={!/^\d{1,3}$/.test(s.duration) || +s.duration < 1 || +s.duration > 600} onChange={e => editShot(i,{duration:e.target.value})} /></label>
          {([["voice","Voice-over"],["onscreen","On-screen text"],["visual","Visual requirements"]] as const).map(([key,name]) => <label key={key} className={field}>{tx(name)}<textarea dir="auto" className={inputClass} rows={3} maxLength={5000} value={s[key]} onChange={e => editShot(i,{[key]:e.target.value})}/></label>)}
          <div className={buttons}><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={s.done} onChange={e => editShot(i,{done:e.target.checked})} />{tx("Recorded")}</label>
          <Button disabled={i===0} onClick={()=>moveShot(i,-1)}>{tx("Move earlier")}</Button>
          <Button disabled={i===shots.length-1} onClick={()=>moveShot(i,1)}>{tx("Move later")}</Button>
          <Button disabled={shots.length===1} onClick={() => { if (confirm(tx("Remove this scene?"))) { setShots(shots.filter((_,j) => i!==j)); output(null); } }}>{tx("Remove")}</Button></div>
        </div>
      </fieldset>)}
      <div className={buttons}>
        <Button disabled={shots.length>=50} onClick={() => { setShots([...shots,shot()]); output(null); }}>{tx("Add scene")}</Button>
        <Button disabled={!durationOK} onClick={() => saveText("storyboard",shots.map((s,i) => [tx("Scene {number}", { number:i+1 }),tx(s.type),s.duration+" s",tx("Voice-over")+" — "+s.voice,tx("On-screen text")+" — "+s.onscreen,tx("Visual requirements")+" — "+s.visual,s.done?tx("Recorded"):tx("Planned")].join("\n")).join("\n\n"))}>{tx("Export storyboard")}</Button>
        <Button variant="primary" disabled={!shots.some(s => s.voice.trim())} onClick={() => goto("Teleprompter")}>{tx("Read voice-over")}</Button>
      </div>
      {exportBox}
    </div>}
    {step==="Record & edit" && <Production onCaptions={()=>goto("Captions")} script={voiceMode?shots.map(s=>s.voice).join("\n\n").trim():script}/>}
    {step === "Teleprompter" && <>
      <Button variant="primary" onClick={()=>goto("Record & edit")}>{tx("Record with script")}</Button>
      <div className={buttons}>
        <Button aria-pressed={!voiceMode} onClick={() => setVoiceMode(false)}>{tx("Script")}</Button>
        <Button disabled={!shots.some(s => s.voice.trim())} aria-pressed={voiceMode} onClick={() => setVoiceMode(true)}>{tx("Voice-over")}</Button>
      </div>
      <Prompter key={voiceMode ? "shots" : "script"} text={voiceMode ? shots.map(s => s.voice).join("\n\n").trim() : script} edit={() => goto(voiceMode ? "Storyboard" : "Script builder")} />
    </>}
    <div hidden={step !== "Content calendar"}><Calendar store={store} platform={brief?.platform} idea={caption.trim() || idea || parts[0]!} /></div>
    {message&&step!=="Hook library"&&<p role="status" className="text-sm font-medium">{tx(message)}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="inline-flex min-h-11 items-center gap-2 text-sm"><input className="size-5 shrink-0 accent-[var(--primary)]" type="checkbox" disabled={store.saving} checked={remember} onChange={e => {
        if (!e.target.checked && !confirm(tx("Delete the device copy? Your calendar and favorites stay open until you leave."))) return;
        void change(current => current, { keep: e.target.checked });
      }} />{tx("Keep calendar and favorites on this device")}</label>
    </div>
    <aside className="space-y-3 rounded-2xl border bg-accent p-5 text-accent-foreground">
      <h3 className="font-semibold">{tx("Record, edit and design")}</h3>
      <p className="text-sm">{tx("Open another tool in a new tab to keep this draft here. Use Video Studio for the edit and the Video thumbnail template in Design Studio for the cover.")}</p>
      <div className={buttons}>{[["/voice-recorder","Voice Recorder"],["/screen-recorder","Screen Recorder"],["/video-studio","Video Studio"],["/design-studio","Design Studio"],["/photo-studio","Photo Studio"]].map(([href,name]) =>
        <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-primary hover:underline">{tx(name!)} <span className="ms-2" aria-hidden>↗</span></a>)}</div>
      {script&&<div className={buttons}>
        <Button onClick={()=>goto("Captions")}>{tx("Write caption")}</Button>
        <Button variant="primary" disabled={!durationOK} onClick={()=>{
          const rows=shots.map((s,i)=>[tx("Scene {number}",{number:i+1}),tx(s.type),s.duration+" s",s.voice,s.onscreen,s.visual,tx(s.done?"Recorded":"Planned")].filter(Boolean).join(" · "));
          saveText("creator-draft",[idea,tx("Script"),script,tx("Shot planner"),...rows,tx("Caption"),caption,tags].filter(Boolean).join("\n\n"));
        }}>{tx("Export full draft")}</Button>
      </div>}
      {file?.name==="creator-draft.txt"&&resultBox}
    </aside>
  </div>;
}
