import { useToolText } from "@platform/ui";
import { useEffect, useRef, useState } from "react";
import { Button, downloadFile, SendTo } from "@platform/ui";
import { decodeImage, loadFile } from "../browser/decode";
import { render } from "../browser/render";
import { FilePicker } from "../components/FilePicker";
import { ComparePreview, DEFAULT_AREA, DEFAULT_DONOR, RepairArea, RepairClient, RepairControls, useBlobUrl, type PercentRect, type RepairMethod } from "../repair";

export default function ImageWatermark() {
  const tx = useToolText();
  const [original, setOriginal] = useState<{ file: File; blob: Blob; canvas: HTMLCanvasElement; name: string } | null>(null);
  const [area, setArea] = useState<PercentRect>(DEFAULT_AREA);
  const [donor, setDonor] = useState(DEFAULT_DONOR);
  const [method, setMethod] = useState<RepairMethod>("blend");
  const [result, setResult] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const client = useRef(new RepairClient());
  const abort = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const before = useBlobUrl(original?.blob ?? null), after = useBlobUrl(result);
  useEffect(() => () => { generation.current++; abort.current?.abort(); client.current.dispose(); }, []);
  useEffect(() => () => { if (original) original.canvas.width = original.canvas.height = 0; }, [original]);
  const invalidate = () => { setResult(null); setError(""); };

  const choose = async (files: File[]) => {
    if (!files[0]) return;
    const id = ++generation.current;
    invalidate(); setOriginal(null); setBusy("Opening image…");
    try {
      const loaded = await loadFile(files[0]);
      if (loaded.info && loaded.info.width * loaded.info.height > 20_000_000) throw new Error("Use an image up to 20 megapixels. Resize a copy first for larger photos.");
      const decoded = await decodeImage(loaded);
      let canvas: HTMLCanvasElement;
      try {
        if (decoded.width * decoded.height > 20_000_000) throw new Error("Use an image up to 20 megapixels. Resize a copy first for larger photos.");
        canvas = render(decoded).canvas;
      } finally { decoded.close(); }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("The preview could not be created.")), "image/png"));
      if (id !== generation.current) { canvas.width = canvas.height = 0; return; }
      setOriginal({ file: files[0], canvas, blob, name: files[0].name }); setArea(DEFAULT_AREA); setDonor(DEFAULT_DONOR);
    } catch (e) { if (id === generation.current) setError(e instanceof Error ? e.message : "The image could not be opened."); }
    finally { if (id === generation.current) setBusy(""); }
  };
  const preview = async () => {
    if (!original) return;
    invalidate(); setBusy("Replacing selected pixels…");
    const ctrl = abort.current = new AbortController();
    const canvas = document.createElement("canvas"); canvas.width = original.canvas.width; canvas.height = original.canvas.height;
    try {
      const context = canvas.getContext("2d"); if (!context) throw new Error("The browser could not create a drawing surface.");
      context.drawImage(original.canvas, 0, 0);
      await client.current.paint(context, canvas.width, canvas.height, area, method, donor, ctrl.signal);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("The result could not be saved.")), "image/png"));
      if (!ctrl.signal.aborted) setResult(new File([blob], `${original.name.replace(/\.[^.]+$/, "")}-cleaned.png`, { type: "image/png" }));
    } catch (e) { setError(ctrl.signal.aborted ? "Cancelled." : e instanceof Error ? e.message : "The selected area could not be replaced."); }
    finally { canvas.width = canvas.height = 0; setBusy(""); abort.current = null; }
  };
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">{tx("Manual repair for small marks on simple backgrounds. Large or diagonal marks over text, faces or texture usually cannot be repaired cleanly. This estimates replacement pixels and cannot recover covered detail. Your files stay on this device.")}</p>
    <p className="text-sm">{tx("Use only on images you own or have permission to modify.")}</p>
    <FilePicker multiple={false} label={tx("Choose an image")} disabled={!!busy} onFiles={(files) => void choose(files)} hint={tx("Up to 20 megapixels. Animated files use their first frame; output is a new PNG without source metadata.")} />
    {original && <>
      <RepairControls area={area} onArea={(v) => { invalidate(); setArea(v); }} method={method} onMethod={(v) => { invalidate(); setMethod(v); }} donor={donor} onDonor={(v) => { invalidate(); setDonor(v); }} disabled={!!busy} />
      {before && <RepairArea src={before} width={original.canvas.width} height={original.canvas.height} area={area} onArea={(v) => { invalidate(); setArea(v); }} donor={method === "patch" ? donor : undefined} disabled={!!busy} />}
      <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={!!busy} onClick={() => void preview()}>{tx("Preview repair")}</Button><Button disabled={!!busy} onClick={() => { invalidate(); setArea(DEFAULT_AREA); setDonor(DEFAULT_DONOR); setMethod("blend"); }}>{tx("Reset")}</Button>{busy && <Button onClick={() => abort.current?.abort()} disabled={!abort.current}>{tx("Cancel")}</Button>}</div>
    </>}
    <p role="status" className="text-sm text-muted-foreground">{tx(busy)}</p>
    {busy && <progress aria-label={tx("Image repair progress")} className="w-full" />}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{tx(error)}</p>}
    {result && after && original && before && <section aria-label={tx("Repair result")} className="space-y-3 rounded-2xl border bg-card p-4">
      <ComparePreview before={before} after={after} width={original.canvas.width} height={original.canvas.height} />
      <p className="text-sm text-muted-foreground">{tx("Check edges and detail before downloading. Change the area or method and preview again if needed; each attempt starts from the original.")}</p>
      <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => downloadFile(result.name, result)}>{tx("Download cleaned PNG")}</Button><Button onClick={() => downloadFile(original.file.name, original.file)}>{tx("Download original")}</Button><Button onClick={invalidate}>{tx("Undo repair")}</Button><Button onClick={() => void preview()}>{tx("Retry repair")}</Button></div><SendTo files={[result]} />
    </section>}
  </div>;
}
