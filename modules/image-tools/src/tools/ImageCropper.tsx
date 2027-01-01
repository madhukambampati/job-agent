import { beginToolOperation } from "@platform/core";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { centredAspectRect, clampRect, OUTPUT_EXT, outputName, withAspect, type Rect, type Size } from "../engine";
import { processImage, render } from "../browser/render";
import { decodeImage, loadFile, type LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList } from "../components/Results";
import { errorMessage, type BatchItem } from "../components/batch";
import { defaultOutput, OutputOptions, sameFormat, useSupportedOutputs } from "../components/OutputOptions";

const ASPECTS: { label: string; value: number | null }[] = [
  { label: "Free", value: null },
  { label: "Square 1:1", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "3:2", value: 3 / 2 },
  { label: "2:3", value: 2 / 3 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
];

type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Applies a drag of (dx, dy) image pixels to the crop rectangle for one handle, keeping an aspect ratio if set. */
function dragRect(start: Rect, handle: Handle, dx: number, dy: number, img: Size, aspect: number | null): Rect {
  if (handle === "move") return clampRect({ ...start, x: start.x + dx, y: start.y + dy }, img);
  let { x, y, width, height } = start;
  if (handle.includes("e")) width = start.width + dx;
  if (handle.includes("w")) {
    width = start.width - dx;
    x = start.x + dx;
  }
  if (handle.includes("s")) height = start.height + dy;
  if (handle.includes("n")) {
    height = start.height - dy;
    y = start.y + dy;
  }
  width = Math.max(1, width);
  height = Math.max(1, height);
  if (aspect) {
    if (handle === "n" || handle === "s") width = height * aspect;
    else height = width / aspect;
    if (handle.includes("n")) y = start.y + start.height - height;
    if (handle.includes("w")) x = start.x + start.width - width;
  }
  // Keep inside the image without letting the opposite edge move.
  x = Math.max(0, x);
  y = Math.max(0, y);
  width = Math.min(width, img.width - x);
  height = Math.min(height, img.height - y);
  if (aspect) {
    const w2 = Math.min(width, height * aspect);
    height = w2 / aspect;
    width = w2;
  }
  return clampRect({ x, y, width, height }, img);
}

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HANDLE_POS: Record<string, string> = {
  nw: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize", n: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
  ne: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize", e: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  se: "right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize", s: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
  sw: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize", w: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
};

type CropItem = BatchItem & { operation: ReturnType<typeof beginToolOperation> };

export default function ImageCropper() {
  const formats = useSupportedOutputs();
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, width: 1, height: 1 });
  const [aspect, setAspect] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState({ ...defaultOutput("image/jpeg", 0.92), same: true });
  const [result, setResult] = useState<CropItem | null>(null);
  // Report only an accepted crop. A stale encode can finish after an edit.
  useEffect(() => {
    if (result?.status === "error") result.operation.failure();
    if (result?.status === "done") {
      if (result.result?.blob.size && result.result.width && result.result.height) result.operation.success();
      else result.operation.failure();
    }
  }, [result]);
  const busy = result?.status === "working";
  const selection = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: Rect } | null>(null);

  // Pointer, keyboard, numeric and preset edits all flow through the same crop rectangle.
  useLayoutEffect(() => { setResult(null); }, [file, rect, aspect, out]);

  const choose = async (files: File[]) => {
    const id = ++selection.current;
    setError(null);
    setResult(null);
    setFile(null);
    setSize(null);
    try {
      const f = await loadFile(files[0]);
      if (selection.current !== id) return;
      const d = await decodeImage(f);
      if (selection.current !== id) return d.close();
      const s = { width: d.width, height: d.height };
      const r = render(d, { resize: { mode: "fit", width: 1200, height: 900 } });
      d.close();
      r.canvas.className = "block h-auto w-full select-none";
      r.canvas.setAttribute("aria-hidden", "true");
      preview.current?.replaceChildren(r.canvas);
      setFile(f);
      setSize(s);
      setRect(aspect ? centredAspectRect(s, aspect) : clampRect({ x: s.width * 0.1, y: s.height * 0.1, width: s.width * 0.8, height: s.height * 0.8 }, s));
    } catch (e) {
      if (selection.current === id) setError(errorMessage(e));
    }
  };

  useEffect(() => {
    if (size && aspect) setRect((r) => withAspect(r, aspect, size));
  }, [aspect, size]);

  const scale = () => (stage.current && size ? stage.current.getBoundingClientRect().width / size.width : 1);

  const onDown = (handle: Handle) => (e: RPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, start: rect };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || !size) return;
    const s = scale();
    setRect(dragRect(d.start, d.handle, (e.clientX - d.x) / s, (e.clientY - d.y) / s, size, aspect));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (!size) return;
    const step = e.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    setRect((r) => (e.altKey ? dragRect(r, "se", m[0], m[1], size, aspect) : clampRect({ ...r, x: r.x + m[0], y: r.y + m[1] }, size)));
  };

  const setField = (k: keyof Rect, v: string) => {
    if (!size || !/^\d+$/.test(v)) return;
    const n = Number(v);
    let next = { ...rect, [k]: n };
    if (aspect && k === "width") next.height = n / aspect;
    if (aspect && k === "height") next.width = n * aspect;
    next = clampRect(next, size);
    setRect(next);
  };

  const crop = async () => {
    if (!file) return;
    const item: CropItem = { operation: beginToolOperation(), id: 1, file: file.file, loaded: file, status: "working" };
    setResult(item);
    // A late encode must never restore an edited crop or overwrite a newer run.
    const finish = (next: CropItem) => setResult(current => current === item ? next : current);
    try {
      const format = out.same ? sameFormat(file.kind, formats) : out.format;
      const r = await processImage(file, { format, quality: out.quality, background: out.background, dpi: out.keepDpi ? file.info?.dpi?.x ?? null : null, crop: rect });
      finish({ ...item, status: "done", result: { blob: r.blob, width: r.width, height: r.height, name: outputName(file.file.name, OUTPUT_EXT[format], "-cropped") } });
    } catch (e) {
      finish({ ...item, status: "error", error: errorMessage(e) });
    }
  };

  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className="space-y-4">
      <FilePicker multiple={false} label="Choose an image" onFiles={(f) => void choose(f)} />
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <div className={file && size ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" : "hidden"}>
        <div className="rounded-2xl border bg-card p-3">
          <div ref={stage} className="relative mx-auto touch-none" style={size ? { maxWidth: `calc(65vh * ${size.width / size.height})` } : undefined} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <div ref={preview} />
            {size && (
              <>
                {/* The mask stops at the preview edge. Resize handles can still extend beyond it. */}
                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
                  <path fill="black" opacity={0.55} fillRule="evenodd"
                    d={`M0 0H${size.width}V${size.height}H0Z M${rect.x} ${rect.y}h${rect.width}v${rect.height}h-${rect.width}Z`} />
                </svg>
                <div
                  role="group"
                  tabIndex={0}
                  aria-label={`Crop area ${rect.width} by ${rect.height} pixels at ${rect.x}, ${rect.y}. Arrow keys move it; Alt+arrow keys resize it; hold Shift for 10-pixel steps.`}
                  onKeyDown={onKey}
                  onPointerDown={onDown("move")}
                  className="absolute cursor-move outline-2 outline-offset-0 outline-white focus-visible:outline-primary"
                  style={{ left: pct(rect.x, size.width), top: pct(rect.y, size.height), width: pct(rect.width, size.width), height: pct(rect.height, size.height) }}
                >
                  <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/30" />)}
                  </div>
                  {HANDLES.map((h) => (
                    <span key={h} aria-hidden onPointerDown={onDown(h)} className={`absolute size-4 rounded-sm border-2 border-white bg-primary ${HANDLE_POS[h]}`} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <section aria-labelledby="crop-options" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="crop-options" className="font-semibold">Crop</h2>
          <Field label="Aspect ratio">
            {(p) => (
              <select {...p} className={inputClass} value={aspect ?? ""} onChange={(e) => setAspect(e.target.value ? Number(e.target.value) : null)}>
                {ASPECTS.map((a) => <option key={a.label} value={a.value ?? ""}>{a.label}</option>)}
              </select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {(["x", "y", "width", "height"] as const).map((k) => (
              <Field key={k} label={{ x: "Left (px)", y: "Top (px)", width: "Width (px)", height: "Height (px)" }[k]}>
                {(p) => <input {...p} type="number" min={k === "x" || k === "y" ? 0 : 1} className={inputClass} value={rect[k]} onChange={(e) => setField(k, e.target.value)} />}
              </Field>
            ))}
          </div>
          {size && <p className="text-xs text-muted-foreground">Image: {size.width} × {size.height} px.</p>}
          {size && <Button variant="ghost" onClick={() => setRect({ x: 0, y: 0, width: size.width, height: size.height })}>Select whole image</Button>}
          <OutputOptions value={out} onChange={(v) => setOut({ ...v, same: v.same ?? false })} formats={formats} allowSame sameAsInput="Same as original (HEIC becomes JPG)" compact />
          <Button variant="primary" onClick={() => void crop()} disabled={busy}>{busy ? "Cropping…" : `Crop to ${rect.width} × ${rect.height}`}</Button>
        </section>
      </div>
      {result && <BatchList items={[result]} running={busy} />}
    </div>
  );
}
