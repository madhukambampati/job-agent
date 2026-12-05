/**
 * Finance calculations. Pure functions over plain numbers; every result is an arithmetic
 * illustration of the inputs, never advice or a guaranteed outcome. Money is rounded to
 * cents only where a schedule needs it, so totals add up exactly.
 */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function isAmount(n: number | null): n is number {
  return n !== null && Number.isFinite(n) && n >= 0;
}

/** Equal monthly instalment for a loan. A 0% rate divides the principal evenly. */
export function emi(principal: number, annualRatePct: number, months: number): number {
  if (months <= 0) throw new RangeError("The term must be at least one month.");
  const i = annualRatePct / 1200;
  if (i === 0) return principal / months;
  const f = (1 + i) ** months;
  return (principal * i * f) / (f - 1);
}

export interface ScheduleRow { month: number; payment: number; interest: number; principal: number; balance: number }

/**
 * Month-by-month repayment schedule in cents: interest is rounded each month, the payment is the
 * rounded EMI, and the last payment absorbs the rounding so the balance ends at exactly zero.
 * `extra` is an optional fixed prepayment added to every payment.
 */
export function amortize(principal: number, annualRatePct: number, months: number, extra = 0): { rows: ScheduleRow[]; totalInterest: number; totalPaid: number } {
  const pay = round2(emi(principal, annualRatePct, months));
  const i = annualRatePct / 1200;
  let bal = round2(principal);
  const rows: ScheduleRow[] = [];
  for (let m = 1; bal > 0 && m <= months; m++) {
    const interest = round2(bal * i);
    let principalPart = round2(pay + extra - interest);
    if (principalPart >= bal || m === months) principalPart = bal;
    const payment = round2(principalPart + interest);
    bal = round2(bal - principalPart);
    rows.push({ month: m, payment, interest, principal: principalPart, balance: bal });
  }
  const totalInterest = round2(rows.reduce((s, r) => s + r.interest, 0));
  const totalPaid = round2(rows.reduce((s, r) => s + r.payment, 0));
  return { rows, totalInterest, totalPaid };
}

export function simpleInterest(principal: number, annualRatePct: number, years: number) {
  const interest = (principal * annualRatePct * years) / 100;
  return { interest, total: principal + interest };
}

export interface GrowthRow { year: number; deposits: number; interest: number; balance: number }

/**
 * Compound growth with optional monthly deposits made at the end of each month. The nominal
 * annual rate compounds `perYear` times a year; deposits earn the equivalent monthly rate.
 */
export function compound(o: { principal: number; annualRatePct: number; years: number; perYear: number; monthly?: number }): { rows: GrowthRow[]; balance: number; deposits: number; interest: number } {
  const r = o.annualRatePct / 100;
  const monthlyRate = (1 + r / o.perYear) ** (o.perYear / 12) - 1;
  const months = Math.round(o.years * 12);
  let bal = o.principal;
  let deposits = o.principal;
  const rows: GrowthRow[] = [];
  for (let m = 1; m <= months; m++) {
    bal = bal * (1 + monthlyRate) + (o.monthly ?? 0);
    deposits += o.monthly ?? 0;
    if (m % 12 === 0 || m === months) rows.push({ year: Math.ceil(m / 12), deposits, interest: bal - deposits, balance: bal });
  }
  return { rows, balance: bal, deposits, interest: bal - deposits };
}

/** Monthly deposit needed to reach `target` in `months`, starting from `current`, at a nominal annual rate compounded monthly. */
export function savingsDeposit(target: number, current: number, annualRatePct: number, months: number): number {
  if (months <= 0) throw new RangeError("Choose at least one month.");
  const i = annualRatePct / 1200;
  const grown = current * (1 + i) ** months;
  const need = target - grown;
  if (need <= 0) return 0;
  return i === 0 ? need / months : (need * i) / ((1 + i) ** months - 1);
}

/** Months until `target` is reached with a fixed monthly deposit, or null if it never is (within 100 years). */
export function monthsToGoal(target: number, current: number, annualRatePct: number, monthly: number): number | null {
  const i = annualRatePct / 1200;
  let bal = current;
  for (let m = 0; m <= 1200; m++) {
    if (bal >= target - 1e-9) return m;
    bal = bal * (1 + i) + monthly;
  }
  return null;
}

/**
 * Splits a bill into shares in cents that add up exactly to the total (largest remainder).
 * `weights` default to equal shares.
 */
export function splitBill(total: number, tipPct: number, people: number, weights?: number[]): { grand: number; shares: number[] } {
  if (!Number.isInteger(people) || people < 1) throw new RangeError("Enter at least one person.");
  const w = weights && weights.length === people ? weights : Array<number>(people).fill(1);
  const sum = w.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new RangeError("At least one share must be more than zero.");
  const cents = Math.round(total * 100 * (1 + tipPct / 100));
  const raw = w.map((x) => (cents * x) / sum);
  const base = raw.map(Math.floor);
  let left = cents - base.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; base[i]++; left--; }
  return { grand: cents / 100, shares: base.map((c) => c / 100) };
}

export type Period = "hour" | "day" | "week" | "month" | "year";
export const PERIODS: Period[] = ["hour", "day", "week", "month", "year"];

/** Converts pay between periods from the stated working pattern (no country rules assumed). */
export function convertPay(amount: number, per: Period, p: { hoursPerWeek: number; daysPerWeek: number; weeksPerYear: number }): Record<Period, number> {
  const perYear: Record<Period, number> = {
    hour: p.hoursPerWeek * p.weeksPerYear,
    day: p.daysPerWeek * p.weeksPerYear,
    week: p.weeksPerYear,
    month: 12,
    year: 1,
  };
  const yearly = amount * perYear[per];
  return Object.fromEntries(PERIODS.map((k) => [k, perYear[k] ? yearly / perYear[k] : 0])) as Record<Period, number>;
}

/** Pay for hours worked with overtime above a threshold at a multiplier, all set by the user. */
export function overtimePay(hours: number, rate: number, threshold: number, multiplier: number) {
  const regular = Math.min(hours, threshold);
  const extra = Math.max(0, hours - threshold);
  return { regularHours: regular, overtimeHours: extra, regularPay: regular * rate, overtimePay: extra * rate * multiplier, total: regular * rate + extra * rate * multiplier };
}

export interface BudgetLine { id: string; label: string; amount: string; kind: "income" | "expense"; group?: string }

/** Totals for a budget. Amounts that aren't numbers are reported, not silently dropped. */
export function budgetTotals(lines: BudgetLine[]) {
  let income = 0, expenses = 0;
  const invalid: string[] = [];
  const byGroup = new Map<string, number>();
  for (const l of lines) {
    if (!l.amount.trim()) continue;
    const n = parseAmount(l.amount);
    if (n === null) { invalid.push(l.id); continue; }
    if (l.kind === "income") income += n;
    else { expenses += n; const g = l.group?.trim() || "Other"; byGroup.set(g, (byGroup.get(g) ?? 0) + n); }
  }
  return { income: round2(income), expenses: round2(expenses), left: round2(income - expenses), invalid, byGroup: [...byGroup].map(([group, amount]) => ({ group, amount: round2(amount), share: expenses ? amount / expenses : 0 })).sort((a, b) => b.amount - a.amount) };
}

/** Parses "1,234.50" or "1 234.50" (spaces and commas as grouping). Returns null for anything else or negatives. */
export function parseAmount(s: string): number | null {
  const t = s.trim().replace(/[\s,_]/g, "");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** A rent cap as a share of income chosen by the user. */
export function rentCap(monthlyIncome: number, pct: number) {
  return (monthlyIncome * pct) / 100;
}

export const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
