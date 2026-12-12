import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { canvasToBlob, renderPage } from "../browser/pdfjs";
import { outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfItem, type PdfResult } from "../components/pdf-list";
import { openPdf, savePdf } from "../engine";
import { addMark, bound, fitMark } from "../engine/sign";

type Point = [number, number];
const ink = "#0F2040";
const markWidth = 960, markHeight = 300;

function drawMark(canvas: HTMLCanvasElement, typed: string, strokes: Point[][]) {
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.lineWidth = 6;
  c.strokeStyle = c.fillStyle = ink;
  c.lineCap = c.lineJoin = "round";
  if (typed) {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.direction = /[\u0590-\u08ff]/.test(typed) ? "rtl" : "ltr";
    c.font = "italic 134px Georgia, serif";
    c.fillText(typed, markWidth / 2, markHeight / 2, markWidth - 72);
  } else {
    for (const stroke of strokes) {
      c.beginPath();
      for (const [x,y] of stroke) c.lineTo(x,y);
      c.stroke();
    }
  }
}

function Editor({ item, busy, setBusy, reset }: { item: PdfItem; busy: boolean; setBusy: (b: boolean) => void; reset: () => void }) {
  const tx = useToolText();
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [name, setName] = useState("");
  const [drawing, setDrawing] = useState<Point[][]>([]);
  const active = useRef<{ id: number; points: Point[] } | null>(null);
  const pad = useRef<HTMLCanvasElement>(null), overlay = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(0);
  const [failedPreview, setFailedPreview] = useState(false);
  const [x, setX] = useState(70), [y, setY] = useState(80), [size, setSize] = useState(32);
  const [error, setError] = useState(false);
  const [results, setResults] = useState<PdfResult[]>([]);
  const ready = mode === "type" ? !!name.trim() : drawing.length > 0;
  const box = fitMark(ratio || 1, markWidth / markHeight, x / 100, y / 100, size / 100);
  const invalidate = () => { setResults([]); setError(false); };

  useEffect(() => {
    let alive = true;
    const doc = item.view!;
    async function paint() {
      const page = await doc.getPage(index + 1);
      const vp = page.getViewport({ scale: 1 });
      const edge = Math.max(vp.width, vp.height);
      if (Math.min(vp.width, vp.height) / edge < 0.01) throw new Error();
      const { canvas } = await renderPage(doc, index, 72 * 1400 / edge);
      if (alive && preview.current) {
        const el = preview.current;
        el.width = canvas.width; el.height = canvas.height;
        el.getContext("2d")!.drawImage(canvas, 0, 0);
        setRatio(vp.width / vp.height);
      }
      canvas.width = canvas.height = 0;
    }
    void paint().catch(() => { if (alive) setFailedPreview(true); });
    return () => { alive = false; };
  }, [item.view, index]);

  useEffect(() => {
    const text = mode === "type" ? name.trim() : "";
    const strokes = mode === "draw" ? drawing : [];
    if (pad.current) drawMark(pad.current, text, strokes);
    if (overlay.current) drawMark(overlay.current, text, strokes);
  }, [mode, name, drawing]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [bound((e.clientX-r.left)/r.width,1)*markWidth, bound((e.clientY-r.top)/r.height,1)*markHeight];
  };
  async function save() {
    if (!ready || !ratio || busy) return;
    setBusy(true); invalidate();
    try {
      const el = overlay.current!;
      const pixels = el.getContext("2d")!.getImageData(0,0,markWidth,markHeight).data;
      if (!pixels.some((v,i) => i % 4 === 3 && v > 0)) throw new Error();
      const png = new Uint8Array(await (await canvasToBlob(el, "image/png")).arrayBuffer());
      const doc = await openPdf(item.bytes!, item.password);
      await addMark(doc, index, png, box);
      const bytes = await savePdf(doc);
      if ((await openPdf(bytes)).getPageCount() !== item.pages) throw new Error();
      setResults([{ name: outName(item.file.name, "-signed"), blob: pdfBlob(bytes), note: tx("Signature added to page {page} of {pages}.", {page: index + 1, pages: item.pages!}) }]);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return <>
    <fieldset disabled={busy} className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
      <legend className="sr-only">{tx("Signature")}</legend>
      <div className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap gap-2">
          {(["type","draw"] as const).map(m => <Button key={m} variant={m === mode ? "primary" : "secondary"} aria-pressed={m === mode} onClick={() => { setMode(m); invalidate(); }}>{tx(m === "type" ? "Type name" : "Draw signature")}</Button>)}
        </div>
        {mode === "type" && <Field label={tx("Your name")}>{props => <input {...props} className={inputClass} dir="auto" maxLength={64} autoComplete="off" spellCheck={false} value={name} onChange={e => { setName(e.target.value); invalidate(); }} />}</Field>}
        <canvas ref={pad} aria-label={tx("Signature")} role="img" width={markWidth} height={markHeight} className={"w-full rounded-xl border bg-white " + (mode === "draw" ? "touch-none cursor-crosshair" : "")}
          onPointerDown={e => {
            if (mode !== "draw" || busy || !e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            active.current = { id:e.pointerId, points:[point(e)] };
            invalidate();
          }}
          onPointerMove={e => {
            const path = active.current;
            if (!path || e.pointerId !== path.id) return;
            const next = point(e), prev = path.points.at(-1)!;
            const c = e.currentTarget.getContext("2d")!;
            c.beginPath(); c.moveTo(...prev); c.lineTo(...next); c.stroke();
            path.points.push(next);
          }}
          onLostPointerCapture={e => {
            const path = active.current;
            if (path?.id === e.pointerId) {
              active.current = null;
              if (path.points.length > 1) setDrawing(old => [...old,path.points]);
            }
          }} />
        {mode === "draw" && <div className="flex flex-wrap gap-2">
          <Button disabled={!drawing.length} onClick={() => { setDrawing(drawing.slice(0,-1)); invalidate(); }}>{tx("Undo")}</Button>
          <Button disabled={!drawing.length} onClick={() => { setDrawing([]); invalidate(); }}>{tx("Clear")}</Button>
        </div>}
        <Field label={tx("Page")}>{p => <select {...p} className={inputClass} value={index} onChange={e => { setIndex(Number(e.target.value)); setRatio(0); setFailedPreview(false); invalidate(); }}>
          {Array.from({length:item.pages!}, (_,i) => <option value={i} key={i}>{tx("{page} of {pages}", {page:i+1,pages:item.pages!})}</option>)}
        </select>}</Field>
        {([["Signature width",size,setSize,8,80],["Horizontal position",x,setX,0,100],["Vertical position",y,setY,0,100]] as const).map(([label,value,set,min,max]) =>
          <Field key={label} label={tx(label) + " · " + value + "%"}>{p => <input {...p} dir="ltr" type="range" className="block h-11 w-full accent-primary" value={value} min={min} max={max} onChange={e => { set(Number(e.target.value)); invalidate(); }} />}</Field>)}
      </div>
      <div className="min-w-0 space-y-3">
        <p className="text-sm">{tx("Tap the page to place your signature, or use the sliders.")}</p>
        {!ratio && <p role="status">{tx(failedPreview ? "Could not preview this page. Try another page." : "Opening preview…")}</p>}
        <button type="button" dir="ltr" className="relative block w-full cursor-crosshair border bg-white focus-visible:outline-2 focus-visible:outline-primary" hidden={!ratio} aria-label={tx("Place signature")} onClick={e => {
          const r=e.currentTarget.getBoundingClientRect();
          setX(e.detail ? Math.round(100*(e.clientX-r.left)/r.width) : 50);
          setY(e.detail ? Math.round(100*(e.clientY-r.top)/r.height) : 50);
          invalidate();
        }}>
          <canvas className="block w-full" ref={preview} />
          <canvas aria-hidden="true" ref={overlay} width={markWidth} height={markHeight} className="pointer-events-none absolute" style={{ left: box.x*100+"%", top:box.y*100+"%", width:box.width*100+"%", height:box.height*100+"%" }} />
        </button>
        <Button variant="primary" disabled={!ready || !ratio || busy} onClick={save}>{tx(busy ? "Saving PDF…" : "Save signed PDF")}</Button>
      </div>
    </fieldset>
    <PdfResults results={results} zipName="signed.zip" onRestart={reset} busy={busy} error={error ? tx("Could not save this PDF. Check the page and signature, then try again.") : null} />
  </>;
}

export default function SignPdf() {
  const tx = useToolText(), list = usePdfList(false);
  const [busy,setBusy] = useState(false);
  const item = list.ready[0];
  return <div className="space-y-4">
    <p className="rounded-xl bg-accent p-3 text-sm">{tx("Sign only with permission.")} {tx("This adds a visible mark only. It does not verify identity or create a digital certificate.")}</p>
    <PdfPicker multiple={false} label={tx("Choose a PDF")} onFiles={list.add} disabled={busy} />
    <PdfFileList list={list} disabled={busy} />
    {item && <Editor key={item.id} item={item} busy={busy} setBusy={setBusy} reset={list.clear} />}
  </div>;
}
