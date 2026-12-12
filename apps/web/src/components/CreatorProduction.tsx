import { lazy, Suspense, useRef, useState } from "react";
import { Button, StudioInput, useToolText } from "@platform/ui";

const Record = lazy(()=>import("@platform/media/screen-recorder"));
const Edit = lazy(()=>import("@platform/video/studio"));
const Design = lazy(()=>import("@platform/studios/design"));
const Photo = lazy(()=>import("@platform/studios/photo"));
const labels=["Record","Video Studio","Design Studio","Photo Studio"];

export default function Production({script,onCaptions}:{script:string;onCaptions:()=>void}) {
  const tx=useToolText();
  const [stage,choose]=useState(0);
  const [take,save]=useState<File>();
  const [frame,capture]=useState<File>();
  const title=useRef<HTMLHeadingElement>(null);
  function open(index:number,file?:File){
    if(index===stage || !confirm(tx("Switch tools? Download any other takes or edits you want to keep first.")))return;
    if(file) {
      if(index===1)save(file);
      else capture(file);
    }
    choose(index);
    requestAnimationFrame(()=>{title.current?.focus({preventScroll:true});title.current?.scrollIntoView({block:"start"});});
  }
  return <section className="min-w-0 space-y-4">
    <h3 className="scroll-mt-40 text-lg font-semibold" tabIndex={-1} ref={title}>{tx(labels[stage])}</h3>
    <div className="flex flex-wrap gap-2">
      {labels.map((label,i)=><Button key={label} aria-pressed={stage===i} variant={stage===i?"primary":"secondary"} onClick={()=>open(i)}>{tx(label)}</Button>)}
      <Button onClick={onCaptions}>{tx("Captions")}</Button>
    </div>
    {stage===0&&script&&<details className="rounded-xl border bg-card p-4" open><summary className="cursor-pointer font-semibold">{tx("Script")}</summary>
      <p dir="auto" className="mt-3 max-h-56 overflow-auto whitespace-pre-line text-xl leading-relaxed" tabIndex={0}>{script}</p>
    </details>}
    {stage===1&&<p className="text-sm">{tx("Pause on a frame to start a thumbnail at preview resolution.")}</p>}
    <Suspense fallback={<p role="status">{tx("Loading…")}</p>}>
      <StudioInput key={stage} from={tx("Creator Hub")} file={stage===0?undefined:stage===1?take:frame}>
        {stage===0?<Record onEdit={file=>open(1,file)}/>:stage===1?<Edit onFrame={file=>open(2,file)}/>:stage===2?<Design/>:<Photo/>}
      </StudioInput>
    </Suspense>
  </section>;
}
