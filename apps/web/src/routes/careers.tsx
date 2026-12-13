import { SafetyNotice } from "@/lib/SafetyNotice";
import { lazy, Suspense } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { motion, MotionConfig } from "framer-motion";
import { WorkspaceStorageControl } from "@/components/workspace-storage-control";
import { FindJobs } from "@/components/find-jobs";
import { useStore } from "@/lib/store";
import { usePageTitle } from "@/lib/site";

const ReviewView = lazy(() => import("@/components/review-view").then(({ ReviewView }) => ({ default: ReviewView })));
const TrackerView = lazy(() => import("@/components/tracker-view").then(({ TrackerView }) => ({ default: TrackerView })));

type View = "find" | "review" | "tracker";
const HERO = `${import.meta.env.BASE_URL}images/job-agent-hero.webp`;

export const Route = createFileRoute("/careers")({
  validateSearch: (s: Record<string, unknown>): { view: View } => ({
    view: s.view === "review" || s.view === "tracker" ? s.view : "find",
  }),
  component: Home,
});

const headline = "Find roles that fit your résumé.";

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-[#101525] text-white">
      <img src={HERO} alt="" fetchPriority="high" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-40" />
      <div className="relative mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="hero-title-shadow max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{headline}</h1>
        <p className="hero-sub-shadow mt-4 max-w-xl text-base leading-relaxed text-white/95">
          Upload your résumé to find roles that match your experience, prepare an application, and track your progress.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="#workspace" className="rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground">Upload résumé &amp; search</a>
          <a href="#scoring" onClick={() => {
            const explanation = document.getElementById("scoring");
            if (explanation instanceof HTMLDetailsElement) explanation.open = true;
          }} className="rounded-full border border-white/50 bg-[#101525] px-5 py-2.5 font-semibold text-white">See how scoring works</a>
        </div>
      </div>
    </section>
  );
}

function Home() {
  usePageTitle("Job Search and Application Tracker");
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: "/careers" });
  const appCount = useStore((s) => s.applications.length);
  const hasResume = useStore((s) => !!s.resume);
  const tabs: { id: View; label: string; short: string }[] = [
    { id: "find", label: "Find Jobs", short: "Find" },
    { id: "review", label: "Review Application", short: "Review" },
    { id: "tracker", label: "Application Tracker", short: "Tracker" },
  ];
  function openTab(tab: View) {
    void navigate({ search: { view: tab }, hash: "workspace" });
  }
  return (
    // reducedMotion="user": skip movement for people who ask their OS for reduced motion.
    <MotionConfig reducedMotion="user">
    <div>
      {!hasResume && view === "find" ? <Hero /> : <h1 className="sr-only">Job search workspace</h1>}
      <section id="workspace" tabIndex={-1} className="mx-auto max-w-7xl scroll-mt-14 px-3 py-4 sm:px-6 sm:py-6">
        <SafetyNotice id="careers" />
        <div className="sticky top-12 z-30 mb-3 bg-background py-1">
          <div role="tablist" aria-label="Workspace" className="inline-grid max-w-full grid-cols-3 gap-1 rounded-xl border bg-card p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-label={t.label}
                id={`workspace-tab-${t.id}`}
                aria-selected={view === t.id}
                aria-controls="workspace-panel"
                tabIndex={view === t.id ? 0 : -1}
                onClick={() => openTab(t.id)}
                onKeyDown={(event) => {
                  const index = tabs.findIndex(({ id }) => id === t.id);
                  const offsets: Record<string, number> = {
                    ArrowLeft: (index + tabs.length - 1) % tabs.length,
                    ArrowRight: (index + 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  };
                  const next = tabs[offsets[event.key]];
                  if (!next) return;
                  event.preventDefault();
                  document.getElementById(`workspace-tab-${next.id}`)?.focus({ preventScroll: true });
                  openTab(next.id);
                }}
                className={`min-w-0 break-words rounded-xl px-1.5 py-2 text-start transition-all duration-300 sm:px-4 ${view === t.id ? "bg-primary text-primary-foreground shadow" : "text-foreground hover:bg-muted"}`}
              >
                <span className="whitespace-nowrap text-sm font-semibold">{t.short}{t.id === "tracker" && appCount > 0 && <span className="ms-1.5 rounded bg-current/10 px-1.5 text-xs">{appCount}</span>}</span>
              </button>
            ))}
          </div>
        </div>
        <WorkspaceStorageControl />
        <motion.div key={view} id="workspace-panel" role="tabpanel" aria-labelledby={`workspace-tab-${view}`} tabIndex={0} className="min-w-0" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {view === "find" && <FindJobs />}
          <Suspense fallback={<p role="status">Loading workspace view…</p>}>
            {view === "review" && <ReviewView />}
            {view === "tracker" && <TrackerView />}
          </Suspense>
        </motion.div>
      </section>
    </div>
    </MotionConfig>
  );
}
