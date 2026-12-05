/** Calendar arithmetic on dates without times (no time zone surprises): "YYYY-MM-DD" strings. */

export interface Ymd { y: number; m: number; d: number }

export function parseYmd(s: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const v = { y: +m[1], m: +m[2], d: +m[3] };
  return v.m >= 1 && v.m <= 12 && v.d >= 1 && v.d <= daysInMonth(v.y, v.m) ? v : null;
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function daysInMonth(y: number, m: number) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }

/** Days since 1970-01-01 (proleptic Gregorian). */
export function toDays({ y, m, d }: Ymd): number { return Math.round(Date.UTC(y, m - 1, d) / 86_400_000); }
export function fromDays(n: number): Ymd { const t = new Date(n * 86_400_000); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
export const fmtYmd = ({ y, m, d }: Ymd) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const weekday = (x: Ymd) => ["Thursday", "Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"][((toDays(x) % 7) + 7) % 7];

/**
 * Whole years, months and days from `a` to `b` (b ≥ a), counted the way ages are: a birthday on
 * 29 February is reached on 28 February in non-leap years, and a month runs to the same day number.
 */
export function between(a: Ymd, b: Ymd): { years: number; months: number; days: number; totalDays: number; totalWeeks: number; totalMonths: number } {
  if (toDays(b) < toDays(a)) throw new RangeError("The end date is before the start date.");
  let total = (b.y - a.y) * 12 + (b.m - a.m);
  if (toDays(addMonths(a, total)) > toDays(b)) total--;
  const days = toDays(b) - toDays(addMonths(a, total));
  const totalDays = toDays(b) - toDays(a);
  return { years: Math.floor(total / 12), months: total % 12, days, totalDays, totalWeeks: Math.floor(totalDays / 7), totalMonths: total };
}

/** Adds months, clamping to the end of a shorter month (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(x: Ymd, n: number): Ymd {
  const t = x.y * 12 + (x.m - 1) + n;
  const y = Math.floor(t / 12), m = (t % 12 + 12) % 12 + 1;
  return { y, m, d: Math.min(x.d, daysInMonth(y, m)) };
}

export function addDays(x: Ymd, n: number): Ymd { return fromDays(toDays(x) + n); }

/** Monday-to-Friday days from a to b, counting both ends when `inclusive`. */
export function weekdaysBetween(a: Ymd, b: Ymd, inclusive = true): number {
  let s = toDays(a), e = toDays(b);
  if (e < s) [s, e] = [e, s];
  if (!inclusive) { s++; }
  let count = 0;
  for (let d = s; d <= e; d++) { const w = ((d % 7) + 7) % 7; if (w !== 2 && w !== 3) count++; }
  return count;
}

/** Days until the next birthday on or after `today` (0 if today). */
export function nextBirthday(birth: Ymd, today: Ymd): { date: Ymd; days: number; turning: number } {
  let y = today.y;
  let date = { y, m: birth.m, d: Math.min(birth.d, daysInMonth(y, birth.m)) };
  if (toDays(date) < toDays(today)) { y++; date = { y, m: birth.m, d: Math.min(birth.d, daysInMonth(y, birth.m)) }; }
  return { date, days: toDays(date) - toDays(today), turning: y - birth.y };
}

export function todayYmd(now = new Date()): Ymd { return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() }; }
