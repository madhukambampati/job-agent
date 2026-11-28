import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { setState, useStore, type BoardSource } from "@/lib/store";
import type { RawListing } from "@/data/jobs";

const SOURCES: BoardSource[] = ["Greenhouse", "Ashby", "Lever", "Workday"];
const HINT: Record<BoardSource, string> = {
  Greenhouse: "board name, e.g. figma (boards.greenhouse.io/figma)",
  Ashby: "org name, e.g. linear (jobs.ashbyhq.com/linear)",
  Lever: "company, e.g. palantir (jobs.lever.co/palantir)",
  Workday: "company.wd5.myworkdayjobs.com/SiteName",
};

/** Pulls real postings from the public job board APIs of the companies the user follows. */
export function LiveBoards() {
  const boards = useStore((s) => s.boards);
  const role = useStore((s) => s.prefs.role);
  const report = useStore((s) => s.liveReport);
  const fetchedAt = useStore((s) => s.liveFetchedAt);
  const count = useStore((s) => s.liveListings.length);
  const includeSamples = useStore((s) => s.includeSamples);
  const fetchBoards = useAction(api.jobsFeed.fetchBoards);
  const [source, setSource] = useState<BoardSource>("Greenhouse");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const keywords = role
    .toLowerCase()
    .replace(/\b(senior|sr|staff|principal|lead|junior|jr|ii|iii)\b/g, " ")
    .split(/[^a-z0-9+#.]+/)
    .filter((w) => w.length > 2);
  const keyword = keywords.length ? [keywords.join(" "), ...keywords.slice(-1)] : [];

  async function refresh() {
    if (!boards.length) return setError("Add at least one company board first.");
    setLoading(true);
    setError(null);
    try {
      const r = await fetchBoards({ boards, keywords: keyword });
      setState({ liveListings: r.listings as RawListing[], liveReport: r.report, liveFetchedAt: r.fetchedAt });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach the job boards. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    const s = slug.trim().replace(/^https?:\/\/(boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.ashbyhq\.com|jobs\.lever\.co)\//, "").replace(/\/.*$/, source === "Workday" ? "$&" : "");
    if (!s) return;
    if (boards.some((b) => b.source === source && b.slug.toLowerCase() === s.toLowerCase())) return setError("That board is already in your list.");
    setState({ boards: [...boards, { source, slug: s }] });
    setSlug("");
    setError(null);
  }

  return (
    <section className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><span className={`size-2 rounded-full ${count ? "bg-success" : "bg-muted-foreground"}`} /> Live job boards</p>
          <p className="text-xs text-muted-foreground">
            {fetchedAt ? `${count} live roles matching "${role}" · updated ${new Date(fetchedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : `Pull real postings for "${role}" from ${boards.length} company boards.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setOpen(!open)} className="rounded-lg border px-3.5 py-2 text-xs font-medium hover:bg-muted">{open ? "Done" : `Manage boards (${boards.length})`}</button>
          <button onClick={refresh} disabled={loading} className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90 disabled:opacity-60">{loading ? "Fetching…" : fetchedAt ? "Refresh live roles" : "Fetch live roles"}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
      {report.some((r) => !r.ok) && (
        <ul className="mt-3 space-y-1 text-xs">
          {report.filter((r) => !r.ok).map((r) => <li key={r.board} className="rounded-md bg-warning/15 px-2.5 py-1.5"><b>{r.board}</b>: {r.message}</li>)}
        </ul>
      )}
      {open && (
        <div className="mt-4 space-y-3 border-t pt-4">
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
            <select value={source} onChange={(e) => setSource(e.target.value as BoardSource)} className="rounded-lg border bg-background px-3.5 py-2 text-sm">
              {SOURCES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={HINT[source]} className="min-w-0 flex-1 rounded-lg border bg-background px-3.5 py-2 text-sm placeholder:text-muted-foreground" />
            <button className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">Add</button>
          </form>
          <ul className="flex flex-wrap gap-1.5">
            {boards.map((b) => {
              const r = report.find((x) => x.board === `${b.source}: ${b.slug}`);
              return (
                <li key={`${b.source}-${b.slug}`} className="flex items-center gap-1.5 rounded-full border py-0.5 pl-3 pr-1 text-xs">
                  <span className="font-medium">{b.source}</span><span className="text-muted-foreground">{b.slug}</span>
                  {r?.ok && <span className="font-mono text-muted-foreground">{r.matched}/{r.total}</span>}
                  <button aria-label={`Remove ${b.slug}`} onClick={() => setState({ boards: boards.filter((x) => x !== b) })} className="grid size-5 place-items-center rounded-full hover:bg-muted">×</button>
                </li>
              );
            })}
            {!boards.length && <li className="text-xs text-muted-foreground">No boards yet. Add the companies you want to follow.</li>}
          </ul>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={includeSamples} onChange={(e) => setState({ includeSamples: e.target.checked })} className="accent-[var(--primary)]" />
            Also show the 10 sample listings (including LinkedIn, Indeed and Glassdoor examples)
          </label>
          <p className="text-xs text-muted-foreground">Live roles come from each company's public Greenhouse, Ashby, Lever or Workday board. LinkedIn, Indeed and Glassdoor don't offer a public jobs feed, so they can't be searched live.</p>
        </div>
      )}
    </section>
  );
}
