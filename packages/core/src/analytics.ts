/** No input, output, exception or URL fields are accepted by operation callbacks. */
export const analyticsEvents = [
  "pageview", "tool_open", "tool_success", "tool_failure", "tool_download", "coffee_click", "tool_share",
] as const;
export type AnalyticsEvent = typeof analyticsEvents[number];
export type AnalyticsTool = { id: string; route: string; status: string };
export type Usage = ReturnType<typeof createUsage>;

const approved = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const nothing = () => {};
const inactive = Object.freeze({ active: false, success: nothing, failure: nothing, download: nothing });

/** Construct once per app with its own trusted registry. Only literal paths from that
 * registry (and two public landing pages) can be emitted. Search and hash are ignored. */
export function createUsage(tools: readonly AnalyticsTool[], allowed: () => boolean,
  emit: (event: AnalyticsEvent, route: string, id?: string) => void) {
  const routes = new Map<string, string>();
  const ids = new Set<string>();
  for (const { id, route, status } of tools) {
    if (status !== "available") continue;
    if (!approved.test(id) || !route.startsWith("/") || !approved.test(route.slice(1)) ||
      routes.has(route) || ids.has(id) || route === "/tools") throw new Error("Invalid analytics registry");
    ids.add(id);
    routes.set(route, id);
  }
  let visit: { route: string; id?: string } | undefined;
  const seen = new WeakSet<object>();
  function enabled() {
    try { return allowed() === true; } catch { return false; }
  }
  function send(name: AnalyticsEvent, id?: string, action?: object) {
    const page = visit;
    if (!page || (id !== undefined && (!ids.has(id) || id !== page.id)) ||
      (name.startsWith("tool_") && !id) || !enabled()) return;
    if (action) {
      if (seen.has(action)) return;
      seen.add(action);
    }
    try { emit(name, page.route, id); } catch { /* Measurement must never affect the tool. */ }
  }
  function trackPageView(pathname: string) {
    const route = pathname.split(/[?#]/, 1)[0].replace(/^(\/[a-z0-9-]+)\/$/, "$1");
    if (route === visit?.route) return;
    const id = routes.get(route);
    if (!id && route !== "/" && route !== "/tools") { visit = undefined; return; }
    visit = { route, id };
    send("pageview");
    if (id) trackToolOpen(id);
  }
  function trackToolOpen(id: string) { if (visit) send("tool_open", id, visit); }
  function trackToolSuccess(id: string, operation: object) { send("tool_success", id, operation); }
  function trackToolFailure(id: string, operation: object) { send("tool_failure", id, operation); }
  function beginToolOperation() {
    const current = visit;
    const id = current?.id;
    if (!id || !enabled()) return inactive;
    const toolId = id;
    const downloadAction = {};
    function download() {
      if (visit === current) send("tool_download", toolId, downloadAction);
    }
    let settled = false;
    function finish(success: boolean) {
      if (settled || visit !== current) return;
      settled = true;
      if (success) trackToolSuccess(toolId, operation);
      else trackToolFailure(toolId, operation);
    }
    const operation = { active: true, download, success: () => finish(true), failure: () => finish(false) };
    return operation;
  }
  return {
    // Break the identity of this visit so queued callbacks cannot outlive
    // a consent change or a period offline, even on the same route.
    invalidate() { if (visit) visit = { ...visit }; },
    trackPageView, trackToolOpen, trackToolSuccess, trackToolFailure, beginToolOperation,
    trackDownload: (id = visit?.id, action?: object) => send("tool_download", id, action),
    trackShare: (id: string, action: object) => send("tool_share", id, action),
    trackCoffeeClick: (action: object) => send("coffee_click", undefined, action),
  };
}

// The app provides the only sink. Tools are also used in the CLI, workers and tests.
let current: Usage | undefined;
export function setUsage(usage?: Usage) { current = usage; }
export function beginToolOperation() { return current?.beginToolOperation() ?? inactive; }
export function trackDownload() { current?.trackDownload(); }
export function trackCoffeeClick(action: object) { current?.trackCoffeeClick(action); }
