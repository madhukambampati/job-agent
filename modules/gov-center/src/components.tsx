import { useToolText } from "@platform/ui";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { useId } from "react";
import { useLocale } from "@platform/i18n/react";
import { Button, Field, inputClass } from "@platform/ui";
import { FORMAT_LABEL, NO_GUARANTEE, parseCustom, STANDARDS, type Check, type CustomInput, type DocFormat, type Standard, type StandardKind } from "./engine";
import { sourceDate } from "./format";

const STATUS: Record<Check["status"], { text: string; cls: string }> = {
  pass: { text: "Meets", cls: "text-emerald-700 dark:text-emerald-400" },
  fail: { text: "Doesn't meet", cls: "text-destructive" },
  unknown: { text: "Can't tell", cls: "text-amber-700 dark:text-amber-400" },
};

/** A table of checks with a plain verdict for each. */
export function CheckList({ checks, label }: { checks: Check[]; label: string }) {
  const tx = useToolText();
  if (!checks.length) return <p className="text-sm text-muted-foreground">{tx("This requirement states nothing that can be checked in the file.")}</p>;
  return (
    <ul aria-label={label} className="space-y-1 text-sm">
      {checks.map((c) => (
        <li key={c.id} className="flex flex-wrap gap-x-2">
          <span className={`font-semibold ${STATUS[c.status].cls}`}>{tx(STATUS[c.status].text)}:</span>
          <span className="font-medium">{c.label}</span>
          <span className="text-muted-foreground">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

/** Where a standard comes from, so users can check it themselves. */
export function SourceNote({ s }: { s: Standard }) {
  const tx = useToolText();
  const { locale } = useLocale();
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {tx("Source:")} <a lang="en" className="underline" href={s.source.url} target="_blank" rel="noopener noreferrer">{s.source.title}</a>. {tx("Checked {date}. Requirements change; check the source before you submit.", { date: sourceDate(s.source.checked, locale) })}
        {s.additionalSources?.map((source) => <span key={source.url} className="block">{tx("Also:")} <a lang="en" className="underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>. {tx("Checked {date}.", { date: sourceDate(source.checked, locale) })}</span>)}
      </p>
      <ApprovalNote />
    </>
  );
}

export function ApprovalNote() {
  const tx = useToolText();
  return <p role="note" className="rounded-lg border-s-4 border-amber-500 bg-muted p-3 text-sm"><strong>{tx("No approval guarantee.")}</strong> {tx(NO_GUARANTEE)}</p>;
}

export function StandardPicker({ kind, value, onChange, allowCustom = true }: { kind?: StandardKind; value: string; onChange: (id: string) => void; allowCustom?: boolean }) {
  const tx = useToolText();
  const list = STANDARDS.filter((s) => !kind || s.kind === kind);
  return (
    <Field label={tx("Requirement")}>
      {(p) => (
        <select {...p} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
          {list.map((s) => <option key={s.id} value={s.id}>{tx(s.name)}</option>)}
          {allowCustom && <option value="custom">{tx("My own requirement (from a notice or form)")}</option>}
        </select>
      )}
    </Field>
  );
}

const FORMATS: DocFormat[] = ["jpeg", "png", "pdf"];

/** Fields for a requirement the user reads from their own notice or form. */
export function CustomRequirementForm({ value, onChange, fields = ["formats", "minKb", "maxKb", "widthPx", "heightPx", "minWidthPx", "minHeightPx", "dpi", "maxPages"] }: { value: CustomInput; onChange: (v: CustomInput) => void; fields?: (keyof CustomInput)[] }) {
  const tx = useToolText();
  const { errors } = parseCustom(value, tx);
  const id = useId();
  const set = (k: keyof CustomInput, v: string) => onChange({ ...value, [k]: v });
  const text = (k: keyof CustomInput, label: string, hint?: string) =>
    fields.includes(k) && (
      <LocaleNumberField label={tx(label)} error={errors[k] ? tx(errors[k]!) : undefined} hint={hint ? tx(hint) : undefined} value={String(value[k])} onChange={v => set(k, v)} />
    );
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{tx("Enter the values from your notice or form. Leave a field empty if it isn't stated.")}</legend>
      {fields.includes("formats") && (
        <div role="group" aria-labelledby={`${id}-f`} className="flex flex-wrap items-center gap-3 text-sm">
          <span id={`${id}-f`} className="font-medium">{tx("File types allowed:")}</span>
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
  const tx = useToolText();
  return <Button variant="ghost" onClick={onClick}>{tx("Start again")}</Button>;
}
