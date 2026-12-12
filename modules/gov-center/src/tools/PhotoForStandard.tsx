import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { Button, downloadFile, Field, inputClass, useOptInStorage } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import {
  centredCrop, clampCrop, describeRequirement, EMPTY_CUSTOM, edgeStats, layoutSheet, parseCustom, printPixels, SHEETS, standardById, summary, validate,
  type Check, type CustomInput, type Rect, type Requirement, type SheetName,
} from "../engine";
import { drawCrop, fileFacts, ImageError, jpegWithin, loadFile, previewCanvas, type LoadedFile } from "../browser/image";
import { ApprovalNote, CheckList, CustomRequirementForm, SourceNote, StandardPicker } from "../components";

interface Output {
  name: string;
  blob: Blob;
  url: string;
  note: string;
}

const DPI = 300;

/**
 * Prepares a photo for an official standard: crop to the right shape and size (never retouch),
 * check the file, and make a print sheet. For authorities that crop the photo themselves or forbid
 * any change, it only checks the file.
 */
export default function PhotoForStandard({ defaultStandard = "india-passport-print" }: { defaultStandard?: string }) {
  const [sid, setSid] = useState(() => {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("standard") : null;
    return q && standardById(q)?.kind === "photo" ? q : defaultStandard;
  });
  const [custom, setCustom] = useOptInStorage<CustomInput>("gov.photo.custom", EMPTY_CUSTOM, true);
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [preview, setPreview] = useState<{ url: string; w: number; h: number; full: [number, number] } | null>(null);
  const [crop, setCrop] = useState<Rect | null>(null);
  const [sheet, setSheet] = useState<SheetName>("4x6");
  const [checks, setChecks] = useState<Check[]>([]);
  const [bg, setBg] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const std = sid === "custom" ? null : standardById(sid)!;
  const parsed = parseCustom(custom);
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

  useEffect(() => () => outputs.forEach((o) => URL.revokeObjectURL(o.url)), [outputs]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const reset = () => {
    setOutputs([]);
    setChecks([]);
    setBg(null);
    setError(null);
  };

  const choose = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    reset();
    setPreview(null);
    setCrop(null);
    try {
      const lf = await loadFile(f);
      setFile(lf);
      const p = await previewCanvas(lf);
      const blob = await new Promise<Blob | null>((r) => p.canvas.toBlob(r, "image/jpeg", 0.9));
      const s = p.canvas.width / p.width;
      const stats = edgeStats(p.canvas.getContext("2d")!.getImageData(0, 0, p.canvas.width, p.canvas.height).data, p.canvas.width, p.canvas.height);
      setBg(describeBackground(stats));
      p.canvas.width = p.canvas.height = 0;
      if (blob) setPreview({ url: URL.createObjectURL(blob), w: Math.round(p.width * s), h: Math.round(p.height * s), full: [p.width, p.height] });
      if (mode === "check") {
        const facts = await fileFacts(f);
        setChecks(validate(requirement, facts));
      }
    } catch (e) {
      setFile(null);
      setError(e instanceof ImageError ? e.message : `This file couldn't be read as an image. ${e instanceof Error ? e.message : ""}`);
    }
  };

  // A fresh centred crop whenever the photo or the shape changes.
  useEffect(() => {
    if (preview && mode === "crop") setCrop(centredCrop(preview.full[0], preview.full[1], aspect));
  }, [preview, aspect, mode]);

  // Re-check a photo already chosen when the requirement changes in check mode.
  useEffect(() => {
    if (file && mode === "check") void fileFacts(file.file).then((f) => setChecks(validate(requirement, f)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid, mode, file]);

  const make = async () => {
    if (!file || !crop || !target) return;
    setBusy(true);
    setError(null);
    setOutputs([]);
    try {
      const canvas = await drawCrop(file, crop, target.width, target.height);
      const limits = std ? { minBytes: std.requirement?.minBytes, maxBytes: std.requirement?.maxBytes } : { minBytes: customReq.minBytes, maxBytes: customReq.maxBytes };
      const dpi = std ? DPI : customReq.dpi ?? DPI;
      const digital = await jpegWithin(canvas, limits, dpi);
      const stats = edgeStats(canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      setBg(describeBackground(stats));
      const base = (file.file.name.replace(/\.[^.]+$/, "") || "photo").slice(0, 80);
      const out: Output[] = [];
      const digitalName = `${base}-${target.width}x${target.height}.jpg`;
      out.push({ name: digitalName, blob: digital.blob, url: URL.createObjectURL(digital.blob), note: `${target.width} × ${target.height} pixels, ${digital.blob.size.toLocaleString()} bytes${digital.padded ? ` (${digital.padded.toLocaleString()} bytes of padding)` : ""}` });
      // Check the file that will be downloaded, not the canvas.
      setChecks(validate(requirement, await fileFacts(digital.blob, digitalName)));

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
        const sheetJpg = await jpegWithin(sc, {}, DPI);
        sc.width = sc.height = 0;
        out.push({ name: `${base}-sheet-${sheet}.jpg`, blob: sheetJpg.blob, url: URL.createObjectURL(sheetJpg.blob), note: `${l.copies.length} copies at exactly ${std.print.widthMm} × ${std.print.heightMm} mm when printed at ${DPI} DPI on ${SHEETS[sheet].label}. Print at 100% ("actual size"), not "fit to page".` });
      }
      canvas.width = canvas.height = 0;
      setOutputs(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="std-heading" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="std-heading" className="font-semibold">Which photo?</h2>
        <StandardPicker kind="photo" value={sid} onChange={(v) => { setSid(v); reset(); }} />
        {std && <p className="text-sm text-muted-foreground">{std.print ? `${std.print.widthMm} × ${std.print.heightMm} mm · ` : ""}{describeRequirement(requirement).join(" · ")}</p>}
        <FilePicker multiple={false} label="Choose a photo" hint="JPG, PNG, HEIC and more. The photo stays on your device." onFiles={(f) => void choose(f)} disabled={busy} />
        {std ? (
          <>
            <details open className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">Official photo requirements</summary>
            <ul className="list-disc space-y-1 ps-5 text-sm">
              {std.rules.map((r) => <li key={r}>{r}</li>)}
              {std.background && <li>Background: {std.background}.</li>}
            </ul>
            </details>
            <SourceNote s={std} />
            {mode === "check" && <p className="rounded-lg bg-muted p-3 text-sm">This authority crops the photo itself, or doesn't allow it to be changed, so this tool <strong>only checks</strong> your file. Use the original photo straight from the camera.</p>}
          </>
        ) : (
          <>
            <CustomRequirementForm value={custom} onChange={setCustom} fields={["widthPx", "heightPx", "minKb", "maxKb", "dpi"]} />
            <ApprovalNote />
            {!customOk && <p className="text-sm text-muted-foreground">Enter at least the width and height in pixels.</p>}
            {customOk && <p className="text-sm text-muted-foreground">{describeRequirement(customReq).join(" · ")}</p>}
          </>
        )}
      </section>

      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}

      {preview && mode === "crop" && crop && (std || customOk) && (
        <section aria-labelledby="crop-heading" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="crop-heading" className="font-semibold">Position the photo</h2>
          <p className="text-sm text-muted-foreground">
            Drag the box (or use the arrow keys) and the size slider to frame your head and shoulders. The photo itself is only cropped and resized, never retouched.
            {std?.print?.headMinMm && ` Put the top of your head on the top dashed line and your chin between the two lower lines (head ${std.print.headMinMm}–${std.print.headMaxMm} mm).`}
          </p>
          <CropBox preview={preview} crop={crop} aspect={aspect} onChange={setCrop} guide={std?.print?.headMinMm ? { min: std.print.headMinMm / std.print.heightMm, max: std.print.headMaxMm! / std.print.heightMm } : null} />
          <Field label="Size of the box" className="max-w-sm">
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
            <Field label="Print sheet" className="max-w-sm">
              {(p) => (
                <select {...p} className={inputClass} value={sheet} onChange={(e) => setSheet(e.target.value as SheetName)}>
                  {(Object.keys(SHEETS) as SheetName[]).map((k) => <option key={k} value={k}>{SHEETS[k].label}</option>)}
                </select>
              )}
            </Field>
          )}
          {target && crop.width < target.width && <p className="text-sm text-amber-700 dark:text-amber-400">The framed area is {crop.width} pixels wide, less than the {target.width} needed, so the result will be enlarged and may look soft. Use a higher-resolution photo if you can.</p>}
          <Button variant="primary" disabled={busy} onClick={() => void make()}>{busy ? "Preparing…" : "Make photo"}</Button>
        </section>
      )}

      {preview && mode === "check" && (
        <figure className="w-48">
          <img src={preview.url} alt="The chosen photo" className="rounded border" />
        </figure>
      )}

      {(checks.length > 0 || bg) && (
        <section aria-labelledby="check-heading" className="space-y-2 rounded-2xl border bg-card p-4">
          <h2 id="check-heading" className="font-semibold">Checks{checks.length ? `: ${summary(checks) === "pass" ? "meets the stated file requirements" : summary(checks) === "fail" ? "does not meet the requirements" : "some things can't be checked"}` : ""}</h2>
          <CheckList checks={checks} label="File checks" />
          {bg && <p className="text-sm text-muted-foreground">{bg}</p>}
          <p className="text-xs text-muted-foreground">Only the file is checked. Pose, expression, lighting, glasses and whether the photo is recent are for you to check against the rules above.</p>
        </section>
      )}

      {outputs.length > 0 && (
        <section aria-labelledby="out-heading" className="space-y-3">
          <h2 id="out-heading" className="font-semibold">Result</h2>
          <ul aria-label="Results" className="grid gap-3 sm:grid-cols-2">
            {outputs.map((o) => (
              <li key={o.name} className="space-y-2 rounded-xl border bg-card p-3 text-sm">
                <img src={o.url} alt={`Preview of ${o.name}`} className="max-h-64 rounded border object-contain" />
                <p className="font-medium">{o.name}</p>
                <p className="text-muted-foreground">{o.note}</p>
                <Button onClick={() => downloadFile(o.name, o.blob)} aria-label={`Download ${o.name}`}>Download</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function describeBackground(s: { brightness: number; variation: number; saturation: number }): string {
  const pct = Math.round(s.brightness * 100);
  const plain = s.variation < 0.08 && s.saturation < 0.15;
  const light = s.brightness > 0.8;
  return `Background estimate (from the edges of the photo): ${pct}% brightness, ${plain ? "even" : "uneven or coloured"}. ${light && plain ? "It looks plain and light." : "It may not be plain and light enough: retake the photo against a plain white wall with even lighting. This tool doesn't change backgrounds, because authorities reject edited photos."}`;
}

/** The photo with a movable fixed-shape crop box. Coordinates in `crop` are full-image pixels. */
function CropBox({ preview, crop, aspect, onChange, guide }: { preview: { url: string; w: number; h: number; full: [number, number] }; crop: Rect; aspect: number; onChange: (r: Rect) => void; guide: { min: number; max: number } | null }) {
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
    <div ref={ref} className="relative max-w-full touch-none select-none overflow-hidden rounded border" style={{ width: Math.min(560, preview.w), aspectRatio: `${W} / ${H}` }}>
      <img src={preview.url} alt="Your photo" className="pointer-events-none h-full w-full" draggable={false} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Crop position"
        aria-valuetext={`Left ${crop.x}, top ${crop.y}, ${crop.width} by ${crop.height} pixels`}
        aria-valuenow={crop.x}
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
