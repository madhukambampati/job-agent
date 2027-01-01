import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { checkDecodable, FilePicker, loadFile, processImage, type LoadedFile } from "@platform/image-tools/ui";
import { saveImagePdf, type ImagesToPdfOptions, type PageSizeName, type PdfImage } from "../engine";
import { errorText, formatBytes, outName, pdfBlob, PdfResults } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

interface Item {
  id: number;
  file: File;
  loaded?: LoadedFile;
  error?: string;
}
let ids = 0;
const MAX_IMAGES = 200;

/** Pass JPEG and PNG to the PDF engine without re-encoding their pixels. */
async function toPdfImage(f: LoadedFile): Promise<{ img: PdfImage; converted: boolean }> {
  const i = f.info!;
  if (f.kind === "jpeg" || f.kind === "png") {
    return { img: { bytes: f.bytes, kind: f.kind, width: i.width, height: i.height, orientation: i.orientation, dpi: i.dpi?.x }, converted: false };
  }
  const format = i.hasAlpha ? "image/png" : "image/jpeg";
  const r = await processImage(f, { format, quality: 0.92 });
  return { img: { bytes: new Uint8Array(await r.blob.arrayBuffer()), kind: format === "image/png" ? "png" : "jpeg", width: r.width, height: r.height, orientation: 1, dpi: i.dpi?.x }, converted: true };
}

export default function ImagesToPdf({ intro }: { intro?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [opts, setOpts] = useState<ImagesToPdfOptions>({ pageSize: "a4", orientation: "auto", margin: 28 });
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([items, opts]);

  const add = (files: File[]) => {
    const fresh = files.slice(0, Math.max(0, MAX_IMAGES - items.length)).map((file) => ({ id: ++ids, file }));
    if (!fresh.length) return;
    setItems((p) => [...p, ...fresh]);
    for (const it of fresh) {
      // A removed image can finish loading after a later PDF is already ready.
      const finish = (patch: Pick<Item, "loaded" | "error">) => setItems(current =>
        current.includes(it) ? current.map(item => item === it ? { ...item, ...patch } : item) : current,
      );
      void loadFile(it.file).then((loaded) => {
        checkDecodable(loaded);
        finish({ loaded });
      }).catch((e) => finish({ error: errorText(e) }));
    }
  };
  const move = (i: number, d: number) => setItems((a) => {
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    const b = [...a];
    [b[i], b[j]] = [b[j]!, b[i]!];
    return b;
  });
  const ready = items.filter((i) => i.loaded);

  const make = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      let converted = 0;
      const imgs: PdfImage[] = [];
      for (const it of ready) {
        const r = await toPdfImage(it.loaded!);
        if (r.converted) converted++;
        imgs.push(r.img);
      }
      const bytes = await saveImagePdf(imgs, opts);
      setResults([{ name: outName(ready[0]!.file.name, ready.length > 1 ? "-and-more" : ""), blob: pdfBlob(bytes), note: `${imgs.length} page${imgs.length === 1 ? "" : "s"}${converted ? `; ${converted} image${converted === 1 ? " was" : "s were"} converted to JPG or PNG first` : "; images embedded without re-compressing"}` }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      <FilePicker label="Choose images" hint="JPG, PNG, HEIC, WebP, AVIF, TIFF and more. Nothing is uploaded." onFiles={add} disabled={busy} />
      {items.length > 0 && (
        <ol className="space-y-2" aria-label="Chosen images">
          {items.map((it, i) => (
            <li key={it.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm">
              <span className="w-6 text-end text-muted-foreground">{i + 1}.</span>
              <div className="min-w-0 flex-1 basis-32">
                <p className="truncate font-medium">{it.file.name}</p>
                <p className="text-muted-foreground">{formatBytes(it.file.size)}{it.loaded?.info ? ` · ${it.loaded.info.displayWidth} × ${it.loaded.info.displayHeight} · ${it.loaded.kind.toUpperCase()}` : it.error ? "" : " · Reading…"}</p>
                {it.error && <p role="alert" className="text-xs font-medium text-destructive">{it.error}</p>}
              </div>
              <div className="ms-auto flex flex-wrap items-center gap-2">
                <Button variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.file.name} up`}>↑</Button>
                <Button variant="ghost" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.file.name} down`}>↓</Button>
                <Button variant="ghost" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} aria-label={`Remove ${it.file.name}`}>✕</Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <section aria-labelledby="pdf-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="pdf-options" className="font-semibold">Pages</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Page size">
            {(p) => (
              <select {...p} className={inputClass} value={opts.pageSize} onChange={(e) => setOpts({ ...opts, pageSize: e.target.value as PageSizeName })}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="legal">US Legal</option>
                <option value="fit">Same as each image</option>
              </select>
            )}
          </Field>
          {opts.pageSize !== "fit" && (
            <>
              <Field label="Orientation">
                {(p) => (
                  <select {...p} className={inputClass} value={opts.orientation} onChange={(e) => setOpts({ ...opts, orientation: e.target.value as ImagesToPdfOptions["orientation"] })}>
                    <option value="auto">Match each image</option>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                )}
              </Field>
              <Field label="Margin">
                {(p) => (
                  <select {...p} className={inputClass} value={opts.margin} onChange={(e) => setOpts({ ...opts, margin: Number(e.target.value) })}>
                    <option value={0}>None</option>
                    <option value={14}>Small (5 mm)</option>
                    <option value={28}>Medium (10 mm)</option>
                    <option value={57}>Large (20 mm)</option>
                  </select>
                )}
              </Field>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={!ready.length || busy || ready.length !== items.length} onClick={() => void make()}>{busy ? "Making PDF…" : `Make PDF${ready.length ? ` (${ready.length} page${ready.length === 1 ? "" : "s"})` : ""}`}</Button>
          {items.length > 0 && !busy && <Button variant="ghost" onClick={() => setItems([])}>Clear all</Button>}
        </div>
      </section>
      <PdfResults results={results} zipName="images.zip" error={error} />
    </div>
  );
}
