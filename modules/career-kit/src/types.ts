import type { SponsorFilter } from "./sponsorship";

export type RemotePref = "any" | "remote" | "hybrid" | "onsite";
export type Source = "Greenhouse" | "Ashby" | "Lever" | "Workday" | "LinkedIn" | "Indeed" | "Glassdoor";

export interface RawListing {
  id: string;
  source: Source;
  title: string;
  company: string;
  location: string;
  workplace: "remote" | "hybrid" | "onsite";
  salaryMin: number;
  salaryMax: number;
  posted: string;
  url: string;
  summary: string;
  /** Full posting text when the source provides it (used for sponsorship evidence). */
  description?: string;
  required: string[];
  niceToHave: string[];
  autofill: boolean;
  /** True when fetched from a real public job board. */
  live?: boolean;
}

export interface Resume {
  fileName: string;
  pages: number;
  text: string;
}

export interface Preferences {
  role: string;
  location: string;
  /** Careers country filter; undefined means "follow the site-wide country preference". */
  country?: string;
  remote: RemotePref;
  minSalary: number;
  sponsorship?: SponsorFilter;
}
