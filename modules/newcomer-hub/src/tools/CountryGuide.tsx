import { useState } from "react";
import { Field, inputClass, usePreference } from "@platform/ui";
import { TOPICS, type Topic } from "../directory";
import { COUNTRY_GUIDES, filterGuide, type CountryGuide as Guide } from "../countries";
import { card, Disclaimer } from "../components";

const TOPIC_KEYS = ["all", ...Object.keys(TOPICS)] as (Topic | "all")[];

/** A newcomer guide for one country: official resources by region and topic, and the government job board. */
export function CountryGuideView({ guide }: { guide: Guide }) {
  const regionKeys = Object.keys(guide.regions);
  const [region, setRegion] = usePreference<string>(`newcomer.${guide.code.toLowerCase()}.region`, "all", regionKeys);
  const [topic, setTopic] = useState<Topic | "all">("all");
  const [q, setQ] = useState("");
  const list = filterGuide(guide, region, topic, q);
  return (
    <div className="space-y-4">
      <section aria-labelledby="guide-res" className={card}>
        <h2 id="guide-res" className="font-semibold">Official resources</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={guide.regionLabel}>
            {(p) => <select {...p} className={inputClass} value={region} onChange={(e) => setRegion(e.target.value)}>{regionKeys.map((k) => <option key={k} value={k}>{guide.regions[k]}</option>)}</select>}
          </Field>
          <Field label="Topic">
            {(p) => <select {...p} className={inputClass} value={topic} onChange={(e) => setTopic(e.target.value as Topic | "all")}>{TOPIC_KEYS.map((k) => <option key={k} value={k}>{k === "all" ? "All topics" : TOPICS[k]}</option>)}</select>}
          </Field>
          <Field label="Search resources">
            {(p) => <input {...p} type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} />}
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{guide.regionNote}</p>
        <p className="text-sm" aria-live="polite">{list.length} resource{list.length === 1 ? "" : "s"}</p>
        <ul aria-label="Resources" className="grid gap-3 md:grid-cols-2">
          {list.map((r) => (
            <li key={r.id} className="space-y-1 rounded-xl border p-3 text-sm">
              <h3 className="font-semibold">{r.name}</h3>
              <p className="text-xs text-muted-foreground">{TOPICS[r.topic]} · {guide.regions[r.region]} · {r.operator === "government" ? "Government" : "Non-profit"}</p>
              <p>{r.summary}</p>
              <span className="text-xs text-muted-foreground">
                <a className="font-medium text-primary underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.name}<span className="sr-only"> (official page, opens in a new tab)</span></a> · {r.provider} · checked {r.checked}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="guide-jobs" className={card}>
        <h2 id="guide-jobs" className="font-semibold">Part-time and casual work</h2>
        <p className="text-sm text-muted-foreground">This site doesn't fetch or show job listings and doesn't know which jobs are open. {guide.jobBoard.note}</p>
        <a className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href={guide.jobBoard.url} target="_blank" rel="noopener noreferrer">Open {guide.jobBoard.name}<span className="sr-only"> ({guide.jobBoard.provider}, opens in a new tab)</span></a>
        <p className="text-xs text-muted-foreground">Never pay for a job offer.</p>
      </section>
      <section aria-labelledby="guide-housing" className={card}>
        <h2 id="guide-housing" className="font-semibold">Looking for a place to rent</h2>
        <p className="text-sm">{guide.housingNote}</p>
      </section>
      <Disclaimer />
    </div>
  );
}

export function UkGuide() { return <CountryGuideView guide={COUNTRY_GUIDES.UK} />; }
export function AustraliaGuide() { return <CountryGuideView guide={COUNTRY_GUIDES.AU} />; }
