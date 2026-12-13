import { enabled } from "../../../../packages/core/src/release";

// Use the same paths on Pages and when the cached shell handles navigation.
export const reportRoutes = [
  ["/dmca", "/copyright"],
  ["/abuse", "/contact"],
  ...(!enabled("redact-pdf") ? [["/redact-pdf", "/redaction-status"] as const] : []),
] as const;

export function reportDestination(path: string) {
  const key = path.replace(/(?:\.html|\/)$/, "");
  return reportRoutes.find(([source]) => source === key)?.[1];
}
