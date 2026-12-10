import { useId } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { FORMAT_LABEL, NO_GUARANTEE, parseCustom, STANDARDS, type Check, type CustomInput, type DocFormat, type Standard, type StandardKind } from "./engine";

const STATUS: Record<Check["status"], { text: string; cls: string }> = {
  pass: { text: "Meets", cls: "text-emerald-700 dark:text-emerald-400" },
  fail: { text: "Doesn't meet", cls: "text-destructive" },
  unknown: { text: "Can't tell", cls: "text-amber-700 dark:text-amber-400" },
};

/** A table of checks with a plain verdict for each. */
export function CheckList({ checks, label }: { checks: Check[]; label: string }) {
  if (!checks.length) return <p className="text-sm text-muted-foreground">This requirement states nothing that can be checked in the file.</p>;
  return (
    <ul aria-label={label} className="space-y-1 text-sm">
      {checks.map((c) => (
        <li key={c.id} className="flex flex-wrap gap-x-2">
          <span className={`font-semibold ${STATUS[c.status].cls}`}>{STATUS[c.status].text}:</span>
          <span className="font-medium">{c.label}</span>
          <span className="text-muted-foreground">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

/** Where a standard comes from, so users can check it themselves. */
export function SourceNote({ s }: { s: Standard }) {
  return (
    <>
      <p className="text-xs text-muted-foreground">
        Source: <a className="underline" href={s.source.url} target="_blank" rel="noopener noreferrer">{s.source.title}</a>, checked {s.source.checked}. Requirements change; check the source before you submit.
        {s.additionalSources?.map((source) => <span key={source.url} className="block">Also: <a className="underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>, checked {source.checked}.</span>)}
      </p>
      <ApprovalNote />
    </>
  );
}

export function ApprovalNote() {
  return <p role="note" className="rounded-lg border-s-4 border-amber-500 bg-muted p-3 text-sm"><strong>No approval guarantee.</strong> {NO_GUARANTEE}</p>;
}

export function StandardPicker({ kind, value, onChange, allowCustom = true }: { kind?: StandardKind; value: string; onChange: (id: string) => void; allowCustom?: boolean }) {
  const list = STANDARDS.filter((s) => !kind || s.kind === kind);
  return (
    <Field label="Requirement">
      {(p) => (
        <select {...p} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
          {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          {allowCustom && <option value="custom">My own requirement (from a notice or form)</option>}
        </select>
      )}
    </Field>
  );
}

const FORMATS: DocFormat[] = ["jpeg", "png", "pdf"];

/** Fields for a requirement the user reads from their own notice or form. */
export function CustomRequirementForm({ value, onChange, fields = ["formats", "minKb", "maxKb", "widthPx", "heightPx", "minWidthPx", "minHeightPx", "dpi", "maxPages"] }: { value: CustomInput; onChange: (v: CustomInput) => void; fields?: (keyof CustomInput)[] }) {
  const { errors } = parseCustom(value);
  const id = useId();
  const set = (k: keyof CustomInput, v: string) => onChange({ ...value, [k]: v });
  const text = (k: keyof CustomInput, label: string, hint?: string) =>
    fields.includes(k) && (
      <Field label={label} error={errors[k]} hint={hint}>
        {(p) => <input {...p} inputMode="decimal" className={inputClass} value={String(value[k])} onChange={(e) => set(k, e.target.value)} />}
      </Field>
    );
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Enter the values from your notice or form. Leave a field empty if it isn't stated.</legend>
      {fields.includes("formats") && (
        <div role="group" aria-labelledby={`${id}-f`} className="flex flex-wrap items-center gap-3 text-sm">
          <span id={`${id}-f`} className="font-medium">File types allowed:</span>
          {FORMATS.map((f) => (
            <label key={f} className="flex items-center gap-1">
              <input type="checkbox" className="accent-[var(--primary)]" checked={value.formats.includes(f)} onChange={(e) => onChange({ ...value, formats: e.target.checked ? [...value.formats, f] : value.formats.filter((x) => x !== f) })} />
              {FORMAT_LABEL[f]}
            </label>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {text("minKb", "Minimum size (KB)", "Counted as 1 KB = 1024 bytes.")}
        {text("maxKb", "Maximum size (KB)", "Counted as 1 KB = 1000 bytes.")}
        {text("dpi", "DPI")}
        {text("widthPx", "Width (pixels)")}
        {text("heightPx", "Height (pixels)")}
        {text("maxPages", "Most pages")}
        {text("minWidthPx", "Minimum width (pixels)")}
        {text("minHeightPx", "Minimum height (pixels)")}
      </div>
    </fieldset>
  );
}

export function ResetButton({ onClick }: { onClick: () => void }) {
  return <Button variant="ghost" onClick={onClick}>Start again</Button>;
}
