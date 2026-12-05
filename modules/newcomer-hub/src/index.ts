import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "move-abroad",
  formats: { input: [], output: [] }, processing: "Instant, on this device", browserRequirements: [], dependencies: [],
};

export const tools: ToolEntry[] = [
  { ...common, id: "newcomer-canada", name: "Newcomer Hub: Canada", route: "/newcomer-canada",
    description: "Official resources for newcomers to Canada by province and topic (SIN, banking, health cards, tenant rights, settlement services, fraud), each linked with the date checked, and a Job Bank search link for part-time work.",
    keywords: ["canada", "newcomer", "immigrant", "international student", "settlement", "sin", "job bank", "part time", "tenant rights", "rent", "ontario", "british columbia", "alberta", "quebec", "move abroad"],
    processing: "A list built into the site",
    knownLimitations: ["Canada only so far, with province pages for Alberta, British Columbia, Ontario and Quebec.", "Lists no rentals, prices, jobs or landlords, and never contacts anyone.", "General information, not legal or immigration advice."] },
  { ...common, id: "settlement-planner", name: "Canada Settlement Checklist", route: "/settlement-planner",
    description: "Step-by-step tasks from before you leave to your first month in Canada, each linked to the official page, with progress kept only if you choose.",
    keywords: ["checklist", "settlement", "canada", "arrival", "first week", "sin", "bank account", "health card", "newcomer", "planner"],
    knownLimitations: ["A general checklist: your permit, province and school may add steps.", "Not saved unless you tick \"Remember my progress on this device\"."] },
  { ...common, id: "work-hours-tracker", name: "Student Work Hours Tracker (Canada)", route: "/work-hours-tracker",
    description: "Log shifts and see weekly totals against your limit (starting from IRCC's 24 hours per week during term), with your school's scheduled breaks and employers outside Canada shown separately. CSV export.",
    keywords: ["work hours", "24 hours", "international student", "off campus", "ircc", "study permit", "part time", "shifts", "tracker", "canada"],
    formats: { input: [], output: ["csv"] },
    knownLimitations: ["Only adds up what you enter; it can't see your real hours or your permit's conditions.", "Weeks that are partly in a break are flagged for you to check against IRCC's rules.", "Not saved unless you tick \"Remember my hours on this device\"."] },
  { ...common, id: "scam-awareness", name: "Scam Awareness for Newcomers", route: "/scam-awareness",
    description: "Warning signs of rental, job and government-impersonation scams as a checklist you tick yourself, with links to report fraud to the Canadian Anti-Fraud Centre and IRCC.",
    keywords: ["scam", "fraud", "rental scam", "job scam", "fake landlord", "cra scam", "immigration fraud", "newcomer", "canada", "report fraud"],
    knownLimitations: ["A checklist, not a detector: no signs ticked doesn't mean something is genuine.", "Nothing you tick is saved or sent."] },
];
