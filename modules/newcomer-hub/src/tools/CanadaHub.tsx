import { useState } from "react";
import { Button, Field, inputClass, usePreference } from "@platform/ui";
import { filterResources, jobBankSearchUrl, PROVINCES, RESOURCES, TOPICS, type Province, type Topic } from "../directory";
import { card, Disclaimer, SourceLink } from "../components";

const PROVINCE_KEYS = Object.keys(PROVINCES) as Province[];
const TOPIC_KEYS = ["all", ...Object.keys(TOPICS)] as (Topic | "all")[];

/** Canada pilot of the Newcomer Hub: official resources by province and topic, and a Job Bank search link. */
export default function CanadaHub() {
  const [province, setProvince] = usePreference<Province>("newcomer.ca.province", "all", PROVINCE_KEYS);
  const [topic, setTopic] = useState<Topic | "all">("all");
  const [q, setQ] = useState("");
  const [kw, setKw] = useState("");
  const list = filterResources(RESOURCES, province, topic, q);
  return (
    <div className="space-y-4">
      <nav aria-label="Newcomer tools" className="grid gap-3 sm:grid-cols-3">
        {[["settlement-planner", "Settlement checklist", "Step-by-step tasks for your first month, with official links."], ["work-hours-tracker", "Work hours tracker", "For students: weekly totals against your limit, kept on your device."], ["scam-awareness", "Scam awareness", "Warning signs in rental, job and \"government\" messages, and where to report."]].map(([href, title, text]) => (
          <a key={href} href={href} className="rounded-2xl border bg-card p-4 hover:border-primary">
            <span className="block font-semibold">{title}</span>
            <span className="block text-sm text-muted-foreground">{text}</span>
          </a>
        ))}
      </nav>
      <section aria-labelledby="hub-res" className={card}>
        <h2 id="hub-res" className="font-semibold">Official resources</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Province">
            {(p) => <select {...p} className={inputClass} value={province} onChange={(e) => setProvince(e.target.value as Province)}>{PROVINCE_KEYS.map((k) => <option key={k} value={k}>{PROVINCES[k]}</option>)}</select>}
          </Field>
          <Field label="Topic">
            {(p) => <select {...p} className={inputClass} value={topic} onChange={(e) => setTopic(e.target.value as Topic | "all")}>{TOPIC_KEYS.map((k) => <option key={k} value={k}>{k === "all" ? "All topics" : TOPICS[k]}</option>)}</select>}
          </Field>
          <Field label="Search resources">
            {(p) => <input {...p} type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} />}
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">Only Alberta, British Columbia, Ontario and Quebec have province pages so far. Other provinces: see the national pages, which link to every province.</p>
        <p className="text-sm" aria-live="polite">{list.length} resource{list.length === 1 ? "" : "s"}</p>
        <ul aria-label="Resources" className="grid gap-3 md:grid-cols-2">
          {list.map((r) => (
            <li key={r.id} className="space-y-1 rounded-xl border p-3 text-sm">
              <h3 className="font-semibold">{r.name}</h3>
              <p className="text-xs text-muted-foreground">{TOPICS[r.topic]} · {r.province === "all" ? "All of Canada" : PROVINCES[r.province]} · {r.operator === "government" ? "Government" : "Non-profit"}</p>
              <p>{r.summary}</p>
              <SourceLink r={r} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="hub-jobs" className={card}>
        <h2 id="hub-jobs" className="font-semibold">Part-time and casual work on Job Bank</h2>
        <p className="text-sm text-muted-foreground">This makes a search link to the Government of Canada's job board. Nothing is fetched or shown here, and this site doesn't know which jobs are open. Choose your city and "part time" with Job Bank's own filters.</p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Job keywords" className="min-w-48 flex-1">
            {(p) => <input {...p} className={inputClass} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="cashier, barista, warehouse" />}
          </Field>
          <a className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href={jobBankSearchUrl(kw)} target="_blank" rel="noopener noreferrer">Search Job Bank<span className="sr-only"> (opens in a new tab)</span></a>
          <Button variant="ghost" onClick={() => setKw("")} disabled={!kw}>Clear</Button>
        </div>
        <p className="text-xs text-muted-foreground">Never pay for a job offer. Students: check how many hours you may work before you accept shifts.</p>
      </section>
      <section aria-labelledby="hub-housing" className={card}>
        <h2 id="hub-housing" className="font-semibold">Looking for a place to rent</h2>
        <p className="text-sm">This site doesn't list rentals, prices or landlords, and never contacts anyone for you. Use the official tenant-rights page for your province before you sign a lease or pay a deposit, and see a place (or have someone you trust see it) before paying.</p>
      </section>
      <Disclaimer />
    </div>
  );
}
