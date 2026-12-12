import { useState } from "react";
import { Button, inputClass, useToolText } from "@platform/ui";
import { goals, ideas, industries, initialBrief, matchHooks, type Brief } from "./brief";
import { niches, platforms } from "./library";
import { Popup } from "./Reel";
import { Icon } from "./icons";

export function Finder({brief,close,apply}:{brief:Brief|null;close:()=>void;apply:(brief:Brief,idea:string)=>void}) {
  const tx=useToolText(), [b,put]=useState(brief??initialBrief);
  const [ready,set]=useState(false);
  const [index,select]=useState(0);
  const choice=(field:"niche"|"platform"|"goal",label:string,options:readonly string[]) =>
    <label className="min-w-0">{tx(label)}
      <select value={b[field]} className={inputClass} onChange={e=>put({...b,[field]:e.target.value})}>
        {options.map(v=><option key={v} value={v}>{tx(field==="niche"?niches[v as Brief["niche"]][0]:v)}</option>)}
      </select>
    </label>;
  return <Popup label={tx("Find hooks for my brand")} close={close}>
    <p className="text-sm text-muted-foreground">{tx("Your brief stays in this tab. We filter local examples and use your words in the draft.")}</p>
    {ready?<form className="space-y-4" onSubmit={e=>{e.preventDefault();apply(b,ideas(b,tx)[index]);}}>
      <p className="font-semibold" role="status">{tx("Choose a content idea")}</p>
      {ideas(b,tx).map((s,i)=><label key={i} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:checked]:border-primary has-[:checked]:bg-accent">
        <input className="mt-1 size-4 shrink-0 accent-primary" type="radio" name="idea" checked={index===i} onChange={()=>select(i)}/><bdi>{s}</bdi>
      </label>)}
      <div className="flex flex-wrap gap-2"><Button onClick={()=>set(false)}>{tx("Edit brief")}</Button>
        <Button type="submit" variant="primary">{tx("Show {count} hooks",{count:matchHooks(b,tx).length})}<Icon name="next"/></Button>
      </div>
    </form>:<form className="grid gap-4 text-sm font-medium sm:grid-cols-2" onSubmit={e=>{
      e.preventDefault();put({...b,audience:b.audience.trim(),product:b.product.trim()});set(true);
    }}>
      {choice("niche","Industry",industries)}
      {choice("platform","Platform",platforms)}
      {(["product","audience"] as const).map(k=><label key={k}>{tx(k==="product"?"Product or service":"Audience")}
        <input dir="auto" className={inputClass} value={b[k]} required maxLength={90} pattern=".*\S.*" autoComplete="off"
          placeholder={tx(k==="product"?"Reusable coffee cup":"Commuters")} onChange={e=>put({...b,[k]:e.target.value})}/>
      </label>)}
      {choice("goal","Objective",goals)}
      <Button className="self-end" type="submit" variant="primary">{tx("Find ideas")}<Icon name="next"/></Button>
    </form>}
  </Popup>;
}
