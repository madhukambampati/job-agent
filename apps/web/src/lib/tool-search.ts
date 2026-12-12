import { useToolText } from "@platform/ui";
import { availableTools } from "@platform/core";
import { registry } from "./registry";
import { useCallback, useMemo } from "react";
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

/** Index the displayed localized title while keeping original names and aliases searchable. */
export function useSearchTools() {
  const tx = useToolText();
  return useMemo(() => availableTools(registry).map(tool => {
    const title = tx(tool.name);
    return title === tool.name ? tool : { ...tool, keywords: [...tool.keywords, title] };
  }), [tx]);
}
