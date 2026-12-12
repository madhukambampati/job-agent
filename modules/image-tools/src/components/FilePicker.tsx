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
      className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${over ? "border-primary bg-primary/5" : "border-border"}`}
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
      <Button variant="primary" onClick={() => input.current?.click()} disabled={disabled} aria-describedby={hintId}>{label}</Button>
      <p id={hintId} className="text-sm text-muted-foreground">
        {multiple ? tx("or drop files here, or paste with Ctrl+V.") : tx("or drop a file here, or paste with Ctrl+V.")} {hint}
      </p>
      <p className="text-xs text-muted-foreground">{tx("Your files stay on this device.")}</p>
      {received && <p role="status" className="text-sm font-medium text-primary">{received}</p>}
    </div>
  );
}
