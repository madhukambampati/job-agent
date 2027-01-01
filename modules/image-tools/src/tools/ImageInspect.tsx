import { beginToolOperation } from "@platform/core";
import { useEffect, useState } from "react";
import { Button, downloadFile, Field, inputClass } from "@platform/ui";
import { asciiArt, palette, toHex } from "../engine/effects";
import { decodeImage, loadFile, checkDecodable, ImageError } from "../browser/decode";
import { render } from "../browser/render";
import { FilePicker } from "../components/FilePicker";

/** Pages that read one image and show text or colours: Image to Base64, Colour palette, Colour picker. */
export default function ImageInspect({ mode }: { mode: "base64" | "palette" | "picker" | "ascii" }) {
  // One outcome per selected file, even if a slider rebuilds the preview.
  const [selection, setSelection] = useState<{ file: File; operation: ReturnType<typeof beginToolOperation> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataUrl, setDataUrl] = useState("");
  const [colors, setColors] = useState<{ hex: string; share: number }[]>([]);
  const [count, setCount] = useState(6);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [wrap, setWrap] = useState<"url" | "css" | "html" | "raw">("url");
  const [art, setArt] = useState(""), [cols, setCols] = useState(80), [dark, setDark] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!selection) return;
    const { file, operation } = selection;
    let live = true;
    setError(null);
    void (async () => {
      try {
        const f = await loadFile(file);
        checkDecodable(f);
        if (mode === "base64") {
          if (file.size > 5 * 1024 * 1024) throw new ImageError("Images over 5 MB make data URIs too long to be useful. Compress it first.");
          const b64 = btoa(Array.from(f.bytes, (b) => String.fromCharCode(b)).join(""));
          const mime = file.type || ({ jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon" } as Record<string, string>)[f.kind] || "application/octet-stream";
          if (live) {
            setDataUrl(`data:${mime};base64,${b64}`);
            if (b64) operation.success();
            else operation.failure();
          }
          return;
        }
        const d = await decodeImage(f);
        if (mode === "ascii") {
          // Letters are about twice as tall as they are wide.
          const whole = render(d, { resize: { mode: "fit", width: 1200, height: 1200 } }).canvas; d.close();
          const small = document.createElement("canvas"); small.width = cols; small.height = Math.max(1, Math.min(600, Math.round((cols * whole.height) / whole.width * 0.5)));
          const x = small.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(whole, 0, 0, small.width, small.height);
          const id = x.getImageData(0, 0, small.width, small.height);
          if (live) {
            const text = asciiArt({ data: id.data, width: id.width, height: id.height }, dark);
            setArt(text);
            if (text.length) operation.success();
            else operation.failure();
          }
          return;
        }
        const r = render(d, { resize: { mode: "fit", width: mode === "picker" ? 800 : 400, height: mode === "picker" ? 800 : 400 }, nearestNeighbour: mode === "palette" });
        d.close();
        if (!live) return;
        if (mode === "palette") {
          const id = r.canvas.getContext("2d")!.getImageData(0, 0, r.canvas.width, r.canvas.height);
          const result = palette({ data: id.data, width: id.width, height: id.height }, count);
          setColors(result);
          if (result.length) operation.success();
          else operation.failure();
        }
        else setCanvas(r.canvas);
      } catch (e) { if (live) { operation.failure(); setError(e instanceof Error ? e.message : String(e)); } }
    })();
    return () => { live = false; };
  }, [selection, mode, count, cols, dark]);

  const pick = (x: number, y: number) => {
    if (!canvas) return;
    const cx = Math.min(canvas.width - 1, Math.max(0, Math.round(x))), cy = Math.min(canvas.height - 1, Math.max(0, Math.round(y)));
    setPos({ x: cx, y: cy });
    const d = canvas.getContext("2d")!.getImageData(cx, cy, 1, 1).data;
    const hex = toHex(d[0]!, d[1]!, d[2]!);
    setPicked((p) => [hex, ...p.filter((h) => h !== hex)].slice(0, 12));
    setMsg(`Colour at ${cx}, ${cy}: ${hex}`);
    // Each explicit pick is a separate operation. Merely showing the image is not.
    if (d.length === 4) beginToolOperation().success();
  };
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); setMsg(`Copied ${s.length > 40 ? "to the clipboard" : s}.`); } catch { setMsg("Copying was blocked: select the text and copy it."); } };
  const wrapped = wrap === "url" ? dataUrl : wrap === "css" ? `background-image: url("${dataUrl}");` : wrap === "html" ? `<img src="${dataUrl}" alt="">` : dataUrl.split(",")[1] ?? "";

  return (
    <div className="space-y-4">
      <FilePicker multiple={false} label="Choose an image" onFiles={(f) => { setSelection(f[0] ? { file: f[0], operation: beginToolOperation() } : null); setPicked([]); setColors([]); setDataUrl(""); setCanvas(null); setArt(""); }} />
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {mode === "base64" && dataUrl && (
        <section aria-label="Result" className="space-y-2 rounded-2xl border bg-card p-4">
          <Field label="Format">{(p) => <select {...p} className={inputClass} value={wrap} onChange={(e) => setWrap(e.target.value as "url")}><option value="url">Data URI</option><option value="css">CSS background</option><option value="html">HTML img tag</option><option value="raw">Base64 only</option></select>}</Field>
          <Field label="Base64 result">{(p) => <textarea {...p} readOnly rows={6} className={`${inputClass} font-mono text-xs`} value={wrapped} />}</Field>
          <p className="text-sm text-muted-foreground">{wrapped.length.toLocaleString("en")} characters, about a third larger than the file. Best for small icons; large images slow pages down.</p>
          <Button onClick={() => void copy(wrapped)}>Copy</Button>
        </section>
      )}
      {mode === "ascii" && art && (
        <section aria-label="Result" className="space-y-3 rounded-2xl border bg-card p-4">
          <Field label={`Width: ${cols} letters`}>{(p) => <input {...p} type="range" min={20} max={200} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-full accent-[var(--primary)]" />}</Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={dark} onChange={(e) => setDark(e.target.checked)} />For a dark background</label>
          <pre role="img" aria-label="Your picture drawn with letters" tabIndex={0} dir="ltr" className="max-h-[32rem] overflow-auto rounded-lg border p-3 font-mono leading-none" style={{ fontSize: "7px", ...(dark ? { background: "#111", color: "#eee" } : { background: "#fff", color: "#111" }) }}>{art}</pre>
          <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => void copy(art)}>Copy</Button><Button onClick={() => downloadFile("ascii-art.txt", new Blob([art], { type: "text/plain" }))}>Download</Button></div>
        </section>
      )}
      {mode === "palette" && colors.length > 0 && (
        <section aria-label="Result" className="space-y-3 rounded-2xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Approximate colours and shares from sampled source pixels. Increase the number of colours to separate smaller regions.</p>
          <Field label={`Number of colours: ${count}`}>{(p) => <input {...p} type="range" min={2} max={12} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-[var(--primary)]" />}</Field>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {colors.map((c) => (
              <li key={c.hex} className="flex items-center gap-3 rounded-xl border p-2">
                <span role="img" aria-label={`Colour ${c.hex}`} className="size-10 shrink-0 rounded-lg border" style={{ background: c.hex }} />
                <span className="min-w-0 flex-1 font-mono text-sm">{c.hex}<span className="block text-xs text-muted-foreground">{Math.round(c.share * 100)}% of the image</span></span>
                <Button variant="ghost" onClick={() => void copy(c.hex)} aria-label={`Copy ${c.hex}`}>Copy</Button>
              </li>
            ))}
          </ul>
          <Button onClick={() => void copy(colors.map((c) => c.hex).join(", "))}>Copy all</Button>
        </section>
      )}
      {mode === "picker" && canvas && (
        <section aria-label="Result" className="space-y-3 rounded-2xl border bg-card p-4">
          <p className="text-sm">Click or tap the picture to read the colour at that point, or type a position. Positions count from the top-left of this reduced copy.</p>
          <canvas
            ref={(el) => { if (el && el !== canvas) { el.width = canvas.width; el.height = canvas.height; el.getContext("2d")!.drawImage(canvas, 0, 0); } }}
            role="img" aria-label="Your image: click to pick a colour" className="max-w-full cursor-crosshair rounded-lg border"
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); pick(Math.floor(((e.clientX - r.left) / r.width) * canvas.width), Math.floor(((e.clientY - r.top) / r.height) * canvas.height)); }}
          />
          <div className="flex flex-wrap items-end gap-2">
            <Field label={`Across (0–${canvas.width - 1} px)`}>{(p) => <input {...p} type="number" inputMode="numeric" min={0} max={canvas.width - 1} value={pos.x} onChange={(e) => setPos((q) => ({ ...q, x: Number(e.target.value) }))} className={`${inputClass} w-28`} />}</Field>
            <Field label={`Down (0–${canvas.height - 1} px)`}>{(p) => <input {...p} type="number" inputMode="numeric" min={0} max={canvas.height - 1} value={pos.y} onChange={(e) => setPos((q) => ({ ...q, y: Number(e.target.value) }))} className={`${inputClass} w-28`} />}</Field>
            <Button onClick={() => pick(pos.x, pos.y)}>Pick this point</Button>
          </div>
          {picked.length > 0 && (
            <ul aria-label="Picked colours" className="flex flex-wrap gap-2">
              {picked.map((h) => <li key={h}><button type="button" onClick={() => void copy(h)} className="flex items-center gap-2 rounded-lg border px-2 py-1 font-mono text-sm hover:bg-muted"><span aria-hidden className="size-5 rounded border" style={{ background: h }} />{h}</button></li>)}
            </ul>
          )}
        </section>
      )}
      <p aria-live="polite" className="text-sm text-muted-foreground">{msg}</p>
    </div>
  );
}
