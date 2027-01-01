import { beginToolOperation } from "@platform/core";
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfItem, type PdfResult } from "../components/pdf-list";
import { MAX_PAGES, openPdf, savePdf } from "../engine";
import { addMark, bound, fitMark } from "../engine/sign";
import SignaturePages, { type Position } from "./SignaturePages";
import { loadSignatureFonts, prepareOfflineStyles, signatureFonts } from "./signature-fonts";

type Point = [number, number];
const ink = "#0F2040";
const markWidth = 960, markHeight = 300;

const styles = ["Classic", "Flourish", "Handwritten", "Bold script"] as const;
const usesFallback = (name: string) => /[^\u0020-\u00ff\u2010-\u201f]/u.test(name);

function drawMark(canvas: HTMLCanvasElement, typed: string, strokes: Point[][], style: number) {
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.lineWidth = 6;
  c.strokeStyle = c.fillStyle = ink;
  c.lineCap = c.lineJoin = "round";
  if (typed) {
    c.save();
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.direction = /[\u0590-\u08ff]/.test(typed) ? "rtl" : "ltr";
    c.font = style === 0 ? "italic 180px Georgia, serif" : '180px "' + signatureFonts[style - 1] + '", cursive, sans-serif';
    // Size to actual ink, including flourishes and descenders outside the advance width.
    const m = c.measureText(typed);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const scale = Math.min(1.4, (markWidth - 48) / Math.max(1, w), (markHeight - 36) / Math.max(1, h));
    c.translate(markWidth / 2, markHeight / 2);
    c.scale(scale, scale);
    c.fillText(typed, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    c.restore();
  } else {
    for (const stroke of strokes) {
      c.beginPath();
      for (const [x,y] of stroke) c.lineTo(x,y);
      c.stroke();
    }
  }
}

const StylePicker = memo(function StylePicker({ name, style, loaded, choose }: {
  name: string; style: number; loaded: boolean[] | null; choose: (value: number) => void;
}) {
  const tx = useToolText();
  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-xs font-semibold">{tx("Signature style")}</legend>
    <div className="grid grid-cols-2 gap-2">
      {styles.map((label, i) => {
        const available = !i || loaded?.[i - 1];
        return <button key={label} type="button" data-sign-style={i} disabled={!available} aria-pressed={style === i}
          className={"relative flex min-w-0 flex-col items-center rounded-xl border p-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 " +
            (style === i ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted")}
          onClick={() => choose(i)}>
          <canvas aria-hidden="true" className="mb-1.5 w-full rounded-lg bg-white" width={markWidth} height={markHeight}
            ref={el => { if (el && available) drawMark(el, name.trim() || "Aa", [], i); }} />
          <span>{style === i && <span aria-hidden="true">✓ </span>}{tx(label)}</span>
        </button>;
      })}
    </div>
    {!loaded && <p role="status" className="text-xs">{tx("Loading styles…")}</p>}
    {loaded?.includes(false) && <p role="status" className="text-xs">{tx("Some styles are unavailable. You can still type or draw.")}</p>}
    {usesFallback(name) && <p className="text-xs">{tx("Some letters use your device font.")}</p>}
  </fieldset>;
});

function Editor({ item, busy, setBusy, reset }: {
  item: PdfItem; busy: boolean; setBusy: (b: boolean) => void; reset: () => void;
}) {
  const tx = useToolText();
  const [fonts, setFonts] = useState<boolean[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadSignatureFonts().then(loaded => { if (live) setFonts(loaded); });
    return () => { live = false; };
  }, []);
  const pageId = useId();
  const [position, setPosition] = useState<Position>({index: 0, x: 70, y: 80});
  const { index, x, y } = position;
  const [preview, setPreview] = useState<{ index: number; ratio: number } | null>(null);
  const ratio = preview?.index === index ? preview.ratio : 0;
  const [reveal, setReveal] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [drawingStroke, setDrawingStroke] = useState(false);
  const [style, setStyle] = useState(0);
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [name, setName] = useState("");
  const [drawing, setDrawing] = useState<Point[][]>([]);
  const active = useRef<{ id: number; points: Point[] } | null>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(32);
  const [error, setError] = useState(false);
  const [results, setResults] = useState<PdfResult[]>([]);
  // Saved previews stay read-only until the user explicitly starts a new edit.
  const [locked, setLocked] = useState(false);
  const ready = mode === "type" ? !!name.trim() : drawing.length > 0;
  const box = fitMark(ratio || 1, markWidth / markHeight, x / 100, y / 100, size / 100);
  const invalidate = useCallback(() => { setResults(old => old.length ? [] : old); setError(false); }, []);
  const chooseStyle = useCallback((i: number) => { setStyle(i); invalidate(); }, [invalidate]);

  const move = (next: Position) => { setPosition(next); invalidate(); };
  const options = useMemo(() => Array.from({length: item.pages!}, (_, i) =>
    <option key={i} value={i}>{tx("{page} of {pages}", { page:i + 1, pages:item.pages! })}</option>
  ), [item.pages, tx]);

  const paint = useCallback((el: HTMLCanvasElement | null) => {
    if (el) drawMark(el, mode === "type" ? name.trim() : "", mode === "draw" ? drawing : [], style);
  }, [mode, name, drawing, style]);
  useEffect(() => { paint(pad.current); }, [paint]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [bound((e.clientX-r.left)/r.width,1)*markWidth, bound((e.clientY-r.top)/r.height,1)*markHeight];
  };
  const unsaved = !locked && (ready || drawingStroke);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const canSave = !locked && ready && ratio > 0 && !busy && !dragging && !drawingStroke;
  async function save() {
    if (!canSave) return;
    const operation = beginToolOperation();
    setBusy(true); invalidate();
    try {
      const el = pad.current!;
      const pixels = el.getContext("2d")!.getImageData(0,0,markWidth,markHeight).data;
      if (!pixels.some((v,i) => i % 4 === 3 && v > 0)) throw new Error();
      // Not toBlob: Chromium leaves that for idle time, which can take over 6 seconds. This picture is small.
      const png = Uint8Array.from(atob(el.toDataURL("image/png").split(",")[1]!), c => c.charCodeAt(0));
      const doc = await openPdf(item.bytes!, item.password);
      await addMark(doc, index, png, box);
      const bytes = await savePdf(doc);
      if ((await openPdf(bytes)).getPageCount() !== item.pages) throw new Error();
      setLocked(true);
      setResults([{ operation, name: outName(item.file.name, "-signed"), blob: pdfBlob(bytes), note: tx("Signature added to page {page} of {pages}.", {page: index + 1, pages: item.pages!}) }]);
    } catch { operation.failure(); setError(true); }
    finally { setBusy(false); }
  }

  return <>
    <fieldset disabled={busy} className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)]">
      <legend className="sr-only">{tx("Signature")}</legend>
      <fieldset disabled={locked} className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
        <legend className="sr-only">{tx("Signature")}</legend>
        <div className="flex flex-wrap gap-2">
          {(["type","draw"] as const).map(m => <Button key={m} variant={m === mode ? "primary" : "secondary"} aria-pressed={m === mode} onClick={() => { setMode(m); invalidate(); }}>{tx(m === "type" ? "Type name" : "Draw signature")}</Button>)}
        </div>
        <p className="text-xs text-muted-foreground">{tx("Add one signature per copy. Type or draw it here. Signature images are not supported.")}</p>
        {mode === "type" && <Field label={tx("Your name")}>{props => <input {...props} className={inputClass} dir="auto" maxLength={64} autoComplete="off" spellCheck={false} value={name} onChange={e => { setName(e.target.value); invalidate(); }} />}</Field>}
        {mode === "type" && <StylePicker name={name} style={style} loaded={fonts} choose={chooseStyle} />}
        <canvas hidden={mode !== "draw"} ref={pad} aria-label={tx("Signature")} role="img" width={markWidth} height={markHeight} className={"w-full rounded-xl border bg-white " + (mode === "draw" && !locked ? "touch-none cursor-crosshair" : "")}
          onPointerDown={e => {
            if (locked || mode !== "draw" || busy || !e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrawingStroke(true);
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
              setDrawingStroke(false);
              if (path.points.length > 1) setDrawing(old => [...old,path.points]);
            }
          }} />
        {mode === "draw" && <div className="flex flex-wrap gap-2">
          <Button disabled={!drawing.length} onClick={() => { setDrawing(drawing.slice(0,-1)); invalidate(); }}>{tx("Undo")}</Button>
          <Button disabled={!drawing.length} onClick={() => { setDrawing([]); invalidate(); }}>{tx("Clear")}</Button>
        </div>}
        {(["Signature width", "Horizontal position", "Vertical position"] as const).map((label, i) => {
          const value = [size, Math.round(x), Math.round(y)][i];
          return <Field key={label} label={tx(label) + " · " + value + "%"}>{p =>
            <input {...p} dir="ltr" type="range" className="block h-11 w-full accent-primary" value={value}
              min={i ? 0 : 8} max={i ? 100 : 80} onChange={e => {
                const n = Number(e.target.value);
                if (!i) { setSize(n); invalidate(); }
                else move({ ...position, [i === 1 ? "x" : "y"]: n });
              }} />}
          </Field>;
        })}
      </fieldset>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <label htmlFor={pageId}>{tx("Page")}</label>
            <span className="relative">
              {/* The native iOS menu ignores min-height. Keep the real picker and draw its arrow separately. */}
              <select id={pageId} disabled={locked} className={inputClass + " !w-auto h-11 appearance-none !pe-8"} value={index} onChange={e => {
                move({ ...position, index: Number(e.target.value) });
                setReveal(n => n + 1);
              }}>{options}</select>
              <svg aria-hidden="true" className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2" viewBox="0 0 16 16">
                <path d="m3 6 5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.5" />
              </svg>
            </span>
          </div>
          {ready && <Button variant="secondary" onClick={() => setReveal(n => n + 1)}>{tx("Show signature")}</Button>}
        </div>
        <p className="text-sm">{locked ? tx("Signature locked. Download your signed PDF below.") : tx("Tap another page to keep the same position. Tap again to place your signature, or drag it to the edge to scroll.")}</p>
        <SignaturePages doc={item.view!} position={position} width={size} aspect={markWidth / markHeight}
          move={move} busy={busy} locked={locked} setDragging={setDragging} preview={preview} report={setPreview} reveal={reveal}>
          {ready && <canvas data-sign-mark="" ref={paint} width={markWidth} height={markHeight}
            className="block h-full w-full" aria-hidden="true" />}
        </SignaturePages>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {locked
            ? <Button variant="secondary" onClick={() => { invalidate(); setLocked(false); setReveal(n => n + 1); }}>{tx("Edit signature")}</Button>
            : <Button variant="primary" disabled={!canSave} onClick={save}>{tx(busy ? "Saving PDF…" : "Save signed PDF")}</Button>}
          <span className="text-sm" role="status">{tx("Page {page} of {pages}", { page:index + 1, pages:item.pages! })}</span>
        </div>
      </div>
    </fieldset>
    <PdfResults results={results} zipName="signed.zip" onRestart={reset} busy={busy} error={error ? tx("Could not save this PDF. Check the page and signature, then try again.") : null} />
  </>;
}

export default function SignPdf() {
  const tx = useToolText(), list = usePdfList(false, "sign");
  const [busy,setBusy] = useState(false);
  useEffect(prepareOfflineStyles, []);
  const item = list.ready[0];
  return <div className="space-y-4">
    <PdfPicker multiple={false} label={tx("Choose a PDF")} onFiles={list.add} disabled={busy} />
    <PdfFileList list={list} disabled={busy} />
    {item && (item.pages! > MAX_PAGES
      ? <p role="alert">{tx("This PDF has {count} pages. The limit is {max}.", { count: item.pages!, max: MAX_PAGES })}</p>
      : <Editor key={item.id} item={item} busy={busy} setBusy={setBusy} reset={list.clear} />)}
  </div>;
}
