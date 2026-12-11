import { useEffect, useMemo, useState } from "react";
import { Button, CompressionResult, downloadFile, SendTo } from "@platform/ui";
import { compressionStats } from "@platform/core";
import { formatBytes, sizeChange } from "../engine";
import { makeZip } from "../browser/zip";
import type { BatchItem, BatchResult } from "./batch";

function useObjectUrl(blob: Blob | undefined) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

function Thumb({ blob, alt }: { blob?: Blob; alt: string }) {
  const url = useObjectUrl(blob && blob.type.startsWith("image/") && !/tiff|bmp/.test(blob.type) ? blob : undefined);
  // Some formats (HEIC outside Safari) can't be shown by <img>; fall back to the format name.
  const [failed, setFailed] = useState<string | null>(null);
  const label = blob ? (blob.type.split("/")[1]?.replace(/^svg\+xml$/, "svg").toUpperCase() ?? "FILE") : "…";
  return (
    <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:12px_12px]">
      {url && failed !== url ? <img src={url} alt={alt} onError={() => setFailed(url)} className="max-h-full max-w-full object-contain" /> : <span aria-hidden className="text-xs text-muted-foreground">{label}</span>}
    </div>
  );
}

const STATUS: Record<BatchItem["status"], string> = { loading: "Reading…", ready: "Ready", working: "Working…", done: "Done", error: "Problem" };

function ImageCompressionResult({ result }: { result: BatchResult }) {
  const processed = useMemo(() => new File([result.blob], result.name, { type: result.blob.type }), [result]);
  return <CompressionResult original={result.compression!.original} processed={processed} targetBytes={result.compression!.targetBytes} minimumBytes={result.compression!.minimumBytes} quality={result.note} />;
}

function preferredResult(result: BatchResult): BatchResult {
  if (!result.compression || !result.blob.size) return result;
  const c = result.compression;
  const stats = compressionStats(c.original.size, result.blob.size, c.targetBytes, c.minimumBytes);
  return stats.smaller && stats.targetReached !== false ? result : { ...result, blob: c.original, name: c.original.name };
}

/** One row per chosen file: original details, status, and the result with its own download button. */
export function BatchList({ items, onRemove, running, describe, actionLabel = "Download" }: {
  items: BatchItem[];
  onRemove?: (id: number) => void;
  running: boolean;
  /** Extra details about the original file, e.g. "4032 × 3024 · HEIC". */
  describe?: (item: BatchItem) => string | null;
  actionLabel?: string;
}) {
  if (!items.length) return null;
  return (
    <ul className="space-y-2" aria-label="Chosen files">
      {items.map((it) => (
        <li key={it.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
          <Thumb blob={it.result?.blob ?? it.file} alt={it.result ? `Result: ${it.result.name}` : it.file.name} />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{it.result?.name ?? it.file.name}</p>
            <p className="text-muted-foreground">
              {formatBytes(it.file.size)}
              {it.loaded && describe?.(it) ? ` · ${describe(it)}` : ""}
              {it.result && (
                <>
                  {" → "}
                  <span className="font-medium text-foreground">{formatBytes(it.result.blob.size)}</span>
                  {` (${sizeChange(it.file.size, it.result.blob.size)})`}
                  {it.result.width ? ` · ${it.result.width} × ${it.result.height}` : ""}
                </>
              )}
            </p>
            {it.result?.note && <p className="text-xs text-muted-foreground">{it.result.note}</p>}
            {it.error && <p role="alert" className="text-xs font-medium text-destructive">{it.error}</p>}
            {!it.result && !it.error && <p className="sr-only">{STATUS[it.status]}</p>}
          </div>
          {it.status === "working" && <span className="text-xs text-muted-foreground" aria-live="polite">Working…</span>}
          {it.result && !it.result.compression && (
            <Button onClick={() => downloadFile(it.result!.name, it.result!.blob)} aria-label={`${actionLabel} ${it.result.name}`}>{actionLabel}</Button>
          )}
          {onRemove && <Button variant="ghost" onClick={() => onRemove(it.id)} disabled={running} aria-label={`Remove ${it.file.name}`}>✕</Button>}
          {it.result?.compression && <div className="w-full"><ImageCompressionResult result={it.result} /></div>}
        </li>
      ))}
    </ul>
  );
}

/** Downloads every result; one file directly, several as a ZIP made in the browser. */
export function DownloadAll({ results, zipName }: { results: BatchResult[]; zipName: string }) {
  const [busy, setBusy] = useState(false);
  const preferred = useMemo(() => results.map(preferredResult), [results]);
  const files = useMemo(() => preferred.map((r) => new File([r.blob], r.name, { type: r.blob.type })), [preferred]);
  if (!results.length) return null;
  const total = preferred.reduce((n, r) => n + r.blob.size, 0);
  return (
    <div className="flex flex-wrap items-end gap-3">
      {results.length > 1 && (
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              downloadFile(zipName, await makeZip(preferred));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Making ZIP…" : `Download all as ZIP (${results.length} files, ${formatBytes(total)})`}
        </Button>
      )}
      {results.some(r => r.compression && preferredResult(r).blob === r.compression.original) && <p className="text-xs text-muted-foreground">Batch downloads and next actions use originals when processing did not reduce the file or meet its size limit.</p>}
      <SendTo files={files} />
    </div>
  );
}

/** Summary line read out to screen readers when a batch finishes. */
export function BatchStatus({ items, running }: { items: BatchItem[]; running: boolean }) {
  const done = items.filter((i) => i.status === "done").length;
  const failed = items.filter((i) => i.status === "error").length;
  const working = items.filter((i) => i.status === "working" || i.status === "done").length;
  const compressed = items.filter(i => i.result?.compression).length;
  const smaller = items.filter(i => i.result?.compression && i.result.blob.size < i.file.size).length;
  return (
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {running ? `Processing ${working} of ${items.length}…` : done || failed ? `${done} ${compressed ? `processed: ${smaller} smaller, ${compressed - smaller} not reduced` : "done"}${failed ? `, ${failed} with problems` : ""}.` : ""}
    </p>
  );
}
