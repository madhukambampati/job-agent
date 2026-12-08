import { useEffect } from "react";
import { brandFromEnv } from "@platform/config";
import { validateRegistry, type ToolEntry } from "@platform/core";
import { registry } from "./registry";

export { registry };
export const brand = brandFromEnv(import.meta.env as Record<string, string | undefined>);

if (import.meta.env.DEV) {
  const problems = validateRegistry(registry);
  if (problems.length) console.error("Tool registry problems:", problems);
}

export function toolById(id: string): ToolEntry {
  const t = registry.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown tool ${id}`);
  return t;
}

export function usePageTitle(title?: string, tagline: string = brand.tagline) {
  useEffect(() => {
    document.title = title ? `${title} · ${brand.name}` : `${brand.name}: ${tagline}`;
  }, [title, tagline]);
}

/** The page's own description in <meta name="description">, restored to the site's when the page closes. */
export function usePageDescription(description: string) {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) return;
    // A page built for one tool (build/pages.ts) keeps the site's description in data-default.
    const site = meta.dataset.default ?? meta.content;
    meta.content = description;
    return () => {
      meta.content = site;
    };
  }, [description]);
}
