import { analyticsEvents, createUsage, type AnalyticsEvent, type AnalyticsTool } from "./analytics";

type Settings = Readonly<{
  enabled?: string; website?: string; endpoint?: string; events?: string; toolProperty?: string;
}>;
type Deployment = Readonly<{
  hostname: string; production: boolean; approved: boolean; consent: () => boolean;
  optedOut: () => boolean; automated: boolean; online: () => boolean;
}>;

export const cloudEndpoint = "https://gateway.umami.is/api/send";
const websiteId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type Transport = (url: string, request: RequestInit) => Promise<unknown>;

/** A single public ingestion endpoint, never a read API token or a URL from the page.
 * Browser metadata and IP processing by the recipient still require separate approval. */
export function umamiUsage(tools: readonly AnalyticsTool[], config: Settings, deployment: Deployment,
  transport: Transport = (url, request) => fetch(url, request)) {
  const { hostname } = deployment;
  const { website, endpoint } = config;
  if (!deployment.production || !deployment.approved || deployment.automated ||
    config.enabled !== "1" || !website || !websiteId.test(website) || endpoint !== cloudEndpoint ||
    !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(hostname)) return;

  const events = new Set(config.events === undefined ? ["tool_success"] : config.events.split(",").map(x => x.trim()));
  if ([...events].some(key => !analyticsEvents.includes(key as AnalyticsEvent))) return;
  const allowed = () => deployment.online() && deployment.consent() && !deployment.optedOut();
  return createUsage(tools, allowed, (event, route, tool) => {
    if (!events.has(event)) return;
    // Exactly one attempt. No durable queue, identification, response cache or retries.
    const payload = {
      website, hostname, url: route,
      ...(event === "pageview" ? {} : { name: event }),
      ...(tool && config.toolProperty === "1" ? { data: { tool } } : {}),
    };
    void Promise.resolve().then(async () => {
      if (!allowed()) return;
      await transport(endpoint, {
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
        cache: "no-store", keepalive: true, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "event", payload }),
      });
    }).catch(() => {});
  });
}
