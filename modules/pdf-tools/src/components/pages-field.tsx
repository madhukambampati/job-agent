import { Field, inputClass } from "@platform/ui";
import type { PdfText } from "../engine/messages";
import { parseRanges } from "../engine";

/** Parses an optional page list such as "1, 3-5". Empty means all pages when `optional`. */
export function usePagesValue(text: string, pages: number | undefined, optional = true, tx?: PdfText): { set: Set<number> | null; error?: string } {
  if (!pages) return { set: null };
  if (!text.trim()) return optional ? { set: new Set() } : { set: null };
  const r = parseRanges(text, pages, tx);
  return r.ok ? { set: new Set(r.ranges.flat()) } : { set: null, error: r.error };
}

export function PagesField({ label = "Pages", value, onChange, error, hint, placeholder = "1, 3-5" }: { label?: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; placeholder?: string }) {
  return (
    <Field label={label} error={error} hint={hint} className="max-w-md">
      {(p) => <input {...p} dir="ltr" className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />}
    </Field>
  );
}
