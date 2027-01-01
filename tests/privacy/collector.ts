// Only loaded by build.mjs into a disposable loopback site. No external transport.
import { umamiUsage, analyticsEvents } from "@platform/core";
import { dailyUsage } from "@/lib/daily-usage";
import { registry } from "@/lib/registry";
import { analyticsOptedOut } from "@/lib/analytics-choice";

export function configuredUsage() {
  if (location.hostname !== "127.0.0.1") return;
  if (location.port !== "4387") return dailyUsage();
  return umamiUsage(registry, {
    enabled: "1", website: "11111111-2222-4333-8444-555555555555", endpoint: "https://gateway.umami.is/api/send",
    events: analyticsEvents.join(","), toolProperty: "1",
  }, {
    hostname: "example.invalid", automated: false, production: true, approved: true,
    consent: () => true, optedOut: analyticsOptedOut, online: () => navigator.onLine,
  }, (_endpoint, request) => fetch("/__test_usage", request));
}
