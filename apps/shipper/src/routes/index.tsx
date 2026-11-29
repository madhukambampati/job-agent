import { lazy, Suspense } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { FindJobs } from "@/components/find-jobs";
import { useStore } from "@/lib/store";

const ReviewView = lazy(() => import("@/components/review-view").then(({ ReviewView }) => ({ default: ReviewView })));
const TrackerView = lazy(() => import("@/components/tracker-view").then(({ TrackerView }) => ({ default: TrackerView })));

type View = "find" | "review" | "tracker";
const HERO = `${import.meta.env.BASE_URL}images/job-agent-hero.webp`;

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { view: View } => ({
    view: s.view === "review" || s.view === "tracker" ? s.view : "find",
  }),
  component: Home,
});

const headline = "Your job search, run by an agent.";

function Hero() {
  const stats = [
    { k: "7", v: "portals searched" },
    { k: "1", v: "listing per role, deduped" },
    { k: "0", v: "submissions without approval" },
  ];
  return (
    <section className="grain relative flex min-h-screen items-center overflow-hidden bg-[radial-gradient(ellipse_at_70%_40%,#1b2a3f_0%,#0a0e1a_60%,#05070d_100%)]">
      <motion.img
        src={HERO}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#05070d]/90 via-[#05070d]/55 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#05070d] to-transparent" />
      <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pt-28 pb-20">
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs uppercase tracking-widest text-white/85"
        >
          <span className="size-1.5 rounded-full bg-primary" /> Greenhouse · Ashby · Lever · Workday
        </motion.p>
        <h1 aria-label={headline} className="hero-title-shadow max-w-3xl font-display text-5xl font-semibold leading-[0.98] tracking-tight text-white sm:text-6xl md:text-7xl lg:text-8xl">
          {headline.split(" ").map((w, i) => (
            <motion.span
              key={i}
              aria-hidden="true"
              initial={{ opacity: 0, y: 24, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: 0.15 + i * 0.09, duration: 0.6, ease: "easeOut" }}
              className={`mr-[0.25em] inline-block ${w === "agent." ? "underline decoration-primary decoration-[6px] underline-offset-[10px] dark:text-primary dark:no-underline" : ""}`}
            >
              {w}
            </motion.span>
          ))}
        </h1>
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.75, duration: 0.6 }}
          className="hero-sub-shadow mt-6 max-w-xl text-lg font-medium leading-relaxed text-white/85"
        >
          Upload your résumé, describe the role you want, and get deduplicated matches with fit scores backed by your own experience.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.6 }} className="mt-9 flex flex-wrap gap-3">
          <a href="#workspace" className="rounded-full bg-primary px-7 py-3.5 font-semibold text-primary-foreground shadow-lg shadow-black/30 transition-all duration-300 hover:scale-105 hover:bg-primary/90">
            Upload résumé & search
          </a>
          <a href="#scoring" className="rounded-full border border-white/25 px-7 py-3.5 font-semibold text-white transition-all duration-300 hover:scale-105 hover:bg-white/10">
            See how scoring works
          </a>
        </motion.div>
        <motion.dl
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.1, duration: 0.7 }}
          className="mt-16 grid max-w-2xl grid-cols-3 gap-6 border-t border-white/15 pt-6"
        >
          {stats.map((s) => (
            <div key={s.v}>
              <dt className="font-mono text-3xl font-semibold text-white md:text-4xl">{s.k}</dt>
              <dd className="mt-1 text-xs font-medium uppercase tracking-wider text-white/75 md:text-sm">{s.v}</dd>
            </div>
          ))}
        </motion.dl>
      </div>
      <a href="#workspace" aria-label="Scroll to workspace" className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 animate-bounce text-white/80">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" strokeLinecap="round" /></svg>
      </a>
    </section>
  );
}

function Home() {
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const appCount = useStore((s) => s.applications.length);
  const tabs: { id: View; label: string; hint: string }[] = [
    { id: "find", label: "Find Jobs", hint: "Search & score" },
    { id: "review", label: "Review Application", hint: "Tailor & approve" },
    { id: "tracker", label: "Application Tracker", hint: `${appCount} tracked` },
  ];
  function openTab(tab: View) {
    void navigate({ search: { view: tab }, hash: "workspace" });
  }
  return (
    <main>
      <Hero />
      <section id="scoring" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-12 sm:px-6">
        <h2 className="text-2xl font-semibold">How fit scoring works</h2>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Required skills account for up to 78 points, preferred skills for up to 12, and workplace, salary, and location preferences for up to 10.
          Skills listed without supporting context earn partial credit. Matched skills show evidence from your résumé. Missing qualifications are requirements for which the app found no evidence.
          If a listing includes no skills, the score uses preferences alone and is capped at 50.
        </p>
      </section>
      <section id="workspace" tabIndex={-1} className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">Workspace</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Search, tailor, and track in one place</h2>
          </div>
          <div role="tablist" aria-label="Workspace" className="grid min-w-0 grid-cols-3 gap-1 rounded-2xl border bg-card p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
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
                className={`min-w-0 break-words rounded-xl px-1.5 py-2 text-left transition-all duration-300 sm:px-4 ${view === t.id ? "bg-primary text-primary-foreground shadow" : "text-foreground hover:bg-muted"}`}
              >
                <span className="block text-sm font-semibold">{t.label}</span>
                <span className={`hidden text-xs sm:block ${view === t.id ? "text-primary-foreground" : "text-muted-foreground"}`}>{t.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <motion.div key={view} id="workspace-panel" role="tabpanel" aria-labelledby={`workspace-tab-${view}`} tabIndex={0} className="min-w-0" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {view === "find" && <FindJobs />}
          <Suspense fallback={<p role="status">Loading workspace view…</p>}>
            {view === "review" && <ReviewView />}
            {view === "tracker" && <TrackerView />}
          </Suspense>
        </motion.div>
      </section>
    </main>
  );
}
