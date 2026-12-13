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
  /** Owner-approved external Buy Me a Coffee page. */
  supportUrl: string;
  /** Owner-approved X profile for sponsor enquiries. */
  ownerXUrl: string;
  /** Public reporting mailbox only. Never use a personal address or the sponsor contact. */
  supportEmail: string;
  /** Optional additional sponsorship contact (VITE_BUSINESS_CONTACT): an email address or an https page. */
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

function reportingInbox(raw: string | undefined): string {
  // Accept a single plain mailbox without mailto headers, escapes or recipient lists.
  const value = raw?.trim() ?? "";
  if (!value || value.length > 254 || /[\r\n]/.test(raw ?? "")) return "";
  const [local, domain, extra] = value.split("@");
  if (!local || !domain || extra !== undefined || local.length > 64 || !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local)) return "";
  if (!/\.[a-z]{2,63}$/i.test(domain) || domain.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return "";
  return value;
}

function ownerXFrom(raw: string | undefined): string {
  const fallback = "https://x.com/madhubabukm";
  if (!raw?.trim()) return fallback;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === "https:" && u.hostname === "x.com" && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/[a-z0-9_]{1,15}\/?$/i.test(u.pathname)) return `https://x.com${u.pathname.replace(/\/$/, "")}`;
  } catch { /* Ignore an invalid override and retain the owner's approved profile. */ }
  return fallback;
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
    supportUrl: "https://buymeacoffee.com/madhubabu",
    supportEmail: reportingInbox(env.VITE_SUPPORT_EMAIL),
    ownerXUrl: ownerXFrom(env.VITE_OWNER_X_URL),
    businessContact: contactFrom(env.VITE_BUSINESS_CONTACT),
  };
}
