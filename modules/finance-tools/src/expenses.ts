/**
 * Shared expenses (who paid, who owes): a group's expenses, each paid by one person and split
 * equally, by shares, by percentages or by exact amounts among some or all of the group.
 * Everything is in integer cents (minor units), so balances always sum to zero exactly.
 */

export type SplitMode = "equal" | "shares" | "percent" | "exact";

export interface Person { id: string; name: string }

export interface Expense {
  id: string;
  description: string;
  /** Amount in minor units (cents). */
  amount: number;
  payer: string;
  mode: SplitMode;
  /** Per person: 1/0 for equal (included or not), a weight for shares, a percentage for percent, cents for exact. Missing means 0. */
  split: Record<string, number>;
}

export interface Settlement { id: string; from: string; to: string; amount: number }
export interface Group { version: 1 | 2; currency: string; precision?: number; people: Person[]; expenses: Expense[]; settlements?: Settlement[] }

export class ExpenseError extends Error {}

/** Parses a typed amount ("1,234.50") into cents, or null. Negative amounts are refused. */
export function toCents(s: string, digits = 2): number | null {
  if (!Number.isInteger(digits) || digits < 0 || digits > 4) return null;
  const t = s.trim().replace(/[\s,_]/g, "");
  if (!(digits ? new RegExp(`^(\\d+(\\.\\d{0,${digits}})?|\\.\\d{1,${digits}})$`) : /^\d+$/).test(t)) return null;
  const [w, f = ""] = t.split(".");
  const cents = Number(w || "0") * 10 ** digits + Number(f.padEnd(digits, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Splits `cents` by non-negative weights into integers that add up exactly (largest remainder; ties to the earlier person). */
export function allocate(cents: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new ExpenseError("Choose at least one person to share this expense.");
  const raw = weights.map((w) => (cents * w) / sum);
  const out = raw.map(Math.floor);
  let left = cents - out.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; out[i]!++; left--; }
  return out;
}

/** What each person owes for one expense, in cents, keyed by person id. Throws ExpenseError with a readable reason. */
export function owedFor(e: Expense, people: Person[], digits = 2): Record<string, number> {
  if (!Number.isInteger(e.amount) || e.amount <= 0) throw new ExpenseError(`"${e.description || "Expense"}" needs an amount above zero.`);
  if (!people.some((p) => p.id === e.payer)) throw new ExpenseError(`Choose who paid for "${e.description || "this expense"}".`);
  const ids = people.map((p) => p.id);
  const v = ids.map((id) => e.split[id] ?? 0);
  if (v.some((x) => !Number.isFinite(x) || x < 0)) throw new ExpenseError(`"${e.description || "Expense"}" has a negative or invalid split.`);
  let cents: number[];
  if (e.mode === "equal") cents = allocate(e.amount, v.map((x) => (x > 0 ? 1 : 0)));
  else if (e.mode === "shares") cents = allocate(e.amount, v);
  else if (e.mode === "percent") {
    const total = v.reduce((a, b) => a + b, 0);
    if (Math.abs(total - 100) > 1e-9) throw new ExpenseError(`The percentages for "${e.description || "this expense"}" add up to ${+total.toFixed(4)}%, not 100%.`);
    cents = allocate(e.amount, v);
  } else {
    if (v.some((x) => !Number.isInteger(x))) throw new ExpenseError(`Exact amounts for "${e.description || "this expense"}" must be in whole currency units at the group's precision.`);
    const total = v.reduce((a, b) => a + b, 0);
    if (total !== e.amount) throw new ExpenseError(`The exact amounts for "${e.description || "this expense"}" add up to ${fmt(total, digits)}, not ${fmt(e.amount, digits)}.`);
    cents = v;
  }
  return Object.fromEntries(ids.map((id, i) => [id, cents[i]!]));
}
export const formatExpenseAmount = (c: number, digits = 2) => {
  const n = BigInt(Math.abs(c)), scale = 10n ** BigInt(digits);
  return `${c < 0 ? "-" : ""}${n / scale}${digits ? `.${String(n % scale).padStart(digits, "0")}` : ""}`;
};
const fmt = formatExpenseAmount;

export interface Summary {
  /** Per person: paid, their share, and balance (positive: is owed; negative: owes). Cents. */
  rows: { id: string; name: string; paid: number; share: number; balance: number }[];
  total: number;
  /** Suggested payments that settle every balance. */
  settlements: { from: string; to: string; amount: number }[];
  errors: string[];
}

/** Balances and settle-up suggestions. Expenses with errors are listed and left out. */
export function summarise(g: Pick<Group, "people" | "expenses" | "settlements" | "precision">): Summary {
  const paid: Record<string, number> = {}, share: Record<string, number> = {};
  for (const p of g.people) { paid[p.id] = 0; share[p.id] = 0; }
  const errors: string[] = [];
  let total = 0;
  for (const e of g.expenses) {
    try {
      const o = owedFor(e, g.people, g.precision ?? 2);
      for (const [id, c] of Object.entries(o)) share[id]! += c;
      paid[e.payer]! += e.amount;
      total += e.amount;
    } catch (err) {
      if (err instanceof ExpenseError) errors.push(err.message); else throw err;
    }
  }
  const rows = g.people.map((p) => ({ id: p.id, name: p.name, paid: paid[p.id]!, share: share[p.id]!, balance: paid[p.id]! - share[p.id]! }));
  for (const payment of g.settlements ?? []) {
    const from = rows.find((p) => p.id === payment.from), to = rows.find((p) => p.id === payment.to);
    if (!from || !to || from === to || !Number.isSafeInteger(payment.amount) || payment.amount <= 0) { errors.push("A payment record needs two different group members and a positive amount in whole cents."); continue; }
    from.balance += payment.amount;
    to.balance -= payment.amount;
  }
  return { rows, total, settlements: settle(rows), errors };
}

/**
 * Match equal and opposite balances first, then pair the largest outstanding balances.
 * This settles n non-zero balances in at most n-1 transfers, without claiming optimality.
 */
export function settle(rows: { id: string; balance: number }[]): { from: string; to: string; amount: number }[] {
  const debt = rows.filter((r) => r.balance < 0).map((r) => ({ id: r.id, left: -r.balance }));
  const cred = rows.filter((r) => r.balance > 0).map((r) => ({ id: r.id, left: r.balance }));
  const out: { from: string; to: string; amount: number }[] = [];
  const pick = (xs: { left: number }[]) => xs.reduce((best, x, i) => (x.left > xs[best]!.left ? i : best), 0);
  while (debt.some((d) => d.left > 0) && cred.some((c) => c.left > 0)) {
    const exact = debt.find(d => d.left > 0 && cred.some(c => c.left === d.left));
    const d = exact ?? debt[pick(debt)]!;
    const c = exact ? cred.find(c => c.left === d.left)! : cred[pick(cred)]!;
    const amount = Math.min(d.left, c.left);
    out.push({ from: d.id, to: c.id, amount });
    d.left -= amount; c.left -= amount;
  }
  return out;
}

/** Reads a group saved by `JSON.stringify(group)`. Throws ExpenseError if it isn't one. */
export function parseGroup(text: string): Group {
  let g: unknown;
  try { g = JSON.parse(text); } catch { throw new ExpenseError("This file isn't a shared-expenses file (it isn't JSON)."); }
  const o = g as Partial<Group>;
  if (!o || (o.version !== 1 && o.version !== 2) || typeof o.currency !== "string" || !Array.isArray(o.people) || !Array.isArray(o.expenses)) throw new ExpenseError("This file isn't a shared-expenses file supported by this version.");
  if (!/^[A-Z]{3}$/.test(o.currency)) throw new ExpenseError("This file needs a three-letter currency code.");
  if (o.version === 2 && (!Number.isInteger(o.precision) || o.precision! < 0 || o.precision! > 4) || o.version === 1 && o.precision !== undefined && o.precision !== 2) throw new ExpenseError("This file has an unsupported currency precision.");
  if (o.people.length > 50 || o.expenses.length > 1000) throw new ExpenseError("This file has more people or expenses than the tool allows (50 people, 1000 expenses).");
  const people = o.people.map((p) => ({ id: String(p.id), name: String(p.name).slice(0, 60) }));
  const ids = new Set(people.map((p) => p.id));
  if (ids.size !== people.length) throw new ExpenseError("This file lists the same person twice.");
  const modes: SplitMode[] = ["equal", "shares", "percent", "exact"];
  const expenses = o.expenses.map((e) => {
    if (!modes.includes(e.mode) || !ids.has(String(e.payer)) || !Number.isSafeInteger(e.amount) || e.amount <= 0) throw new ExpenseError("This file has an expense that can't be read.");
    const split: Record<string, number> = {};
    for (const [k, v] of Object.entries(e.split ?? {})) {
      if (!ids.has(k) || typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new ExpenseError("This file has an invalid expense split.");
      split[k] = v;
    }
    return { id: String(e.id), description: String(e.description ?? "").slice(0, 120), amount: e.amount, payer: String(e.payer), mode: e.mode, split };
  });
  if (new Set(expenses.map(e => e.id)).size !== expenses.length) throw new ExpenseError("This file lists the same expense record twice.");
  if (o.settlements !== undefined && (!Array.isArray(o.settlements) || o.settlements.length > 1000)) throw new ExpenseError("This file has invalid payment records or more than 1000 payments.");
  const settlements = (o.settlements ?? []).map((p) => {
    if (!p || !ids.has(String(p.from)) || !ids.has(String(p.to)) || p.from === p.to || !Number.isSafeInteger(p.amount) || p.amount <= 0) throw new ExpenseError("This file has a payment record that can't be read.");
    return { id: String(p.id), from: String(p.from), to: String(p.to), amount: p.amount };
  });
  if (new Set(settlements.map((p) => p.id)).size !== settlements.length) throw new ExpenseError("This file lists the same payment record twice.");
  return { version: o.version, currency: /^[A-Z]{3}$/.test(o.currency) ? o.currency : "USD", people, expenses, ...(o.version === 2 ? { precision: o.precision } : {}), ...(o.settlements !== undefined ? { settlements } : {}) };
}

/** CSV of the expenses and the summary; cells that a spreadsheet would run as a formula are neutralised. */
export function toCsv(g: Group, s: Summary): string {
  const amount = (n: number) => fmt(n, g.precision ?? 2);
  // Plain numbers (including negative balances) stay numbers; other cells starting with = + - @ are neutralised.
  const cell = (v: string | number) => {
    const t = String(v);
    return `"${(/^-?\d+(\.\d+)?$/.test(t) ? t : t.replace(/^([=+\-@\t\r])/, "'$1")).replace(/"/g, '""')}"`;
  };
  const name = (id: string) => g.people.find((p) => p.id === id)?.name ?? id;
  const lines = [["Description", "Amount", "Paid by", "Split"].map(cell).join(",")];
  for (const e of g.expenses) lines.push([e.description, amount(e.amount), name(e.payer), e.mode].map(cell).join(","));
  lines.push("", ["Recorded payment from", "To", "Amount"].map(cell).join(","));
  for (const p of g.settlements ?? []) lines.push([name(p.from), name(p.to), amount(p.amount)].map(cell).join(","));
  lines.push("", ["Person", "Paid", "Share", "Balance"].map(cell).join(","));
  for (const r of s.rows) lines.push([r.name, amount(r.paid), amount(r.share), amount(r.balance)].map(cell).join(","));
  lines.push("", ["From", "To", "Amount"].map(cell).join(","));
  for (const t of s.settlements) lines.push([name(t.from), name(t.to), amount(t.amount)].map(cell).join(","));
  return lines.join("\n") + "\n";
}
