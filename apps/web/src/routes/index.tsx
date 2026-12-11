import { useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, AudioLines, Briefcase, Check, ChevronRight, Code2, Users, Image as ImageIcon, Laptop, Layers, Lock, Palette, ShieldCheck, Video } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { availableTools, favourites, recentTools, subscribeUsage, usageVersion } from "@platform/core";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { brand, registry, usePageTitle } from "@/lib/site";
import { GROUPS } from "@/lib/catalog";
import { GlobalSearch } from "@/components/shell/TopBar";
import { FilmArt, MicArt, MountainArt, TypeArt } from "@/components/home/Illustrations";
import { SponsorSlot, SupportPrompt } from "@/components/home/Community";
import { PassportWidget } from "@/components/home/PassportWidget";

export const Route = createFileRoute("/")({
  component: Home,
});

/** AppDoctor is a separate live product at the official address the owner confirmed (D-102); VITE_APPDOCTOR_URL can override it. */
const APPDOCTOR_URL = (import.meta.env.VITE_APPDOCTOR_URL as string | undefined)?.trim() || "https://appdoctor.pages.dev";

type Studio = { name: MessageKey; body: MessageKey; icon: LucideIcon; art: ComponentType; to?: string; tint: string; iconTone: string };

const STUDIOS: Studio[] = [
  { name: "nav.videoStudio", body: "home.studio.video", icon: Video, art: FilmArt, to: "/video-studio", tint: "from-indigo-100/80 to-violet-50 dark:from-indigo-950/60 dark:to-violet-950/30", iconTone: "bg-indigo-600 text-white" },
  { name: "nav.designStudio", body: "home.studio.design", icon: Palette, art: TypeArt, to: "/design-studio", tint: "from-teal-100/80 to-emerald-50 dark:from-teal-950/60 dark:to-emerald-950/30", iconTone: "bg-teal-700 text-white" },
  { name: "nav.photoStudio", body: "home.studio.photo", icon: ImageIcon, art: MountainArt, to: "/photo-studio", tint: "from-orange-100/80 to-rose-50 dark:from-orange-950/50 dark:to-rose-950/30", iconTone: "bg-orange-700 text-white" },
  { name: "nav.audioStudio", body: "home.studio.audio", icon: AudioLines, art: MicArt, to: "/audio-studio", tint: "from-violet-100/80 to-fuchsia-50 dark:from-violet-950/60 dark:to-fuchsia-950/30", iconTone: "bg-violet-600 text-white" },
];

function StudioCard({ s }: { s: Studio }) {
  const t = useT();
  const Icon = s.icon, Art = s.art;
  return (
    <li className={`relative flex min-h-48 flex-col overflow-hidden rounded-2xl border bg-gradient-to-br p-5 shadow-sm ${s.tint}`}>
      <div className="pointer-events-none absolute -end-2 bottom-14 h-24 w-32 opacity-90"><Art /></div>
      <span aria-hidden className={`grid size-10 place-items-center rounded-xl shadow-sm ${s.iconTone}`}><Icon className="size-5" /></span>
      <h3 className="mt-3 text-lg font-semibold tracking-tight">{t(s.name)}</h3>
      <p className="relative mt-1 max-w-[62%] text-sm text-foreground/80">{t(s.body)}</p>
      <div className="relative mt-auto pt-4">
        {s.to ? (
          <Link to={s.to} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            {t("home.open", { name: t(s.name) })} <ArrowRight aria-hidden className="size-4" />
          </Link>
        ) : (
          <span className="inline-flex items-center rounded-lg border border-foreground/20 bg-background/80 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-foreground/80">{t("soon")}</span>
        )}
      </div>
    </li>
  );
}

function QuickTools() {
  const t = useT();
  const tools = useMemo(() => availableTools(registry), []);
  return (
    <section aria-labelledby="quick-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="quick-heading" className="text-2xl font-semibold tracking-tight">{t("home.quickTools")}</h2>
          <p className="text-sm text-muted-foreground">{t("home.quickToolsIntro")}</p>
        </div>
        <Link to="/tools" className="inline-flex items-center gap-1 rounded-lg border bg-card px-3 py-1.5 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          {t("home.viewAll")} <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {GROUPS.map((g) => {
          const Icon = g.icon;
          const count = g.match ? tools.filter((x) => !x.variantOf && g.match!(x)).length : 0;
          const shortcuts = g.match ? tools.filter((x) => x.variantOf && g.match!(x)).length : 0;
          const body = (
            <>
              <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${g.tone}`}><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 font-semibold">{t(g.title)}
                  {g.soon ? <span className="rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t("soon")}</span>
                    : <span className="text-xs font-normal text-muted-foreground">{t("home.toolCount", { count })}{shortcuts > 0 && <> {t("home.shortcutCount", { count: shortcuts })}</>}</span>}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{t(g.blurb)}</span>
              </span>
            </>
          );
          return (
            <li key={g.id}>
              {g.soon ? (
                <div className="flex h-full items-start gap-3 rounded-xl border border-dashed bg-card/60 p-4">{body}</div>
              ) : (
                <Link to="/tools" search={{ group: g.id }} className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary">
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Favourite and recently used tools, shown only when there are some (D-111). */
function MyTools() {
  const t = useT();
  useSyncExternalStore(subscribeUsage, usageVersion, () => 0);
  const byId = useMemo(() => new Map(availableTools(registry).map((x) => [x.id, x])), []);
  const fav = favourites().flatMap((id) => byId.get(id) ?? []);
  const recent = recentTools().flatMap((id) => byId.get(id) ?? []).filter((x) => !fav.includes(x)).slice(0, 8);
  if (!fav.length && !recent.length) return null;
  const list = (items: typeof fav, label: string, id: string) => items.length > 0 && (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">{label}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((x) => (
          <li key={x.id}><Link to={x.route} lang="en" className="inline-flex items-center rounded-lg border bg-card px-3 py-1.5 text-sm font-medium shadow-sm hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">{x.name}</Link></li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="space-y-4 rounded-2xl border bg-card/60 p-5">
      {list(fav, t("home.favourites"), "fav-heading")}
      {list(recent, t("home.recent"), "recent-heading")}
      <Link to="/my-data" className="inline-block text-sm text-primary underline-offset-2 hover:underline">{t("footer.myData")}</Link>
    </div>
  );
}

function Steps() {
  const t = useT();
  return (
    <section aria-labelledby="steps-heading" className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 id="steps-heading" className="text-base font-semibold">{t("home.newHere")}</h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-3">
        {(["home.step1", "home.step2", "home.step3"] as const).map((k, i) => (
          <li key={k} className="flex items-start gap-3 text-sm">
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
            <span className="pt-1">{t(k)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Panel({ id, title, icon: Icon, children, className = "" }: { id: string; title: string; icon: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`rounded-2xl border p-5 shadow-sm ${className}`}>
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Icon aria-hidden className="size-5" />{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Aside() {
  const t = useT();
  const row = "flex items-center gap-3 rounded-xl p-2.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary";
  return (
    <aside className="space-y-4">
      <Panel id="workspace-heading" title={t("home.workspaceTitle")} icon={Laptop} className="border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
        <ul className="space-y-2 text-sm">
          {(["home.workspace1", "home.workspace2", "home.workspace3", "home.workspace4", "home.workspace5"] as const).map((k) => (
            <li key={k} className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />{t(k)}</li>
          ))}
        </ul>
      </Panel>
      <Panel id="ecosystem-heading" title={t("home.ecosystemTitle")} icon={Layers} className="bg-card">
        <ul className="-mx-2 space-y-1">
          <li>
            <Link to="/careers" search={{ view: "find" }} className={row}>
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300"><Briefcase className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t("home.careerKit")}</span><span className="block text-xs text-muted-foreground">{t("home.careerKitBody")}</span></span>
              <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </Link>
          </li>
          <li>
            {APPDOCTOR_URL ? (
              <a href={APPDOCTOR_URL} target="_blank" rel="noopener noreferrer" className={row}>
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><Code2 className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{t("home.appDoctor")}</span><span className="block text-xs text-muted-foreground">{t("home.appDoctorBody")}</span></span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </a>
            ) : (
              <div className="flex items-center gap-3 p-2.5">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><Code2 className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{t("home.appDoctor")}</span><span className="block text-xs text-muted-foreground">{t("home.appDoctorPending")}</span></span>
              </div>
            )}
          </li>
        </ul>
      </Panel>

    </aside>
  );
}

function Home() {
  const t = useT();
  const { locale } = useLocale();
  const tagline = brand.customTagline ? brand.tagline : t("brand.tagline");
  usePageTitle(undefined, tagline);
  const count = useMemo(() => availableTools(registry).filter((x) => !x.variantOf).length, []);
  const pages = useMemo(() => availableTools(registry).length, []);

  return (
    <div className="mx-auto max-w-[96rem] space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-primary">{tagline}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">{t("home.title")}</h1>
          <p className="mt-2 text-base text-muted-foreground sm:text-lg">{t("home.subtitle")}</p>
        </div>
        <ul className="flex flex-wrap gap-2 text-sm">
          <li className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 font-semibold"><Users aria-hidden className="size-4" />{t("community.free")}</li>
          <li className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"><ShieldCheck aria-hidden className="size-4" />{t("badge.noSignup")}</li>
          <li className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-medium text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200"><Lock aria-hidden className="size-4" />{t("home.nothingUploaded")}</li>
        </ul>
      </header>

      <GlobalSearch big id="tool-search" />

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <SupportPrompt />
        <SponsorSlot />
      </div>

      <MyTools />

      <ul aria-label={t("nav.studios")} className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {STUDIOS.map((s) => <StudioCard key={s.name} s={s} />)}
      </ul>

      <Steps />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <QuickTools />
          <PassportWidget />
        </div>
        <Aside />
      </div>

      <p className="max-w-3xl text-sm text-muted-foreground">
        {t("home.earlyBuild", { count })} {t("home.pagesTotal", { tools: count, pages })}
        {locale !== "en" && <> {t("home.toolsInEnglish")}</>}
      </p>
    </div>
  );
}
