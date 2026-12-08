import { useState } from "react";
import { Field, inputClass } from "@platform/ui";
import { describeRequirement, NO_GUARANTEE, printPixels, STANDARDS } from "../engine";

/** Every standard in the registry, with its rules and source. */
export default function StandardsList() {
  const countries = [...new Set(STANDARDS.map((s) => s.country))].sort();
  const [country, setCountry] = useState("all");
  const list = STANDARDS.filter((s) => country === "all" || s.country === country);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Each requirement below was read on the issuing authority's own page, which is linked with the date it was checked. Nothing is listed from unofficial guides. For an exam or form not listed here, use the requirement in its official notice with the photo, signature and document tools ("My own requirement").
      </p>
      <p role="note" className="rounded-lg border-s-4 border-amber-500 bg-muted p-3 text-sm"><strong>No approval guarantee.</strong> {NO_GUARANTEE}</p>
      <Field label="Country" className="max-w-xs">
        {(p) => (
          <select {...p} className={inputClass} value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="all">All countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </Field>
      <ul aria-label="Standards" className="grid gap-4 md:grid-cols-2">
        {list.map((s) => (
          <li key={s.id} className="space-y-2 rounded-2xl border bg-card p-4 text-sm">
            <h2 className="text-base font-semibold">{s.name}</h2>
            <p className="text-muted-foreground">{s.authority} · {s.use}</p>
            {s.print && <p><span className="font-medium">Printed size:</span> {s.print.widthMm} × {s.print.heightMm} mm{s.print.headMinMm ? `, head ${s.print.headMinMm}–${s.print.headMaxMm} mm` : ""} ({printPixels(s.print).width} × {printPixels(s.print).height} pixels at 300 DPI)</p>}
            {s.requirement && describeRequirement(s.requirement).length > 0 && <p><span className="font-medium">File:</span> {describeRequirement(s.requirement).join(" · ")}</p>}
            {s.background && <p><span className="font-medium">Background:</span> {s.background}</p>}
            <ul className="list-disc space-y-1 ps-5">{s.rules.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="text-xs text-muted-foreground">
              Source: <a className="underline" href={s.source.url} target="_blank" rel="noopener noreferrer">{s.source.title}</a> (checked {s.source.checked})
            </p>
            <a className="inline-block font-medium text-primary underline" href={`passport-photo?standard=${s.id}`}>{s.editing === "crop" ? "Prepare this photo" : "Check a photo for this"}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
