/**
 * Scholarship programmes and free student resources. Every entry was read on its official page on
 * the date shown. Deadlines change every cycle, so none are copied here: each entry links to the
 * page where the current deadline is published.
 */
export interface Resource {
  id: string;
  name: string;
  kind: "scholarship" | "learning" | "software";
  provider: string;
  /** Where the money or programme is for ("Study in the UK"), or who it serves. */
  region: string;
  who: string;
  summary: string;
  deadline: string;
  url: string;
  checked: string;
}

const CHECKED = "2026-12-05";
const SEE = "Changes each year; see the official page";

export const RESOURCES: Resource[] = [
  { id: "nsp", kind: "scholarship", name: "National Scholarship Portal", provider: "Government of India", region: "India", who: "Students in India",
    summary: "One portal for central and state government scholarship schemes, with One Time Registration (OTR). Renewal and new applications have separate deadlines.",
    deadline: SEE, url: "https://scholarships.gov.in/", checked: CHECKED },
  { id: "chevening", kind: "scholarship", name: "Chevening Scholarships", provider: "UK Government (FCDO)", region: "Study in the UK", who: "Emerging leaders from eligible countries",
    summary: "Fully funded one-year master's degrees in the UK.", deadline: SEE, url: "https://www.chevening.org/scholarships/", checked: CHECKED },
  { id: "cscuk", kind: "scholarship", name: "Commonwealth Scholarships and Fellowships", provider: "Commonwealth Scholarship Commission in the UK", region: "Study in the UK", who: "Citizens of eligible Commonwealth countries",
    summary: "Master's, PhD, shared (with UK universities) and fellowship awards; eligibility depends on the scheme and country.", deadline: SEE, url: "https://cscuk.fcdo.gov.uk/scholarships/", checked: CHECKED },
  { id: "fulbright", kind: "scholarship", name: "Fulbright Foreign Student Program", provider: "U.S. Department of State", region: "Study in the United States", who: "Graduate students, young professionals and artists from over 150 countries",
    summary: "Awards for graduate study and research in the US, applied for through the Fulbright commission or US embassy in your country.", deadline: SEE, url: "https://foreign.fulbrightonline.org/", checked: CHECKED },
  { id: "daad", kind: "scholarship", name: "DAAD Scholarships", provider: "German Academic Exchange Service (DAAD)", region: "Study in Germany", who: "Mainly graduates, doctoral students and postdocs",
    summary: "Scholarships for study and research in Germany, searched and applied for through DAAD's scholarship database. They are not repaid.", deadline: SEE, url: "https://www.daad.de/en/studying-in-germany/scholarships/daad-scholarships/", checked: CHECKED },
  { id: "educanada", kind: "scholarship", name: "Scholarships for international applicants (EduCanada)", provider: "Global Affairs Canada", region: "Study in Canada", who: "Non-Canadians, by programme",
    summary: "Government of Canada programmes such as the Emerging Leaders in the Americas Program and Study in Canada Scholarships, plus links for searching other awards.", deadline: SEE, url: "https://www.educanada.ca/scholarships-bourses/non_can/index.aspx?lang=eng", checked: CHECKED },
  { id: "australia-awards", kind: "scholarship", name: "Australia Awards", provider: "Australian Government (DFAT)", region: "Study in Australia", who: "Emerging leaders from eligible developing countries",
    summary: "Scholarships, fellowships and short courses for study and professional development in Australia.", deadline: SEE, url: "https://www.dfat.gov.au/people-to-people/australia-awards", checked: CHECKED },
  { id: "erasmus-mundus", kind: "scholarship", name: "Erasmus Mundus Joint Masters", provider: "European Education and Culture Executive Agency", region: "Study in Europe", who: "Students worldwide",
    summary: "A yearly catalogue of joint master's programmes run by several European universities, with scholarships for top applicants. Each programme sets its own deadline.", deadline: SEE, url: "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en", checked: CHECKED },
  { id: "swayam", kind: "learning", name: "SWAYAM", provider: "Government of India", region: "Online", who: "Anyone",
    summary: "Free online courses from Indian universities; certificates and academic credit are available for some courses.", deadline: "Courses run in semesters", url: "https://swayam.gov.in/", checked: CHECKED },
  { id: "nptel", kind: "learning", name: "NPTEL", provider: "IITs and IISc", region: "Online", who: "Anyone",
    summary: "Free engineering and science courses from the IITs and IISc, with an optional proctored certification exam.", deadline: "Courses run in semesters", url: "https://nptel.ac.in/", checked: CHECKED },
  { id: "freecodecamp", kind: "learning", name: "freeCodeCamp", provider: "freeCodeCamp.org (non-profit)", region: "Online", who: "Anyone",
    summary: "Free programming curriculum and certifications: web design, JavaScript, Python and more.", deadline: "Self-paced", url: "https://www.freecodecamp.org/learn", checked: CHECKED },
  { id: "github-pack", kind: "software", name: "GitHub Student Developer Pack", provider: "GitHub Education", region: "Online", who: "Verified students",
    summary: "Free access to developer tools and services from GitHub and partners while you are a student.", deadline: "While you are a verified student", url: "https://education.github.com/pack", checked: CHECKED },
  { id: "zotero", kind: "software", name: "Zotero", provider: "Digital Scholar (non-profit)", region: "Mac, Windows, Linux, iOS, Android", who: "Anyone",
    summary: "Free, open-source tool to collect, organise and cite research, with thousands of citation styles.", deadline: "Free", url: "https://www.zotero.org/", checked: CHECKED },
  { id: "libreoffice", kind: "software", name: "LibreOffice", provider: "The Document Foundation", region: "Windows, Mac, Linux", who: "Anyone",
    summary: "Free, open-source office suite: documents, spreadsheets, presentations, drawing and formulas.", deadline: "Free", url: "https://www.libreoffice.org/", checked: CHECKED },
];
