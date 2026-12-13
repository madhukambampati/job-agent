/**
 * Newcomer guides beyond the Canada pilot (Phase 16). The same rules as `directory.ts` (D-051):
 * every entry was opened on its own official or non-profit site on the date in `checked`, the
 * summary says only what that page says, and commercial services are never listed. Where a page
 * had moved, the address it now lives at is used (D-113).
 */
import type { Operator, Topic } from "./directory";

export interface GuideResource {
  id: string;
  name: string;
  provider: string;
  operator: Operator;
  topic: Topic;
  /** "all" for the whole country, otherwise a key of the guide's `regions`. */
  region: string;
  summary: string;
  url: string;
  checked: string;
}

export interface CountryGuide {
  code: "UK" | "AU";
  name: string;
  /** Regions with their own pages; "all" is the whole country. */
  regions: Record<string, string>;
  regionLabel: string;
  regionNote: string;
  resources: GuideResource[];
  /** The government's own job board: a plain link, because the search page's address format wasn't checked. */
  jobBoard: { name: string; provider: string; url: string; note: string };
  housingNote: string;
}

const CHECKED = "2026-12-08";

export const UK: CountryGuide = {
  code: "UK",
  name: "United Kingdom",
  regions: { all: "All of the UK", ENG: "England" },
  regionLabel: "Nation",
  regionNote: "Health and renting rules differ in Scotland, Wales and Northern Ireland; only England's pages are listed so far. Check the nation listed for each service.",
  resources: [
    { id: "uk-student-visa", name: "Student visa", provider: "UK Visas and Immigration (GOV.UK)", operator: "government", topic: "documents", region: "all",
      summary: "Who can apply, fees, how long you can stay, and what you can and cannot do. Whether you may work, and how much, depends on what you study and whether it is term time; you can't be self-employed or claim public funds.",
      url: "https://www.gov.uk/student-visa", checked: CHECKED },
    { id: "uk-evisa", name: "eVisas: access and use your online immigration status", provider: "UK Visas and Immigration (GOV.UK)", operator: "government", topic: "documents", region: "all",
      summary: "eVisas have replaced physical immigration documents. Set up a free UKVI account to view your eVisa and get a share code to prove your status when you start a job or rent a home.",
      url: "https://www.gov.uk/evisa", checked: CHECKED },
    { id: "uk-ni-number", name: "Apply for a National Insurance number", provider: "GOV.UK", operator: "government", topic: "work", region: "all",
      summary: "Apply if you live in the UK, have the right to work and are working, looking for work or have an offer. You can start work before it arrives if you can prove your right to work. It can take up to 4 weeks; check your eVisa first, as you may already have one.",
      url: "https://www.gov.uk/apply-national-insurance-number", checked: CHECKED },
    { id: "uk-find-a-job", name: "Find a job", provider: "Department for Work and Pensions (GOV.UK)", operator: "government", topic: "work", region: "all",
      summary: "The government's service to search and apply for full-time and part-time jobs in England, Scotland and Wales, with a separate link for Northern Ireland.",
      url: "https://www.gov.uk/find-a-job", checked: CHECKED },
    { id: "uk-gp", name: "Register with a GP surgery", provider: "NHS", operator: "government", topic: "health", region: "ENG",
      summary: "Everyone in England can register with a GP surgery for free, mostly online. You don't need ID, proof of address or proof of immigration status. A surgery that refuses must tell you why in writing within 14 days.",
      url: "https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/", checked: CHECKED },
    { id: "uk-right-to-rent", name: "Prove your right to rent in England", provider: "GOV.UK", operator: "government", topic: "housing", region: "ENG",
      summary: "Landlords in England must check your right to rent. If you're not a British or Irish citizen you can use a share code or your original immigration documents; you choose, and the landlord can't reject an eligible document because it isn't a share code. Not needed in Wales, Scotland or Northern Ireland.",
      url: "https://www.gov.uk/prove-right-to-rent", checked: CHECKED },
    { id: "uk-renting", name: "Assured periodic tenancies: a guide for tenants", provider: "GOV.UK", operator: "government", topic: "housing", region: "ENG",
      summary: "The government's guide for most private renters in England: paying rent and deposits, pets, and ending a tenancy. It explains the rolling tenancies that replaced fixed terms from 1 May 2026. (The old \"How to rent\" address now leads here.)",
      url: "https://www.gov.uk/assured-periodic-tenancies-tenants", checked: CHECKED },
    { id: "uk-citizens-advice", name: "Citizens Advice", provider: "Citizens Advice (charity)", operator: "non-profit", topic: "services", region: "all",
      summary: "Free advice on work, housing, money, immigration and more, online and through local offices.",
      url: "https://www.citizensadvice.org.uk/", checked: CHECKED },
    { id: "uk-report-fraud", name: "Report Fraud", provider: "UK police (police.uk)", operator: "government", topic: "fraud", region: "all",
      summary: "Report fraud and cyber crime in England, Wales and Northern Ireland. If you live in Scotland or the crime happened there, contact Police Scotland on 101.",
      url: "https://www.reportfraud.police.uk/reporting-a-fraud/", checked: "2026-12-13" },
  ],
  jobBoard: { name: "Find a job", provider: "GOV.UK", url: "https://www.gov.uk/find-a-job", note: "Search for part-time work with the service's own filters. Check your eVisa's work conditions before you accept shifts." },
  housingNote: "This site doesn't list rentals, prices or landlords, and never contacts anyone for you. Read the government's guide for tenants before you sign or pay a deposit, In England you must prove your right to rent: if you aren't a British or Irish citizen you can choose a share code or your original immigration documents, and a landlord can't refuse either.",
};

export const AUSTRALIA: CountryGuide = {
  code: "AU",
  name: "Australia",
  regions: { all: "All of Australia", NSW: "New South Wales", VIC: "Victoria" },
  regionLabel: "State",
  regionNote: "Renting rules are set by each state and territory; only New South Wales and Victoria are listed so far. National pages apply everywhere.",
  resources: [
    { id: "au-student-visa", name: "Student visa (subclass 500)", provider: "Department of Home Affairs", operator: "government", topic: "documents", region: "all",
      summary: "Eligibility, costs, health insurance and the conditions of the visa, including the limit on work hours during study periods and work during course breaks.",
      url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500", checked: CHECKED },
    { id: "au-tfn", name: "Apply for a tax file number (TFN)", provider: "Australian Taxation Office", operator: "government", topic: "work", region: "all",
      summary: "How to apply for a TFN online or on paper, depending on your residency and visa. Applying is free.",
      url: "https://www.ato.gov.au/individuals-and-families/tax-file-number/apply-for-a-tfn", checked: CHECKED },
    { id: "au-fair-work", name: "Visa holders and migrants", provider: "Fair Work Ombudsman", operator: "government", topic: "work", region: "all",
      summary: "A student visa doesn't change your minimum workplace rights. Free advice, education and help for all employees, help in your language, and a fact sheet for international students.",
      url: "https://www.fairwork.gov.au/find-help-for/visa-holders-migrants", checked: CHECKED },
    { id: "au-jobs", name: "Workforce Australia job search", provider: "Australian Government", operator: "government", topic: "work", region: "all",
      summary: "The government's job board: search vacancies by keyword and location.",
      url: "https://www.workforceaustralia.gov.au/individuals/jobs/search", checked: CHECKED },
    { id: "au-oshc", name: "Overseas Student Health Cover (OSHC)", provider: "privatehealth.gov.au (Australian Government)", operator: "government", topic: "health", region: "all",
      summary: "Most international students must keep OSHC for their whole stay. What it covers, the exemptions for some countries, and the list of insurers allowed to offer it.",
      url: "https://www.privatehealth.gov.au/health_insurance/overseas/overseas_student_health_cover.htm", checked: CHECKED },
    { id: "au-banking", name: "Banking", provider: "Moneysmart (Australian Government)", operator: "government", topic: "banking", region: "all",
      summary: "Choosing transaction and savings accounts, comparing fees, direct debits, sending money overseas and what to do about problem transactions.",
      url: "https://moneysmart.gov.au/banking", checked: CHECKED },
    { id: "au-nsw-renting", name: "Renting a place to live", provider: "NSW Government (NSW Fair Trading)", operator: "government", topic: "housing", region: "NSW",
      summary: "Starting a tenancy, condition reports, bonds, repairs, rent increases, disputes and ending a tenancy in New South Wales.",
      url: "https://www.nsw.gov.au/housing-and-construction/renting-a-place-to-live", checked: CHECKED },
    { id: "au-vic-renting", name: "Renting", provider: "Consumer Affairs Victoria", operator: "government", topic: "housing", region: "VIC",
      summary: "Victoria's renters guide: agreements and applications, rent and bonds, repairs, moving out, evictions and help with disputes.",
      url: "https://www.consumer.vic.gov.au/housing/renting", checked: CHECKED },
    { id: "au-scamwatch", name: "Scamwatch", provider: "Australian Competition and Consumer Commission", operator: "government", topic: "fraud", region: "all",
      summary: "How to recognise, avoid and report scams, current alerts (including fake tax office and myGov messages) and what to do if you've been scammed.",
      url: "https://www.scamwatch.gov.au/", checked: CHECKED },
  ],
  jobBoard: { name: "Workforce Australia", provider: "Australian Government", url: "https://www.workforceaustralia.gov.au/individuals/jobs/search", note: "Search with the site's own keyword and location fields. Students: check your visa's work-hours condition before you accept shifts." },
  housingNote: "This site doesn't list rentals, prices or landlords, and never contacts anyone for you. Read your state's renting guide before you sign or pay a bond, and pay bonds only in the way that guide describes.",
};

export const COUNTRY_GUIDES = { UK, AU: AUSTRALIA } as const;

export function filterGuide(g: CountryGuide, region: string, topic: Topic | "all", query = ""): GuideResource[] {
  const q = query.trim().toLowerCase();
  return g.resources.filter((r) =>
    (region === "all" || r.region === "all" || r.region === region) &&
    (topic === "all" || r.topic === topic) &&
    (!q || `${r.name} ${r.provider} ${r.summary}`.toLowerCase().includes(q)));
}
