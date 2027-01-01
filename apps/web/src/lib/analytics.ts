import { setUsage } from "@platform/core";
import { configuredUsage } from "./analytics-policy";

// Never delay app startup or require an analytics chunk to render a tool.
export function observeResolvedPages() {
  try {
    const usage = configuredUsage();
    if (!usage) return;
    setUsage(usage);
    return (pathname: string) => usage.trackPageView(pathname);
  } catch { return; }
}
