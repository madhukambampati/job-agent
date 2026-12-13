import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  AudioLines, MonitorPlay, BookOpen, Briefcase, CircleHelp, FileType2, FolderOpen, History, Home, Image, LayoutGrid, LayoutTemplate, Palette, Plane, Settings, ShieldCheck, Sparkles, SquareUser, Video, Database, Braces, Table2, Type, KeyRound,
} from "lucide-react";
import { useT, type MessageKey } from "@/i18n";
import { brand } from "@/lib/site";

export function Logo({ compact = false }: { compact?: boolean }) {
  const t = useT();
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className="grid size-9 shrink-0 sm:size-10 place-items-center rounded-xl bg-navy text-brand shadow-sm">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><rect x="3" y="7" width="18" height="14" rx="3" /><path d="M3 12h18M10 12v3h4v-3" /></svg>
      </span>
      <span className={`min-w-0 leading-tight ${compact ? "max-[379px]:hidden" : ""}`}>
        <span className="block font-display text-lg font-semibold tracking-tight text-foreground">{brand.name}</span>
        {!compact && <span className="block text-xs leading-relaxed text-muted-foreground">{t("brand.subtitle")}</span>}
      </span>
    </span>
  );
}

type Item = { to: string; label: MessageKey; icon: LucideIcon; search?: Record<string, string>; soon?: boolean; exact?: boolean };

const SECTIONS: { title?: MessageKey; items: Item[] }[] = [
  { items: [{ to: "/", label: "crumb.home", icon: Home, exact: true }, { to: "/recent", label: "nav.recent", icon: History, exact: true }] },
  {
    title: "nav.studios",
    items: [
      { to: "/design-studio", label: "nav.designStudio", icon: Palette },
      { to: "/photo-studio", label: "nav.photoStudio", icon: Image },
      { to: "/collage-maker", label: "nav.collage", icon: LayoutTemplate },
      { to: "/audio-studio", label: "nav.audioStudio", icon: AudioLines },
      { to: "/screen-recorder", label: "nav.screenRecorder", icon: MonitorPlay },
      { to: "/video-studio", label: "nav.videoStudio", icon: Video },
    ],
  },
  {
    title: "nav.quickTools",
    items: [
      { to: "/tools", label: "nav.allTools", icon: LayoutGrid, exact: true },
      { to: "/passport-photo", label: "nav.passport", icon: SquareUser },
      { to: "/tools", label: "nav.pdf", icon: FileType2, search: { group: "pdf" } },
      { to: "/tools", label: "nav.image", icon: Sparkles, search: { group: "image" } },
      { to: "/tools", label: "group.developer", icon: Braces, search: { group: "developer" } },
      { to: "/tools", label: "group.data", icon: Table2, search: { group: "data" } },
      { to: "/tools", label: "group.text", icon: Type, search: { group: "text" } },
      { to: "/tools", label: "group.security", icon: KeyRound, search: { group: "security" } },
    ],
  },
  {
    title: "nav.grow",
    items: [
      { to: "/learn", label: "nav.learn", icon: BookOpen },
      { to: "/careers", label: "nav.careers", icon: Briefcase, search: { view: "find" } },
      { to: "/newcomer-canada", label: "nav.abroad", icon: Plane },
    ],
  },
  {
    title: "nav.workspace",
    items: [
      { to: "/asset-library", label: "nav.assets", icon: FolderOpen },
      { to: "/settings", label: "nav.saved", icon: Database },
    ],
  },
];

const itemClass =
  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-primary";

function NavItem({ item, onNavigate }: { item: Item; onNavigate?: () => void }) {
  const t = useT();
  const Icon = item.icon;
  if (item.soon) {
    return (
      <li>
        <span className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground">
          <Icon aria-hidden className="size-[18px] shrink-0" />
          <span className="min-w-0 flex-1 truncate">{t(item.label)}</span>
          <span className="shrink-0 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-semibold">{t("soon")}</span>
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link
        to={item.to}
        search={item.search}
        onClick={onNavigate}
        activeOptions={{ exact: item.exact ?? false, includeSearch: Boolean(item.search) || item.exact }}
        className={`${itemClass} [&.active]:bg-primary/10 [&.active]:text-primary`}
      >
        <Icon aria-hidden className="size-[18px] shrink-0" />
        {t(item.label)}
      </Link>
    </li>
  );
}

/** The app's main navigation, as a fixed column on wide screens and inside the menu drawer on small ones. */
export function Sidebar({ onNavigate, footer }: { onNavigate?: () => void; footer?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex h-full flex-col">
      <Link to="/" onClick={onNavigate} className="block rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-primary">
        <Logo />
      </Link>
      <nav aria-label={t("nav.main")} className="mt-5 flex-1 space-y-4 overflow-y-auto pe-1">
        {SECTIONS.map((s, i) => (
          s.title ? <details key={i} open><summary className="cursor-pointer rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t(s.title)}</summary><ul className="space-y-0.5">{s.items.map(it => <NavItem key={it.label} item={it} onNavigate={onNavigate} />)}</ul></details> : <ul key={i} className="space-y-0.5">{s.items.map(it => <NavItem key={it.label} item={it} onNavigate={onNavigate} />)}</ul>
        ))}
      </nav>
      <div className="mt-4 space-y-2">
        <Link to="/privacy" onClick={onNavigate} className="block rounded-xl border border-border bg-accent p-3 hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <p className="flex items-center gap-2 text-sm font-semibold text-accent-foreground">
            <ShieldCheck aria-hidden className="size-4" /> {t("nav.privateTitle")}
          </p>
          <p className="mt-1 text-xs text-foreground">{t("nav.privateBody")}</p>
        </Link>
        <ul className="space-y-0.5">
          <li><Link to="/settings" onClick={onNavigate} className={`${itemClass} [&.active]:text-primary`}><Settings aria-hidden className="size-[18px]" />{t("nav.settings")}</Link></li>
          <li><Link to="/help" onClick={onNavigate} className={`${itemClass} [&.active]:text-primary`}><CircleHelp aria-hidden className="size-[18px]" />{t("nav.help")}</Link></li>
        </ul>
        {footer}
      </div>
    </div>
  );
}
