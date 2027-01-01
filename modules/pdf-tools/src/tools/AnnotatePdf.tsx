import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { openPdf, savePdf } from "../engine";
import { arrowHead, drawMarks, LINE_HEIGHT, type DrawLine, type Mark, type Pt } from "../engine/forms";
import { canvasToBlob, renderPage } from "../browser/pdfjs";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfItem } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

const FONT = 'Arial, "Noto Sans Telugu Variable", "Noto Sans Devanagari Variable", "Noto Sans Arabic Variable", sans-serif';
const TOOLS = { text: "Text", highlight: "Highlight", pen: "Pen", box: "Box", line: "Line", arrow: "Arrow" } as const;
const COLOURS = { text: "#111827", highlight: "#fde047", pen: "#1d4ed8", box: "#dc2626", line: "#dc2626", arrow: "#dc2626" } as const;

const drawLine: DrawLine = async (text, size, color) => {
  await document.fonts.load(`16px ${FONT}`, text).catch(() => []);
  const k = 4, c = document.createElement("canvas"), x = c.getContext("2d")!, font = `${size * k}px ${FONT}`; x.font = font;
  const m = x.measureText(text), up = Math.ceil(Math.max(m.actualBoundingBoxAscent, size * k)) + 2, down = Math.ceil(Math.max(m.actualBoundingBoxDescent, size * k * 0.3)) + 2;
  c.width = Math.ceil(m.width) + 4; c.height = up + down; x.font = font; x.fillStyle = color; x.fillText(text, 0, up);
  return { png: new Uint8Array(await (await canvasToBlob(c, "image/png")).arrayBuffer()), w: c.width / k, h: c.height / k, ascent: up / k };
};

/** Text, highlights and drawings placed on top of the pages. */
export default function AnnotatePdf() {
  const list = usePdfList(false), it = list.ready[0];
  return <div className="space-y-4">
    <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} />
    <PdfFileList list={list} label="Chosen PDF" />
    {it?.view && <Editor key={it.id} item={it} onRestart={list.clear} />}
  </div>;
}

function Editor({ item, onRestart }: { item: PdfItem; onRestart: () => void }) {
  const [tool, setTool] = useState<keyof typeof TOOLS>("text"), [colours, setColours] = useState<Record<string, string>>(COLOURS), [width, setWidth] = useState(2), [size, setSize] = useState(14), [text, setText] = useState("");
  const [page, setPage] = useState(0), [marks, setMarks] = useState<Mark[]>([]), [draft, showDraft] = useState<Mark | null>(null), [busy, setBusy] = useState(false);
  const [picture, setPicture] = useState<{ page: number; url: string; w: number; h: number } | null>(null), [failed, setFailed] = useState(false);
  const { results, error, beginExport } = usePdfResults([marks]), area = useRef<SVGSVGElement>(null), view = item.view!;
  useEffect(() => {
    let live = true, url = ""; setFailed(false);
    void (async () => {
      const v = (await view.getPage(page + 1)).getViewport({ scale: 1 }), { canvas } = await renderPage(view, page, 72 * Math.min(3, 1500 / v.width), "display"), blob = await canvasToBlob(canvas, "image/png");
      canvas.width = canvas.height = 0; if (live) setPicture({ page, url: url = URL.createObjectURL(blob), w: v.width, h: v.height });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [view, page]);
  const ready = picture?.page === page ? picture : null, color = colours[tool]!;
  const at = (e: PointerEvent): Pt => { const r = area.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * ready!.w, Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * ready!.h]; };
  const add = (m: Mark) => setMarks(l => [...l, m]);
  // The last move may not have rendered yet when the pointer is released, so the latest value is kept in a ref.
  const latest = useRef<Mark | null>(null), setDraft = (m: Mark | null) => { latest.current = m; showDraft(m); };
  const write = (p: Pt) => { if (text.trim()) add({ kind: "text", page, color, at: p, text: text.trimEnd(), size }); };
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button || !ready) return;
    const p = at(e);
    if (tool === "text") { write([p[0], Math.max(0, p[1] - size / 2)]); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft(tool === "pen" ? { kind: "pen", page, color, width, points: [p] } : { kind: tool, page, color, width, from: p, to: p });
  };
  const move = (e: PointerEvent) => { const d = latest.current; if (!d || d.kind === "text" || !e.isPrimary) return; const p = at(e); setDraft(d.kind === "pen" ? { ...d, points: [...d.points, p] } : { ...d, to: p }); };
  const up = () => { const draft = latest.current; if (draft && draft.kind !== "text" && (draft.kind === "pen" ? draft.points.length > 1 : Math.hypot(draft.to[0] - draft.from[0], draft.to[1] - draft.from[1]) > 3)) add(draft); setDraft(null); };
  const nudge = (i: number, dx: number, dy: number) => setMarks(l => l.map((m, k) => { if (k !== i) return m; const go = ([x, y]: Pt): Pt => [x + dx, y + dy]; return m.kind === "text" ? { ...m, at: go(m.at) } : m.kind === "pen" ? { ...m, points: m.points.map(go) } : { ...m, from: go(m.from), to: go(m.to) }; }));
  const save = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    try { const doc = await openPdf(item.bytes!, item.password); await drawMarks(doc, marks, drawLine); setResults([{ name: outName(item.file.name, "-annotated"), blob: pdfBlob(await savePdf(doc)), note: `${marks.length} mark${marks.length === 1 ? "" : "s"} added` }]); }
    catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const here = marks.flatMap((m, i) => m.page === page ? [{ m, i }] : []);
  return <>
    <section aria-label="Marks" className="space-y-3 rounded-2xl border bg-card p-4">
      <div role="group" aria-label="What to add" className="flex flex-wrap gap-2">{Object.entries(TOOLS).map(([k, label]) => <Button key={k} variant={tool === k ? "primary" : undefined} aria-pressed={tool === k} onClick={() => setTool(k as typeof tool)}>{label}</Button>)}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        {tool === "text" && <Field label="Your text" className="sm:col-span-3">{p => <textarea {...p} rows={2} maxLength={2000} dir="auto" className={inputClass} value={text} onChange={e => setText(e.target.value)} />}</Field>}
        <Field label="Colour">{p => <input {...p} type="color" className="h-10 w-full cursor-pointer rounded-lg border bg-background p-1" value={color} onChange={e => setColours(c => ({ ...c, [tool]: e.target.value }))} />}</Field>
        {tool === "text" ? <Field label={`Text size: ${size}`}>{p => <input {...p} type="range" min={6} max={72} value={size} onChange={e => setSize(Number(e.target.value))} className="w-full accent-[var(--primary)]" />}</Field>
          : tool !== "highlight" && <Field label={`Thickness: ${width}`}>{p => <input {...p} type="range" min={1} max={12} value={width} onChange={e => setWidth(Number(e.target.value))} className="w-full accent-[var(--primary)]" />}</Field>}
      </div>
      <div className="flex flex-wrap items-center gap-3"><p className="text-sm">{tool === "text" ? "Type your text, then tap the page where it should go." : "Drag on the page."}</p>{ready && <Button disabled={tool === "text" ? !text.trim() : tool === "pen"} onClick={() => tool === "text" ? write([ready.w / 4, ready.h / 3]) : tool !== "pen" && add({ kind: tool, page, color, width, from: [ready.w / 4, ready.h / 3], to: [ready.w * 0.6, ready.h / 3 + 24] })}>Add in the middle</Button>}</div>
    </section>
    <div className="flex flex-wrap items-center gap-2 text-sm"><Button disabled={!page} onClick={() => setPage(page - 1)}>Previous page</Button><span aria-live="polite">Page {page + 1} of {item.pages}</span><Button disabled={page + 1 >= item.pages!} onClick={() => setPage(page + 1)}>Next page</Button><Button disabled={!marks.length} onClick={() => setMarks(l => l.slice(0, -1))}>Undo</Button></div>
    {failed ? <p role="alert">This page could not be displayed.</p> : ready ? <svg ref={area} data-testid="annotate-page" role="img" aria-label={`Page ${page + 1} with ${here.length} marks`} viewBox={`0 0 ${ready.w} ${ready.h}`} className="block w-full max-w-3xl touch-none select-none rounded border bg-white" style={{ cursor: tool === "text" ? "text" : "crosshair" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDraft(null)}>
      <image href={ready.url} width={ready.w} height={ready.h} />
      {[...here.map(x => x.m), ...(draft ? [draft] : [])].map((m, i) => <Shown key={i} m={m} />)}
    </svg> : <p className="text-sm text-muted-foreground">Loading page…</p>}
    {here.length > 0 && <section aria-label="Marks on this page" className="rounded-2xl border bg-card p-4"><h2 className="font-semibold">Marks on this page</h2>
      <ul className="mt-2 divide-y">{here.map(({ m, i }, n) => { const name = `${TOOLS[m.kind]} ${n + 1}`; return <li key={i} className="flex flex-wrap items-center gap-2 py-2 text-sm"><span className="min-w-0 flex-1 break-words">{name}{m.kind === "text" && `: ${m.text.slice(0, 40)}`}</span>
        {([["←", -4, 0, "left"], ["→", 4, 0, "right"], ["↑", 0, -4, "up"], ["↓", 0, 4, "down"]] as const).map(([s, x, y, way]) => <Button key={way} variant="ghost" aria-label={`Move ${name} ${way}`} onClick={() => nudge(i, x, y)}>{s}</Button>)}
        <Button variant="ghost" aria-label={`Remove ${name}`} onClick={() => setMarks(l => l.filter((_, k) => k !== i))}>Remove</Button></li>; })}</ul></section>}
    <Button variant="primary" disabled={busy || !marks.length} onClick={() => void save()}>{busy ? "Saving…" : "Save PDF"}</Button>
    <PdfResults busy={busy} onRestart={onRestart} results={results} zipName="annotated.zip" error={error} />
  </>;
}

function Shown({ m }: { m: Mark }) {
  if (m.kind === "text") return <text fill={m.color} fontSize={m.size} fontFamily={FONT} style={{ whiteSpace: "pre" }}>{m.text.split("\n").map((l, i) => <tspan key={i} x={m.at[0]} y={m.at[1] + m.size * (0.95 + i * LINE_HEIGHT)}>{l}</tspan>)}</text>;
  if (m.kind === "highlight" || m.kind === "box") { const r = { x: Math.min(m.from[0], m.to[0]), y: Math.min(m.from[1], m.to[1]), width: Math.abs(m.from[0] - m.to[0]), height: Math.abs(m.from[1] - m.to[1]) }; return m.kind === "box" ? <rect {...r} fill="none" stroke={m.color} strokeWidth={m.width} /> : <rect {...r} fill={m.color} style={{ mixBlendMode: "multiply" }} />; }
  const line = { fill: "none", stroke: m.color, strokeWidth: m.width, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (m.kind === "pen") return <polyline {...line} points={m.points.map(p => p.join()).join(" ")} />;
  const [a, b] = arrowHead(m.from, m.to, m.width);
  return <><polyline {...line} points={`${m.from.join()} ${m.to.join()}`} />{m.kind === "arrow" && <polyline {...line} points={`${a.join()} ${m.to.join()} ${b.join()}`} />}</>;
}
