import { useBlobUrl } from "./useBlobUrl";
import { useToolText } from "@platform/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, CompressionResult, DownloadButton, downloadFile, focusResult, OutputFile, SendTo } from "@platform/ui";
import { beginToolOperation, compressionStats } from "@platform/core";
import { formatBytes, sizeChange } from "../engine";
import { makeZip } from "../browser/zip";
import type { BatchItem, BatchResult } from "./batch";

function Thumb({ blob, alt }: { blob?: Blob; alt: string }) {
  const url = useBlobUrl(blob && blob.type.startsWith("image/") && !/tiff|bmp/.test(blob.type) ? blob : null);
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
export function BatchList({ items, onRemove, onRestart, actions, running, describe, actionLabel = "Download" }: {
  items: BatchItem[];
  onRemove?: (id: number) => void;
  onRestart?: () => void;
  actions?: ReactNode;
  running: boolean;
  /** Extra details about the original file, e.g. "4032 × 3024 · HEIC". */
  describe?: (item: BatchItem) => string | null;
  actionLabel?: string;
}) {
  const tx = useToolText();
  const heading = useRef<HTMLHeadingElement>(null);
  const hasResults = items.some(it => it.result);
  const wasRunning = useRef(running || hasResults);
  useEffect(() => {
    if (wasRunning.current && !running && hasResults) focusResult(heading.current);
    wasRunning.current = running;
  }, [running, hasResults]);
  if (!items.length) return null;
  return (
    <>
    {hasResults && <div className="space-y-3"><h2 ref={heading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx("Results")}</h2><div className="flex flex-wrap items-end gap-3">{actions}{onRestart && <Button disabled={running} onClick={onRestart}>{tx("Process another file")}</Button>}</div></div>}
    <ul className="space-y-2" aria-label={tx("Chosen files")}>
      {items.map((it) => (
        <li key={it.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
          <Thumb blob={it.result?.blob ?? it.file} alt={it.result ? tx("Result: {name}", { name: it.result.name }) : it.file.name} />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{it.result ? tx("Original: {name}", { name: it.file.name }) : it.file.name}</p>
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
            {it.error && <p role="alert" className="text-xs font-medium text-destructive">{it.error}</p>}
            {!it.result && !it.error && <p className="sr-only">{tx(STATUS[it.status])}</p>}
          </div>
          {it.status === "working" && <span className="text-xs text-muted-foreground" aria-live="polite">{tx("Working…")}</span>}
          {onRemove && <Button variant="ghost" onClick={() => onRemove(it.id)} disabled={running} aria-label={tx("Remove {name}", { name: it.file.name })}>✕</Button>}
          {it.result && !it.result.compression && <div className="w-full"><OutputFile name={it.result.name} blob={it.result.blob} note={it.result.note} actionLabel={actionLabel} /></div>}
          {it.result?.compression && <div className="w-full"><ImageCompressionResult result={it.result} /></div>}
        </li>
      ))}
    </ul>
    </>
  );
}

/** Downloads every result; one file directly, several as a ZIP made in the browser. */
export function DownloadAll({ results, zipName }: { results: BatchResult[]; zipName: string }) {
  const tx = useToolText();
  const [busy, setBusy] = useState(false);
  // ZIP creation reads each Blob asynchronously. Never save an archive for replaced or removed results.
  const revision = useRef(0);
  useLayoutEffect(() => () => { revision.current++; }, [results, zipName]);
  const preferred = useMemo(() => results.filter(r => r.blob.size > 0).map(preferredResult), [results]);
  const files = useMemo(() => preferred.map((r) => new File([r.blob], r.name, { type: r.blob.type })), [preferred]);
  if (!preferred.length) return null;
  const total = preferred.reduce((n, r) => n + r.blob.size, 0);
  return (
    <div className="flex flex-wrap items-end gap-3">
      {preferred.length > 1 && (
        <DownloadButton
          result={results}
          variant="primary"
          disabled={busy}
          onClick={async () => {
            const operation = beginToolOperation();
            const start = revision.current;
            setBusy(true);
            try {
              const archive = await makeZip(preferred);
              if (start === revision.current) downloadFile(zipName, archive, undefined, operation.download);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? tx("Making ZIP…") : tx("Download all as ZIP ({count} files, {size})", { count: preferred.length, size: formatBytes(total) })}
        </DownloadButton>
      )}
      {results.some(r => r.compression && preferredResult(r).blob === r.compression.original) && <p className="text-xs text-muted-foreground">{tx("Batch downloads and next actions use originals when processing did not reduce the file or meet its size limit.")}</p>}
      <SendTo files={files} />
    </div>
  );
}

/** Summary line read out to screen readers when a batch finishes. */
export function BatchStatus({ items, running }: { items: BatchItem[]; running: boolean }) {
  const tx = useToolText();
  const done = items.filter((i) => i.status === "done").length;
  const failed = items.filter((i) => i.status === "error").length;
  const working = items.filter((i) => i.status === "working" || i.status === "done").length;
  const compressed = items.filter(i => i.result?.compression).length;
  const smaller = items.filter(i => i.result?.compression && i.result.blob.size < i.file.size).length;
  return (
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {running ? tx("Processing {done} of {count}…", { done: working, count: items.length }) : done || failed ? compressed ? tx("{done} processed: {smaller} smaller, {unchanged} not reduced. {failed} with problems.", { done, smaller, unchanged: compressed - smaller, failed }) : tx("{done} done, {failed} with problems.", { done, failed }) : ""}
    </p>
  );
}
