import { useCallback } from "react";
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
