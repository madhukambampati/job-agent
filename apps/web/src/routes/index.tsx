import organizer from "@/components/home/organizer.svg";
import { FilmArt, MicArt, MountainArt, TypeArt } from "@/components/home/Illustrations";
import { ActionIcon } from "@/components/ActionIcon";
import { ToolLink } from "@/components/ToolLink";
import { ToolText } from "@platform/ui";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, AudioLines, Briefcase, Check, ChevronRight, Code2, Users, Image as ImageIcon, Laptop, Layers, Lock, Palette, ShieldCheck, Video } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { availableTools, favourites, recentTools, subscribeUsage, usageVersion } from "@platform/core";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { brand, registry, usePageTitle } from "@/lib/site";
import { GROUPS } from "@/lib/catalog";
import { GlobalSearch } from "@/components/shell/TopBar";
import Discovery from "@/components/home/Discovery";
import { SponsorSlot, SupportPrompt } from "@/components/home/Community";
import { SmartFileDrop } from "@/components/home/SmartFileDrop";
import { PassportWidget } from "@/components/home/PassportWidget";

export const Route = createFileRoute("/")({
  component: Home,
});

/** AppDoctor is a separate live product at the official address the owner confirmed (D-102); VITE_APPDOCTOR_URL can override it. */
const APPDOCTOR_URL = (import.meta.env.VITE_APPDOCTOR_URL as string | undefined)?.trim() || "https://appdoctor.pages.dev";

type Studio = { name: MessageKey; body: MessageKey; icon: LucideIcon; art: typeof FilmArt; to?: string; tint: string; iconTone: string };

const STUDIOS: Studio[] = [
  { name: "nav.videoStudio", body: "home.studio.video", icon: Video, art: FilmArt, to: "/video-studio", tint: "bg-card", iconTone: "bg-accent text-accent-foreground" },
  { name: "nav.designStudio", body: "home.studio.design", icon: Palette, art: TypeArt, to: "/design-studio", tint: "bg-card", iconTone: "bg-accent text-accent-foreground" },
  { name: "nav.photoStudio", body: "home.studio.photo", icon: ImageIcon, art: MountainArt, to: "/photo-studio", tint: "bg-card", iconTone: "bg-accent text-accent-foreground" },
  { name: "nav.audioStudio", body: "home.studio.audio", icon: AudioLines, art: MicArt, to: "/audio-studio", tint: "bg-card", iconTone: "bg-accent text-accent-foreground" },
];

function StudioCard({ s }: { s: Studio }) {
  const t = useT();
  const Icon = s.icon;
  const Art = s.art;
  return (
    <li className={`relative flex min-h-48 flex-col overflow-hidden rounded-2xl border p-5 shadow-sm ${s.tint}`}>
      <div className="studio-scene -mx-5 -mt-5 mb-4 grid h-28 place-items-center">
        <div className="h-24 w-32"><Art /></div>
      </div>
      <span aria-hidden className={`absolute start-3 top-3 grid size-9 place-items-center rounded-xl shadow-sm ${s.iconTone}`}><Icon className="size-5" /></span>
      <h3 className="text-lg font-semibold tracking-tight">{t(s.name)}</h3>
      <p className="relative mt-1 text-sm text-foreground/80">{t(s.body)}</p>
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
  const renderGroup = (g: (typeof GROUPS)[number]) => {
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
  };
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
        {GROUPS.slice(0, 8).map(renderGroup)}
      </ul>
      <details className="mt-3 rounded-xl border bg-card p-3"><summary className="cursor-pointer py-1 text-sm font-semibold text-primary">{t("home.moreCategories")}</summary><ul className="mt-3 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{GROUPS.slice(8).map(renderGroup)}</ul></details>
    </section>
  );
}

/** Favourite and recently used tools, shown only when there are some (D-111). */
function MyTools() {
  const t = useT();
  useSyncExternalStore(subscribeUsage, usageVersion, () => 0);
  const byId = useMemo(() => new Map(availableTools(registry).map((x) => [x.id, x])), []);
  const fav = favourites().flatMap((id) => byId.get(id) ?? []);
  const recent = recentTools().flatMap((id) => byId.get(id) ?? []).slice(0, 8);
  if (!fav.length && !recent.length) return null;
  const list = (items: typeof fav, label: string, id: string) => items.length > 0 && (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">{label}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((x) => (
          <li key={x.id}><ToolLink to={x.route} lang="en" className="inline-flex items-center rounded-lg border bg-card px-3 py-1.5 text-sm font-medium shadow-sm hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">{x.name}</ToolLink></li>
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

const QUICK_ACTIONS = ["merge-pdf", "compress-pdf", "image-converter", "image-compressor", "photo-studio", "invoice-generator", "passport-photo", "bill-splitter", "split-pdf", "pdf-to-jpg", "jpg-to-pdf", "heic-to-jpg", "image-resizer", "remove-background-color", "collage-maker", "video-tools", "trim-video", "compress-video", "qr-code-generator", "sign-pdf", "scan-document", "image-to-text", "emi-calculator"];

function RecommendedActions() {
  const t = useT();
  const tools = QUICK_ACTIONS.flatMap(id => registry.find(x => x.id === id && x.status === "available") ?? []);
  const list = (items: typeof tools) => <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{items.map(tool => <li key={tool.id}><Link to={tool.route} className="flex min-h-16 h-full flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3 rounded-xl border bg-card px-3 py-3 text-sm font-semibold shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary">
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><ActionIcon id={tool.id} /></span>
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><ToolText text={tool.name} /></span>
    <ArrowRight aria-hidden className="hidden size-4 shrink-0 text-primary xl:block rtl:rotate-180" /></Link></li>)}</ul>;
  return <section aria-labelledby="recommended-heading" className="space-y-3"><div><h2 id="recommended-heading" className="text-2xl font-semibold">{t("home.recommended")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("home.recommendedBody")}</p></div>{list(tools.slice(0, 8))}<details className="rounded-xl border bg-card p-3"><summary className="cursor-pointer rounded-lg py-1 text-sm font-semibold text-primary">{t("home.moreActions")}</summary><div className="mt-3">{list(tools.slice(8))}</div></details></section>;
}

function LearningPaths() {
  const t = useT();
  const links = [{ to: "/learn", title: "nav.learn", body: "home.pathLearn" }, { to: "/careers", title: "nav.careers", body: "home.pathCareers" }, { to: "/newcomer-canada", title: "nav.abroad", body: "home.pathAbroad" }] as const;
  return <section aria-labelledby="learning-paths-heading" className="space-y-3"><h2 id="learning-paths-heading" className="text-2xl font-semibold">{t("home.paths")}</h2><ToolLink to="/techvisual" className="inline-flex min-h-11 items-center gap-1 rounded-lg font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">TechVisual</ToolLink><ul className="grid gap-3 md:grid-cols-3">{links.map(x => <li key={x.to}><Link to={x.to} className="block h-full rounded-2xl border bg-card p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"><h3 className="font-semibold">{t(x.title)}</h3><p className="mt-2 text-sm text-muted-foreground">{t(x.body)}</p><ArrowRight aria-hidden className="mt-3 size-4 text-primary" /></Link></li>)}</ul></section>;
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
      <Panel id="workspace-heading" title={t("home.workspaceTitle")} icon={Laptop} className="border-border bg-accent">
        <ul className="space-y-2 text-sm">
          {(["home.workspace1", "home.workspace2", "home.workspace3", "home.workspace4", "home.workspace5"] as const).map((k) => (
            <li key={k} className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />{t(k)}</li>
          ))}
        </ul>
      </Panel>
      <Panel id="ecosystem-heading" title={t("home.ecosystemTitle")} icon={Layers} className="bg-card">
        <ul className="-mx-2 space-y-1">
          <li>
            <Link to="/careers" search={{ view: "find" }} className={row}>
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Briefcase className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t("home.careerKit")}</span><span className="block text-xs text-muted-foreground">{t("home.careerKitBody")}</span></span>
              <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </Link>
          </li>
          <li>
            {APPDOCTOR_URL ? (
              <a href={APPDOCTOR_URL} target="_blank" rel="noopener noreferrer" className={row}>
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Code2 className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{t("home.appDoctor")}</span><span className="block text-xs text-muted-foreground">{t("home.appDoctorBody")}</span></span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </a>
            ) : (
              <div className="flex items-center gap-3 p-2.5">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Code2 className="size-5" /></span>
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
  const tagline = brand.customTagline ? brand.tagline : t("home.title");
  const split = brand.customTagline ? -1 : Math.max(tagline.lastIndexOf(". "), tagline.lastIndexOf("। "));
  usePageTitle(undefined, tagline);
  const count = useMemo(() => availableTools(registry).filter((x) => !x.variantOf).length, []);
  const pages = useMemo(() => availableTools(registry).length, []);

  return (
    <div className="mx-auto max-w-[90rem] space-y-6 px-3 py-4 sm:px-6 sm:py-6 xl:px-8">
      <header className="workbench relative rounded-[1.25rem] shadow-md">
        <img src={organizer} width="540" height="388" alt="" className="pointer-events-none absolute select-none object-contain" />
        <div className="relative sm:w-[58%]">
          <h1 className="font-display font-semibold text-white">
            {split < 0 ? tagline : <>{tagline.slice(0, split + 2)}<span className="block text-teal-200">{tagline.slice(split + 2)}</span></>}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200 lg:text-base">{t("home.subtitle")}</p>
          <div className="mt-5 max-w-2xl"><GlobalSearch big id="tool-search" /></div>
          <ul className="mt-4 grid grid-cols-3 items-start gap-2 text-center text-xs font-medium text-slate-100 sm:flex sm:flex-wrap sm:gap-x-4 sm:text-start xl:gap-x-5 xl:text-sm">
            <li className="inline-flex items-center gap-1.5 max-sm:flex-col"><Users aria-hidden className="size-4 text-teal-200" />{t("community.free")}</li>
            <li className="inline-flex items-center gap-1.5 max-sm:flex-col"><ShieldCheck aria-hidden className="size-4 text-teal-200" />{t("badge.noSignup")}</li>
            <li className="inline-flex items-center gap-1.5 max-sm:flex-col"><Lock aria-hidden className="size-4 text-teal-200" />{t("home.nothingUploaded")}</li>
          </ul>
        </div>
      </header>
      <SmartFileDrop />
      <Discovery />
      <MyTools />
      <RecommendedActions />
      <QuickTools />
      <section aria-labelledby="studios-heading" className="space-y-3">
        <h2 id="studios-heading" className="text-2xl font-semibold">{t("home.professionalStudios")}</h2>
        <p className="text-sm text-muted-foreground">{t("home.studiosBody")}</p>
        <ul aria-label={t("nav.studios")} className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">{STUDIOS.map(s => <StudioCard key={s.name} s={s} />)}</ul>
      </section>
      <section aria-labelledby="creator-title">
        <Link to="/creator-hub" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-accent p-5 text-accent-foreground hover:border-primary sm:p-6">
          <div className="min-w-0 flex-1"><h2 id="creator-title" className="text-2xl font-semibold"><ToolText text="Creator Hub" /></h2>
            <p className="mt-2 max-w-2xl text-sm"><ToolText text="Find a hook, write a script, plan shots and rehearse with a teleprompter." /></p></div>
          <ArrowRight aria-hidden className="size-6 shrink-0 text-primary rtl:rotate-180" />
        </Link>
      </section>
      <LearningPaths />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]"><PassportWidget /><Aside /></div>
      <div className="grid gap-4 md:grid-cols-2"><SupportPrompt /><SponsorSlot /></div>

      <p className="max-w-3xl text-sm text-muted-foreground">
        {t("home.pagesTotal", { tools: count, pages })}
        {locale !== "en" && <> {t("home.toolsInEnglish")}</>}
      </p>
    </div>
  );
}
