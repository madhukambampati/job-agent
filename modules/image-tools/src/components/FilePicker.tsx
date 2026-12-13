import { useToolText } from "@platform/ui";
import { useEffect, useId, useRef, useState } from "react";
import { Button, useHandoff } from "@platform/ui";

/** Whether a file matches an `accept` list ("image/*", "application/pdf", ".pdf"). */
export function acceptsFile(accept: string, f: File): boolean {
  const name = f.name.toLowerCase();
  return !accept.trim() || accept.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) => a === "*" || a === "*/*" || (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? f.type.startsWith(a.slice(0, -1)) : f.type === a));
}

/**
 * Choose files with a button, by dropping them, or by pasting (Ctrl/Cmd+V). Files are read in the
 * browser only. `accept` is a hint for the system dialog; every file is still checked by content.
 */
export function FilePicker({ multiple = true, accept = "image/*,.heic,.heif,.avif,.svg,.tif,.tiff,.bmp", label, hint, onFiles, disabled }: {
  multiple?: boolean;
  accept?: string;
  label: string;
  hint?: string;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const tx = useToolText();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();
  const received = useHandoff((f) => onFiles(multiple ? f : f.slice(0, 1)), (f) => acceptsFile(accept, f));

  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        onFiles(multiple ? files : files.slice(0, 1));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [disabled, multiple, onFiles]);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (disabled) return;
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={`file-drop-surface @container flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-5 text-center shadow-sm transition-colors ${over ? "border-primary bg-accent" : "border-primary/40 bg-card focus-within:border-primary hover:border-primary"}`}
    >
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={accept}
        aria-label={label}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <svg aria-hidden="true" viewBox="0 0 72 44" width="72" height="44" className="pointer-events-none hidden text-primary @sm:block" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="14" y="9" width="26" height="31" rx="4" transform="rotate(-15 27 25)" fill="var(--accent)" />
        <rect x="33" y="9" width="26" height="31" rx="4" transform="rotate(15 46 25)" fill="var(--warning)" stroke="none" />
        <path d="M25 36V7a4 4 0 0 1 4-4h15l8 8v25a4 4 0 0 1-4 4H29a4 4 0 0 1-4-4Z" fill="var(--card)" />
        <path d="M44 3v8h8M38 31V17m-6 6 6-6 6 6" />
      </svg>
      <Button variant="primary" onClick={() => input.current?.click()} disabled={disabled} aria-describedby={hintId}>{label}</Button>
      <p id={hintId} className="max-w-xl text-sm text-muted-foreground">
        {multiple ? tx("or drop files here, or paste with Ctrl+V.") : tx("or drop a file here, or paste with Ctrl+V.")} {hint}
      </p>
      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-primary"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        {tx("Your files stay on this device.")}
      </p>
      {received && <p role="status" className="text-sm font-medium text-primary">{received}</p>}
    </div>
  );
}
