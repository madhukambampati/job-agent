import { enabled } from "../../../../packages/core/src/release";

// Use the same paths on Pages and when the cached shell handles navigation.
export const reportRoutes = [
  ["/dmca", "/copyright"],
  ["/abuse", "/contact"],
  enabled("redact-pdf") ? ["/redaction-status", "/redact-pdf"] as const : ["/redact-pdf", "/redaction-status"] as const,
] as const;

export function reportDestination(path: string) {
  const key = path.replace(/(?:\.html|\/)$/, "");
  return reportRoutes.find(([source]) => source === key)?.[1];
}

// Keep each policy's prerendered title and description in sync with the live page.
export function policyMetadata(brandName: string) {
  return {
    "privacy": ["Privacy Policy", `How ${brandName} processes files, connects to other sites and stores your choices.`],
    "terms": ["Terms of Use", `Conditions for using ${brandName} and keeping control of your original files.`],
    "acceptable-use": ["Acceptable Use Policy", `Use ${brandName} only with permission and respect other people’s privacy and rights.`],
    "copyright": ["Copyright complaints", `How to report possible infringement on a public ${brandName} page.`],
    "disclaimer": ["Disclaimer", `Limits of generated files, calculations, identification photos and other outputs.`],
    "contact": ["Contact and report abuse", `Reach the ${brandName} owner about privacy, accessibility, copyright or misuse.`],
    "cookies": ["Cookies and local storage", `What ${brandName} stores on this device and how to remove it.`],
  } as const;
}
