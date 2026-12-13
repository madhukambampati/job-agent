/** Newcomer Hub logic: work-hour weeks, the settlement checklist and the scam self-check. No I/O. */

// ---------- Work hours ----------

export interface Shift {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Hours as typed, e.g. "4.5". */
  hours: string;
  employer: string;
  /** Remote work for an employer outside Canada; IRCC says it doesn't count toward the limit. */
  outsideCanada?: boolean;
}

export interface BreakPeriod {
  id: string;
  label: string;
  start: string;
  end: string;
}

export type WeekStatus = "within" | "near" | "over" | "break" | "partly-break";

export interface WeekSummary {
  start: string;
  end: string;
  /** Hours that count toward the limit. */
  counted: number;
  /** Hours worked on scheduled-break days (no limit, per IRCC). */
  onBreak: number;
  /** Hours for employers outside Canada (not counted, per IRCC). */
  excluded: number;
  status: WeekStatus;
  remaining: number;
  shifts: number;
}

/** The IRCC limit during regular academic terms, read on the source page on 2026-12-05. */
export const IRCC_TERM_LIMIT = 24;
export const IRCC_SOURCE = {
  title: "Work off campus as an international student (IRCC)",
  url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/work-off-campus.html",
  modified: "2026-04-15",
  checked: "2026-12-05",
};

const DAY = 86_400_000;
const parse = (ymd: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null;
};
const fmt = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Hours as a number, or null if it isn't between 0 and 24. */
export function parseHours(s: string): number | null {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 24 ? n : null;
}

/** Elapsed time includes shifts that are exempt from the weekly limit. */
export function dailyHours(shifts: Shift[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const shift of shifts) {
    const hours = parseHours(shift.hours);
    if (hours !== null && parse(shift.date) !== null) totals.set(shift.date, (totals.get(shift.date) ?? 0) + hours);
  }
  return totals;
}

// Allow for floating-point noise when summing fractional hours.
export const exceedsDay = (hours: number) => hours > 24 + 1e-10;

/** The first day of the week containing `ymd`; weekStartsOn 0 = Sunday … 6 = Saturday. */
export function weekStart(ymd: string, weekStartsOn = 1): string | null {
  const t = parse(ymd);
  if (t === null) return null;
  const dow = new Date(t).getUTCDay();
  return fmt(t - ((dow - weekStartsOn + 7) % 7) * DAY);
}

export function inBreak(ymd: string, breaks: BreakPeriod[]): boolean {
  const t = parse(ymd);
  if (t === null) return false;
  return breaks.some((b) => {
    const s = parse(b.start), e = parse(b.end);
    return s !== null && e !== null && t >= s && t <= e;
  });
}

/**
 * Totals per week, newest first. Hours on scheduled-break days and for employers outside Canada
 * are shown but not counted toward the limit. "near" means at least 90% of the limit.
 */
export function weeklySummary(shifts: Shift[], breaks: BreakPeriod[], limit: number, weekStartsOn = 1): { weeks: WeekSummary[]; invalid: string[] } {
  const invalid: string[] = [];
  const map = new Map<string, WeekSummary>();
  for (const s of shifts) {
    const h = parseHours(s.hours);
    const start = weekStart(s.date, weekStartsOn);
    if (h === null || start === null) { invalid.push(s.id); continue; }
    let w = map.get(start);
    if (!w) {
      w = { start, end: fmt(parse(start)! + 6 * DAY), counted: 0, onBreak: 0, excluded: 0, status: "within", remaining: limit, shifts: 0 };
      map.set(start, w);
    }
    w.shifts++;
    const isBreak = inBreak(s.date, breaks);
    if (s.outsideCanada) w.excluded += h;
    else if (isBreak) w.onBreak += h;
    else w.counted += h;
  }
  const weeks = [...map.values()].map((w) => {
    const round = (n: number) => Math.round(n * 100) / 100;
    w.counted = round(w.counted); w.onBreak = round(w.onBreak); w.excluded = round(w.excluded);
    w.remaining = round(Math.max(0, limit - w.counted));
    // A week is a full break only if all seven days fall inside break periods.
    const days = [...Array(7).keys()].map((i) => inBreak(fmt(parse(w.start)! + i * DAY), breaks));
    const allBreak = days.every(Boolean), someBreak = days.some(Boolean);
    w.status = allBreak ? "break" : w.counted > limit ? "over" : someBreak ? "partly-break" : w.counted >= limit * 0.9 ? "near" : "within";
    return w;
  }).sort((a, b) => (a.start < b.start ? 1 : -1));
  return { weeks, invalid };
}

export function shiftsToCsv(shifts: Shift[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@\t\r])/, "'$1")}"`;
  return ["Date,Hours,Employer,Employer outside Canada", ...[...shifts].sort((a, b) => (a.date < b.date ? -1 : 1)).map((s) => [s.date, s.hours, s.employer, s.outsideCanada ? "yes" : "no"].map(esc).join(","))].join("\n");
}

// ---------- Settlement checklist ----------

export type Stage = "before" | "arrival" | "first-week" | "first-month";
export const STAGES: Record<Stage, string> = { before: "Before you leave", arrival: "When you arrive", "first-week": "First week", "first-month": "First month" };

export interface Task {
  id: string;
  stage: Stage;
  title: string;
  detail: string;
  /** A resource id from the directory, or a route on this site. */
  source?: string;
  link?: { label: string; href: string };
  studentsOnly?: boolean;
}

export const TASKS: Task[] = [
  { id: "docs-carry", stage: "before", title: "Keep your passport and immigration papers in your hand luggage", detail: "You'll need them at the border and for your first appointments. Keep copies somewhere separate, such as an encrypted file only you can open." },
  { id: "budget-first", stage: "before", title: "Plan your first months' costs", detail: "Rent, deposit, food, transport and a phone plan. Use local prices you have checked yourself.", link: { label: "Open the budget planner", href: "budget-planner" } },
  { id: "learn-scams", stage: "before", title: "Learn the common scams aimed at newcomers", detail: "Rental deposits for places you haven't seen and job offers that ask for money are common.", link: { label: "Scam awareness", href: "scam-awareness" } },
  { id: "services", stage: "arrival", title: "Find free settlement services near you", detail: "Government-funded organisations help eligible newcomers with language classes, jobs and settling in.", source: "newcomer-services" },
  { id: "sin", stage: "first-week", title: "Apply for your Social Insurance Number (SIN)", detail: "You need a SIN to work. Keep it private: give it only to employers, banks and government when they need it.", source: "sin" },
  { id: "bank", stage: "first-week", title: "Open a bank account", detail: "Check which ID the bank accepts and read the fees and the account agreement before you sign.", source: "bank-account" },
  { id: "health", stage: "first-week", title: "Check how to get health coverage in your province", detail: "Each province runs its own plan, with its own rules on who is covered and when. International students may need their school's plan or private insurance.", source: "health-cards" },
  { id: "tenant-rights", stage: "first-month", title: "Learn your rights as a tenant in your province", detail: "Before you sign a lease or pay a deposit, read the official rules for your province.", source: "cmhc-renting" },
  { id: "job-bank", stage: "first-month", title: "Search for work on Job Bank", detail: "The Government of Canada's job board. Never pay anyone for a job offer.", source: "job-bank" },
  { id: "work-rules", stage: "first-month", title: "Check the rules on how many hours you may work", detail: "International students: read IRCC's off-campus work rules and confirm your permit's conditions.", source: "work-off-campus", studentsOnly: true },
  { id: "track-hours", stage: "first-month", title: "Keep a record of your work hours", detail: "IRCC says students are responsible for tracking their own hours.", link: { label: "Open the work hours tracker", href: "work-hours-tracker" }, studentsOnly: true },
  { id: "211", stage: "first-month", title: "Save 211 for local help", detail: "Free and confidential help finding food, housing and other community services.", source: "211" },
];

export function visibleTasks(student: boolean): Task[] {
  return TASKS.filter((t) => student || !t.studentsOnly);
}

export function progress(done: Record<string, boolean>, tasks: Task[]): { done: number; total: number; byStage: Record<Stage, { done: number; total: number }> } {
  const byStage = Object.fromEntries((Object.keys(STAGES) as Stage[]).map((s) => [s, { done: 0, total: 0 }])) as Record<Stage, { done: number; total: number }>;
  let d = 0;
  for (const t of tasks) {
    byStage[t.stage].total++;
    if (done[t.id]) { byStage[t.stage].done++; d++; }
  }
  return { done: d, total: tasks.length, byStage };
}

// ---------- Scam self-check ----------

export type ScamKind = "rental" | "job" | "official";
export const SCAM_KINDS: Record<ScamKind, string> = { rental: "A rental listing or landlord", job: "A job offer", official: "A call or message claiming to be from the government" };

export interface Sign { id: string; kind: ScamKind; text: string }

/** Warning signs to slow down on. General guidance; the official sources say how to report. */
export const SIGNS: Sign[] = [
  { id: "r-unseen", kind: "rental", text: "They want a deposit before you or someone you trust has seen the place in person." },
  { id: "r-away", kind: "rental", text: "The landlord says they're abroad and will mail the keys after you pay." },
  { id: "r-cheap", kind: "rental", text: "The rent is far below similar places nearby." },
  { id: "r-pay", kind: "rental", text: "They ask for payment by gift card, cryptocurrency or a money-transfer service." },
  { id: "r-rush", kind: "rental", text: "They push you to decide today because \"many people are interested\"." },
  { id: "r-lease", kind: "rental", text: "There's no written lease, or they won't let you read it before paying." },
  { id: "j-fee", kind: "job", text: "You're asked to pay for training, equipment, a permit or a job offer." },
  { id: "j-cheque", kind: "job", text: "They send you a cheque and ask you to send part of the money back or on." },
  { id: "j-easy", kind: "job", text: "The pay is very high for little work, with no interview." },
  { id: "j-personal", kind: "job", text: "They want your SIN, passport or bank details before a written offer." },
  { id: "j-contact", kind: "job", text: "Contact is only through a personal messaging app or a free email address." },
  { id: "o-threat", kind: "official", text: "They threaten arrest, deportation or losing your status unless you pay now." },
  { id: "o-pay", kind: "official", text: "They demand payment by gift card, cryptocurrency or wire transfer." },
  { id: "o-secret", kind: "official", text: "They tell you not to hang up or not to tell anyone." },
  { id: "o-info", kind: "official", text: "They ask for passwords, your SIN or banking details by phone, text or email." },
];

export function scamAdvice(kind: ScamKind, ticked: string[]): { count: number; level: "none" | "caution" | "stop" } {
  const count = SIGNS.filter((s) => s.kind === kind && ticked.includes(s.id)).length;
  return { count, level: count === 0 ? "none" : count === 1 ? "caution" : "stop" };
}
