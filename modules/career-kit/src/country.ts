/** Links the site-wide country preference (ISO code) to the Careers country filter. */
const MAP: Record<string, string> = { US: "US", GB: "UK", CA: "Canada", IN: "India" };

/** The Careers filter value for a site country code, or "" when Careers has no filter for it. */
export function careersCountryFor(code: string | null | undefined): string {
  return (code && MAP[code.toUpperCase()]) || "";
}
