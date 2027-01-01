import { SourceText as ToolText, useSourceText as useToolText } from "@platform/i18n/react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { trackDownload, compressionStats, currentRoute, handoffTargets, sendFiles, takeFiles, targetsFor } from "@platform/core";
export { SourceText as ToolText, SourceTextProvider, useLocale as useToolLocale, useSourceText as useToolText } from "@platform/i18n/react";
export { useSettledOperation } from "./useSettledOperation";
export { commitRemembered, createRememberedStore, useRememberedFields, useRememberedDraft } from "./remembered";

/** Ask the host to start its offline worker when a local workflow begins.
 * No document, model, filename or preference is passed to the worker. */
export function requestOfflineStartup() {
  window.dispatchEvent(new Event("toolkit:offline-use"));
}

/** Warm editors early on direct visits and reloads. When replacing another
 * same-origin document, a passive visit may be one of several rapid page
 * changes. Keep the host's normal timer unless the user starts editing. */
export function useOfflineEditor() {
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type !== "navigate" || !nav.unloadEventEnd) {
      requestOfflineStartup();
      return;
    }
    const listeners = new AbortController();
    const activate = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest("main :is(input, textarea, select, label)")) return;
      listeners.abort();
      requestOfflineStartup();
    };
    for (const event of ["pointerdown", "focusin", "input"]) {
      document.addEventListener(event, activate, { capture: true, signal: listeners.signal });
    }
    return () => listeners.abort();
  }, []);
}

/** Shared, accessible building blocks for tool pages. Styling uses the app's Tailwind theme tokens. */

export const inputClass =
  "min-w-0 w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-[invalid=true]:border-destructive";

type Variant = "primary" | "secondary" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover",
  secondary: "border bg-card shadow-xs hover:bg-muted",
  ghost: "hover:bg-muted",
};

export function Button({ variant = "secondary", className = "", type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex max-w-full items-center justify-center gap-1.5 min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-[color,background-color,transform] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}

/** Coalesce double clicks, rapid taps and repeated keys per output. Keep
 * focus and the original user gesture so mobile browsers can save the file. */
export function DownloadButton({ result, onClick, ...props }: Parameters<typeof Button>[0] & { result: object }) {
  const retryAt = useRef(0);
  // Switching languages changes the accessible action. Allow an immediate
  // download in the new language even when the file bytes are unchanged.
  const label = props["aria-label"];
  useLayoutEffect(() => { retryAt.current = 0; }, [result, label]);
  return <Button {...props} onClick={event => {
    const now = performance.now();
    if (now < retryAt.current) return;
    retryAt.current = now + 1000;
    onClick?.(event);
  }} />;
}

/** A labelled form control. Passes id, aria-invalid and aria-describedby to its child via render prop. */
export function Field({ label, error, hint, className = "", children }: {
  label: ReactNode;
  error?: ReactNode;
  hint?: ReactNode;
  className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`space-y-1 ${className}`}>
      <label htmlFor={id} className="block text-xs font-semibold text-foreground">{label}</label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy })}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

/** The heading block every tool page starts with, including its privacy statement. */
export function ToolHeader({ title, description, privacy = "Runs entirely in your browser. Nothing you enter is uploaded." }: { title: string; description: string; privacy?: string }) {
  return (
    <header className="mb-5 space-y-1.5">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-3xl text-muted-foreground">{description}</p>
      <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
        <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        {privacy}
      </p>
    </header>
  );
}

export function Limitations({ items }: { items: string[] }) {
  const tx = useToolText();
  if (!items.length) return null;
  return (
    <details className="mt-6 rounded-2xl border bg-card px-4 text-sm shadow-xs">
      <summary className="cursor-pointer py-3 font-semibold hover:text-primary">{tx("Known limitations")}</summary>
      <ul className="list-disc space-y-2 border-t py-3 ps-5 text-muted-foreground">
        {items.map((l) => <li key={l}><ToolText text={l} /></li>)}
      </ul>
    </details>
  );
}

/** Saves text or a Blob as a file download. Nothing leaves the device. */
export function downloadFile(name: string, content: string | Blob, type = "text/plain;charset=utf-8", onDownload = trackDownload) {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  if (blob.size) onDownload();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Move completed output into keyboard/phone view without interrupting an operation in progress. */
export function focusResult(element: HTMLElement | null, behavior: ScrollBehavior = "auto") {
  element?.focus({ preventScroll: true });
  if (typeof matchMedia === "function" && matchMedia("(max-width: 767px)").matches) element?.scrollIntoView({ block: "start", behavior });
}

/** Neutral file presentation: processing engines, not a finished progress bar, establish validity. */
export function OutputFile({ name, blob, note, children, actionLabel = "Download" }: {
  name: string; blob: Blob; note?: string; children?: ReactNode; actionLabel?: string;
}) {
  const tx = useToolText();
  const format = ({ "application/pdf": "PDF", "application/zip": "ZIP", "application/json": "JSON", "text/plain": "Text", "text/csv": "CSV", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP", "image/svg+xml": "SVG", "video/mp4": "MP4", "video/webm": "WebM", "audio/wav": "WAV", "audio/mpeg": "MP3", "audio/ogg": "Ogg", "audio/opus": "Opus" } as Record<string, string>)[blob.type.split(";")[0]!] || /\.([a-z\d]{1,8})$/i.exec(name)?.[1]?.toUpperCase() || blob.type || "File";
  return <div className="min-w-0 space-y-3 rounded-2xl border bg-card p-4 text-sm shadow-sm">
    <p className="break-all font-semibold">{name}</p>
    <dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-muted/50 p-3 tabular-nums"><div><dt className="text-xs text-muted-foreground">{tx("Format")}</dt><dd className="font-medium">{format}</dd></div><div><dt className="text-xs text-muted-foreground">{tx("File size")}</dt><dd className="font-medium">{tx("{count} bytes", { count: blob.size })}</dd></div></dl>
    {note && <p className="text-sm text-muted-foreground">{note}</p>}
    {children}
    {!blob.size ? <p role="alert" className="font-medium text-destructive">{tx("The output file is empty. Keep the original and retry with different settings.")}</p> : <DownloadButton result={blob} variant="primary" aria-label={`${tx(actionLabel)} ${name}`} onClick={() => downloadFile(name, blob)}>{tx(actionLabel)}</DownloadButton>}
  </div>;
}

/** A completed encoder is not proof of successful compression. Always keep the original. */
export function CompressionResult({ original, processed, targetBytes, minimumBytes, quality, children, onRetry }: {
  original: File; processed: File; targetBytes?: number; minimumBytes?: number; quality?: string; children?: ReactNode; onRetry?: () => void;
}) {
  const tx = useToolText();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => focusResult(heading.current), [processed]);
  if (!processed.size) return <section aria-label={tx("Result")} className="space-y-3 rounded-xl border p-4"><p role="alert">{tx("Processing returned an empty file. Keep the original and try another method.")}</p><DownloadButton result={original} variant="primary" onClick={() => downloadFile(original.name, original)}>{tx("Download original")}</DownloadButton></section>;
  const stats = compressionStats(original.size, processed.size, targetBytes, minimumBytes);
  const preferred = stats.smaller && stats.targetReached !== false;
  const status = stats.grew ? "This made the file bigger" : !stats.smaller ? "No size reduction" : stats.targetReached === false ? "Size target not reached" : "File reduced";
  const bytes = (n: number) => tx("{count} bytes", { count: n });
  return <section aria-label={tx("Result")} className={`space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 ${preferred ? "border-success/40" : "border-warning/60"}`}>
    <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx(status)}</h2>
    <p className="break-words text-sm font-medium">{processed.name}</p>
    <p role="status" className="text-sm">{stats.grew ? tx("The processed file is {percent}% larger. Keep the original, or try a different method or quality setting.", { percent: Math.abs(Math.round(stats.percentSaved * 10) / 10) }) : !stats.smaller ? tx("The file was already this size. Keeping the original avoids unnecessary changes.") : tx("Saved {size} ({percent}%).", { size: bytes(stats.savedBytes), percent: Math.round(stats.percentSaved * 10) / 10 })}</p>
    <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-3 text-sm tabular-nums [overflow-wrap:anywhere]">
      <div><dt className="text-muted-foreground">{tx("Original size")}</dt><dd className="font-medium">{bytes(original.size)}</dd></div>
      <div><dt className="text-muted-foreground">{tx("Processed size")}</dt><dd className="font-medium">{bytes(processed.size)}</dd></div>
      {targetBytes !== undefined && <div className="col-span-2"><dt className="text-muted-foreground">{tx("Requested limit")}</dt><dd className="font-medium">{minimumBytes !== undefined ? `${bytes(minimumBytes)} – ` : ""}{bytes(targetBytes)} · {stats.targetReached ? tx("Target reached") : tx("Target not reached")}</dd></div>}
    </dl>
    {quality && <p id={id} className="text-sm text-muted-foreground">{quality}</p>}
    {stats.targetReached === false && <p className="text-sm text-muted-foreground">{tx("The processed copy remains available below; it may have quality changes even though it did not meet the compression goal.")}</p>}
    {children}
    <div className="flex flex-wrap gap-2">
      {!preferred && <DownloadButton result={original} variant="primary" onClick={() => downloadFile(original.name, original)} aria-label={`${tx("Download original")} ${original.name}`}>{tx("Download original")}</DownloadButton>}
      <DownloadButton result={processed} variant={preferred ? "primary" : "secondary"} aria-describedby={quality ? id : undefined} aria-label={`${tx(preferred ? "Download" : "Download processed copy")} ${processed.name}`} onClick={() => downloadFile(processed.name, processed)}>{preferred ? tx("Download") : tx("Download processed copy")}</DownloadButton>
      {onRetry && <Button onClick={onRetry}>{tx("Try another setting")}</Button>}
    </div>
  </section>;
}

/** Reads a user-chosen file as text, refusing files over `maxBytes`. */
export async function readTextFile(file: File, maxBytes: number): Promise<string> {
  if (file.size > maxBytes) throw new Error(`This file is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  return file.text();
}

/**
 * Prints only `el` (for example an invoice sheet or a Markdown preview) through the browser's
 * print dialog, where the user can choose "Save as PDF". Relies on the .print-scoped rules in
 * the app stylesheet.
 */
export function printElement(el: HTMLElement | null) {
  if (!el) return;
  document.body.classList.add("print-scoped");
  el.classList.add("print-root");
  let cleaned = false;
  const done = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove("print-scoped");
    el.classList.remove("print-root");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
}

/**
 * State that is remembered in localStorage only while `enabled` is true. Turning it off
 * deletes the stored copy. Use for data the user opted to keep on this device.
 */
export function useOptInStorage<T>(key: string, initial: T, enabled: boolean): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    if (!enabled) return initial;
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  // Layout effect: the write lands in the same commit as the change, not after the next paint.
  useLayoutEffect(() => {
    try {
      if (enabled) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch {
      /* storage unavailable or full: the value still lives in memory */
    }
  }, [key, value, enabled]);
  return [value, setValue];
}

/** A small persisted preference (not personal data), e.g. angle mode or view layout. */
export function usePreference<T extends string>(key: string, initial: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(key) as T | null;
      return v && allowed.includes(v) ? v : initial;
    } catch {
      return initial;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(key, v);
    } catch {
      /* ignore */
    }
  };
  return [value, set];
}

/** Parses a typed number ("1,234.5", " 7 "). Empty or invalid input gives null. */
export function toNumber(s: string): number | null {
  const t = s.trim().replace(/[\s,_]/g, "");
  if (!t || !/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * A labelled numeric text field. Kept as text so people can type freely; `min`/`max` and
 * `integer` produce an inline error instead of a silently clamped value.
 */
export function NumberField({ label, value, onChange, hint, min, max, integer, suffix, className = "", required = true, parseValue, onBlur }: {
  label: ReactNode; value: string; onChange: (v: string) => void; hint?: ReactNode; min?: number; max?: number;
  integer?: boolean; suffix?: string; className?: string; required?: boolean;
  parseValue?: (raw: string) => number | null; onBlur?: () => void;
}) {
  const tx = useToolText();
  const n = parseValue ? parseValue(value) : toNumber(value);
  const error = !value.trim() ? (required ? tx("Enter a number.") : undefined)
    : n === null ? tx("Enter a number, for example 1200 or 12.5.")
    : integer && !Number.isInteger(n) ? tx("Enter a whole number.")
    : min !== undefined && n < min ? tx("Enter {min} or more.", { min })
    : max !== undefined && n > max ? tx("Enter {max} or less.", { max }) : undefined;
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(p) => (
        <div className="flex items-center gap-2">
          <input {...p} dir="ltr" inputMode="decimal" autoComplete="off" className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
          {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

/** Value of a NumberField if it is valid under the same rules, else null. */
export function validNumber(value: string, o: { min?: number; max?: number; integer?: boolean } = {}): number | null {
  const n = toNumber(value);
  if (n === null || (o.integer && !Number.isInteger(n)) || (o.min !== undefined && n < o.min) || (o.max !== undefined && n > o.max)) return null;
  return n;
}

/**
 * "Use in another tool": hands result files to another tool in this tab's memory (nothing is
 * stored or uploaded) and opens it. Shows only tools that accept every file.
 */
export function SendTo({ files, from }: { files: File[]; from?: string }) {
  const tx = useToolText();
  const id = useId();
  const here = currentRoute();
  const options = targetsFor(files, here);
  const [route, setRoute] = useState("");
  if (!options.length) return null;
  const chosen = options.some((o) => o.route === route) ? route : options[0]!.route;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 max-w-full">
        <label htmlFor={id} className="mb-1 block text-sm font-medium">{files.length === 1 ? tx("Use this result in another tool") : tx("Use these {count} results in another tool", { count: files.length })}</label>
        <select id={id} className={`${inputClass} w-auto max-w-full`} value={chosen} onChange={(e) => setRoute(e.target.value)}>
          {options.map((o) => <option key={o.route} value={o.route}>{tx(o.name)}</option>)}
        </select>
      </div>
      <Button onClick={() => sendFiles(chosen, files, from ?? handoffTargets().find((t) => t.route === here)?.name ?? "another tool")}>{tx("Open")}</Button>
    </div>
  );
}

// An embedded studio has its own one-shot handoff. It never consumes a pending route transfer.
const EmbeddedSource = createContext<null | { current: {files:File[]; from:string} | null }>(null);

export function StudioInput({file,from,children}:{file?:File;from:string;children:ReactNode}) {
  const pending=useRef(file?{files:[file],from}:null);
  return <EmbeddedSource.Provider value={pending}>{children}</EmbeddedSource.Provider>;
}

/** Calls `onFiles` once with files another tool handed to this page; returns a note to show, if any. */
export function useHandoff(onFiles: (files: File[]) => void, accept?: (f: File) => boolean): string {
  const tx = useToolText();
  const source = useContext(EmbeddedSource);
  const [note, setNote] = useState<{from:string; count:number; name:string}>();
  useLayoutEffect(() => {
    const h = source ? source.current : takeFiles(currentRoute());
    if (!h) return;
    const ok = accept ? h.files.filter(accept) : h.files;
    if (!ok.length) return;
    if (source) source.current=null;
    onFiles(ok);
    setNote({from:h.from, count:ok.length, name:ok[0]!.name});
    // Run once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!note) return "";
  const from = tx(note.from);
  return note.count === 1
    ? tx("{name} was passed on from {from}. Nothing was uploaded.", {name:note.name, from})
    : tx("{count} files were passed on from {from}. Nothing was uploaded.", {count:note.count, from});
}
