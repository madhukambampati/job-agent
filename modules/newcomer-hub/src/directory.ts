/**
 * Canada pilot: official resources for newcomers. Every entry was opened on its own site on the
 * date in `checked`. Facts quoted in `summary` come from that page; nothing is copied from
 * unofficial guides. Commercial services are never listed here (D-051).
 */

export type Province = "all" | "AB" | "BC" | "ON" | "QC";
export type Topic = "documents" | "banking" | "health" | "housing" | "work" | "services" | "fraud";
export type Operator = "government" | "non-profit";

export interface Resource {
  id: string;
  name: string;
  provider: string;
  operator: Operator;
  topic: Topic;
  province: Province;
  summary: string;
  url: string;
  checked: string;
}

export const PROVINCES: Record<Province, string> = { all: "All of Canada", AB: "Alberta", BC: "British Columbia", ON: "Ontario", QC: "Quebec" };
export const TOPICS: Record<Topic, string> = {
  documents: "Documents and ID", banking: "Banking", health: "Health coverage", housing: "Renting and tenant rights",
  work: "Work and jobs", services: "Settlement help", fraud: "Fraud and scams",
};

const CHECKED = "2026-12-05";

export const RESOURCES: Resource[] = [
  { id: "sin", name: "Social Insurance Number (SIN)", provider: "Employment and Social Development Canada", operator: "government", topic: "documents", province: "all",
    summary: "The 9-digit number you need to work in Canada and to use government programs. Temporary residents get a SIN that starts with 9. Plastic SIN cards are no longer issued.",
    url: "https://www.canada.ca/en/employment-social-development/services/sin.html", checked: CHECKED },
  { id: "work-off-campus", name: "Work off campus as an international student", provider: "Immigration, Refugees and Citizenship Canada (IRCC)", operator: "government", topic: "work", province: "all",
    summary: "Who may work off campus, the weekly hour limit during regular terms, unlimited hours during scheduled breaks, and that students must track their own hours.",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/work-off-campus.html", checked: CHECKED },
  { id: "job-bank", name: "Job Bank", provider: "Employment and Social Development Canada", operator: "government", topic: "work", province: "all",
    summary: "The Government of Canada's job board: search postings, set alerts, and explore careers and wages. Includes resources for newcomers and young people.",
    url: "https://www.jobbank.gc.ca/", checked: CHECKED },
  { id: "bank-account", name: "Opening a bank account", provider: "Financial Consumer Agency of Canada", operator: "government", topic: "banking", province: "all",
    summary: "The identification banks accept (two documents, or one document plus someone who can confirm your identity), opening an account if you're not a Canadian citizen, and why a bank may refuse.",
    url: "https://www.canada.ca/en/financial-consumer-agency/services/banking/opening-bank-account.html", checked: CHECKED },
  { id: "health-cards", name: "Health cards", provider: "Health Canada", operator: "government", topic: "health", province: "all",
    summary: "Each province and territory runs its own health insurance plan and issues its own health card. Links to every province's registration page.",
    url: "https://www.canada.ca/en/health-canada/services/health-cards.html", checked: CHECKED },
  { id: "newcomer-services", name: "Find free newcomer services near you", provider: "IRCC", operator: "government", topic: "services", province: "all",
    summary: "Search for government-funded settlement organisations near you: language classes, job help and help settling in, free for eligible newcomers.",
    url: "https://ircc.canada.ca/english/newcomers/services/index.asp", checked: CHECKED },
  { id: "211", name: "211", provider: "United Way Centraide Canada and partners", operator: "non-profit", topic: "services", province: "all",
    summary: "A free, confidential line to local community and social services such as food, housing and employment help. Phone, chat, text and web, in many languages.",
    url: "https://211.ca/", checked: CHECKED },
  { id: "cmhc-renting", name: "Renting a home", provider: "Canada Mortgage and Housing Corporation (CMHC)", operator: "government", topic: "housing", province: "all",
    summary: "How renting works in Canada, for new and experienced tenants: finding a place, the rental process and tenant and landlord responsibilities. Rules differ by province.",
    url: "https://www.cmhc-schl.gc.ca/consumers/renting-a-home", checked: CHECKED },
  { id: "on-ltb", name: "Landlord and Tenant Board", provider: "Tribunals Ontario", operator: "government", topic: "housing", province: "ON",
    summary: "Ontario's tribunal for disputes between landlords and tenants, with your rights and responsibilities under the Residential Tenancies Act.",
    url: "https://tribunalsontario.ca/ltb/", checked: CHECKED },
  { id: "bc-rtb", name: "Residential tenancies", provider: "Province of British Columbia", operator: "government", topic: "housing", province: "BC",
    summary: "Guidance from the start of a tenancy to the end, forms and calculators, and dispute resolution through the Residential Tenancy Branch.",
    url: "https://www2.gov.bc.ca/gov/content/housing-tenancy/residential-tenancies", checked: CHECKED },
  { id: "ab-rta", name: "Information for landlords and tenants", provider: "Government of Alberta", operator: "government", topic: "housing", province: "AB",
    summary: "How Alberta's Residential Tenancies Act applies to most people who rent where they live, with rights, responsibilities and dispute help.",
    url: "https://www.alberta.ca/information-for-landlords-and-tenants", checked: CHECKED },
  { id: "qc-tal", name: "Tribunal administratif du logement", provider: "Government of Québec", operator: "government", topic: "housing", province: "QC",
    summary: "Québec's housing tribunal: lease rights, notices, frequently asked questions and an information line.",
    url: "https://www.tal.gouv.qc.ca/en", checked: CHECKED },
  { id: "cafc", name: "Canadian Anti-Fraud Centre", provider: "Government of Canada and the RCMP", operator: "government", topic: "fraud", province: "all",
    summary: "Recent frauds, how to protect yourself, how to report fraud and identity theft, and what to do if you've been a victim.",
    url: "https://antifraudcentre-centreantifraude.ca/index-eng.htm", checked: CHECKED },
  { id: "ircc-fraud", name: "Protect yourself from immigration fraud", provider: "IRCC", operator: "government", topic: "fraud", province: "all",
    summary: "Scams aimed at newcomers and international students, how to check that an immigration representative is authorised, and how to report fraud.",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/protect-fraud.html", checked: CHECKED },
];

export const resourceById = (id: string) => RESOURCES.find((r) => r.id === id);

export function filterResources(list: Resource[], province: Province, topic: Topic | "all", query = ""): Resource[] {
  const q = query.trim().toLowerCase();
  return list.filter((r) =>
    (province === "all" || r.province === "all" || r.province === province) &&
    (topic === "all" || r.topic === topic) &&
    (!q || `${r.name} ${r.provider} ${r.summary}`.toLowerCase().includes(q)));
}

/** A Job Bank search link. Only the keyword goes in the URL; location and job type are set on Job Bank's own page. */
export function jobBankSearchUrl(keywords: string): string {
  const q = keywords.trim().replace(/\s+/g, " ").slice(0, 100);
  return q ? `https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=${encodeURIComponent(q)}` : "https://www.jobbank.gc.ca/jobsearch/jobsearch";
}
