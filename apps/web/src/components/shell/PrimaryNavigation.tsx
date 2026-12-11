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
    ? "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl pb-2 pt-1 text-[11px] font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary [&.active]:bg-primary/10 [&.active]:text-primary"
    : "inline-flex min-h-11 items-center justify-center border-b-2 border-transparent px-2 text-sm font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-primary [&.active]:border-primary [&.active]:text-primary";
  return (
    <nav aria-label={t("nav.quick")} className={mobile
      ? "toolkit-dock no-print fixed inset-x-3 bottom-[calc(.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-lg rounded-[1.25rem] border bg-card shadow-lg shadow-black/10 lg:hidden"
      : "hidden lg:block"}>
      <ul className={mobile ? "grid grid-cols-5 gap-1 p-1.5" : "flex items-center gap-0.5"}>
        {items.map(({ to, label, icon: Icon }) => <li key={label} className="min-w-0">
          {to ? <Link to={to} search={{}} activeOptions={{ exact: true, includeSearch: false }} activeProps={{ "aria-current": "page", className: "active" }} className={itemClass}>
            {mobile && <Icon aria-hidden className="size-5 shrink-0" />}<span className="max-w-full break-words text-center">{label}</span>
          </Link> : <button type="button" onClick={focusSearch} aria-label={`${t("nav.search")} — ${t("home.searchLabel")}`} className={`${itemClass} w-full ${mobile ? "" : "gap-1.5"}`}>
            <Icon aria-hidden className={mobile ? "size-5 shrink-0" : "size-4"} />
            <span>{label}</span>
          </button>}
        </li>)}
      </ul>
    </nav>
  );
}
