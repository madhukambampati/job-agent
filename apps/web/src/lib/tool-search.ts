import { useToolText } from "@platform/ui";
import { availableTools } from "@platform/core";
import { registry } from "./registry";
import { keepForOffline } from "./offline";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useNavigate } from "@tanstack/react-router";

/** Shared by the visible Search action and keyboard shortcuts, including narrow tool pages. */
export function useToolSearch() {
  const navigate = useNavigate();
  return useCallback(() => {
    const input = [...document.querySelectorAll<HTMLInputElement>('form[role="search"] input[type="search"]')].find((el) => el.getClientRects().length > 0);
    if (input) { input.focus(); input.scrollIntoView({ block: "center" }); }
    else void navigate({ to: "/tools", search: {} }).then(() => requestAnimationFrame(() => document.getElementById("tool-search")?.focus()));
  }, [navigate]);
}

/** The home page and directory need aliases immediately. Other pages load them on search intent. */
let words: Record<string, string[]> | null = null, loading = false;
const waiting = new Set<() => void>();
function loadWords() {
  if (words || loading) return;
  loading = true;
  void import("virtual:tool-keywords").then(m => { words = m.default; for (const update of waiting) update(); keepForOffline(); }, () => { loading = false; });
}
const onWords = (fn: () => void) => { waiting.add(fn); return () => { waiting.delete(fn); }; };

/** Index the displayed localized title while keeping original names and aliases searchable. */
export function useSearchTools(active = true) {
  const tx = useToolText();
  const more = useSyncExternalStore(onWords, () => words);
  useEffect(() => { if (active) loadWords(); }, [active]);
  return useMemo(() => availableTools(registry).map(entry => {
    const tool = more?.[entry.id] ? { ...entry, keywords: more[entry.id]! } : entry;
    const title = tx(tool.name);
    return title === tool.name ? tool : { ...tool, keywords: [...tool.keywords, title] };
  }), [tx, more]);
}

/** One in-memory channel between the header and directory. Never serialize typed queries. */
let query = "";
const listeners = new Set<() => void>();
export function setToolQuery(next: string) {
  query = next.slice(0, 200);
  for (const update of listeners) update();
}
export function useToolQuery() {
  return useSyncExternalStore(subscribe, () => query);
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
