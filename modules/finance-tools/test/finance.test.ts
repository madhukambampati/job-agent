import { describe, expect, it } from "vitest";
import { amortize, budgetTotals, compound, convertPay, emi, monthsToGoal, overtimePay, parseAmount, savingsDeposit, simpleInterest, splitBill } from "../src/engine";

describe("loans", () => {
  it("keeps interest at a near-zero rate instead of cancelling significant digits", () => {
    const s = amortize(1000000, 0.000001, 360);
    // Independent high-precision PMT reference: 0.150416674166608793... interest.
    expect(s.totalInterest).toBe(0.15);
    expect(s.rows.at(-1)!.balance).toBe(0);
    expect(s.rows.every((row) => row.interest >= 0 && row.principal >= 0)).toBe(true);
  });
  it("distributes rounded principal and interest without negative rows", () => {
    for (const principal of [0.01, 1000, 1e6, 1e9]) for (const rate of [0, 0.000001, 7, 50, 100]) {
      const s = amortize(principal, rate, 360);
      expect(s.rows.every((r) => r.interest >= 0 && r.principal >= 0 && r.balance >= 0)).toBe(true);
      expect(s.rows.reduce((sum, r) => sum + Math.round(r.interest * 100), 0)).toBe(Math.round(s.totalInterest * 100));
      expect(s.rows.at(-1)!.balance).toBe(0);
    }
  });
  it("EMI matches the standard formula (100,000 at 12% for 12 months = 8,884.88)", () => {
    expect(emi(100000, 12, 12)).toBeCloseTo(8884.88, 2);
    expect(emi(1200, 0, 12)).toBe(100);
    expect(() => emi(1, 1, 0)).toThrow();
  });
  it("matches the exact PMT formula even for huge loans at high rates (QA audit)", () => {
    const p = 1e9, rate = 50, n = 360;
    const s = amortize(p, rate, n);
    const exactInterest = emi(p, rate, n) * n - p;
    expect(Math.abs(s.totalInterest - exactInterest)).toBeLessThanOrEqual(0.01);
    expect(s.rows).toHaveLength(n);
    expect(s.rows.at(-1)!.balance).toBe(0);
    // Every row adds up, payments differ from the EMI by at most a cent, and the principal sums to P.
    const cents = (x: number) => Math.round(x * 100);
    for (const r of s.rows) {
      expect(cents(r.payment)).toBe(cents(r.principal) + cents(r.interest));
      expect(Math.abs(r.payment - emi(p, rate, n))).toBeLessThanOrEqual(0.01);
    }
    expect(s.rows.reduce((a, r) => a + cents(r.principal), 0)).toBe(cents(p));
    expect(amortize(1200, 0, 12).totalInterest).toBe(0);
  });

  it("schedule ends at zero and adds up to the cent", () => {
    const s = amortize(100000, 12, 12);
    expect(s.rows).toHaveLength(12);
    expect(s.rows.at(-1)!.balance).toBe(0);
    const principal = s.rows.reduce((a, r) => a + r.principal, 0);
    expect(Math.round(principal * 100)).toBe(10000000);
    expect(s.totalPaid).toBeCloseTo(100000 + s.totalInterest, 2);
    expect(s.rows[0].interest).toBe(1000);
  });
  it("prepayments shorten the loan and cut interest", () => {
    const a = amortize(100000, 12, 24), b = amortize(100000, 12, 24, 2000);
    expect(b.rows.length).toBeLessThan(a.rows.length);
    expect(b.totalInterest).toBeLessThan(a.totalInterest);
    expect(b.rows.at(-1)!.balance).toBe(0);
  });
});

describe("interest and savings", () => {
  it("retains cents at extreme growth, against independent Decimal references", () => {
    for (const [perYear, balance] of [[1, "191751059232884.09"], [12, "2411882274268964.67"], [365, "3235633845412318.59"]] as const) {
      expect(compound({ principal: 1e9, annualRatePct: 50, years: 30, perYear }).exact.balance).toBe(balance);
    }
    expect(compound({ principal: 1000, annualRatePct: 0, years: 2, perYear: 12, monthly: 100 }).exact).toEqual({ balance: "3400.00", deposits: "3400.00", interest: "0.00" });
    expect(compound({ principal: 0, annualRatePct: 12, years: 1, perYear: 12, monthly: 100 }).exact.balance).toBe("1268.25");
    expect(compound({ principal: 1000, annualRatePct: -10, years: 2, perYear: 1 }).exact).toEqual({ balance: "810.00", deposits: "1000.00", interest: "-190.00" });
  });
  it("simple interest", () => expect(simpleInterest(1000, 5, 3)).toEqual({ interest: 150, total: 1150 }));
  it("annual compounding: 1000 at 10% for 2 years = 1210", () => {
    const r = compound({ principal: 1000, annualRatePct: 10, years: 2, perYear: 1 });
    expect(r.balance).toBeCloseTo(1210, 6);
    expect(r.rows.map((x) => x.year)).toEqual([1, 2]);
  });
  it("monthly compounding with deposits matches the annuity formula", () => {
    const r = compound({ principal: 0, annualRatePct: 12, years: 1, perYear: 12, monthly: 100 });
    expect(r.balance).toBeCloseTo(100 * ((1.01 ** 12 - 1) / 0.01), 6);
    expect(r.deposits).toBe(1200);
  });
  it("savings deposit and months to goal agree", () => {
    const d = savingsDeposit(10000, 1000, 6, 24);
    expect(monthsToGoal(10000, 1000, 6, d + 0.01)).toBe(24);
    expect(savingsDeposit(100, 200, 5, 12)).toBe(0);
    expect(savingsDeposit(1200, 0, 0, 12)).toBe(100);
    expect(monthsToGoal(100, 0, 0, 0)).toBeNull();
  });
});

describe("everyday money", () => {
  it("bill shares add up exactly", () => {
    const r = splitBill(100, 0, 3);
    expect(r.shares).toEqual([33.34, 33.33, 33.33]);
    expect(Math.round(r.shares.reduce((a, b) => a + b) * 100)).toBe(10000);
    const t = splitBill(85.5, 10, 4, [2, 1, 1, 1]);
    expect(t.grand).toBe(94.05);
    expect(Math.round(t.shares.reduce((a, b) => a + b) * 100)).toBe(9405);
    expect(t.shares[0]).toBeCloseTo(37.62, 2);
    expect(() => splitBill(10, 0, 0)).toThrow();
  });
  it("pay conversion is consistent both ways", () => {
    const p = { hoursPerWeek: 40, daysPerWeek: 5, weeksPerYear: 52 };
    const r = convertPay(20, "hour", p);
    expect(r.year).toBe(41600);
    expect(r.week).toBe(800);
    expect(r.day).toBe(160);
    expect(convertPay(r.month, "month", p).hour).toBeCloseTo(20, 9);
  });
  it("overtime", () => {
    expect(overtimePay(45, 20, 40, 1.5)).toEqual({ regularHours: 40, overtimeHours: 5, regularPay: 800, overtimePay: 150, total: 950 });
    expect(overtimePay(30, 20, 40, 1.5).overtimeHours).toBe(0);
  });
  it("budget totals report bad amounts", () => {
    const t = budgetTotals([
      { id: "1", label: "Pay", amount: "3,000", kind: "income" },
      { id: "2", label: "Rent", amount: "1200.50", kind: "expense", group: "Housing" },
      { id: "3", label: "Food", amount: "abc", kind: "expense" },
      { id: "4", label: "Bus", amount: "99.5", kind: "expense", group: "Transport" },
    ]);
    expect([t.income, t.expenses, t.left]).toEqual([3000, 1300, 1700]);
    expect(t.invalid).toEqual(["3"]);
    expect(t.byGroup[0]).toMatchObject({ group: "Housing", amount: 1200.5 });
  });
  it("parses amounts strictly", () => {
    expect(parseAmount("1 234.5")).toBe(1234.5);
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("1e5")).toBeNull();
    expect(parseAmount(".5")).toBe(0.5);
  });
});

describe("currency precision regressions", () => {
  it("caps a final prepayment at the outstanding balance plus interest", () => {
    const result = amortize(1000, 12, 12, 1000);
    expect(result.rows).toEqual([{ month: 1, principal: 1000, interest: 10, payment: 1010, balance: 0 }]);
    expect(result.totalPaid).toBe(1010);
  });

  it("quotes the smallest affordable unit that reaches the savings goal", () => {
    expect(savingsDeposit(1000, 0, 0, 3)).toBe(333.34);
    expect(savingsDeposit(1000, 0, 0, 12)).toBe(83.34);
    expect(savingsDeposit(1000, 0, 0, 3, 0)).toBe(334);
    expect(savingsDeposit(1000, 0, 0, 3, 3)).toBe(333.334);
    expect(savingsDeposit(1200, 0, 0, 12)).toBe(100);
    for (const rate of [0, 0.000001, 6, 12]) {
      const monthly = savingsDeposit(10000, 1000, rate, 24);
      expect(monthsToGoal(10000, 1000, rate, monthly)).toBe(24);
      expect(monthsToGoal(10000, 1000, rate, monthly - 0.01)).toBeGreaterThan(24);
    }
  });

  it("rounds a half-unit tip up before distributing shares", () => {
    expect(splitBill(35.50, 15, 3)).toEqual({ grand: 40.83, shares: [13.61, 13.61, 13.61] });
    expect(splitBill(37.50, 15, 3).grand).toBe(43.13);
    expect(splitBill(0.05, 10, 2).grand).toBe(0.06);
    expect(splitBill(5, 10, 2, undefined, 0).grand).toBe(6);
    expect(splitBill(0.005, 10, 2, undefined, 3).grand).toBe(0.006);
  });
});
