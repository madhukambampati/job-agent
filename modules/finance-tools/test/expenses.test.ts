import { describe, expect, it } from "vitest";
import { allocate, parseGroup, settle, summarise, toCents, toCsv, type Expense, type Group } from "../src/expenses";

const people = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
const eq = (id: string, amount: number, payer: string, among = ["a", "b", "c"]): Expense =>
  ({ id, description: id, amount, payer, mode: "equal", split: Object.fromEntries(among.map((p) => [p, 1])) });

describe("shared expenses", () => {
  it("preserves legacy precision and round-trips explicit currency units without reinterpreting records", () => {
    const legacy: Group = { version: 1, currency: "JPY", people, expenses: [eq("legacy", 10000, "a")] };
    expect(parseGroup(JSON.stringify(legacy))).toEqual(legacy);
    const yen: Group = { version: 2, precision: 0, currency: "JPY", people, expenses: [eq("meal", 100, "a")] };
    const saved = parseGroup(JSON.stringify(yen)), s = summarise(saved);
    expect(saved).toEqual(yen);
    expect(s.rows.map(r => r.share)).toEqual([34, 33, 33]);
    expect(toCsv(saved, s)).toContain('"meal","100"');
    expect(toCents("1.234", 3)).toBe(1234); expect(toCents("100.5", 0)).toBeNull();
    expect(() => parseGroup(JSON.stringify({ ...yen, precision: 7 }))).toThrow(/precision/);
    expect(() => parseGroup(JSON.stringify({ ...legacy, precision: 0 }))).toThrow(/precision/);
    expect(() => parseGroup(JSON.stringify({ ...yen, currency: "bad" }))).toThrow(/currency/);
  });

  it("records partial and full payments, preserving them through save/open and CSV", () => {
    const g: Group = { version: 1, currency: "USD", people, expenses: [eq("dinner", 9000, "a"), eq("taxi", 3000, "b")], settlements: [{ id: "p1", from: "c", to: "a", amount: 1500 }] };
    const partial = summarise(g);
    expect(partial.total).toBe(12000);
    expect(partial.rows.map((r) => r.balance)).toEqual([3500, -1000, -2500]);
    expect(parseGroup(JSON.stringify(g))).toEqual(g);
    expect(toCsv(g, partial)).toContain('"C","A","15.00"');
    const paid = { ...g, settlements: [...g.settlements!, { id: "p2", from: "c", to: "a", amount: 2500 }, { id: "p3", from: "b", to: "a", amount: 1000 }] };
    expect(summarise(paid).settlements).toEqual([]);
    expect(summarise(paid).rows.every((r) => r.balance === 0)).toBe(true);
    // Removing a record restores the debt; overpayments are represented as a reversed balance.
    expect(summarise({ ...g, settlements: [] }).rows[2]!.balance).toBe(-4000);
    expect(summarise({ ...g, settlements: [{ id: "over", from: "c", to: "a", amount: 4500 }] }).rows[2]!.balance).toBe(500);
  });
  it("rejects invalid payment records on import", () => {
    const g: Group = { version: 1, currency: "USD", people, expenses: [] };
    for (const p of [{ from: "a", to: "a", amount: 100 }, { from: "a", to: "missing", amount: 100 }, { from: "a", to: "b", amount: -1 }, { from: "a", to: "b", amount: 1.5 }]) expect(() => parseGroup(JSON.stringify({ ...g, settlements: [{ id: "p", ...p }] }))).toThrow(/payment/);
  });
  it("runs the QA audit's scenario: A paid 90, B paid 30, C nothing, split equally", () => {
    const s = summarise({ people, expenses: [eq("dinner", 9000, "a"), eq("taxi", 3000, "b")] });
    expect(s.total).toBe(12000);
    expect(s.rows.map((r) => [r.name, r.paid, r.share, r.balance])).toEqual([["A", 9000, 4000, 5000], ["B", 3000, 4000, -1000], ["C", 0, 4000, -4000]]);
    expect(s.settlements).toEqual([{ from: "c", to: "a", amount: 4000 }, { from: "b", to: "a", amount: 1000 }]);
  });

  it("balances always sum to zero, with odd cents", () => {
    const s = summarise({ people, expenses: [eq("x", 1000, "a"), eq("y", 1, "b"), eq("z", 9999, "c", ["a", "c"])] });
    expect(s.rows.reduce((n, r) => n + r.balance, 0)).toBe(0);
    expect(s.rows.reduce((n, r) => n + r.share, 0)).toBe(s.total);
  });

  it("splits by shares, percentages and exact amounts", () => {
    const shares: Expense = { id: "s", description: "Rent", amount: 100000, payer: "a", mode: "shares", split: { a: 2, b: 1, c: 1 } };
    const pct: Expense = { id: "p", description: "Food", amount: 1000, payer: "b", mode: "percent", split: { a: 50, b: 25, c: 25 } };
    const exact: Expense = { id: "e", description: "Tickets", amount: 3000, payer: "c", mode: "exact", split: { a: 1000, b: 2000 } };
    const s = summarise({ people, expenses: [shares, pct, exact] });
    expect(s.errors).toEqual([]);
    expect(s.rows.map((r) => r.share)).toEqual([50000 + 500 + 1000, 25000 + 250 + 2000, 25000 + 250 + 0]);
  });

  it("reports bad expenses and leaves them out", () => {
    const pct: Expense = { id: "p", description: "Food", amount: 1000, payer: "b", mode: "percent", split: { a: 50, b: 40 } };
    const exact: Expense = { id: "e", description: "Tickets", amount: 3000, payer: "c", mode: "exact", split: { a: 1000 } };
    const nobody: Expense = { id: "n", description: "Snacks", amount: 500, payer: "a", mode: "equal", split: {} };
    const s = summarise({ people, expenses: [pct, exact, nobody, eq("ok", 300, "a")] });
    expect(s.errors).toEqual([
      'The percentages for "Food" add up to 90%, not 100%.',
      'The exact amounts for "Tickets" add up to 10.00, not 30.00.',
      "Choose at least one person to share this expense.",
    ]);
    expect(s.total).toBe(300);
  });

  it("settles in at most n-1 payments and clears every balance", () => {
    const rows = [{ id: "a", balance: 700 }, { id: "b", balance: -300 }, { id: "c", balance: -300 }, { id: "d", balance: 200 }, { id: "e", balance: -300 }];
    const t = settle(rows);
    expect(t.length).toBeLessThanOrEqual(4);
    const left = Object.fromEntries(rows.map((r) => [r.id, r.balance]));
    for (const p of t) { left[p.from]! += p.amount; left[p.to]! -= p.amount; }
    expect(Object.values(left).every((v) => v === 0)).toBe(true);
  });

  it("parses amounts to cents without floating-point error", () => {
    expect(toCents("0.1")).toBe(10);
    expect(toCents("1,234.56")).toBe(123456);
    expect(toCents("19.99")).toBe(1999);
    expect(toCents("-5")).toBeNull();
    expect(toCents("1.234")).toBeNull();
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });

  it("round-trips through JSON and refuses other files", () => {
    const g: Group = { version: 1, currency: "INR", people, expenses: [eq("dinner", 9000, "a")] };
    expect(parseGroup(JSON.stringify(g))).toEqual(g);
    expect(() => parseGroup("{}")).toThrow(/isn't a shared-expenses file/);
    expect(() => parseGroup("nope")).toThrow(/isn't JSON/);
  });

  it("writes a CSV with formulas neutralised and negative balances kept as numbers", () => {
    const g: Group = { version: 1, currency: "USD", people: [{ id: "a", name: "=HYPERLINK(1)" }, { id: "b", name: "B" }], expenses: [eq("x", 1000, "a", ["a", "b"])] };
    const csv = toCsv(g, summarise(g));
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
    expect(csv).toContain(`"B","0.00","5.00","-5.00"`);
  });
});

it("settles equal opposite balances before splitting a larger debt, including in the CSV", () => {
  const members = ["a", "b", "c", "d", "e"];
  const group: Group = {
    version: 1, currency: "USD", people: members.map(id => ({ id, name: id })),
    expenses: [1600, 1400, 1400, 200, 400].map((amount, i) => eq(String(i), amount, members[i], members)),
  };
  const summary = summarise(group);
  expect(summary.settlements).toEqual([
    { from: "e", to: "a", amount: 600 },
    { from: "d", to: "b", amount: 400 },
    { from: "d", to: "c", amount: 400 },
  ]);
  expect(toCsv(group, summary)).toContain('"e","a","6.00"\n"d","b","4.00"\n"d","c","4.00"');
});
