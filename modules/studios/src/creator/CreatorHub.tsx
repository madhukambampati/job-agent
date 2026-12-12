import { useRef, useState } from "react";
import { useLocale } from "@platform/i18n/react";
import { Button, inputClass, OutputFile, SendTo, useToolText } from "@platform/ui";
import { Calendar, usePlanner } from "./Calendar";
import { Prompter } from "./Prompter";
import { hooks, scripts, platforms, formats, niches, type Niche } from "./library";
import { filterHooks, today } from "./model";

const steps = ["Hook library", "Content ideas", "Script builder", "Captions", "Storyboard", "Teleprompter", "Content calendar"] as const;
type Step = typeof steps[number];
const keys = Object.keys(niches) as Niche[];
const scriptFields = ["Hook", "Context", "Main content", "Call to action"] as const;
const directions = ["Close-up", "Wide shot", "Overhead", "Screen recording", "Talking head"];
const field = "min-w-0 space-y-1 text-sm font-medium";
const card = "min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-5";
const shot = (voice = "") => ({ voice, type: directions[0]!, duration: "5", onscreen: "", visual: "", done: false });
const buttons = "flex flex-wrap items-center gap-2";
const topicTitle = (k: Niche) => niches[k][0];

export default function CreatorHub() {
  const tx = useToolText(), { locale } = useLocale();
  const [step, setStep] = useState<Step>("Hook library");
  const heading = useRef<HTMLHeadingElement>(null);
  const store = usePlanner();
  const { plan, remember, change, storageWarning } = store;
  const [query, search] = useState(""), [starred, filterStars] = useState(false);
  const [filters, setFilters] = useState(["","","",""]);
  const [niche, setNiche] = useState<Niche>("creator");
  const [parts, setParts] = useState(["","","",""]);
  const [idea, setIdea] = useState(""), [caption, setCaption] = useState("");
  const [type, choose] = useState(0), [pageSize, more] = useState(6);
  const [day] = useState(() => Math.floor(Date.parse(today()) / 86400000));
  const [format, setFormat] = useState<number>(day % formats.length);
  const [shots, setShots] = useState([shot()]);
  const [voiceMode, setVoiceMode] = useState(false);
  const [message, say] = useState("");
  const [file, output] = useState<File | null>(null);
  const [tags, setTags] = useState("");
  const [selected, select] = useState("");
  const [customized, customize] = useState<Record<string,string>>({});
  const script = parts.filter(p => p.trim()).join("\n\n");
  const template = scripts[type]!;
  const collection = filterHooks(query, filters, starred ? plan.stars : null, tx);
  const choices = [keys, [...new Set(hooks.map(h => h[2]))], [...new Set(hooks.map(h => h[3]))], platforms];
  const labels = ["Niche", "Tone", "Objective", "Platform"];
  const clearFor = (s: string) => !s.trim() || window.confirm(tx("Replace the current text?"));
  const goto = (next: Step) => {
    setVoiceMode(step === "Storyboard" && shots.some(s => s.voice.trim())); say(""); output(null); setStep(next);
    requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({block:"start"}); });
  };
  const copy = async (s: string) => {
    try { await navigator.clipboard.writeText(s); say("Copied."); }
    catch { say("Copy was unavailable. Select the text and copy it manually."); }
  };
  function changePart(i: number, v: string) {
    setParts(prev => prev.map((x,j) => j === i ? v : x)); output(null);
  }
  function editShot(i: number, patch: Partial<ReturnType<typeof shot>>) {
    setShots(s => s.map((x,j) => j === i ? {...x, ...patch} : x)); output(null);
  }
  function saveText(name: string, content: string) {
    output(new File([content], name + ".txt", { type: "text/plain" }));
  }
  const exportBox = file && <div className="space-y-3"><OutputFile name={file.name} blob={file} /><SendTo files={[file]} /></div>;
  const nicheChoice = <label className={field}>{tx("Niche")}<select className={inputClass} value={niche} onChange={e => setNiche(e.target.value as Niche)}>
    {keys.map(k => <option key={k} value={k}>{tx(topicTitle(k))}</option>)}
  </select></label>;
  const durationOK = shots.every(s => /^\d{1,3}$/.test(s.duration) && +s.duration > 0 && +s.duration <= 600);
  return <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
    <nav aria-label={tx("Creator workspace")} className="grid grid-cols-2 gap-1 rounded-2xl border bg-card p-1 sm:grid-cols-4 xl:grid-cols-7">
      {steps.map(name => <Button key={name} aria-current={step === name ? "page" : undefined} variant={step === name ? "primary" : "ghost"} className="min-w-0 [overflow-wrap:anywhere]" onClick={() => goto(name)}>{tx(name)}</Button>)}
    </nav>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-2xl font-semibold tracking-tight">{tx(step)}</h2>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm"><input className="size-5 shrink-0 accent-[var(--primary)]" type="checkbox" checked={remember} onChange={e => {
        if (!e.target.checked && !confirm(tx("Delete the device copy? Your calendar and favorites stay open until you leave."))) return;
        change(plan, e.target.checked);
      }} />{tx("Keep calendar and favorites on this device")}</label>
    </div>
    {storageWarning && <p role="alert" className="text-destructive">{tx(storageWarning)}</p>}
    <p className="text-sm text-muted-foreground">{tx("Draft scripts and shots stay in this page only. Download them before leaving.")}</p>
    {step === "Hook library" && <>
      <div className={card}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={field+" sm:col-span-2 lg:col-span-4"}>{tx("Search hooks")}<input type="search" className={inputClass} value={query} onChange={e => { search(e.target.value); more(6); }} /></label>
          {choices.map((values,i) => <label key={labels[i]} className={field}>{tx(labels[i]!)}<select className={inputClass} value={filters[i]} onChange={e => { setFilters(filters.map((s,j) => i === j ? e.target.value : s)); more(6); }}>
            <option value="">{tx("All")}</option>{values.map(s => <option value={s} key={s}>{tx(i ? s : topicTitle(s as Niche))}</option>)}
          </select></label>)}
        </div>
        <div className={buttons}><Button aria-pressed={starred} onClick={() => filterStars(!starred)}>{starred ? tx("Show all hooks") : tx("Favorites only")}</Button>
          <Button variant="ghost" onClick={() => { setFilters(["","","",""]); search(""); filterStars(false); more(6); }}>{tx("Clear filters")}</Button>
          <p className="ms-auto text-sm text-muted-foreground" role="status">{tx("{count} hooks", { count:collection.length })}</p></div>
      </div>
      {locale !== "en" && <p className="text-sm text-muted-foreground">{tx("Some examples are in English. You can edit them in any language.")}</p>}
      {!collection.length && <p>{tx("No matching hooks. Try a different topic or clear the filters.")}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {collection.slice(0,pageSize).map(([id,key,tone,objective,,line]) => {
          const active = selected === id, favorite = plan.stars.includes(id), text = customized[id] ?? tx(line);
          return <li key={id} className={card+" flex flex-col"}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-primary">{tx(topicTitle(key))} · {tx(tone)}</p>
              <Button aria-label={tx("{action}: {name}",{action:tx("Favorite"),name:tx(line)})} variant="ghost" aria-pressed={favorite} onClick={() => change({ ...plan, stars: favorite ? plan.stars.filter(s => s !== id) : [...plan.stars,id] })}><span aria-hidden className="text-xl text-primary">{favorite ? "★" : "☆"}</span></Button>
            </div>
            {active ? <label className={field}>{tx("Customize hook")}<textarea dir="auto" rows={4} maxLength={1000} className={inputClass} value={text} onChange={e => customize({...customized,[id]:e.target.value})} /></label> :
              <p dir="auto" className="flex-1 text-lg font-semibold leading-snug">{text}</p>}
            <p className="text-sm text-muted-foreground">{tx(objective)}</p>
            <div className={buttons}>
              <Button variant="primary" disabled={!text.trim()} onClick={() => {
                if (!clearFor(parts[0]!)) return;
                setNiche(key); changePart(0,text); goto("Script builder");
              }}>{tx("Use hook")}</Button>
              {!active && <Button onClick={() => { select(id); }}>{tx("Customize")}</Button>}
              <Button variant="ghost" disabled={!text.trim()} onClick={() => void copy(text)}>{tx("Copy")}</Button>
            </div>
          </li>;
        })}
      </ul>
      {collection.length > pageSize && <Button onClick={() => more(n => n + 6)}>{tx("Show more")}</Button>}
    </>}
    {step === "Content ideas" && <div className={card}>
      {nicheChoice}
      <h3 className="text-lg font-semibold">{tx("Today’s idea")} · {tx(formats[format]!)}</h3>
      <p dir="auto">{tx(niches[niche][2])}</p>
      <div className={buttons}>
        <Button onClick={() => setFormat((format+1)%formats.length)}>{tx("Next format")}</Button>
        <Button onClick={() => { if (clearFor(idea)) setIdea(tx(formats[format]!)+" — "+tx(niches[niche][2])); }}>{tx("Customize idea")}</Button>
      </div>
      <label className="block text-sm">{tx("Your idea")}<textarea className={inputClass} dir="auto" value={idea} rows={3} maxLength={360} onChange={e => setIdea(e.target.value)} /></label>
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
            setShots(parts.filter(v => v.trim()).map(v => shot(v))); goto("Storyboard");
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
      <Button onClick={() => { if (clearFor(tags)) { setTags(niches[niche][1]); output(null); } }}>{tx("Use suggested tags")}</Button>
      <label className="block">{tx("Hashtags")}<input dir="auto" className={inputClass} maxLength={500} value={tags} onChange={e => { setTags(e.target.value); output(null); }} /></label>
      <div className={buttons}><Button disabled={!(caption+tags).trim()} onClick={() => void copy([caption,tags].join("\n").trim())}>{tx("Copy")}</Button><Button disabled={!(caption+tags).trim()} onClick={() => saveText("caption",[caption,tags].join("\n").trim())}>{tx("Export caption")}</Button></div>
      {exportBox}
    </div>}
    {step === "Storyboard" && <div className="space-y-4">
      <p role="status" className="font-semibold">{durationOK ? tx("{done} of {total} recorded · {seconds} seconds", {done:shots.filter(s => s.done).length,total:shots.length,seconds:shots.reduce((n,s) => n+Number(s.duration),0)}) : tx("Enter 1 to 600 whole seconds for each scene.")}</p>
      {shots.map((s,i) => <fieldset className={card} key={i}>
        <legend className="px-2 font-semibold">{tx("Scene {number}", { number:i+1 })}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>{tx("Shot type")}<select className={inputClass} value={s.type} onChange={e => editShot(i,{type:e.target.value})}>{directions.map(d => <option key={d} value={d}>{tx(d)}</option>)}</select></label>
          <label className={field}>{tx("Seconds")}<input className={inputClass} inputMode="numeric" maxLength={3} value={s.duration} aria-invalid={!/^\d{1,3}$/.test(s.duration) || +s.duration < 1 || +s.duration > 600} onChange={e => editShot(i,{duration:e.target.value})} /></label>
          {([["voice","Voice-over"],["onscreen","On-screen text"],["visual","Visual requirements"]] as const).map(([key,name]) => <label key={key} className={field}>{tx(name)}<textarea dir="auto" className={inputClass} rows={3} maxLength={5000} value={s[key]} onChange={e => editShot(i,{[key]:e.target.value})}/></label>)}
          <div className={buttons}><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={s.done} onChange={e => editShot(i,{done:e.target.checked})} />{tx("Recorded")}</label>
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
    {step === "Teleprompter" && <>
      <div className={buttons}>
        <Button aria-pressed={!voiceMode} onClick={() => setVoiceMode(false)}>{tx("Script")}</Button>
        <Button disabled={!shots.some(s => s.voice.trim())} aria-pressed={voiceMode} onClick={() => setVoiceMode(true)}>{tx("Voice-over")}</Button>
      </div>
      <Prompter key={voiceMode ? "shots" : "script"} text={voiceMode ? shots.map(s => s.voice).join("\n\n").trim() : script} edit={() => goto(voiceMode ? "Storyboard" : "Script builder")} />
    </>}
    <div hidden={step !== "Content calendar"}><Calendar store={store} idea={idea || parts[0]!} /></div>
    <p role="status" className="text-sm font-medium">{tx(message)}</p>
    <aside className="space-y-3 rounded-2xl border bg-accent p-5 text-accent-foreground">
      <h3 className="font-semibold">{tx("Record, edit and design")}</h3>
      <p className="text-sm">{tx("Open another tool in a new tab to keep this draft here. Use Video Studio for the edit and the Video thumbnail template in Design Studio for the cover.")}</p>
      <div className={buttons}>{[["/voice-recorder","Voice Recorder"],["/screen-recorder","Screen Recorder"],["/video-studio","Video Studio"],["/design-studio","Design Studio"]].map(([href,name]) =>
        <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-primary hover:underline">{tx(name!)} <span className="ms-2" aria-hidden>↗</span></a>)}</div>
    </aside>
  </div>;
}
