import type { ToolEntry } from "@platform/core";
import { META, PREVIEW_PAGES, type DevGroup } from "./meta";

export { META, devHowTo, type DevGroup } from "./meta";

const CATEGORY: Record<DevGroup, ToolEntry["category"]> = { developer: "files", data: "files", text: "files", security: "everyday", everyday: "everyday", government: "government", finance: "finance" };

/** Tool ids by the home-page group they belong to. */
export const DEV_GROUPS: Record<DevGroup, string[]> = { developer: [], data: [], text: [], security: [], everyday: [], government: [], finance: [] };
for (const m of [...META, ...PREVIEW_PAGES]) if (!m.of) DEV_GROUPS[m.group].push(m.id);

export const tools: ToolEntry[] = [...META, ...PREVIEW_PAGES].map((m) => {
  const base = m.of ? META.find((x) => x.id === m.of)! : m;
  return {
    id: m.id,
    name: m.name,
    description: m.description,
    route: `/${m.id}`,
    category: CATEGORY[m.group],
    privacy: "local-only",
    offline: true,
    status: "available",
    processing: "On this device",
    keywords: m.keywords,
    formats: { input: m.input ?? base.input ?? [], output: m.output ?? base.output ?? [] },
    browserRequirements: ["file-checksum", "hash-generator", "hmac-generator", "totp-generator", "certificate-decoder", "key-pair-generator", "jwt-generator", "text-encryptor"].includes(m.id) ? ["Web Crypto"] : [],
    dependencies: [],
    knownLimitations: m.limits ?? base.limits ?? [],
    ...(m.of ? { variantOf: m.of } : {}),
  };
});
