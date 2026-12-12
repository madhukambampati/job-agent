import { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { FilePicker, decodeImage, loadFile, render } from "@platform/image-tools/ui";
import { imagesToPdf, openPdf, savePdf, type PdfImage } from "../engine";
import { edges, fullPage, scanBounds, turnCrop, type Crop, type Edge, type Turn } from "../engine/scan";
import { canvasToBlob } from "../browser/pdfjs";
import { PdfPreview, PdfResults, pdfBlob, type PdfResult } from "../components/pdf-list";
import { ScanCamera } from "./ScanCamera";

interface Scan { id: number; file: File; thumb: HTMLCanvasElement; rotation: Turn; crop: Crop }
const maxPages = 20, maxBytes = 100_000_000;
const opposite: Record<Edge,Edge> = {top:"bottom", right:"left", bottom:"top", left:"right"};
const labels: Record<Edge,string> = {top:"Crop top", right:"Crop right", bottom:"Crop bottom", left:"Crop left"};

async function photo(file: File, side: number, rotate: Turn) {
  const loaded = await loadFile(file);
  if (!loaded.info || !["jpeg","png","webp","heic","heif","avif","gif","bmp","tiff"].includes(loaded.kind)) throw new Error();
  const decoded = await decodeImage(loaded);
  try {
    return render(decoded, {
      background: "#fff",
      resize: {mode:"fit", width:side, height:side},
      transform:{rotate, flipHorizontal:false, flipVertical:false},
    }).canvas;
  } finally { decoded.close(); }
}

async function raster(item: Scan): Promise<PdfImage> {
  const source = await photo(item.file,2400,item.rotation);
  const {x,y,width,height} = scanBounds(source.width,source.height,item.crop);
  const sheet = document.createElement("canvas");
  sheet.width=width; sheet.height=height;
  sheet.getContext("2d")!.drawImage(source,x,y,width,height,0,0,width,height);
  source.width=source.height=0;
  const jpg = await canvasToBlob(sheet,"image/jpeg",0.92);
  sheet.width=sheet.height=0;
  if (!jpg.size || jpg.type !== "image/jpeg") throw new Error();
  return {bytes:new Uint8Array(await jpg.arrayBuffer()), kind:"jpeg", width, height};
}

function Sheet({ item }: { item: Scan }) {
  const tx = useToolText();
  const canvas=useRef<HTMLCanvasElement>(null);
  const {thumb,rotation,crop}=item;
  useEffect(() => {
    const el=canvas.current!;
    el.width=rotation%180 ? thumb.height : thumb.width;
    el.height=rotation%180 ? thumb.width : thumb.height;
    const c=el.getContext("2d")!;
    c.translate(el.width/2,el.height/2);
    c.rotate(rotation*Math.PI/180);
    c.drawImage(thumb,-thumb.width/2,-thumb.height/2);
  },[thumb,rotation]);
  return <div className="flex justify-center rounded-xl bg-muted p-3">
    <div className="relative inline-block max-w-full overflow-hidden rounded border bg-white shadow-sm">
      <canvas className="block h-auto max-h-96 max-w-full" ref={canvas} role="img" aria-label={tx("Page preview")} />
      <div aria-hidden style={{position:"absolute",left:crop.left+"%",top:crop.top+"%",right:crop.right+"%",bottom:crop.bottom+"%",boxShadow:"0 0 0 100vmax rgb(15 32 64 / 60%)"}} className="border-2 border-primary"/>
    </div>
  </div>;
}

export default function ScanDocument() {
  const tx = useToolText();
  const [items,setItems]=useState<Scan[]>([]);
  const [current,setCurrent]=useState(0);
  const [size,setSize]=useState<"a4"|"letter"|"fit">("a4");
  const [progress,setProgress]=useState("");
  const [error,setError]=useState("");
  const [results,setResults]=useState<PdfResult[]>([]);
  const serial=useRef(0), working=useRef(false), session=useRef(0);
  useEffect(()=>()=>{ ++session.current; },[]);
  const busy=!!progress, selected=items[current];
  const reset=()=>{ setItems([]);setCurrent(0);setResults([]);setError(""); };
  const change=(next: Scan[],index:number)=>{
    setResults([]);setError("");setItems(next);setCurrent(index);
  };
  const edit=(patch:Partial<Scan>)=>change(items.map((it,i)=>i===current ? {...it,...patch} : it),current);
  const move=(delta:number)=>{
    const target=current+delta;
    if(!selected || target<0 || target>=items.length) return;
    const copy=items.slice();
    copy.splice(current,1); copy.splice(target,0,selected);
    change(copy,target);
  };
  async function add(files:File[]) {
    if (!files.length || working.current) return;
    const all=[...items.map(i=>i.file),...files];
    if (all.length>maxPages || all.reduce((n,f)=>n+f.size,0)>maxBytes) {
      setError(tx("Up to 20 photos, 100 MB total. Each page is saved as JPEG at up to 2,400 pixels on its longest side."));
      return;
    }
    const id=session.current;
    working.current=true;setError("");
    const added:Scan[]=[];
    let fileName="";
    try {
      for(const file of files){
        fileName=file.name;
        setProgress(tx("Reading photo {page} of {pages}…",{page:added.length+1,pages:files.length}));
        const thumb=await photo(file,640,0);
        if(id!==session.current)return;
        added.push({id:++serial.current,thumb,file,rotation:0,crop:fullPage});
      }
      change([...items,...added],items.length);
    } catch {
      setError(tx("Could not read {name}. No new photos were added.",{name:fileName}));
    } finally { working.current=false; setProgress(""); }
  }
  async function create(){
    if(working.current || !items.length)return;
    const id=session.current;
    working.current=true;setError("");setResults([]);
    try {
      const photos:PdfImage[]=[];
      for(const item of items){
        setProgress(tx("Preparing page {page} of {pages}…",{page:photos.length+1,pages:items.length}));
        photos.push(await raster(item));
        if(id!==session.current)return;
      }
      setProgress(tx("Saving PDF…"));
      const bytes=await savePdf(await imagesToPdf(photos,{pageSize:size,orientation:"auto",margin:0}));
      if ((await openPdf(bytes)).getPageCount()!==items.length) throw new Error();
      setResults([{name:"scan.pdf",blob:pdfBlob(bytes),note:tx(items.length===1?"{count} page":"{count} pages",{count:items.length})+" · JPEG"}]);
    } catch { setError(tx("Could not create the PDF. Try fewer or smaller photos.")); }
    finally { working.current=false;setProgress(""); }
  }

  return <div className="space-y-4">
    <FilePicker label={tx("Choose photos")} accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,image/gif,image/bmp,image/tiff,.heic,.heif" hint={tx("Up to 20 photos, 100 MB total. Each page is saved as JPEG at up to 2,400 pixels on its longest side.")} onFiles={add} disabled={busy} />
    <ScanCamera onCapture={file=>void add([file])} disabled={busy || items.length>=maxPages}/>
    <p className="text-sm text-muted-foreground">{tx("These pages are images. Use PDF OCR to extract text.")} {tx("For animations and multi-page photos, only the first frame is used.")}</p>
    {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    {selected && <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-2">
      <legend className="sr-only">{tx("Edit pages")}</legend>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          {items.map((item,i)=><Button key={item.id} variant={i===current?"primary":"secondary"} aria-pressed={i===current} aria-label={tx("Page {page}",{page:i+1})} onClick={()=>setCurrent(i)}>{i+1}</Button>)}
        </div>
        <p className="break-all text-sm font-semibold"><bdi>{selected.file.name}</bdi></p>
        <Sheet item={selected} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={!current} onClick={()=>move(-1)}>{tx("Move earlier")}</Button>
          <Button disabled={current===items.length-1} onClick={()=>move(1)}>{tx("Move later")}</Button>
          <Button onClick={()=>change(items.filter(it=>it.id!==selected.id),Math.max(0,current-1))}>{tx("Remove page")}</Button>
        </div>
      </div>
      <div className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={()=>edit({rotation:((selected.rotation+90)%360) as Turn,crop:turnCrop(selected.crop)})}>{tx("Rotate clockwise")}</Button>
          <Button onClick={()=>edit({rotation:0,crop:fullPage})}>{tx("Reset page")}</Button>
        </div>
        {edges.map(edge=><Field key={edge} label={tx(labels[edge])+" · "+selected.crop[edge]+"%"}>
          {props=><input {...props} className="block h-11 w-full accent-primary" dir="ltr" type="range" value={selected.crop[edge]} min={0} max={95-selected.crop[opposite[edge]]} onChange={e=>edit({crop:{...selected.crop,[edge]:Number(e.target.value)}})} />}
        </Field>)}
        <Field label={tx("Page size")}>{props=><select {...props} className={inputClass} value={size} onChange={e=>{setSize(e.target.value as typeof size);setResults([]);}}>
          <option value="a4">A4</option><option value="letter">{tx("US Letter")}</option><option value="fit">{tx("Same as each image")}</option>
        </select>}</Field>
        <Button variant="primary" onClick={create}>{tx("Create PDF")}</Button>
      </div>
    </fieldset>}
    {busy && <p role="status">{progress}</p>}
    <PdfResults busy={busy} results={results} onRestart={reset} zipName="scan.zip" />
    {results[0] && <PdfPreview blob={results[0].blob} />}
  </div>;
}
