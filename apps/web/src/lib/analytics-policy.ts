import { dailyUsage } from "./daily-usage";

// No Umami tracker, endpoint, credentials or cloud feature switch. A preview
// or a local copy of a production bundle must never report tool activity.
export function configuredUsage() {
  if (import.meta.env.VITE_TOOL_USAGE !== "1" || !import.meta.env.PROD ||
      import.meta.env.MODE !== "production" || import.meta.env.TOOLKIT_PUBLIC_SITE !== true ||
      location.origin !== "https://toolkit-ondevice.pages.dev" || navigator.webdriver) return;
  return dailyUsage();
}
