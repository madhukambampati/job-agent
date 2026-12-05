import { useState } from "react";
import { Field, inputClass } from "@platform/ui";
import { ACCESS, LEARN_RESOURCES, type Access } from "../resources";

/** Reputable free learning resources, labelled by what is free. */
export default function LearningResources() {
  const [access, setAccess] = useState<Access | "all">("all");
  const [q, setQ] = useState("");
  const n = q.trim().toLowerCase();
  const list = LEARN_RESOURCES.filter((r) => (access === "all" || r.access === access) && (!n || `${r.name} ${r.provider} ${r.topics} ${r.summary}`.toLowerCase().includes(n)));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Each entry was checked on its own site on the date shown. Courses there belong to their providers and open on their sites; nothing is copied here. This site has no connection to these providers and nothing is paid placement.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cost and access">{(f) => <select {...f} className={inputClass} value={access} onChange={(e) => setAccess(e.target.value as Access | "all")}><option value="all">All</option>{(Object.keys(ACCESS) as Access[]).map((k) => <option key={k} value={k}>{ACCESS[k]}</option>)}</select>}</Field>
        <Field label="Search resources">{(f) => <input {...f} type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Python, cloud, networking…" />}</Field>
      </div>
      <p className="text-sm" aria-live="polite">{list.length} resource{list.length === 1 ? "" : "s"}</p>
      <ul aria-label="Learning resources" className="grid gap-4 md:grid-cols-2">
        {list.map((r) => (
          <li key={r.id} className="space-y-1 rounded-2xl border bg-card p-4 text-sm">
            <h2 className="text-base font-semibold">{r.name}</h2>
            <p className="text-muted-foreground">{r.provider}</p>
            <p><span className="font-medium">Topics:</span> {r.topics}</p>
            <p>{r.summary}</p>
            <p><span className="font-medium">Access:</span> {ACCESS[r.access]}</p>
            <p className="text-xs text-muted-foreground"><a className="font-medium text-primary underline" href={r.url} target="_blank" rel="noopener noreferrer">Visit {r.name}<span className="sr-only"> (opens in a new tab)</span></a> · checked {r.checked}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
