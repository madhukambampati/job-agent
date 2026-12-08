/**
 * Visa sponsorship, read only from what a posting says. Every result quotes the sentence it is
 * based on; with no such sentence the answer is "unknown", never a guess. Relocation help is not
 * sponsorship and is ignored.
 */
export type SponsorStatus = "available" | "conditional" | "unavailable" | "unknown";

export interface SponsorResult {
  status: SponsorStatus;
  /** The sentence from the posting the status is based on (null when unknown). */
  quote: string | null;
}

export const SPONSOR_LABEL: Record<SponsorStatus, string> = {
  available: "Says sponsorship is offered",
  conditional: "Says sponsorship may be possible",
  unavailable: "Says no sponsorship",
  unknown: "Sponsorship unknown (the posting doesn't say)",
};

const TOPIC = /\b(?:sponsor\w*|visas?|work permits?|h-?1b|tier 2|skilled worker|citizens?(?:hip)?|green card|permanent resident|right to work|authori[sz](?:ed|ation) to work)\b/i;

const UNAVAILABLE: RegExp[] = [
  /\b(?:not|unable to|cannot|can't|can ?not|won't|will not|do not|does not|don't|doesn't|are not able to|is not able to)\b[^.;]{0,50}\b(?:sponsor\w*|visas?|work permits?)\b/i,
  /\bno\s+(?:visa\s+|immigration\s+|work permit\s+)?sponsorship\b/i,
  /\bsponsorship\s+(?:is\s+)?(?:not|unavailable)\b/i,
  /\bwithout\s+(?:the\s+need\s+for\s+|requiring\s+|needing\s+|current\s+or\s+future\s+)?(?:visa\s+|employer\s+|company\s+)?sponsorship\b/i,
  /\b(?:citizens?|citizenship)\s+(?:only|is required|required)\b/i,
  /\bmust\s+be\s+an?\s+(?:\w+\s+)?citizen\b/i,
];

const CONDITIONAL: RegExp[] = [
  /\bcase[- ]by[- ]case\b/i,
  /\bmay\s+(?:be\s+able\s+to\s+)?(?:consider\s+)?sponsor\w*\b/i,
  /\bsponsorship\b[^.;]{0,40}\b(?:may|might|could)\s+be\b/i,
  /\bsponsorship\b[^.;]{0,40}\b(?:for\s+(?:exceptional|the right|some|certain|senior))\b/i,
  /\b(?:possible|potential)\s+(?:visa\s+)?sponsorship\b/i,
];

const AVAILABLE: RegExp[] = [
  /\b(?:visa\s+|immigration\s+|h-?1b\s+|skilled worker\s+)?sponsorship\s+(?:is\s+)?(?:available|provided|offered|supported)\b/i,
  /\bwe\s+(?:will\s+|can\s+|do\s+|are\s+able\s+to\s+|happily\s+)?sponsor\b/i,
  /\b(?:offer|offers|offering|provide|provides|providing|support|supports)\b[^.;]{0,30}\b(?:visa|h-?1b|work permit|immigration)\s+sponsorship\b/i,
  /\bopen\s+to\s+sponsor\w*\b/i,
  /\bh-?1b\s+(?:transfer|sponsorship)s?\s+(?:welcome|available|supported)\b/i,
];

function sentences(text: string): string[] {
  return text.replace(/\r/g, "").split(/(?<=[.!?;])\s+|\n+/).map((s) => s.replace(/^[-*•·]\s*/, "").trim()).filter(Boolean);
}

/** Classifies a posting's own statements about visa sponsorship. */
export function classifySponsorship(text: string): SponsorResult {
  let best: SponsorResult = { status: "unknown", quote: null };
  const rank: Record<SponsorStatus, number> = { unknown: 0, available: 1, conditional: 2, unavailable: 3 };
  for (const s of sentences(text)) {
    if (!TOPIC.test(s)) continue;
    const status: SponsorStatus | null = UNAVAILABLE.some((r) => r.test(s)) ? "unavailable"
      : CONDITIONAL.some((r) => r.test(s)) ? "conditional"
      : AVAILABLE.some((r) => r.test(s)) ? "available" : null;
    // A posting that both offers and restricts is reported by its most restrictive statement.
    if (status && rank[status] > rank[best.status]) best = { status, quote: s.length > 300 ? `${s.slice(0, 297)}…` : s };
  }
  return best;
}

export type SponsorFilter = "any" | "hide-unavailable" | "offered";

export function passesSponsorFilter(status: SponsorStatus, filter: SponsorFilter): boolean {
  if (filter === "hide-unavailable") return status !== "unavailable";
  if (filter === "offered") return status === "available" || status === "conditional";
  return true;
}
