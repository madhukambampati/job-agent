import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { aspectLabel, DPI_FORMATS, formatBytes, outputName, printSize, exportDpi, type ImageInfo } from "../engine";
import { ImageError, type LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { checkReadable, useBatch } from "../components/batch";

/** Two decimals from 0.01 MP up; smaller images get two significant digits rather than "0.00". */
const megapixels = (px: number) => { const mp = px / 1e6; return mp >= 0.01 ? mp.toFixed(2) : mp.toPrecision(2); };
const cm = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");

function PrintCell({ info, dpi }: { info: ImageInfo; dpi: number | null }) {
  if (!dpi) return <>—</>;
  const p = printSize({ width: info.displayWidth, height: info.displayHeight }, dpi);
  return <>{cm(p.cm.width)} × {cm(p.cm.height)} cm<br /><span className="text-muted-foreground">{cm(p.inches.width)} × {cm(p.inches.height)} in</span></>;
}

export default function ImageDimensions() {
  const [dpiText, setDpiText] = useState("300");
  const batch = useBatch([dpiText], checkReadable);
  const dpi = /^\d+$/.test(dpiText) ? Number(dpiText) : NaN;
  const dpiError = !(dpi >= 1 && dpi <= 65535) ? "Enter a whole number from 1 to 65535." : undefined;

  const writeDpi = async (f: LoadedFile) => {
    if (!(DPI_FORMATS as readonly string[]).includes(f.kind)) throw new ImageError(`${f.kind.toUpperCase()} files don't store a DPI value this tool can change. Convert to JPG or PNG first.`);
    if (f.kind === "tiff" && f.info?.exif?.hasGpsIfd) throw new ImageError("This TIFF contains location data. Convert to PNG first to remove it, then set the DPI.");
    const out = exportDpi(f.bytes, dpi);
    if (!out) throw new ImageError("This file's structure couldn't be updated. It may be damaged.");
    return { blob: new Blob([out as BlobPart], { type: f.file.type || `image/${f.kind}` }), name: outputName(f.file.name, f.kind === "jpeg" ? "jpg" : f.kind === "tiff" ? "tif" : f.kind, `-${dpi}dpi`), note: f.kind === "jpeg" || f.kind === "png" ? "DPI updated. Personal EXIF tags removed without recompressing the image." : "DPI updated. Other metadata may remain." };
  };

  const rows = batch.readable.filter((i) => i.loaded?.info);
  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label="Dimensions table (scrolls sideways on small screens)">
          <table className="w-full text-start text-sm">
            <caption className="p-3 text-start font-semibold">Dimensions and resolution</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                {["File", "Format", "Pixels (W × H)", "Megapixels", "Aspect ratio", "DPI in file", "Print size at that DPI", `Print size at ${Number.isFinite(dpi) ? dpi : "…"} DPI`, "File size"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((it) => {
                const i = it.loaded!.info!;
                return (
                  <tr key={it.id} className="border-t align-top">
                    <th scope="row" className="max-w-48 break-all px-3 py-2 font-medium">{it.file.name}</th>
                    <td className="px-3 py-2">{i.kind.toUpperCase()}</td>
                    <td className="px-3 py-2">{i.displayWidth} × {i.displayHeight}{i.orientation !== 1 && <span className="block text-xs text-muted-foreground">stored {i.width} × {i.height}, rotated by EXIF</span>}</td>
                    <td className="px-3 py-2">{megapixels(i.width * i.height)}</td>
                    <td className="px-3 py-2">{aspectLabel({ width: i.displayWidth, height: i.displayHeight })}</td>
                    <td className="px-3 py-2">{i.dpi ? <>{i.dpi.x === i.dpi.y ? i.dpi.x : `${i.dpi.x} × ${i.dpi.y}`}<span className="block text-xs text-muted-foreground">{i.dpi.source}</span></> : <>Not set<span className="block text-xs text-muted-foreground">apps usually assume 72 or 96</span></>}</td>
                    <td className="px-3 py-2"><PrintCell info={i} dpi={i.dpi?.x ?? null} /></td>
                    <td className="px-3 py-2"><PrintCell info={i} dpi={Number.isFinite(dpi) && dpi > 0 ? dpi : null} /></td>
                    <td className="px-3 py-2">{formatBytes(it.file.size)}<span className="block text-xs text-muted-foreground">{it.file.size.toLocaleString()} bytes</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <section aria-labelledby="dpi-heading" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="dpi-heading" className="font-semibold">Change the DPI</h2>
        <p className="text-sm text-muted-foreground">DPI only sets the printed size; it doesn't add detail. Forms that ask for “300 DPI” usually check this value. Works on JPG, PNG, BMP and TIFF, without re-compressing.</p>
        <p className="text-sm text-muted-foreground">JPG and PNG copies discard personal EXIF tags, including GPS. Orientation and colour profiles are kept. BMP and TIFF may retain metadata. TIFF files with detected GPS are blocked.</p>
        <Field label="New DPI" error={dpiError} className="max-w-48">
          {(p) => <input {...p} inputMode="numeric" className={inputClass} value={dpiText} onChange={(e) => setDpiText(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running || Boolean(dpiError)} onClick={() => void batch.run(writeDpi)}>
            {`Set ${Number.isFinite(dpi) ? dpi : ""} DPI${batch.readable.length > 1 ? ` on ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="images-dpi.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={(it) => (it.loaded?.info ? `${it.loaded.info.displayWidth} × ${it.loaded.info.displayHeight}` : it.loaded ? "not an image" : null)} />
    </div>
  );
}
