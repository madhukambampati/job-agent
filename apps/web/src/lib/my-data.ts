/**
 * "My data": everything this site keeps in this browser, grouped so people can see what it is
 * and delete one group without clearing the rest (D-111). Reads only this site's storage.
 */

import { analyticsOptOutKey, usageConsentKey } from "./analytics-choice";

export interface StoredItem {
  key: string;
  where: "device database" | "browser storage";
  /** Approximate size in bytes (UTF-16 text counted as 2 bytes per character). */
  bytes: number;
}

export interface DataGroup {
  id: string;
  label: string;
  /** What it is, in one sentence. */
  about: string;
  /** Page to open it, if any. */
  route?: string;
  items: StoredItem[];
  bytes: number;
}

const RULES: { id: string; label: string; about: string; route?: string; test: (k: string) => boolean }[] = [
  { id: "restore", label: "Backup restore recovery", about: "Previous settings kept temporarily to recover an interrupted restore. Removed when restoration or recovery finishes.", route: "/settings", test: (k) => k === "system.restore-journal" },
  { id: "careers", label: "Careers workspace", about: "Your resume, drafts and application tracker, kept because you turned on remembering them.", route: "/careers", test: (k) => k.startsWith("careers.") || k.startsWith("job-agent.") },
  { id: "creator", label: "Creator Hub", about: "Your calendar and favorite hooks, saved by choice.", route: "/creator-hub", test: (k) => k === "studio.creator.planner" },
  { id: "design", label: "Design Studio draft", about: "The design you were working on, kept because you asked.", route: "/design-studio", test: (k) => k.startsWith("studio.design") },
  { id: "assets", label: "Studio asset library", about: "Pictures you added to the Design and Photo Studios' library.", route: "/design-studio", test: (k) => k.startsWith("studio.assets") },
  { id: "video", label: "Video Studio recovery", about: "A copy of your video project's timeline (not the media files), for recovery after a crash.", route: "/video-studio", test: (k) => k.startsWith("video.") },
  { id: "settlement", label: "Canada Settlement Checklist", about: "Checklist progress and the student setting you chose to remember.", route: "/settlement-planner", test: (k) => k.startsWith("newcomer.plan.") },
  { id: "budget", label: "Monthly Budget Planner", about: "Saved income, expenses and display currency.", route: "/budget-planner", test: (k) => k.startsWith("finance.budget.") },
  { id: "learning", label: "Learning progress", about: "Lessons completed and quiz results.", route: "/learn", test: (k) => k.startsWith("learn.") },
  { id: "usage", label: "Favourite and recent tools", about: "Which tools you starred, and the tools you used recently if you chose to remember them. Only tool names, never files.", test: (k) => k.startsWith("site.") },
  { id: "analytics", label: "Counting preferences", about: "Deleting these choices turns off optional tool counts and restores the default visitor setting.", route: "/settings", test: (k) => k === analyticsOptOutKey || k === usageConsentKey },
  { id: "prefs", label: "Preferences", about: "Language, country, theme and how pages are laid out.", test: (k) => /^(ui\.|vite-ui-theme|howto\.|pref\.|i18n\.|locale|country)/.test(k) },
];

const size = (k: string, v: unknown) => 2 * (k.length + (typeof v === "string" ? v.length : JSON.stringify(v ?? null).length));

export function groupStoredData(kv: [string, unknown][], local: [string, string][]): DataGroup[] {
  const items: StoredItem[] = [
    ...kv.map(([key, v]): StoredItem => ({ key, where: "device database", bytes: size(key, v) })),
    ...local.map(([key, v]): StoredItem => ({ key, where: "browser storage", bytes: size(key, v) })),
  ];
  const groups = new Map<string, DataGroup>();
  for (const it of items) {
    const r = RULES.find((x) => x.test(it.key));
    const g = r ?? { id: "other", label: "Saved by individual tools", about: "Work a tool kept because you ticked its \"remember\" option (for example an invoice or flashcards).", test: () => true };
    const cur = groups.get(g.id) ?? { id: g.id, label: g.label, about: g.about, ...(r?.route ? { route: r.route } : {}), items: [], bytes: 0 };
    cur.items.push(it);
    cur.bytes += it.bytes;
    groups.set(g.id, cur);
  }
  const order = [...RULES.map((r) => r.id), "other"];
  return [...groups.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
