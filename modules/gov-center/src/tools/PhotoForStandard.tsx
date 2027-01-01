import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { Button, Field, focusResult, inputClass, OutputFile, SendTo, useOptInStorage } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import {
  centredCrop, clampCrop, describeRequirement, EMPTY_CUSTOM, edgeStats, layoutSheet, parseCustom, printPixels, SHEETS, standardById, summary, validate,
  type CustomInput, type FileFacts, type GovText, type Rect, type Requirement, type SheetName,
} from "../engine";
import { drawCrop, fileFacts, ImageError, jpegWithin, loadFile, previewCanvas, type LoadedFile } from "../browser/image";
import { ApprovalNote, CheckList, CustomRequirementForm, SourceNote, StandardPicker } from "../components";

interface Output {
  name: string;
  blob: Blob;
  url: string;
  detail: { type: "photo"; width: number; height: number; padded: number } | { type: "sheet"; count: number; width: number; height: number; sheet: SheetName };
}

const DPI = 300;

interface Assessment {
  facts: FileFacts;
  bg: ReturnType<typeof edgeStats>;
}

interface Preview extends Assessment {
  file: LoadedFile;
  url: string;
  w: number;
  h: number;
  full: [number, number];
}

/**
 * Prepares a photo for an official standard: crop to the right shape and size (never retouch),
 * check the file, and make a print sheet. For authorities that crop the photo themselves or forbid
 * any change, it only checks the file.
 */
export default function PhotoForStandard({ defaultStandard = "india-passport-print" }: { defaultStandard?: string }) {
  const tx = useToolText();
  const [sid, setSid] = useState(() => {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("standard") : null;
    return q && standardById(q)?.kind === "photo" ? q : defaultStandard;
  });
  const [custom, setCustom] = useOptInStorage<CustomInput>("gov.photo.custom", EMPTY_CUSTOM, true);
  const [preview, setPreview] = useState<Preview | null>(null);
  const selection = useRef(0);
  const generation = useRef(0);
  const [crop, setCrop] = useState<Rect | null>(null);
  const [sheet, setSheet] = useState<SheetName>("4x6");
  const [made, setMade] = useState<(Assessment & { requirement: Requirement }) | null>(null);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const std = sid === "custom" ? null : standardById(sid)!;
  const parsed = parseCustom(custom, tx);
  const customReq: Requirement = parsed.requirement;
  const customOk = Object.keys(parsed.errors).length === 0 && Boolean(customReq.widthPx && customReq.heightPx);
  const mode: "crop" | "check" = std ? std.editing : "crop";
  // Output size in pixels and shape (width / height).
  const target = useMemo(() => {
    if (std?.print) return printPixels(std.print, DPI);
    if (!std && customReq.widthPx && customReq.heightPx) return { width: customReq.widthPx, height: customReq.heightPx };
    return null;
  }, [std, customReq.widthPx, customReq.heightPx]);
  const aspect = target ? target.width / target.height : 1;
  const requirement: Requirement = std ? { ...std.requirement, ...(target ? { widthPx: target.width, heightPx: target.height } : {}) } : customReq;
  // Changing the standard reinterprets the original, never the last cropped export.
  const checked = mode === "check" ? preview : made;
  const checks = checked ? validate(made?.requirement ?? requirement, checked.facts, tx) : [];
  const bg = checked?.bg ?? preview?.bg;

  useEffect(() => () => outputs.forEach((o) => URL.revokeObjectURL(o.url)), [outputs]);
  useEffect(() => { if (outputs.length) focusResult(resultHeading.current); }, [outputs]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => () => { selection.current++; generation.current++; }, []);

  const reset = () => {
    generation.current++;
    setBusy(false);
    setOutputs([]);
    setMade(null);
    setError(null);
  };

  const choose = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const id = ++selection.current;
    reset();
    setPreview(null);
    setCrop(null);
    try {
      const lf = await loadFile(f);
      if (id !== selection.current) return;
      const p = await previewCanvas(lf);
      if (id !== selection.current) return;
      const blob = await new Promise<Blob | null>((r) => p.canvas.toBlob(r, "image/jpeg", 0.9));
      if (id !== selection.current) return;
      if (!blob) throw new ImageError("This file could not be read as an image.");
      const { width: w, height: h } = p.canvas;
      const bg = edgeStats(p.canvas.getContext("2d")!.getImageData(0, 0, w, h).data, w, h);
      p.canvas.width = p.canvas.height = 0;
      setPreview({ file: lf, facts: p.facts, bg, url: URL.createObjectURL(blob), w, h, full: [p.width, p.height] });
    } catch (e) {
      if (id !== selection.current) return;
      setError(e instanceof ImageError ? tx(e.message) : `${tx("This file could not be read as an image.")} ${e instanceof Error ? e.message : ""}`);
    }
  };

  // A fresh centred crop whenever the photo or the shape changes.
  useEffect(() => {
    if (preview && mode === "crop") setCrop(centredCrop(preview.full[0], preview.full[1], aspect));
  }, [preview, aspect, mode]);

  const make = async () => {
    if (!preview || !crop || !target) return;
    const operation = beginToolOperation();
    const { file } = preview;
    const id = ++generation.current;
    setBusy(true);
    setError(null);
    setOutputs([]);
    setMade(null);
    try {
      const canvas = await drawCrop(file, crop, target.width, target.height);
      const limits = std ? { minBytes: std.requirement?.minBytes, maxBytes: std.requirement?.maxBytes } : { minBytes: customReq.minBytes, maxBytes: customReq.maxBytes };
      const dpi = std ? DPI : customReq.dpi ?? DPI;
      const digital = await jpegWithin(canvas, limits, dpi, tx);
      const stats = edgeStats(canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      const base = (file.file.name.replace(/\.[^.]+$/, "") || "photo").slice(0, 80);
      const out: Omit<Output, "url">[] = [];
      const digitalName = `${base}-${target.width}x${target.height}.jpg`;
      out.push({ name: digitalName, blob: digital.blob, detail: { type: "photo", width: target.width, height: target.height, padded: digital.padded } });
      // Check the file that will be downloaded, not the canvas.
      const facts = await fileFacts(digital.blob, digitalName);
      if (id !== generation.current) return;

      if (std?.print) {
        const l = layoutSheet(std.print.widthMm, std.print.heightMm, sheet, DPI);
        const sc = document.createElement("canvas");
        sc.width = l.width;
        sc.height = l.height;
        const ctx = sc.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, l.width, l.height);
        for (const c of l.copies) {
          if (l.rotated) {
            ctx.save();
            ctx.translate(c.x + l.photoW, c.y);
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(canvas, 0, 0, l.photoH, l.photoW);
            ctx.restore();
          } else ctx.drawImage(canvas, c.x, c.y, l.photoW, l.photoH);
          ctx.strokeStyle = "#b0b0b0";
          ctx.lineWidth = 1;
          ctx.strokeRect(c.x - 0.5, c.y - 0.5, l.photoW + 1, l.photoH + 1);
        }
        const sheetJpg = await jpegWithin(sc, {}, DPI, tx);
        sc.width = sc.height = 0;
        out.push({ name: `${base}-sheet-${sheet}.jpg`, blob: sheetJpg.blob, detail: { type: "sheet", count: l.copies.length, width: std.print.widthMm, height: std.print.heightMm, sheet } });
      }
      canvas.width = canvas.height = 0;
      if (id !== generation.current) return;
      setMade({ requirement, facts, bg: stats });
      setOutputs(out.map(o => ({ ...o, url: URL.createObjectURL(o.blob) })));
      if (out.every(item => item.blob.size)) operation.success();
    } catch (e) {
      if (id !== generation.current) return;
      operation.failure();
      setError(e instanceof ImageError ? tx(e.message) : e instanceof Error ? e.message : tx("Something went wrong."));
    } finally {
      if (id === generation.current) setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="std-heading" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="std-heading" className="font-semibold">{tx("Which photo?")}</h2>
        <StandardPicker kind="photo" value={sid} onChange={(v) => { setSid(v); reset(); }} />
        {std && <p className="text-sm text-muted-foreground">{std.print && <><bdi dir="ltr">{std.print.widthMm} × {std.print.heightMm} mm</bdi>{" · "}</>}{describeRequirement(requirement, tx).join(" · ")}</p>}
        <FilePicker multiple={false} label={tx("Choose a photo")} hint={tx("JPG, PNG, HEIC and more. The photo stays on your device.")} onFiles={(f) => void choose(f)} disabled={busy} />
        {std ? (
          <>
            <details open className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">{tx("Official photo requirements")}</summary>
            <ul className="list-disc space-y-1 ps-5 text-sm">
              {std.rules.map((r) => <li key={r}>{tx(r)}</li>)}
              {std.background && <li>{tx("Background: {background}.", { background: tx(std.background) })}</li>}
            </ul>
            </details>
            <SourceNote s={std} />
            {mode === "check" && <p className="rounded-lg bg-muted p-3 text-sm">{tx("This authority crops the photo itself, or doesn't allow it to be changed, so this tool only checks your file. Use the original photo straight from the camera.")}</p>}
          </>
        ) : (
          <>
            <CustomRequirementForm value={custom} onChange={setCustom} fields={["widthPx", "heightPx", "minKb", "maxKb", "dpi"]} />
            <ApprovalNote />
            {!customOk && <p className="text-sm text-muted-foreground">{tx("Enter at least the width and height in pixels.")}</p>}
            {customOk && <p className="text-sm text-muted-foreground">{describeRequirement(customReq, tx).join(" · ")}</p>}
          </>
        )}
      </section>

      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}

      {preview && mode === "crop" && crop && (std || customOk) && (
        <section aria-labelledby="crop-heading" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="crop-heading" className="font-semibold">{tx("Position the photo")}</h2>
          <p className="text-sm text-muted-foreground">
            {tx("Drag the box (or use the arrow keys) and the size slider to frame your head and shoulders. The photo itself is only cropped and resized, never retouched.")}
            {std?.print?.headMinMm && <> {tx("Put the top of your head on the top dashed line and your chin between the two lower lines (head {min}–{max} mm).", { min: std.print.headMinMm, max: std.print.headMaxMm! })}</>}
          </p>
          <CropBox preview={preview} crop={crop} aspect={aspect} onChange={setCrop} guide={std?.print?.headMinMm ? { min: std.print.headMinMm / std.print.heightMm, max: std.print.headMaxMm! / std.print.heightMm } : null} />
          <Field label={tx("Size of the box")} className="max-w-sm">
            {(p) => (
              <input
                {...p}
                type="range"
                min={10}
                max={100}
                value={Math.round((crop.width / Math.min(preview.full[0], preview.full[1] * aspect)) * 100)}
                onChange={(e) => {
                  const maxW = Math.min(preview.full[0], preview.full[1] * aspect);
                  const w = (Number(e.target.value) / 100) * maxW;
                  const cx = crop.x + crop.width / 2, cy = crop.y + crop.height / 2;
                  setCrop(clampCrop({ x: cx - w / 2, y: cy - w / aspect / 2, width: w, height: w / aspect }, preview.full[0], preview.full[1], aspect));
                }}
              />
            )}
          </Field>
          {std?.print && (
            <Field label={tx("Print sheet")} className="max-w-sm">
              {(p) => (
                <select {...p} className={inputClass} value={sheet} onChange={(e) => setSheet(e.target.value as SheetName)}>
                  {(Object.keys(SHEETS) as SheetName[]).map((k) => <option key={k} value={k}>{tx(SHEETS[k].label)}</option>)}
                </select>
              )}
            </Field>
          )}
          {target && crop.width < target.width && <p className="text-sm text-amber-700 dark:text-amber-400">{tx("The framed area is {actual} pixels wide, less than the {required} needed, so the result will be enlarged and may look soft. Use a higher-resolution photo if you can.", { actual: crop.width, required: target.width })}</p>}
          <Button variant="primary" disabled={busy} onClick={() => void make()}>{busy ? tx("Preparing…") : tx("Make photo")}</Button>
        </section>
      )}

      {preview && mode === "check" && (
        <figure className="w-48">
          <img src={preview.url} alt={tx("The chosen photo")} className="rounded border" />
        </figure>
      )}

      {(checks.length > 0 || bg) && (
        <section aria-labelledby="check-heading" className="space-y-2 rounded-2xl border bg-card p-4">
          <h2 id="check-heading" className="font-semibold">{checks.length ? tx(summary(checks) === "pass" ? "Checks: meets the stated file requirements" : summary(checks) === "fail" ? "Checks: does not meet the requirements" : "Checks: some things can't be checked") : tx("Checks")}</h2>
          {mode === "crop" && !checked
            ? <p className="text-sm">{tx("We’ll check the dimensions after you make the photo.")}</p>
            : <CheckList checks={checks} label={tx("File checks")} />}
          {bg && <p className="text-sm text-muted-foreground">{describeBackground(bg, tx)}</p>}
          <p className="text-xs text-muted-foreground">{tx("Only the file is checked. Pose, expression, lighting, glasses and whether the photo is recent are for you to check against the rules above.")}</p>
        </section>
      )}

      {outputs.length > 0 && (
        <section aria-labelledby="out-heading" className="space-y-3">
          <h2 id="out-heading" ref={resultHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx("Result")}</h2>
          <ul aria-label={tx("Results")} className="grid gap-3 sm:grid-cols-2">
            {outputs.map((o) => (
              <li key={o.name} className="min-w-0">
                <OutputFile name={o.name} blob={o.blob} note={o.detail.type === "photo" ? tx("{width} × {height} pixels, {bytes} bytes{padding}", { width: o.detail.width, height: o.detail.height, bytes: o.blob.size, padding: o.detail.padded ? tx(" ({bytes} bytes of padding)", { bytes: o.detail.padded }) : "" }) : tx("{count} copies at exactly {width} × {height} mm when printed at {dpi} DPI on {sheet}. Print at 100% (actual size), not fit to page.", { count: o.detail.count, width: o.detail.width, height: o.detail.height, dpi: DPI, sheet: tx(SHEETS[o.detail.sheet].label) })}>
                  <img src={o.url} alt={tx("Preview of {name}", { name: o.name })} className="max-h-64 max-w-full rounded border object-contain" />
                  <SendTo files={[new File([o.blob], o.name, { type: o.blob.type })]} from="passport-photo" />
                </OutputFile>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function describeBackground(s: { brightness: number; variation: number; saturation: number }, tx: GovText): string {
  const pct = Math.round(s.brightness * 100);
  const plain = s.variation < 0.08 && s.saturation < 0.15;
  const light = s.brightness > 0.8;
  return tx("Background estimate (from the edges of the photo): {brightness}% brightness, {appearance}. {guidance}", { brightness: pct, appearance: tx(plain ? "even" : "uneven or coloured"), guidance: tx(light && plain ? "It looks plain and light." : "It may not be plain and light enough: retake the photo against a plain white wall with even lighting. This tool doesn't change backgrounds, because authorities reject edited photos.") });
}

/** The photo with a movable fixed-shape crop box. Coordinates in `crop` are full-image pixels. */
function CropBox({ preview, crop, aspect, onChange, guide }: { preview: { url: string; w: number; h: number; full: [number, number] }; crop: Rect; aspect: number; onChange: (r: Rect) => void; guide: { min: number; max: number } | null }) {
  const tx = useToolText();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: Rect } | null>(null);
  const [W, H] = preview.full;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const scale = () => W / ref.current!.getBoundingClientRect().width;
  const move = (dx: number, dy: number) => onChange(clampCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, W, H, aspect));
  const onKey = (e: KeyboardEvent) => {
    const step = Math.max(1, Math.round(W / 100)) * (e.shiftKey ? 10 : 1);
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) {
      e.preventDefault();
      move(...d[e.key]!);
    }
  };
  const top = guide ? (1 - guide.max) / 2 : 0;
  return (
    <div ref={ref} dir="ltr" className="relative max-w-full touch-none select-none overflow-hidden rounded border" style={{ width: Math.min(560, preview.w), aspectRatio: `${W} / ${H}` }}>
      <img src={preview.url} alt={tx("Your photo")} className="pointer-events-none h-full w-full" draggable={false} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={tx("Crop position")}
        aria-valuetext={tx("Left {x}, top {y}, {width} by {height} pixels", { x: crop.x, y: crop.y, width: crop.width, height: crop.height })}
        aria-valuenow={crop.x}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, W - crop.width)}
        onKeyDown={onKey}
        onPointerDown={(e: RPointerEvent) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, start: crop };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const k = scale();
          onChange(clampCrop({ ...drag.current.start, x: drag.current.start.x + (e.clientX - drag.current.x) * k, y: drag.current.start.y + (e.clientY - drag.current.y) * k }, W, H, aspect));
        }}
        onPointerUp={() => (drag.current = null)}
        className="absolute cursor-move outline outline-2 outline-white focus-visible:outline-4 focus-visible:outline-primary"
        style={{ left: pct(crop.x, W), top: pct(crop.y, H), width: pct(crop.width, W), height: pct(crop.height, H), boxShadow: "0 0 0 9999px rgba(0,0,0,0.5)" }}
        data-testid="crop-box"
      >
        {guide && (
          <>
            <div aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-sky-400" style={{ top: `${top * 100}%` }} />
            <div aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-amber-400" style={{ top: `${(top + guide.min) * 100}%` }} />
            <div aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-amber-400" style={{ top: `${(top + guide.max) * 100}%` }} />
          </>
        )}
      </div>
    </div>
  );
}
