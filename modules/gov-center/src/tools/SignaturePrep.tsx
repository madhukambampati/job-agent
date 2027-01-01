import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useEffect, useRef, useState } from "react";
import { Button, focusResult, OutputFile, SendTo, useOptInStorage } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { cleanInk, describeRequirement, EMPTY_CUSTOM, fitInside, inkBounds, otsu, parseCustom, summary, validate, type CustomInput, type FileFacts, type Requirement } from "../engine";
import { drawCrop, fileFacts, ImageError, jpegWithin, loadFile } from "../browser/image";
import { ApprovalNote, CheckList, CustomRequirementForm } from "../components";
import { decodeImage } from "@platform/image-tools/ui";

/** Longest side used for analysing a signature photo. */
const WORK_SIDE = 2000;

/**
 * Turns a photo or scan of a signature on paper into the file a form asks for: cropped to the ink,
 * paper made white, fitted (never stretched) into the required pixel size and file size.
 */
export default function SignaturePrep() {
  const tx = useToolText();
  const [custom, setCustom] = useOptInStorage<CustomInput>("gov.signature.custom", EMPTY_CUSTOM, true);
  const [clean, setClean] = useState(false);
  const [ink, setInk] = useState<"black" | "blue" | "original">("black");
  const [file, setFile] = useState<File | null>(null);
  const [out, setOut] = useState<{ name: string; blob: Blob; url: string; width: number; height: number; padded: number } | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [checked, setChecked] = useState<{ requirement: Requirement; facts: FileFacts } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const { requirement: req, errors } = parseCustom(custom, tx);
  const ok = Object.keys(errors).length === 0;
  const checks = checked ? validate(checked.requirement, checked.facts, tx) : [];

  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url); }, [out]);
  useEffect(() => { if (out) focusResult(resultHeading.current); }, [out]);
  const invalidate = () => { generation.current++; setOut(null); setChecked(null); setError(null); };

  const make = async () => {
    if (!file) return;
    const operation = beginToolOperation();
    const version = generation.current;
    setBusy(true);
    setError(null);
    setOut(null);
    setChecked(null);
    try {
      const lf = await loadFile(file);
      const d = await decodeImage(lf);
      const { width, height } = d;
      d.close();
      const s = Math.min(1, WORK_SIDE / Math.max(width, height));
      const ww = Math.max(1, Math.round(width * s)), wh = Math.max(1, Math.round(height * s));
      const work = await drawCrop(lf, { x: 0, y: 0, width, height }, ww, wh);
      const ctx = work.getContext("2d")!;
      const data = ctx.getImageData(0, 0, ww, wh);
      const t = otsu(data.data, ww * wh);
      const box = inkBounds(data.data, ww, wh, t);
      if (!box) throw new ImageError("No signature was found: the picture looks blank. Sign in dark ink on plain white paper and photograph it in good light.");
      if (clean) {
        cleanInk(data.data, ww * wh, t, ink === "blue" ? [16, 40, 140] : [0, 0, 0]);
        ctx.putImageData(data, 0, 0);
      }
      // Output size: as required, or the ink's own size (at most 600 pixels wide).
      const W = req.widthPx ?? (req.heightPx ? Math.round((box.width / box.height) * req.heightPx) : Math.min(600, box.width));
      const H = req.heightPx ?? Math.round((box.height / box.width) * W);
      const fit = fitInside(box.width, box.height, W, H);
      const outC = document.createElement("canvas");
      outC.width = W;
      outC.height = H;
      const o = outC.getContext("2d")!;
      o.fillStyle = "#ffffff";
      o.fillRect(0, 0, W, H);
      o.imageSmoothingQuality = "high";
      o.drawImage(work, box.x, box.y, box.width, box.height, fit.x, fit.y, fit.width, fit.height);
      work.width = work.height = 0;
      const jpg = await jpegWithin(outC, { minBytes: req.minBytes, maxBytes: req.maxBytes }, req.dpi ?? 300, tx);
      outC.width = outC.height = 0;
      const name = `${file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "signature"}-${W}x${H}.jpg`;
      const facts = await fileFacts(jpg.blob, name);
      if (version !== generation.current) return;
      setOut({ name, blob: jpg.blob, url: URL.createObjectURL(jpg.blob), width: W, height: H, padded: jpg.padded });
      setChecked({ requirement: req, facts });
      if (jpg.blob.size) operation.success();
    } catch (e) {
      if (version === generation.current) operation.failure();
      if (version === generation.current) setError(e instanceof ImageError ? tx(e.message) : e instanceof Error ? e.message : tx("Something went wrong."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ApprovalNote />
      <FilePicker multiple={false} label={tx("Choose a signature photo or scan")} hint={tx("Sign in dark ink on plain white paper. The picture stays on your device.")} onFiles={(f) => { invalidate(); setFile(f[0] ?? null); }} disabled={busy} />
      {file && <p className="text-sm text-muted-foreground">Chosen: {file.name}</p>}
      <section aria-labelledby="sig-req" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="sig-req" className="font-semibold">{tx("What the form asks for")}</h2>
        <CustomRequirementForm value={custom} onChange={(v) => { invalidate(); setCustom(v); }} fields={["widthPx", "heightPx", "minKb", "maxKb", "dpi"]} />
        {describeRequirement(req, tx).length > 0 && <p className="text-sm text-muted-foreground">{describeRequirement(req, tx).join(" · ")}</p>}
        <p role="note" className="rounded-lg bg-muted p-3 text-sm">{tx("Check your form’s rules before editing. If it requires an unaltered signature, use the original scan. Only clean the paper and ink if the form permits it.")}</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={clean} onChange={(e) => { invalidate(); setClean(e.target.checked); }} />
          <span>{tx("Make the paper white and the ink solid")}<span className="block text-xs text-muted-foreground">{tx("Removes shadows and paper tint. Turn off to keep the picture as it is (only cropped and resized).")}</span></span>
        </label>
        {clean && (
          <fieldset className="flex flex-wrap gap-3 text-sm">
            <legend className="sr-only">{tx("Ink colour")}</legend>
            {(["black", "blue"] as const).map((v) => (
              <label key={v} className="flex items-center gap-1">
                <input type="radio" name="ink" className="accent-[var(--primary)]" checked={ink === v} onChange={() => { invalidate(); setInk(v); }} />
                {v === "black" ? tx("Black ink") : tx("Blue ink")}
              </label>
            ))}
          </fieldset>
        )}
        <Button variant="primary" disabled={!file || busy || !ok} onClick={() => void make()}>{busy ? tx("Preparing…") : tx("Prepare signature")}</Button>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      </section>
      {out && (
        <section aria-labelledby="sig-out" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="sig-out" ref={resultHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx("Result")}</h2>
          <OutputFile name={out.name} blob={out.blob} note={`${tx("{width} × {height} pixels, {bytes} bytes{padding}", { width: out.width, height: out.height, bytes: out.blob.size, padding: out.padded ? tx(" ({bytes} bytes of padding)", { bytes: out.padded }) : "" })}. ${tx("The signature is fitted without stretching; spare space is white.")}`}>
          <img src={out.url} alt={tx("Prepared signature")} className="max-h-40 max-w-full rounded border bg-white" />
          {checks.length > 0 && <p className="text-sm font-medium">{summary(checks) === "pass" ? tx("Meets every requirement you entered.") : tx("Doesn't meet everything you entered:")}</p>}
          <CheckList checks={checks} label={tx("Signature checks")} />
          <SendTo files={[new File([out.blob], out.name, { type: out.blob.type })]} from="signature-resizer" />
          </OutputFile>
        </section>
      )}
    </div>
  );
}
