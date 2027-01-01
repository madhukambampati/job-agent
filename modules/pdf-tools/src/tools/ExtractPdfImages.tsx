import { useState } from "react";
import { Button } from "@platform/ui";
import { extractImages, openPdf } from "../engine";
import { errorText, outName, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

async function pixelsToPng(px: Uint8Array, channels: 1 | 3, w: number, h: number): Promise<Blob> {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < w * h; i++, j += channels) {
    const o = i * 4;
    if (channels === 3) { img.data[o] = px[j]!; img.data[o + 1] = px[j + 1]!; img.data[o + 2] = px[j + 2]!; }
    else img.data[o] = img.data[o + 1] = img.data[o + 2] = px[j]!;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.convertToBlob({ type: "image/png" });
}

/** Saves the pictures stored inside a PDF, as stored (JPEGs are copied byte for byte). */
export default function ExtractPdfImages() {
  const list = usePdfList(false, "extract");
  const it = list.ready[0];
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items]);
  const [note, setNote] = usePdfOutput([list.items], "");
  const run = async () => {
    if (!it?.bytes) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]); setNote("");
    try {
      const { images, skipped } = extractImages(await openPdf(it.bytes, it.password));
      if (images.length > 500) throw new Error("This PDF has more than 500 images; that's more than this tool saves at once.");
      const out: PdfResult[] = [];
      for (const [i, im] of images.entries()) {
        const n = String(i + 1).padStart(3, "0");
        if (im.kind === "pixels") out.push({ name: outName(it.file.name, `-image-${n}`, "png"), blob: await pixelsToPng(im.pixels, im.channels, im.width, im.height), note: `${im.width} × ${im.height}` });
        else out.push({ name: outName(it.file.name, `-image-${n}`, im.kind === "jpeg" ? "jpg" : "jp2"), blob: new Blob([im.bytes as BlobPart], { type: im.kind === "jpeg" ? "image/jpeg" : "image/jp2" }), note: `${im.width} × ${im.height}, as stored` });
      }
      setResults(out);
      setNote(!images.length && !skipped ? "This PDF has no stored pictures (scans in some PDFs are drawn differently; PDF to Images saves whole pages)." : skipped ? `${skipped} image${skipped === 1 ? " uses" : "s use"} an encoding this tool doesn't convert (such as CMYK, indexed colour or fax compression) and ${skipped === 1 ? "was" : "were"} skipped. PDF to Images can save the whole pages instead.` : "");
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && <Button variant="primary" disabled={busy} onClick={() => void run()}>{busy ? "Extracting…" : "Extract images"}</Button>}
      {note && <p role="status" className="text-sm">{note}</p>}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName={it ? outName(it.file.name, "-images", "zip") : "images.zip"} error={error} />
      <p className="text-xs text-muted-foreground">Images smaller than 16 pixels and transparency masks are left out. Images are saved at the resolution stored in the PDF, which may differ from how large they look on the page.</p>
    </div>
  );
}
