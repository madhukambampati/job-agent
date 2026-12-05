import { useState } from "react";
import { inputClass } from "@platform/ui";
import { RESOURCES, type Resource } from "../directory";

const KIND: Record<Resource["kind"] | "all", string> = { all: "Everything", scholarship: "Scholarships", learning: "Free courses and certificates", software: "Free software for students" };

/** Official scholarship programmes and free student resources, each with its source and check date. */
export default function StudentResources() {
  const [kind, setKind] = useState<Resource["kind"] | "all">("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const list = RESOURCES.filter((r) => (kind === "all" || r.kind === kind) && (!needle || `${r.name} ${r.provider} ${r.region} ${r.who} ${r.summary}`.toLowerCase().includes(needle)));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Every entry links to its official page and was checked on the date shown. Deadlines and eligibility change each year, so always confirm them on the official page. This site has no connection to these programmes, and nothing here is paid placement.</p>
      <div className="flex flex-wrap gap-3">
        <label className="text-xs font-medium text-muted-foreground">Show
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="flex-1 text-xs font-medium text-muted-foreground">Search<input type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Country, subject or name" /></label>
      </div>
      <p className="text-sm" aria-live="polite">{list.length} result{list.length === 1 ? "" : "s"}</p>
      <ul aria-label="Resources" className="grid gap-4 md:grid-cols-2">
        {list.map((r) => (
          <li key={r.id} className="space-y-1 rounded-2xl border bg-card p-4 text-sm">
            <h2 className="text-base font-semibold">{r.name}</h2>
            <p className="text-muted-foreground">{r.provider} · {r.region}</p>
            <p>{r.summary}</p>
            <p><span className="font-medium">For:</span> {r.who}</p>
            <p><span className="font-medium">Deadline:</span> {r.deadline}</p>
            <p className="text-xs text-muted-foreground"><a className="font-medium text-primary underline" href={r.url} target="_blank" rel="noopener noreferrer">Official page<span className="sr-only"> for {r.name}</span></a> · checked {r.checked}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
