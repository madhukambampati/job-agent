/** Keep the source's stored ISO date intact; only its visible presentation is localized. */
export function sourceDate(iso: string, locale: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(date) : iso;
}
