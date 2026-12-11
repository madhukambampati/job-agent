import { Link } from "@tanstack/react-router";
import { History, Home, LayoutGrid, Search, Settings } from "lucide-react";
import { useT } from "@/i18n";
import { useToolSearch } from "@/lib/tool-search";

/** Five real destinations, shared between the desktop header and the phone's bottom bar. */
export function PrimaryNavigation({ mobile = false }: { mobile?: boolean }) {
  const t = useT();
  const focusSearch = useToolSearch();
  const items = [
    { to: "/", label: t("crumb.home"), icon: Home },
    { to: "/tools", label: t("nav.browse"), icon: LayoutGrid },
    { label: t("nav.search"), icon: Search },
    { to: "/recent", label: t("nav.recent"), icon: History },
    { to: "/settings", label: t("nav.settings"), icon: Settings },
  ];
  const itemClass = mobile
    ? "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-semibold focus-visible:outline-2 focus-visible:outline-primary [&.active]:text-primary"
    : "inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary [&.active]:bg-primary/10 [&.active]:text-primary";
  return (
    <nav aria-label={t("nav.quick")} className={mobile
      ? "no-print fixed inset-x-0 bottom-0 z-50 border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_24px_#00000008] lg:hidden"
      : "hidden lg:block"}>
      <ul className={mobile ? "mx-auto grid max-w-xl grid-cols-5 gap-1 px-2 py-1" : "flex items-center gap-0.5"}>
        {items.map(({ to, label, icon: Icon }) => <li key={label} className="min-w-0">
          {to ? <Link to={to} search={{}} activeOptions={{ exact: true, includeSearch: false }} activeProps={{ "aria-current": "page" }} className={itemClass}>
            {mobile && <Icon aria-hidden className="size-5 shrink-0" />}<span className="max-w-full break-words text-center">{label}</span>
          </Link> : <button type="button" onClick={focusSearch} aria-label={`${t("nav.search")} — ${t("home.searchLabel")}`} className={`${itemClass} w-full ${mobile ? "" : "gap-1.5"}`}>
            <span className={mobile ? "grid size-11 place-items-center rounded-xl border border-amber-300 bg-amber-200 text-amber-950 shadow-sm" : ""}><Icon aria-hidden className={mobile ? "size-6" : "size-4"} /></span>
            <span>{label}</span>
          </button>}
        </li>)}
      </ul>
    </nav>
  );
}
