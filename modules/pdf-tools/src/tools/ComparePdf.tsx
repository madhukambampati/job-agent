import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { renderPage } from "../browser/pdfjs";
import { PdfPicker, PdfFileList, usePdfList, type PdfItem, errorText } from "../components/pdf-list";

type Kind = "Added" | "Removed" | "Changed" | "Size changed" | "Unchanged";
type Pair = [PdfItem, PdfItem];
const tile = 12;

// Compare a page at the same physical scale in both documents. Only one pair of
// page images is kept at a time, including when scanning long documents.
async function compare(pair: Pair, index: number) {
  const pages = await Promise.all(pair.map(async item => index >= item.pages! ? null :
    (await item.view!.getPage(index + 1)).getViewport({ scale: 1 })));
  const width = Math.max(...pages.map(page => page?.width ?? 0));
  const height = Math.max(...pages.map(page => page?.height ?? 0));
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new Error("Invalid page dimensions.");
  const scale = Math.min(2, 1440 / Math.max(width, height));
  const w = Math.ceil(width * scale), h = Math.ceil(height * scale);
  const images = await Promise.all(pair.map(async (item, side) => {
    if (!pages[side]) return null;
    // Compare what the reader sees, including annotations with the Print flag off.
    const { canvas } = await renderPage(item.view!, index, scale * 72, "display");
    const image = canvas.getContext("2d")!.getImageData(0, 0, w, h);
    canvas.width = canvas.height = 0;
    return image;
  }));
  const [original, revised] = images;
  const changed: number[] = [];
  let kind: Kind = !original ? "Added" : !revised ? "Removed" :
    pages[0]!.width !== pages[1]!.width || pages[0]!.height !== pages[1]!.height ? "Size changed" : "Unchanged";
  if (original && revised) {
    const left = new Uint32Array(original.data.buffer), right = new Uint32Array(revised.data.buffer);
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        scan: for (let j = y; j < Math.min(h, y + tile); j++) {
          for (let i = x; i < Math.min(w, x + tile); i++) {
            if (left[j * w + i] !== right[j * w + i]) { changed.push(y * w + x); break scan; }
          }
        }
      }
    }
    if (changed.length && kind === "Unchanged") kind = "Changed";
  }
  return { images, w, h, kind, changed };
}

type Result = Awaited<ReturnType<typeof compare>>;
function PageImage({ result, side, highlight, enlarged }: { result: Result; side: number; highlight: boolean; enlarged: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = result.images[side];
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !image) return;
    ctx.putImageData(image, 0, 0);
    if (!highlight) return;
    ctx.fillStyle = side ? "rgba(0, 180, 145, 0.36)" : "rgba(255, 110, 15, 0.38)";
    for (const pos of result.changed) ctx.fillRect(pos % result.w, Math.floor(pos / result.w), tile, tile);
    if (result.kind !== "Unchanged" && result.kind !== "Changed") {
      ctx.strokeStyle = side ? "#008070" : "#be4300";
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, result.w, result.h);
    }
  }, [image, result, highlight, side]);
  if (!image) return <p className="p-4">No corresponding page</p>;
  return <div className="max-h-[75vh] overflow-auto rounded-lg border bg-muted" tabIndex={0} role="region" aria-label={side ? "Revised preview" : "Original preview"}>
    <canvas ref={ref} aria-label={(side ? "Revised" : "Original") + " PDF page"} width={result.w} height={result.h} className={enlarged ? "block max-w-none" : "block w-full"} />
  </div>;
}

function Comparison({ pair }: { pair: Pair }) {
  const total = Math.max(pair[0].pages!, pair[1].pages!);
  const [summary, setSummary] = useState<Kind[]>([]);
  const [preview, setPreview] = useState<Result | null>(null);
  const [index, setIndex] = useState(0);
  const [highlight, setHighlight] = useState(true);
  const [enlarged, setEnlarged] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const runId = useRef(0);
  useEffect(() => () => { runId.current++; }, []);
  const run = async (target?: number) => {
    const id = ++runId.current;
    // Preview navigation renders single pages from an existing comparison.
    const operation = target === undefined ? beginToolOperation() : null;
    setError("");
    try {
      if (target !== undefined) {
        setBusy("Rendering page…");
        const view = await compare(pair, target);
        if (id === runId.current) { setPreview(view); setIndex(target); }
      } else {
        const kinds: Kind[] = [];
        let first: Result | undefined, selected = 0;
        for (let i = 0; i < total; i++) {
          setBusy("Comparing page " + (i + 1) + " of " + total + "…");
          const view = await compare(pair, i);
          if (id !== runId.current) return;
          kinds.push(view.kind);
          if (!first || (first.kind === "Unchanged" && view.kind !== "Unchanged")) {
            first = view; selected = i;
          }
        }
        setSummary(kinds); setPreview(first!); setIndex(selected);
        if (first && kinds.length === total) operation?.success();
        else operation?.failure();
      }
    } catch (e) {
      if (id === runId.current) { operation?.failure(); setError(errorText(e)); }
    } finally {
      if (id === runId.current) setBusy("");
    }
  };
  const differences = summary.flatMap((kind, i) => kind === "Unchanged" ? [] : [i]);
  if (total > 100) return <p role="alert">Choose PDFs with up to 100 pages each. Split longer documents first.</p>;
  return <div className="space-y-4">
    {!preview && !busy && <Button variant="primary" onClick={() => void run()}>Compare PDFs</Button>}
    {busy && <div role="status" className="flex flex-wrap items-center gap-3">{busy}<Button onClick={() => { runId.current++; setBusy(""); }}>Cancel</Button></div>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {preview && <section aria-label="Comparison results" className="space-y-4 rounded-2xl border bg-card p-4">
      <h2 role="status" className="text-lg font-semibold">{differences.length ? total === 1 ? "The page differs" : differences.length + " of " + total + " pages differ" : "No visible differences at this resolution"}</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0"><span className="block font-medium">Page</span>
          <select className={inputClass} disabled={!!busy} value={index} onChange={e => void run(Number(e.target.value))}>
            {summary.map((kind, i) => <option key={i} value={i}>{i + 1} · {kind}</option>)}
          </select>
        </label>
        <Button disabled={!!busy || index === 0} onClick={() => void run(index - 1)}>Previous</Button>
        <Button disabled={!!busy || index === total - 1} onClick={() => void run(index + 1)}>Next</Button>
        {differences.length > 1 && <Button disabled={!!busy} onClick={() => void run(differences.find(i => i > index) ?? differences[0])}>Next difference</Button>}
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2"><input type="checkbox" checked={highlight} onChange={e => setHighlight(e.target.checked)} />Highlight changes</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={enlarged} onChange={e => setEnlarged(e.target.checked)} />Actual pixels</label>
      </div>
      <p>Page {index + 1} · {preview.kind}. {highlight && "Different areas appear in orange on the original and green on the revision."}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {pair.map((item, side) => <div key={item.id} className="min-w-0 space-y-2">
          <h3 className="break-all font-medium">{side ? "Revised" : "Original"} · {item.file.name}</h3>
          <PageImage result={preview} side={side} highlight={highlight} enlarged={enlarged} />
        </div>)}
      </div>
    </section>}
  </div>;
}

export default function ComparePdf() {
  const list = usePdfList(true, "read");
  const [notice, setNotice] = useState("");
  return <div lang="en" className="space-y-4 text-sm">
    <PdfPicker label="Choose PDFs" hint="Original first, revision second. Up to 100 pages per file." onFiles={files => {
      if (files.length + list.items.length > 2) { setNotice("Choose exactly two PDFs. Remove an existing file to replace it."); return; }
      setNotice(""); list.add(files);
    }} />
    {notice && <p role="alert">{notice}</p>}
    <PdfFileList list={list} readOnly reorder label="Original and revised PDFs" />
    {list.items.length > 0 && <Button onClick={() => { list.clear(); setNotice(""); }}>Clear files</Button>}
    <p className="text-muted-foreground">Pages are matched by number. Scans and images are included. Very small changes and hidden information can be missed.</p>
    {list.ready.length === 2 && <Comparison key={list.ready.map(i => i.id).join("-")} pair={[list.ready[0], list.ready[1]]} />}
  </div>;
}
