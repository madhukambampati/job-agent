import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, useToolText } from "@platform/ui";
import { Icon } from "./icons";
import { guide } from "./brief";
import type { Hook } from "./library";
import Art from "./Art";

export function Popup({label,close,children,portrait=false}:{label:string;close:()=>void;children:ReactNode;portrait?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null),tx=useToolText();
  useEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog aria-label={label} ref={ref} className={"ch-pop "+(portrait?"ch-portrait":"")} onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.currentTarget===e.target)close();}}>
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold">{label}</h3>
        <Button className="shrink-0" variant="ghost" aria-label={tx("Close")} onClick={close}><Icon name="close"/></Button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function Reel({item,line,close,create}:{item:Hook;line:string;close:()=>void;create:()=>void}) {
  const tx=useToolText();
  const [beat,seek]=useState(0);
  const [playing,play]=useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const info=guide(item,tx);
  const beats=[[tx("Hook"),line],[tx("Shot"),info.shot],[tx("Call to action"),info.cta]];
  useEffect(()=>{
    if (!playing) return;
    const pause=()=>{if(document.hidden)play(false);};
    const timer=setTimeout(()=>{if(beat===2)play(false);else seek(beat+1);},3200);
    document.addEventListener("visibilitychange",pause);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",pause);};
  },[beat,playing]);
  return <Popup label={tx("Reel preview")} close={close} portrait>
    <div className="ch-screen" data-play={playing}>
      <div className="ch-still" key={beat}><Art kind={item[1]} variant={beat}/></div>
      <div className="ch-lines">{beats.map(([name],i)=><button key={name} type="button" aria-pressed={i===beat} onClick={()=>{seek(i);play(false);}}>{name}</button>)}</div>
      <p dir="auto">{beats[beat][1]}</p>
      <Button onClick={()=>{if(!playing&&beat===2) seek(0);play(!playing);}}><Icon name={playing?"pause":"play"} fill/>{tx(playing?"Pause":beat===2?"Restart":"Play")}</Button>
    </div>
    <Button className="w-full" variant="primary" onClick={create}>{tx("Create script")}<Icon name="next"/></Button>
  </Popup>;
}
