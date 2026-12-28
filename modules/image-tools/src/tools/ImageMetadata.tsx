import { useState } from "react";
import { Button } from "@platform/ui";
import { canStripLosslessly, OUTPUT_EXT, outputName, readImageInfo, SENSITIVE_TAGS, stripMetadata, type ExifValue } from "../engine";
import { processImage } from "../browser/render";
import { ImageError, type LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { checkReadable, useBatch, type BatchItem, type BatchResult } from "../components/batch";

const fmt = (v: ExifValue) => (Array.isArray(v) ? v.map((n) => (Number.isInteger(n) ? n : n.toFixed(4))).join(", ") : typeof v === "number" && !Number.isInteger(v) ? String(Math.round(v * 10000) / 10000) : String(v));

/** Everything identifying in a file, before removal. */
function Findings({ item }: { item: BatchItem }) {
  const info = item.loaded?.info;
  if (!item.loaded) return null;
  if (!info) return <p className="text-sm text-muted-foreground">{item.file.name}: not an image this tool can read.</p>;
  const tags = Object.entries(info.exif?.tags ?? {}).filter(([k]) => !["XMP", "ICCProfile"].includes(k));
  return (
    <article className="space-y-2 rounded-xl border bg-card p-4 text-sm" aria-label={`Metadata in ${item.file.name}`}>
      <h3 className="font-semibold">{item.file.name}</h3>
      <p className="text-muted-foreground">{info.kind.toUpperCase()} · {info.displayWidth} × {info.displayHeight}</p>
      {info.exif?.gps && (
        <p role="note" className="rounded-lg border border-destructive/50 bg-destructive/10 p-2 font-medium">
          This photo contains the location where it was taken: {info.exif.gps.latitude.toFixed(5)}, {info.exif.gps.longitude.toFixed(5)}. Anyone you send the original to can see it.
        </p>
      )}
      <p>{info.metadata.length ? <>Contains: {info.metadata.join(", ")}.</> : "No metadata found."}</p>
      {info.notes.map((n) => <p key={n} className="text-xs text-muted-foreground">{n}</p>)}
      {tags.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">Show the {tags.length} EXIF fields</summary>
          <table className="mt-2 w-full text-start text-xs">
            <caption className="sr-only">EXIF fields in {item.file.name}</caption>
            <thead><tr><th scope="col" className="py-1 pe-3">Field</th><th scope="col" className="py-1">Value</th></tr></thead>
            <tbody>
              {tags.map(([k, v]) => (
                <tr key={k} className="border-t">
                  <th scope="row" className="py-1 pe-3 font-normal">{k}{SENSITIVE_TAGS.has(k) && <span className="ms-1 rounded bg-muted px-1 text-[10px] uppercase">personal</span>}</th>
                  <td className="break-all py-1">{fmt(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </article>
  );
}

/** Confirms the cleaned file really has no EXIF, GPS, XMP or text left; throws otherwise. */
function verify(bytes: Uint8Array, keepColor: boolean): void {
  const after = readImageInfo(bytes);
  if (!after) throw new ImageError("Unable to verify the cleaned image. The file was not offered for download.");
  const leftover = after.metadata.filter((m) => !(keepColor && m === "ICC colour profile") && !(m === "EXIF" && after.exif && Object.keys(after.exif.tags).every((k) => k === "Orientation")));
  if (leftover.length) throw new ImageError(`Could not remove everything: ${leftover.join(", ")} remained. The file was not offered for download.`);
}

export default function ImageMetadata() {
  const [keepColor, setKeepColor] = useState(true);
  const [keepOrientation, setKeepOrientation] = useState(true);

  const batch = useBatch([keepColor, keepOrientation], checkReadable);
  const clean = async (f: LoadedFile): Promise<BatchResult> => {
    if (f.kind === "svg") throw new ImageError("SVG files are text: open them in a text editor to remove <metadata> elements. This tool doesn't change SVGs.");
    if (f.info && !f.info.metadata.length && canStripLosslessly(f.bytes)) {
      return { blob: new Blob([f.bytes as BlobPart], { type: f.file.type }), name: f.file.name, note: "No metadata found; the file is unchanged." };
    }
    const r = stripMetadata(f.bytes, { keepColorProfile: keepColor, keepOrientation });
    if (r) {
      verify(r.bytes, keepColor);
      const kept = r.kept.length ? ` Kept: ${r.kept.join(", ")}.` : "";
      return {
        blob: new Blob([r.bytes as BlobPart], { type: f.file.type || `image/${f.kind}` }),
        name: outputName(f.file.name, f.kind === "jpeg" ? "jpg" : f.kind, "-clean"),
        note: `Removed without re-compressing: ${r.removed.join(", ") || "nothing"}.${kept} Checked: no personal metadata remains.`,
      };
    }
    // HEIC, AVIF, TIFF and BMP require re-encoding. The canvas pixels are already upright.
    const format = f.info?.hasAlpha ? "image/png" : "image/jpeg";
    const out = await processImage(f, { format, quality: 0.95 });
    // WebKit can add fresh EXIF and IPTC blocks to a canvas JPEG. Strip the encoded
    // container, then verify the exact bytes we offer. Never pass through the raw blob.
    const stripped = stripMetadata(new Uint8Array(await out.blob.arrayBuffer()), {
      keepColorProfile: keepColor, keepOrientation: false,
    });
    if (!stripped) throw new ImageError("Unable to clean the re-encoded image. The file was not offered for download.");
    verify(stripped.bytes, keepColor);
    return {
      blob: new Blob([stripped.bytes as BlobPart], { type: format }),
      width: out.width,
      height: out.height,
      name: outputName(f.file.name, OUTPUT_EXT[format], "-clean"),
      note: `${f.kind.toUpperCase()} metadata can't be removed without re-encoding, so this was saved as ${format === "image/png" ? "PNG" : "JPG (quality 95)"} with no personal metadata. Checked: none remains.`,
    };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" hint="Nothing is uploaded: the files are read in your browser." onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      {batch.readable.length > 0 && (
        <section aria-labelledby="found-heading" className="space-y-2">
          <h2 id="found-heading" className="font-semibold">What these files contain</h2>
          <div className="grid gap-3 md:grid-cols-2">{batch.readable.map((it) => <Findings key={it.id} item={it} />)}</div>
        </section>
      )}
      <section aria-labelledby="remove-heading" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="remove-heading" className="font-semibold">Remove metadata</h2>
        <p className="text-sm text-muted-foreground">JPG, PNG, WebP and GIF are cleaned without re-compressing, so the picture is untouched. Other formats are re-saved.</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={keepOrientation} onChange={(e) => setKeepOrientation(e.target.checked)} />
          <span>Keep the orientation <span className="block text-xs text-muted-foreground">Otherwise photos taken sideways may appear rotated.</span></span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={keepColor} onChange={(e) => setKeepColor(e.target.checked)} />
          <span>Keep the colour profile <span className="block text-xs text-muted-foreground">Describes colours only, not you or your device.</span></span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(clean)}>
            {batch.running ? "Removing…" : `Remove metadata${batch.readable.length > 1 ? ` from ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName="images-without-metadata.zip" />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} />
    </div>
  );
}
