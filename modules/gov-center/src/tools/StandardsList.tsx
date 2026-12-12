import { useToolText } from "@platform/ui";
import { useState } from "react";
import { useLocale } from "@platform/i18n/react";
import { Field, inputClass } from "@platform/ui";
import { describeRequirement, NO_GUARANTEE, printPixels, STANDARDS } from "../engine";
import { sourceDate } from "../format";

/** Every standard in the registry, with its rules and source. */
export default function StandardsList() {
  const tx = useToolText();
  const { locale } = useLocale();
  const countries = [...new Set(STANDARDS.map((s) => s.country))].sort();
  const [country, setCountry] = useState("all");
  const list = STANDARDS.filter((s) => country === "all" || s.country === country);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {tx("Each requirement below was read on the issuing authority's own page, which is linked with the date it was checked. Nothing is listed from unofficial guides. For an exam or form not listed here, use the requirement in its official notice with the photo, signature and document tools (\"My own requirement\").")}</p>
      <p role="note" className="rounded-lg border-s-4 border-amber-500 bg-muted p-3 text-sm"><strong>{tx("No approval guarantee.")}</strong> {tx(NO_GUARANTEE)}</p>
      <Field label={tx("Country")} className="max-w-xs">
        {(p) => (
          <select {...p} className={inputClass} value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="all">{tx("All countries")}</option>
            {countries.map((c) => <option key={c} value={c}>{tx(c)}</option>)}
          </select>
        )}
      </Field>
      <ul aria-label={tx("Standards")} className="grid gap-4 md:grid-cols-2">
        {list.map((s) => (
          <li key={s.id} className="space-y-2 rounded-2xl border bg-card p-4 text-sm">
            <h2 className="text-base font-semibold">{tx(s.name)}</h2>
            <p className="text-muted-foreground"><span lang="en">{s.authority}</span> · {tx(s.use)}</p>
            {s.print && <p>{tx("Printed size: {width} × {height} mm{head} ({pixelsWide} × {pixelsHigh} pixels at 300 DPI)", { width: s.print.widthMm, height: s.print.heightMm, head: s.print.headMinMm ? tx(", head {min}–{max} mm", { min: s.print.headMinMm, max: s.print.headMaxMm! }) : "", pixelsWide: printPixels(s.print).width, pixelsHigh: printPixels(s.print).height })}</p>}
            {s.requirement && describeRequirement(s.requirement, tx).length > 0 && <p><span className="font-medium">{tx("File:")}</span> {describeRequirement(s.requirement, tx).join(" · ")}</p>}
            {s.background && <p><span className="font-medium">{tx("Background:")}</span> {tx(s.background)}</p>}
            <ul className="list-disc space-y-1 ps-5">{s.rules.map((r) => <li key={r}>{tx(r)}</li>)}</ul>
            <p className="text-xs text-muted-foreground">
              {tx("Source:")} <a lang="en" className="underline" href={s.source.url} target="_blank" rel="noopener noreferrer">{s.source.title}</a>. {tx("Checked {date}. Requirements change; check the source before you submit.", { date: sourceDate(s.source.checked, locale) })}
              {s.additionalSources?.map(source => <span key={source.url} className="block">{tx("Also:")} <a lang="en" className="underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>. {tx("Checked {date}.", { date: sourceDate(source.checked, locale) })}</span>)}
            </p>
            <a className="inline-block font-medium text-primary underline" href={`/passport-photo?standard=${s.id}`}>{s.editing === "crop" ? tx("Prepare this photo") : tx("Check a photo for this")}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
