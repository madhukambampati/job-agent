import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { extensionMismatch, formatBytes, listZip, looksComplete, sniff, type ImageInfo, type ZipListing } from "../engine";
import { loadFile, type LoadedFile } from "../browser/decode";
import { FilePicker } from "../components/FilePicker";
import { errorMessage } from "../components/batch";

interface Inspected {
  id: number;
  file: File;
  loaded?: LoadedFile;
  error?: string;
}

const hex = (b: Uint8Array, n = 16) => [...b.subarray(0, n)].map((x) => x.toString(16).padStart(2, "0")).join(" ");

function Sha256({ bytes }: { bytes: Uint8Array }) {
  const [digest, setDigest] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!crypto.subtle) {
      setDigest("unavailable (needs a secure https page)");
      return;
    }
    void crypto.subtle.digest("SHA-256", bytes as BufferSource).then((d) => live && setDigest([...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("")));
    return () => {
      live = false;
    };
  }, [bytes]);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <code className="break-all text-xs">{digest ?? "Calculating…"}</code>
      {digest && /^[0-9a-f]{64}$/.test(digest) && <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => void navigator.clipboard?.writeText(digest)} aria-label="Copy SHA-256">Copy</Button>}
    </span>
  );
}

function ImageDetails({ info }: { info: ImageInfo }) {
  return (
    <>
      <dt>Image size</dt>
      <dd>{info.displayWidth} × {info.displayHeight} pixels{info.animated ? `, animated (${info.frames} frames)` : ""}</dd>
      <dt>DPI</dt>
      <dd>{info.dpi ? `${info.dpi.x} (${info.dpi.source})` : "Not set"}</dd>
      <dt>Metadata</dt>
      <dd>{info.metadata.length ? info.metadata.join(", ") : "None found"}{info.exif?.gps ? " — includes the location where the photo was taken" : ""}</dd>
    </>
  );
}

function ZipDetails({ z }: { z: ZipListing }) {
  const files = z.entries.filter((e) => !e.directory);
  return (
    <>
      <dt>Archive</dt>
      <dd>
        {z.totalEntries.toLocaleString()} entries · {formatBytes(z.totalSize)} when extracted
        {z.warnings.map((w) => <span key={w} role="note" className="mt-1 block font-medium text-destructive">{w}</span>)}
        <details className="mt-1">
          <summary className="cursor-pointer">List contents</summary>
          <ul className="mt-1 max-h-64 overflow-auto text-xs">
            {files.slice(0, 500).map((e) => <li key={e.name} className="break-all">{e.name} · {formatBytes(e.size)}{e.encrypted ? " · password-protected" : ""}</li>)}
            {files.length > 500 && <li>… and {files.length - 500} more</li>}
          </ul>
        </details>
      </dd>
    </>
  );
}

function Card({ it }: { it: Inspected }) {
  if (it.error) return <li className="rounded-xl border bg-card p-4 text-sm"><p className="font-semibold">{it.file.name}</p><p role="alert" className="text-destructive">{it.error}</p></li>;
  if (!it.loaded) return <li className="rounded-xl border bg-card p-4 text-sm">{it.file.name}: reading…</li>;
  const { bytes, info } = it.loaded;
  const kind = sniff(bytes);
  const mismatch = extensionMismatch(it.file.name, kind);
  const zip = kind.kind === "zip" ? listZip(bytes) : null;
  const complete = looksComplete(bytes, kind.kind);
  const pdfVersion = kind.kind === "pdf" ? /^%PDF-(\d\.\d)/.exec(new TextDecoder().decode(bytes.subarray(0, 16)))?.[1] : null;
  const lines = kind.kind === "text" || kind.kind === "svg" ? new TextDecoder().decode(bytes).split(/\r\n|\r|\n/).length : null;
  return (
    <li className="rounded-xl border bg-card p-4 text-sm">
      <h3 className="break-all font-semibold">{it.file.name}</h3>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 [&_dt]:text-muted-foreground">
        <dt>Actual type</dt>
        <dd>{kind.label} <span className="text-muted-foreground">({kind.mime})</span></dd>
        {mismatch && (
          <>
            <dt>Warning</dt>
            <dd className="font-medium text-destructive">The name ends in “.{it.file.name.split(".").pop()}” but the content is {kind.kind === "text" ? "plain text" : `a ${kind.label}`}. Some sites will reject it, and it may not open as expected.</dd>
          </>
        )}
        {complete === false && (
          <>
            <dt>Warning</dt>
            <dd role="note" className="font-medium text-destructive">This {kind.label} looks cut off: it doesn't end the way a complete file does, so part of it is probably missing (an interrupted download or copy). It may not open, or may show only partly. Get the file again from its source.</dd>
          </>
        )}
        <dt>Size</dt>
        <dd>{it.file.size.toLocaleString()} bytes{it.file.size >= 1024 && <> · {formatBytes(it.file.size)} <span className="text-muted-foreground">(1 KB = 1024 bytes)</span></>}</dd>
        <dt>Last modified</dt>
        <dd>{it.file.lastModified ? new Date(it.file.lastModified).toLocaleString() : "Unknown"}</dd>
        {info && <ImageDetails info={info} />}
        {zip && <ZipDetails z={zip} />}
        {pdfVersion && <><dt>PDF version</dt><dd>{pdfVersion}</dd></>}
        {lines !== null && <><dt>Text</dt><dd>UTF-8, {lines.toLocaleString()} lines</dd></>}
        <dt>SHA-256</dt>
        <dd><Sha256 bytes={bytes} /></dd>
        <dt>First bytes</dt>
        <dd><code className="text-xs">{hex(bytes) || "(empty file)"}</code></dd>
      </dl>
    </li>
  );
}

let ids = 0;
export default function FileInspector() {
  const [items, setItems] = useState<Inspected[]>([]);
  const add = (files: File[]) => {
    const fresh = files.slice(0, 100).map((file) => ({ id: ++ids, file }));
    setItems((p) => [...fresh, ...p].slice(0, 100));
    for (const f of fresh) {
      loadFile(f.file).then(
        (loaded) => setItems((p) => p.map((i) => (i.id === f.id ? { ...i, loaded } : i))),
        (e) => setItems((p) => p.map((i) => (i.id === f.id ? { ...i, error: errorMessage(e) } : i))),
      );
    }
  };
  return (
    <div className="space-y-4">
      <FilePicker label="Choose files" accept="" hint="Any kind of file. It's read in your browser and never uploaded." onFiles={add} />
      {items.length > 0 && (
        <>
          <Button variant="ghost" onClick={() => setItems([])}>Clear all</Button>
          <ul className="grid gap-3 lg:grid-cols-2" aria-label="Inspected files">{items.map((it) => <Card key={it.id} it={it} />)}</ul>
        </>
      )}
    </div>
  );
}
