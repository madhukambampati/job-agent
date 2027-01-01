import "@/components/home/landing.css";
import QuickArt from "@/components/home/QuickArt";
import StudioArt from "@/components/home/StudioArt";
import { ActionIcon } from "@/components/ActionIcon";
import { ToolLink } from "@/components/ToolLink";
import { TECHVISUAL_URL } from "@platform/techvisual";
import { ToolText } from "@platform/ui";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Briefcase, Check, ChevronRight, Code2, History, Laptop, Layers, Network, Star, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { availableTools, favourites, recentTools, subscribeUsage, usageVersion } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { brand, registry, usePageTitle } from "@/lib/site";
import { GROUPS } from "@/lib/catalog";
import { careerKitLive, techVisualLive } from "@/lib/products";
import Discovery from "@/components/home/Discovery";
import { SponsorSlot, SupportPrompt } from "@/components/home/Community";
import { SmartFileDrop } from "@/components/home/SmartFileDrop";
import { PassportWidget } from "@/components/home/PassportWidget";

export const Route = createFileRoute("/")({
  component: Home,
});

/** AppDoctor is a separate live product at the official address the owner confirmed (D-102); VITE_APPDOCTOR_URL can override it. */
const APPDOCTOR_URL = (import.meta.env.VITE_APPDOCTOR_URL as string | undefined)?.trim() || "https://appdoctor.pages.dev";

const STUDIOS = [
  { name: "nav.videoStudio", body: "home.studio.video", to: "/video-studio" },
  { name: "nav.designStudio", body: "home.studio.design", to: "/design-studio" },
  { name: "nav.photoStudio", body: "home.studio.photo", to: "/photo-studio" },
  { name: "nav.audioStudio", body: "home.studio.audio", to: "/audio-studio" },
] as const;

function StudioCard({ s }: { s: (typeof STUDIOS)[number] }) {
  const t = useT();
  return (
    <li className="showcase relative overflow-hidden rounded-2xl border bg-card">
      <div className="aspect-[23/10]"><StudioArt id={s.to.slice(1)} /></div>
      <div className="p-3 sm:p-4">
        <h3 className="flex items-center justify-between gap-1 font-semibold tracking-tight sm:text-lg">
          <Link to={s.to} aria-label={t("home.open", { name: t(s.name) })} aria-describedby={s.body} className="after:absolute after:inset-0">{t(s.name)}</Link>
          <ArrowUpRight aria-hidden className="size-5 shrink-0 text-primary rtl:-scale-x-100" />
        </h3>
        <p id={s.body} className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(s.body)}</p>
      </div>
    </li>
  );
}

function QuickTools({ tools, total }: { tools: typeof registry; total: number }) {
  const t = useT();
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
          <p className="text-sm text-muted-foreground">{t("home.quickToolsIntro", { tools: total, shortcuts: tools.length - total })}</p>
        </div>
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
  const list = (items: typeof fav, label: string, id: string, Icon: LucideIcon) => items.length > 0 && (
    <section aria-labelledby={id} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden className="size-4 text-primary" />{label}
      </h2>
      <ul className="flex min-w-0 flex-wrap gap-2">
        {items.map((x) => (
          <li key={x.id} className="min-w-0"><ToolLink to={x.route} className="inline-flex min-h-10 items-center rounded-xl border bg-card px-3 py-1.5 text-sm font-medium shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"><ToolText text={x.name} /></ToolLink></li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-y py-3">
      <div className="min-w-0 space-y-2">
        {list(fav, t("home.favourites"), "fav-heading", Star)}
        {list(recent, t("home.recent"), "recent-heading", History)}
      </div>
      <Link to="/my-data" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        {t("footer.myData")} <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
      </Link>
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
  return (
    <section aria-label={t("home.recommended")}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="recommended-heading" className="shelf-heading">{t("home.quickLabel")}</h2>
        <Link to="/tools" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline">
          {t("home.viewAll")} <ArrowRight aria-hidden className="size-4 shrink-0 rtl:rotate-180" />
        </Link>
      </div>
      <ul className="task-grid">
        {tools.slice(0, 8).map(tool => (
          <li key={tool.id}>
            <Link to={tool.route} className="showcase flex h-full flex-col items-center rounded-2xl border bg-card text-center font-semibold">
              <span aria-hidden><QuickArt id={tool.id} /></span>
              <span>{tool.id === "passport-photo" ? t("home.photoLabel") : tool.id === "bill-splitter" ? t("home.splitLabel") : <ToolText text={tool.name} />}</span>
            </Link>
          </li>
        ))}
      </ul>
      <details className="mt-2">
        <summary className="w-fit cursor-pointer rounded-lg py-2 text-sm font-semibold text-primary hover:underline">{t("home.moreActions")}</summary>
        <div className="mt-2">{list(tools.slice(8))}</div>
      </details>
    </section>
  );
}

function LearningPaths() {
  const t = useT();
  const links = [
    { to: "/learn", title: "nav.learn", body: "home.pathLearn" },
    { to: "/careers", title: "nav.careers", body: "home.pathCareers" },
    { to: "/newcomer-canada", title: "nav.abroad", body: "home.pathAbroad" },
  ] as const;
  return (
    <section aria-labelledby="learning-paths-heading" className="space-y-3">
      <h2 id="learning-paths-heading" className="text-2xl font-semibold">{t("home.paths")}</h2>
      {techVisualLive && (
        <ToolLink to="/techvisual" className="inline-flex min-h-11 items-center gap-1 rounded-lg font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">TechVisual</ToolLink>
      )}
      <ul className={`grid gap-3 ${careerKitLive ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {links.filter(x => x.to !== "/careers" || careerKitLive).map(x => (
          <li key={x.to}>
            <Link to={x.to} className="block h-full rounded-2xl border bg-card p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
              <h3 className="font-semibold">{t(x.title)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{t(x.body)}</p>
              <ArrowRight aria-hidden className="mt-3 size-4 text-primary rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ul>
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

function ProductSummary({ icon: Icon, name, description, live }: { icon: LucideIcon; name: string; description: string; live: boolean }) {
  const t = useT();
  const tone = live ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200";
  return (
    <>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <bdi className="font-semibold">{name}</bdi>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{t(live ? "home.live" : "soon")}</span>
        </span>
        <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">{description}</span>
      </span>
    </>
  );
}

function Ecosystem() {
  const t = useT();
  const row = "flex h-full items-start gap-2.5 rounded-xl px-2 py-3";
  const link = `${row} hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary`;
  const careers = <ProductSummary icon={Briefcase} name={t("home.careerKit")} description={t("home.careerKitBody")} live={careerKitLive} />;
  return (
    <Panel id="ecosystem-heading" title={t("home.ecosystemTitle")} icon={Layers} className="bg-card">
      <ul className="-mx-2 grid gap-1 sm:grid-cols-2 xl:grid-cols-1">
        <li>
          <Link to="/tools" className={link}>
            <ProductSummary icon={Wrench} name={brand.name} description={t("home.toolkitBody")} live />
            <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-primary rtl:rotate-180" />
          </Link>
        </li>
        <li>
          <a href={APPDOCTOR_URL} target="_blank" rel="noopener noreferrer" className={link}>
            <ProductSummary icon={Code2} name={t("home.appDoctor")} description={t("home.appDoctorBody")} live />
            <ArrowUpRight aria-hidden className="mt-1 size-4 shrink-0 text-primary rtl:-scale-x-100" />
          </a>
        </li>
        <li>
          <a href={TECHVISUAL_URL} target="_blank" rel="noopener noreferrer" className={link}>
            <ProductSummary icon={Network} name="TechVisual" description={t("home.techVisualBody")} live />
            <ArrowUpRight aria-hidden className="mt-1 size-4 shrink-0 text-primary rtl:-scale-x-100" />
          </a>
        </li>
        <li>
          {careerKitLive ? (
            <Link to="/careers" search={{ view: "find" }} className={link}>
              {careers}
              <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-primary rtl:rotate-180" />
            </Link>
          ) : <div className={row}>{careers}</div>}
        </li>
      </ul>
    </Panel>
  );
}

function Aside() {
  const t = useT();
  return (
    <aside className="space-y-4">
      <Panel id="workspace-heading" title={t("home.workspaceTitle")} icon={Laptop} className="border-border bg-accent">
        <ul className="space-y-2 text-sm">
          {(["home.workspace1", "home.workspace2", "home.workspace3", "home.workspace4", "home.workspace5"] as const).map((k) => (
            <li key={k} className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />{t(k)}</li>
          ))}
        </ul>
      </Panel>
      <Ecosystem />
    </aside>
  );
}

function Home() {
  const t = useT();
  const { locale } = useLocale();
  const tagline = brand.customTagline ? brand.tagline : t("home.title");
  const split = brand.customTagline ? -1 : Math.max(tagline.lastIndexOf(". "), tagline.lastIndexOf("। "));
  usePageTitle(undefined, tagline);
  const tools = useMemo(() => availableTools(registry), []);
  const count = tools.filter((x) => !x.variantOf).length;
  const pages = tools.length;

  return (
    <>
      <SmartFileDrop>
        <h1 className="font-display font-semibold text-white">
          {split < 0 ? tagline : <>{tagline.slice(0, split + 2)}<span>{tagline.slice(split + 2)}</span></>}
        </h1>
        <p className="intro text-slate-100">{t("home.subtitle")}</p>
      </SmartFileDrop>
      <div className="home-shelves mx-auto max-w-[84rem] space-y-8 px-4 pb-10 pt-5 sm:px-6 sm:pt-6 xl:px-10">
        <RecommendedActions />
        <MyTools />
        <section aria-labelledby="studios-heading">
          <h2 id="studios-heading" className="shelf-heading">{t("home.studioLabel")}</h2>
          <ul aria-label={t("nav.studios")} className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
            {STUDIOS.map(s => <StudioCard key={s.name} s={s} />)}
          </ul>
        </section>
        <section aria-labelledby="creator-title">
          <Link to="/creator-hub" className="showcase flex items-center gap-4 overflow-hidden rounded-2xl border bg-card pe-4 sm:gap-7 sm:pe-7">
            <div className="hidden w-1/4 sm:block"><StudioArt id="creator-hub" /></div>
            <div className="min-w-0 flex-1 py-4 max-sm:ps-4">
              <h2 id="creator-title" className="text-2xl font-semibold"><ToolText text="Creator Hub" /></h2>
              <p className="mt-1 text-sm text-muted-foreground"><ToolText text="Find a hook, write a script, plan shots and rehearse with a teleprompter." /></p>
            </div>
            <ArrowRight aria-hidden className="size-6 shrink-0 text-primary rtl:rotate-180" />
          </Link>
        </section>
        <QuickTools tools={tools} total={count} />
        <Discovery />
        <LearningPaths />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]"><PassportWidget /><Aside /></div>
        <div className="grid gap-4 md:grid-cols-2"><SupportPrompt /><SponsorSlot /></div>

        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("home.pagesTotal", { tools: count, pages })}
          {locale !== "en" && <> {t("home.toolsInEnglish")}</>}
        </p>
      </div>
    </>
  );
}
