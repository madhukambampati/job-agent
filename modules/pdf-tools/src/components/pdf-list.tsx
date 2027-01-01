import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button, focusResult, inputClass, OutputFile } from "@platform/ui";
import { DownloadAll, FilePicker } from "@platform/image-tools/ui";
import { MAX_PDF_BYTES, PdfError, scanPdf, type PdfScan } from "../engine";
import { englishPdfText, type PdfText } from "../engine/messages";
import { openForView, prepareOfflineReader, renderPage } from "../browser/pdfjs";

export const MAX_FILES = 50;

export const formatBytes = (n: number) => (n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export const errorText = (e: unknown, tx: PdfText = englishPdfText) => {
  if (e instanceof PdfError) return tx(e.source, e.vars);
  return e instanceof Error ? `${tx("Something went wrong.")} ${e.message}` : tx("Something went wrong.");
};

export interface PdfItem {
  id: number;
  file: File;
  bytes?: Uint8Array;
  scan?: PdfScan;
  status: "loading" | "needs-password" | "needs-consent" | "ready" | "error";
  copyWarning?: string;
  error?: string;
  password?: string;
  view?: PDFDocumentProxy;
  pages?: number;
}

let ids = 0;

// The default protects every PDF rewrite. Readers and non-PDF exports do not
// rewrite a PDF. Protect and Unlock handle passwords in their own workflows.
type OutputPolicy = "copy" | "sign" | "read" | "extract" | "manage";

async function unprotectedCopyWarning(view: PDFDocumentProxy, password: string | undefined, policy: OutputPolicy) {
  if (policy !== "copy" && policy !== "sign") return;
  if (password) return policy === "sign"
    ? "This PDF is password-protected. The signed copy will not be password-protected."
    : "This PDF is password-protected. The new copy will not be password-protected.";
  // Restrictions-only files open without a password. Ask the parser about
  // the actual trailer rather than trusting a raw /Encrypt substring.
  const permissions = await view.getPermissions().catch(() => undefined);
  if (permissions !== null) return "This PDF has restrictions. The new copy will not keep them.";
}

/** A protected source is not available to rewriting tools until the user explicitly agrees. */
export function usePdfList(multiple = true, policy: OutputPolicy = "copy") {
  useEffect(prepareOfflineReader, []);
  const tx = useToolText();
  const [items, setItemsState] = useState<PdfItem[]>([]);
  const list = useRef<PdfItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const commit = useCallback((next: PdfItem[]) => {
    list.current = next;
    setItemsState(next);
  }, []);
  const update = useCallback((id: number, patch: Partial<PdfItem>) => {
    // A late read of an already removed file must not invalidate a newer export.
    if (!list.current.some(i => i.id === id)) return;
    commit(list.current.map(i => i.id === id ? { ...i, ...patch } : i));
  }, [commit]);

  const open = useCallback(async (id: number, bytes: Uint8Array, password?: string) => {
    try {
      const view = await openForView(bytes, password);
      const copyWarning = await unprotectedCopyWarning(view, password, policy);
      if (!list.current.some(it => it.id === id)) {
        void view.loadingTask.destroy();
        return;
      }
      update(id, { status: copyWarning ? "needs-consent" : "ready", view, pages: view.numPages, password, copyWarning, error: undefined });
    } catch (e) {
      if (e instanceof PdfError && (e.code === "needs-password" || e.code === "wrong-password")) update(id, { status: "needs-password", error: password ? errorText(e, tx) : undefined });
      else update(id, { status: "error", error: errorText(e, tx) });
    }
  }, [update, tx, policy]);

  const add = useCallback((files: File[]) => {
    const base = multiple ? list.current : [];
    if (!multiple) for (const it of list.current) void it.view?.loadingTask.destroy();
    const room = multiple ? MAX_FILES - base.length : 1;
    setNotice(files.length > room ? tx("Only {max} files can be used at once. {skipped} were not added.", { max: MAX_FILES, skipped: files.length - Math.max(room, 0) }) : null);
    const fresh: PdfItem[] = files.slice(0, Math.max(room, 0)).map((file) => ({ id: ++ids, file, status: "loading" }));
    commit([...(multiple ? base : []), ...fresh]);
    for (const it of fresh) {
      void (async () => {
        if (it.file.size > MAX_PDF_BYTES) return update(it.id, { status: "error", error: tx("This PDF is larger than 200 MB, the most these tools handle.") });
        let bytes: Uint8Array;
        try {
          bytes = new Uint8Array(await it.file.arrayBuffer());
        } catch {
          return update(it.id, { status: "error", error: tx("Could not open this file.") });
        }
        if (!list.current.some(i => i.id === it.id)) return;
        const scan = scanPdf(bytes);
        if (!scan.isPdf) return update(it.id, { status: "error", error: tx("{name} is not a PDF.", { name: it.file.name }), bytes, scan });
        update(it.id, { bytes, scan });
        await open(it.id, bytes);
      })();
    }
  }, [multiple, commit, update, open, tx]);

  const unlock = (id: number, password: string) => {
    const it = list.current.find((i) => i.id === id);
    if (!it?.bytes || it.status !== "needs-password" || !password) return;
    update(id, { status: "loading", error: undefined });
    void open(id, it.bytes, password);
  };
  const approveCopy = (id: number) => {
    if (list.current.some(i => i.id === id && i.status === "needs-consent")) update(id, { status: "ready" });
  };
  const remove = (id: number) => {
    list.current.find((i) => i.id === id)?.view?.loadingTask.destroy();
    commit(list.current.filter((i) => i.id !== id));
  };
  const move = (id: number, delta: number) => {
    const arr = [...list.current];
    const i = arr.findIndex((x) => x.id === id), j = i + delta;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    commit(arr);
  };
  const moveTo = (id: number, target: number) => {
    const arr = [...list.current], from = arr.findIndex(i => i.id === id), to = arr.findIndex(i => i.id === target);
    if (from < 0 || to < 0 || from === to) return;
    arr.splice(to, 0, arr.splice(from, 1)[0]!);
    commit(arr);
  };
  const clear = () => {
    for (const it of list.current) void it.view?.loadingTask.destroy();
    commit([]);
    setNotice(null);
  };
  useEffect(() => () => {
    for (const it of list.current) void it.view?.loadingTask.destroy();
    list.current = [];
  }, []);
  // Never silently skip a protected file when the other members of a batch
  // would already be sufficient for merge or interleave.
  const pending = items.some(i => i.status === "needs-consent");
  const ready = pending ? [] : items.filter((i) => i.status === "ready");
  return { items, ready, add, unlock, approveCopy, remove, move, moveTo, clear, notice, policy };
}

/** A read-only report or viewer starts work on selection. Password prompts
 * and page changes belong to that same read. The consumer confirms the result. */
export function usePdfReader() {
  const list = usePdfList(false, "read");
  const [operation, setOperation] = useState<ReturnType<typeof beginToolOperation>>();
  const add = (files: File[]) => {
    if (files.length) setOperation(beginToolOperation());
    list.add(files);
  };
  const failed = list.items[0]?.status === "error";
  useEffect(() => { if (failed) operation?.failure(); }, [operation, failed]);
  return { list, add, operation };
}

export function PdfPicker({ multiple = true, label, onFiles, disabled, hint }: { multiple?: boolean; label: string; onFiles: (f: File[]) => void; disabled?: boolean; hint?: string }) {
  const tx = useToolText();
  return <FilePicker multiple={multiple} accept="application/pdf,.pdf" label={label} onFiles={onFiles} disabled={disabled} hint={hint ?? tx("Nothing is uploaded: the files are read in your browser.")} />;
}

// Native masking and a non-form control keep PDF passphrases separate from
// website logins. Password manager hints are advisory and may be ignored.
export const pdfSecretProps = {
  type: "password", autoComplete: "off", spellCheck: false, autoCorrect: "off", autoCapitalize: "none",
  "data-1p-ignore": "true", "data-lpignore": "true", "data-bwignore": "true", "data-form-type": "other",
} as const;

function PasswordForm({ item, onUnlock }: { item: PdfItem; onUnlock: (pw: string) => void }) {
  const tx = useToolText();
  const [pw, setPw] = useState("");
  const id = useId();
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <label htmlFor={id} className="w-full text-xs font-medium">{tx("Password for {name}", { name: item.file.name })}</label>
      <input id={id} {...pdfSecretProps} className={`${inputClass} max-w-64`} value={pw} onChange={(e) => setPw(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && pw && !e.repeat) {
            e.preventDefault();
            onUnlock(pw);
          }
        }} />
      <Button type="button" onClick={() => onUnlock(pw)} disabled={!pw}>{tx("Open")}</Button>
      {item.error && <p role="alert" className="w-full text-xs font-medium text-destructive">{item.error}</p>}
    </div>
  );
}

/** Warnings that apply to any change made to this PDF. */
function pdfWarnings(it: PdfItem, policy: OutputPolicy): string[] {
  const w: string[] = [];
  if (it.scan?.signed && policy !== "read" && policy !== "extract") w.push("This PDF has a digital signature. Any change made here invalidates it; keep the original if the signature matters.");
  if (it.password && policy === "extract") w.push("This PDF is password-protected. The result is saved without the password unless you add one with Protect PDF.");
  return w;
}

export function PdfFileList({ list, reorder, thumbnails = false, disabled = false, label = "Chosen PDFs", readOnly = false }: { readOnly?: boolean; list: ReturnType<typeof usePdfList>; reorder?: boolean; thumbnails?: boolean; disabled?: boolean; label?: string }) {
  const tx = useToolText();
  if (!list.items.length) return null;
  return (
    <ul className="space-y-2" aria-label={tx(label)}>
      {list.items.map((it, i) => (
        <li key={it.id} className="rounded-xl border bg-card p-3 text-sm" onDragOver={e => { if (reorder && !disabled && e.dataTransfer.types.includes("application/x-toolkit-pdf")) e.preventDefault(); }} onDrop={e => { if (!reorder || disabled) return; const id = Number(e.dataTransfer.getData("application/x-toolkit-pdf")); if (id) { e.preventDefault(); list.moveTo(id, it.id); } }}>
          <div className="flex flex-wrap items-center gap-3">
            {thumbnails && it.view && <PageThumb doc={it.view} index={0} width={52} alt={tx("First page of {name}", { name: it.file.name })} />}
            <div className="min-w-0 flex-1 basis-32">
              <p className="truncate font-medium">{it.file.name}</p>
              <p className="text-muted-foreground">
                {formatBytes(it.file.size)}
                {it.pages ? ` · ${tx(it.pages === 1 ? "{count} page" : "{count} pages", { count: it.pages })}` : ""}
                {it.status === "loading" ? tx(" · Reading…") : ""}
                {it.status === "needs-password" ? tx(" · Password needed") : ""}
              </p>
            </div>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              {reorder && list.items.length > 1 && (
                <>
                  <Button variant="ghost" draggable={!disabled} disabled={disabled} onDragStart={e => { e.dataTransfer.setData("application/x-toolkit-pdf", String(it.id)); e.dataTransfer.effectAllowed = "move"; }} title={tx("Drag to another document, or use the up/down buttons")} aria-label={tx("Drag {name} to reorder", { name: it.file.name })}>⠿</Button>
                  <Button variant="ghost" onClick={() => list.move(it.id, -1)} disabled={disabled || i === 0} aria-label={tx("Move {name} up", { name: it.file.name })}>↑</Button>
                  <Button variant="ghost" onClick={() => list.move(it.id, 1)} disabled={disabled || i === list.items.length - 1} aria-label={tx("Move {name} down", { name: it.file.name })}>↓</Button>
                </>
              )}
              <Button variant="ghost" disabled={disabled} onClick={() => list.remove(it.id)} aria-label={tx("Remove {name}", { name: it.file.name })}>✕</Button>
            </div>
          </div>
          {it.status === "error" && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{it.error}</p>}
          {it.status === "needs-password" && <PasswordForm item={it} onUnlock={(pw) => list.unlock(it.id, pw)} />}
          {it.copyWarning && (
            <div className="mt-3 space-y-2 rounded-lg border border-amber-500 p-3">
              <p id={`copy-warning-${it.id}`} role="alert" className="font-medium">{tx(it.copyWarning)}</p>
              {it.status === "needs-consent" && (
                <Button disabled={disabled} aria-describedby={`copy-warning-${it.id}`} onClick={() => list.approveCopy(it.id)}>
                  {tx("I have permission to make an unprotected copy")}
                </Button>
              )}
            </div>
          )}
          {!readOnly && it.status === "ready" && pdfWarnings(it, list.policy).map((w) => <p key={w} className="mt-1 text-xs text-amber-700 dark:text-amber-400">{tx(w)}</p>)}
        </li>
      ))}
    </ul>
  );
}

/** Uses the saved output, not source-page thumbnails. No remote PDF viewer is embedded. */
export function PdfPreview({ blob }: { blob: Blob }) {
  const tx = useToolText();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null), [page, setPage] = useState(0), [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false, opened: PDFDocumentProxy | undefined;
    setDoc(null); setPage(0); setError("");
    // Download and reset are ready immediately. If the user leaves or
    // edits the output straight away, avoid copying the blob, importing
    // the reader and starting a worker for a preview they will never see.
    const timer = window.setTimeout(async () => {
      try {
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;
        opened = await openForView(new Uint8Array(buffer));
        if (cancelled) void opened.loadingTask.destroy();
        else setDoc(opened);
      } catch {
        if (!cancelled) setError("The preview could not open. Download the PDF to inspect it in your reader.");
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (opened) void opened.loadingTask.destroy();
    };
  }, [blob]);
  return <section aria-label={tx("Saved PDF preview")} className="space-y-2 rounded-xl border p-3">
    <h3 className="text-sm font-semibold">{tx("Preview the saved PDF")}</h3>
    {error ? <p role="status" className="text-sm">{tx("The preview could not open. Download the PDF to inspect it in your reader.")}</p> : doc ? <>
      <label className="flex items-center gap-2 text-sm">{tx("Page")}<select className={`${inputClass} !w-auto`} value={page} onChange={e => setPage(Number(e.target.value))}>{Array.from({ length: doc.numPages }, (_, i) => <option key={i} value={i}>{tx("{page} of {pages}", { page: i + 1, pages: doc.numPages })}</option>)}</select></label>
      <PageThumb key={`${page}-${doc.fingerprints[0]}`} doc={doc} index={page} width={220} alt={tx("Saved PDF page {page}", { page: page + 1 })} />
    </> : <p role="status" className="text-sm">{tx("Opening preview…")}</p>}
  </section>;
}

export interface PdfResult {
  name: string;
  blob: Blob;
  note?: string;
  /** Only the first result of a batch carries its one-shot export token. */
  operation?: ReturnType<typeof beginToolOperation>;
}

/** Each result with its own download button, plus "Download all as ZIP" when there are several. */
export function PdfResults({ results, zipName, error, onRestart, busy = false, hasContent = true }: { results: PdfResult[]; hasContent?: boolean; zipName: string; error?: string | null; onRestart?: () => void; busy?: boolean }) {
  const tx = useToolText();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Never start an operation on render. A partial batch with an error is
    // counted by its failure handler. Some text files contain only headings.
    const operation = results[0]?.operation;
    if (!operation || error || !hasContent) return;
    if (results.every(item => item.blob.size > 0)) operation.success();
    else operation.failure();
  }, [results, error, hasContent]);
  // Place the result before its first paint. Inheriting the page's smooth
  // scroll can move Download out from under a finger between press and release.
  useLayoutEffect(() => { if (results.length) focusResult(heading.current, "instant"); }, [results]);
  if (!results.length && !error) return null;
  return (
    <section aria-labelledby="results-heading" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 ref={heading} id="results-heading" tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx("Result")}</h2>{results.length > 0 && onRestart && <Button disabled={busy} onClick={onRestart}>{tx("Process another file")}</Button>}</div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {results.length > 0 && (
        <ul className="space-y-2" aria-label={tx("Results")}>
          {results.map((r) => (
            <li key={r.name}><OutputFile name={r.name} blob={r.blob} note={r.note} /></li>
          ))}
        </ul>
      )}
      <DownloadAll results={results} zipName={zipName} />
    </section>
  );
}

/** A page thumbnail rendered by pdf.js when it scrolls into view. */
export function PageThumb({ doc, index, width = 140, rotate = 0, alt }: { doc: PDFDocumentProxy; index: number; width?: number; rotate?: number; alt: string }) {
  const tx = useToolText();
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false, made: string | null = null;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(async ([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      try {
        const page = await doc.getPage(index + 1);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await renderPage(doc, index, (72 * width * 2) / Math.max(vp.width, vp.height));
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        canvas.width = canvas.height = 0;
        if (blob && !cancelled) setUrl((made = URL.createObjectURL(blob)));
      } catch {
        /* thumbnail is optional */
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      if (made) URL.revokeObjectURL(made);
    };
  }, [doc, index, width]);
  return (
    <div ref={ref} className="grid place-items-center overflow-hidden rounded border bg-white" style={{ width, height: width * 1.3 }}>
      {url ? <img src={url} alt={alt} className="max-h-full max-w-full object-contain transition-transform" style={{ transform: `rotate(${rotate}deg)` }} /> : <span className="text-xs text-neutral-600">{tx("Page {page}", { page: index + 1 })}</span>}
    </div>
  );
}

/** "report.pdf" → "report-merged.pdf". */
export function outName(name: string, suffix: string, ext = "pdf") {
  // eslint-disable-next-line no-control-regex
  const base = name.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_").slice(0, 120) || "document";
  return `${base}${suffix}.${ext}`;
}

export const pdfBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: "application/pdf" });
