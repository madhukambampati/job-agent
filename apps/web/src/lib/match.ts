import { useMemo } from "react";
import { dedupe } from "@platform/career-kit";
import { listings, type RawListing } from "@/data/jobs";
import { useStore } from "@/lib/store";

export { countries, dedupe, groupEvidence, matchesCountry, matchesQuery, scoreJob } from "@platform/career-kit";
export type { Evidence, Fit, Job } from "@platform/career-kit";

/** All listings in play: live board results, snapshots of tracked live roles, and (optionally) samples. */
export function useJobs() {
  const live = useStore((s) => s.liveListings);
  const includeSamples = useStore((s) => s.includeSamples);
  const apps = useStore((s) => s.applications);
  return useMemo(() => {
    const seen = new Set(live.map((l) => l.id));
    const tracked = apps.map((a) => a.listing).filter((l): l is RawListing => !!l && !seen.has(l.id));
    const samples = includeSamples || apps.some((a) => !a.listing) ? listings : [];
    const all = [...live, ...tracked, ...samples];
    const result = dedupe(all);
    const visible = includeSamples ? result.jobs : result.jobs.filter((j) => j.live || apps.some((a) => a.jobId === j.id));
    return { jobs: result.jobs, visible, duplicates: result.duplicates, listingCount: all.length, portals: new Set(all.map((l) => l.source)).size };
  }, [live, includeSamples, apps]);
}
