import { createUsage } from "@platform/core";
import { registry } from "./registry";
import { usageConsented, watchAnalyticsChoice } from "./analytics-choice";

const kinds = { tool_success: "success", tool_failure: "failure", tool_download: "download" } as const;

/** Install once per application. No event queue, visitor key, URL or free-form data. */
export function dailyUsage() {
  const allowed = () => navigator.onLine === true && usageConsented();
  const pending = new Set<AbortController>();
  let generation = 0;
  const usage = createUsage(registry, allowed, (name, _route, tool) => {
    // Only completed operations, downloads and the standalone support click.
    if (name !== "coffee_click" && !(name in kinds)) return;
    const body = JSON.stringify(name === "coffee_click" ? { event: "coffee" } :
      { tool, event: kinds[name as keyof typeof kinds] });
    const epoch = generation;
    void Promise.resolve().then(async () => {
      if (epoch !== generation || !allowed()) return;
      const controller = new AbortController();
      pending.add(controller);
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        await fetch("/api/tool-usage", {
          method: "POST", mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer",
          cache: "no-store", redirect: "error", signal: controller.signal,
          headers: { "Content-Type": "application/json", "X-Toolkit-Usage": "1" }, body,
        });
      } finally {
        clearTimeout(timeout);
        pending.delete(controller);
      }
    }).catch(() => { /* Offline, denied or unavailable. Never retry. */ });
  });
  function invalidate() {
    generation++;
    usage.invalidate();
    for (const controller of pending) controller.abort();
    pending.clear();
  }
  watchAnalyticsChoice(invalidate);
  window.addEventListener("offline", invalidate);
  return usage;
}
