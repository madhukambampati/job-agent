export * from "./countries";

/**
 * Brand and site configuration. The final product name is not decided yet, so every
 * user-visible brand string comes from here. Rebranding is a change to this file (or to the
 * VITE_BRAND_* build variables), never to components.
 */
export interface BrandConfig {
  /** Product name shown in the header, titles and footer. */
  name: string;
  /** True while the name is a placeholder; the footer says so. */
  temporaryName: boolean;
  tagline: string;
  /** True when VITE_BRAND_TAGLINE set the tagline; then it is shown as-is in every language. */
  customTagline: boolean;
  philosophy: string;
  /** Canonical origin for SEO metadata, once a domain is approved. Empty until then. */
  siteUrl: string;
  /** Where "Send feedback" leads (VITE_FEEDBACK_URL, https only). Empty: no feedback link is shown. */
  feedbackUrl: string;
  /** Sponsorship contact (VITE_BUSINESS_CONTACT): an email address or an https page. Empty until the owner supplies one. */
  businessContact: { kind: "email" | "url"; value: string } | null;
}

const httpsUrl = (raw: string | undefined): string => {
  const v = raw?.trim() ?? "";
  try {
    return v && new URL(v).protocol === "https:" ? v : "";
  } catch {
    return "";
  }
};

function contactFrom(raw: string | undefined): BrandConfig["businessContact"] {
  const v = raw?.trim() ?? "";
  if (/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v)) return { kind: "email", value: v };
  const url = httpsUrl(v);
  return url ? { kind: "url", value: url } : null;
}

type Env = Record<string, string | undefined>;

export function brandFromEnv(env: Env = {}): BrandConfig {
  const name = env.VITE_BRAND_NAME?.trim();
  return {
    name: name || "Toolkit",
    temporaryName: !name,
    tagline: env.VITE_BRAND_TAGLINE?.trim() || "Learn. Create. Work. Live.",
    customTagline: !!env.VITE_BRAND_TAGLINE?.trim(),
    philosophy: "Everything in one place. Free, and it runs on your device.",
    siteUrl: env.VITE_SITE_URL?.trim() || "",
    feedbackUrl: httpsUrl(env.VITE_FEEDBACK_URL),
    businessContact: contactFrom(env.VITE_BUSINESS_CONTACT),
  };
}
