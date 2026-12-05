/** Requirement lines from a job description. No model call, so it's fast, free and testable. */
export interface Requirement {
  text: string;
  mustHave: boolean;
}

const MUST = /requirement|qualification|what you('|’)ll need|what we('|’)re looking for|you have|you bring|must|about you|skills|experience/i;
const NICE = /nice to have|bonus|preferred|plus|good to have|extra credit|asset/i;
const NOT_REQ = /what you('|’)ll do|responsibilit|benefit|perks|about us|we offer|why join|compensation|salary/i;

/** Bullet lines under requirement-like headings; falls back to requirement-like sentences. */
export function extractRequirements(description: string): Requirement[] {
  const out: Requirement[] = [];
  let mode: "must" | "nice" | "skip" | "unknown" = "unknown";
  for (const raw of description.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^([-*•·]|\d+[.)])\s+/.test(line);
    if (!bullet) {
      if (line.length < 80) {
        if (NICE.test(line)) mode = "nice";
        else if (NOT_REQ.test(line)) mode = "skip";
        else if (MUST.test(line)) mode = "must";
      }
      continue;
    }
    if (mode === "skip") continue;
    const text = line.replace(/^([-*•·]|\d+[.)])\s+/, "").trim();
    if (text.length < 2) continue;
    out.push({ text, mustHave: mode !== "nice" });
  }
  if (!out.length) {
    for (const s of description.split(/(?<=[.;])\s+/)) {
      if (/\b(\d\+?\s*years|experience (with|in)|proficien|knowledge of|familiar(ity)? with|strong .* skills)\b/i.test(s)) out.push({ text: s.trim().slice(0, 200), mustHave: true });
    }
  }
  return out.slice(0, 25);
}

/** Highest annual number in a compensation string, or null if none or hourly. */
export function maxPostedSalary(comp?: string): number | null {
  if (!comp) return null;
  if (/hour|\/hr|per hr/i.test(comp)) return null;
  const nums = [...comp.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k)?/gi)]
    .map((m) => parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1))
    .filter((n) => n >= 10000);
  return nums.length ? Math.max(...nums) : null;
}
