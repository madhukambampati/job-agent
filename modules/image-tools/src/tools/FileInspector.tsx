import { beginToolOperation } from "@platform/core";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { extensionMismatch, formatBytes, listZip, looksComplete, sniff, type ImageInfo, type ZipListing } from "../engine";
import { loadFile, type LoadedFile } from "../browser/decode";
import { duplicateSummary } from "../engine/duplicates";
import { FilePicker } from "../components/FilePicker";
import { errorMessage } from "../components/batch";

interface Inspection {
  size: number;
  operation: ReturnType<typeof beginToolOperation>;
}

interface Inspected {
  batch: Inspection;
  id: number;
  file: File;
  loaded?: LoadedFile;
  digest?: string;
  error?: string;
}

const hex = (b: Uint8Array, n = 16) => [...b.subarray(0, n)].map((x) => x.toString(16).padStart(2, "0")).join(" ");

async function inspect(file: File) {
  const loaded = await loadFile(file);
  try {
    const hash = await crypto.subtle.digest("SHA-256", loaded.bytes as BufferSource);
    return { loaded, digest: [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, "0")).join("") };
  } catch {
    return { loaded, digest: undefined };
  }
}

function Duplicates({ items }: { items: Inspected[] }) {
  const pending = items.some(i => !i.loaded && !i.error);
  const { matches, estimatedBytes } = duplicateSummary(items);
  const skipped = items.filter(it => !it.digest).length;
  return <section role="status" lang="en" className="space-y-2 rounded-xl border bg-card p-4 text-sm">
    <h2 className="font-semibold">Duplicate files</h2>
    {pending ? <p>Comparing file sizes and SHA-256 checksums…</p> : <>
      {matches.length ? <>
        <p>{matches.length} matching {matches.length === 1 ? "group" : "groups"}
          {estimatedBytes > 0 && <> · Estimated duplicate size {formatBytes(estimatedBytes)}</>}. Originals stay on your device.</p>
        {matches.some(group => group.possibleRepeat) && <p>Same-name matches may be separate copies or the same file chosen twice. Check their folders. Each name counts only once per group in the estimate.</p>}
        <ol className="space-y-2">{matches.map(({ members, possibleRepeat }) => <li key={members[0].id} className="space-y-1 rounded-lg bg-muted p-3 [overflow-wrap:anywhere]">
          <strong>{members.length} selections · {formatBytes(members[0].file.size)} each · SHA-256 <code>{members[0].digest?.slice(0, 12)}…</code></strong>
          {possibleRepeat && <p className="font-medium">Possible repeat selection</p>}
          <ul>{members.map(it => <li key={it.id}>Selection {it.id} · <bdi>{it.file.name}</bdi></li>)}</ul>
        </li>)}</ol>
      </> : <p>{items.length - skipped < 2 ? "At least two readable files are needed." : "No duplicates found among the files checked."}</p>}
      {skipped > 0 && <p>Unable to compare {skipped} of {items.length} files.</p>}
    </>}
  </section>;
}

function Sha256({ digest }: { digest?: string }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <code className="break-all text-xs">{digest ?? "Unavailable on this device"}</code>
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

const Card = memo(function Card({ it, onRemove }: { it: Inspected; onRemove: (id: number) => void }) {
  return (
    <li className="rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
      <div lang="en" className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 font-semibold">Selection {it.id} · <bdi>{it.file.name}</bdi></h3>
        <Button variant="ghost" aria-label={`Remove selection ${it.id} from list`} onClick={() => onRemove(it.id)}>Remove</Button>
      </div>
      {it.error ? <p role="alert" className="text-destructive">{it.error}</p>
        : it.loaded ? <FileDetails it={it} loaded={it.loaded} /> : <p>Reading…</p>}
    </li>
  );
});

function FileDetails({ it, loaded }: { it: Inspected; loaded: LoadedFile }) {
  const { bytes, info } = loaded;
  const kind = sniff(bytes);
  const mismatch = extensionMismatch(it.file.name, kind);
  const zip = kind.kind === "zip" ? listZip(bytes) : null;
  const complete = looksComplete(bytes, kind.kind);
  const pdfVersion = kind.kind === "pdf" ? /^%PDF-(\d\.\d)/.exec(new TextDecoder().decode(bytes.subarray(0, 16)))?.[1] : null;
  const lines = bytes.length <= 1024 * 1024 && (kind.kind === "text" || kind.kind === "svg") ? new TextDecoder().decode(bytes).split(/\r\n|\r|\n/).length : null;
  return (
      <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [overflow-wrap:anywhere] gap-x-3 gap-y-1 [&_dt]:text-muted-foreground">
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
        <dd><Sha256 digest={it.digest} /></dd>
        <dt>First bytes</dt>
        <dd><code className="text-xs">{hex(bytes) || "(empty file)"}</code></dd>
      </dl>
  );
}

export default function FileInspector() {
  const nextId = useRef(0);
  const [notice, setNotice] = useState("");
  const [items, setItems] = useState<Inspected[]>([]);
  // Settle a whole selection only after the inspected rows have committed.
  // Removing an unfinished row cancels reporting for its selection.
  useEffect(() => {
    const batches = new Map<Inspection, { ready: number; failed: boolean }>();
    for (const item of items) {
      const status = batches.get(item.batch) ?? { ready: 0, failed: false };
      if (item.loaded || item.error) status.ready++;
      if (item.error) status.failed = true;
      batches.set(item.batch, status);
    }
    for (const [batch, status] of batches) {
      if (batch.size !== status.ready) continue;
      if (status.failed) batch.operation.failure();
      else batch.operation.success();
    }
  }, [items]);
  const remove = useCallback((id: number) => {
    setItems(current => current.filter(item => item.id !== id));
    setNotice("");
  }, []);
  const add = (files: File[]) => {
    if (items.length + files.length > 100 || [...items.map(it => it.file), ...files].reduce((n, f) => n + f.size, 0) > 200 * 1024 * 1024) {
      setNotice("Selection not added. Choose up to 100 files and 200 MB in total.");
      return;
    }
    setNotice("");
    const batch = { size: files.length, operation: beginToolOperation() };
    const fresh = files.map((file) => ({ id: ++nextId.current, file, batch }));
    setItems((p) => [...p, ...fresh].slice(0, 100));
    for (const f of fresh) {
      inspect(f.file).then(
        (loaded) => setItems((p) => p.map((i) => (i === f ? { ...i, ...loaded } : i))),
        (e) => setItems((p) => p.map((i) => (i === f ? { ...i, error: errorMessage(e) } : i))),
      );
    }
  };
  return (
    <div className="space-y-4">
      <FilePicker label="Choose files" accept="" hint="Any kind of file. It's read in your browser and never uploaded." onFiles={add} />
      {notice && <p role="alert">{notice}</p>}
      {items.length > 1 && <Duplicates items={items} />}
      {items.length > 0 && (
        <>
          <Button variant="ghost" onClick={() => { nextId.current = 0; setItems([]); setNotice(""); }}>Clear all</Button>
          <ul className="grid gap-3 lg:grid-cols-2" aria-label="Inspected files">{items.map((it) => <Card key={it.id} it={it} onRemove={remove} />)}</ul>
        </>
      )}
    </div>
  );
}
