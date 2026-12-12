import { describe, expect, it } from "vitest";
import { amortize, budgetTotals, compound, splitBill } from "../src/engine";
import { canonicalLocaleNumber, currencyDigits, formatAmount, formatDecimalInput, indianUnits, parseLocaleNumber } from "../src/format";
import { formatExpenseAmount, toCents } from "../src/expenses";

describe("financial language and currency are independent", () => {
  it("accepts locale separators and supported native digits without discarding invalid text", () => {
    for (const [locale, input] of [["es", "123.456,78"], ["hi", "१,२३,४५६.७८"], ["te", "౧,౨౩,౪౫౬.౭౮"], ["ar", "١٢٣٬٤٥٦٫٧٨"]]) expect(parseLocaleNumber(input!, locale!)).toBe(123456.78);
    expect(parseLocaleNumber("1 234.50", "en")).toBe(1234.5);
    expect(parseLocaleNumber("9.5", "es")).toBe(9.5);
    expect(parseLocaleNumber("1.234", "es")).toBe(1234);
    for (const [locale, input] of [["en", "12,34"], ["es", "1.2.3"], ["hi", "123,45"], ["te", "84, తెలుగు,30"], ["en", "1e309"], ["ar", "١٢x"]]) expect(parseLocaleNumber(input!, locale!)).toBeNull();
  });
  it("formats Spanish and Indian amounts and preserves arbitrarily large decimal strings", () => {
    expect(formatAmount(123456.78, "es")).toBe("123.456,78");
    expect(formatAmount(123456.78, "en-IN", "INR")).toBe("₹1,23,456.78");
    expect(formatAmount("123456789012345678901234567890.99", "en", "USD")).toBe("$123,456,789,012,345,678,901,234,567,890.99");
    expect(formatAmount("999.9999", "en", "KWD")).toContain("1,000.000");
    expect(formatAmount("99.6", "en", "JPY")).toContain("100");
    expect(indianUnits(100000)).toBe("1 lakh"); expect(indianUnits(-10000000)).toBe("-1 crore");
    expect(formatDecimalInput("90071992547409.91", "es")).toBe("90.071.992.547.409,91");
    expect(canonicalLocaleNumber("90.071.992.547.409,91", "es")).toBe("90071992547409.91");
    expect(toCents("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
    expect(formatExpenseAmount(Number.MAX_SAFE_INTEGER)).toBe("90071992547409.91");
  });
  it("keeps whole-yen and three-decimal currency shares and schedules internally consistent", () => {
    expect(currencyDigits("JPY")).toBe(0); expect(currencyDigits("KWD")).toBe(3);
    expect(splitBill(100, 0, 3, undefined, 0).shares).toEqual([34, 33, 33]);
    expect(splitBill(1, 0, 3, undefined, 3).shares).toEqual([0.334, 0.333, 0.333]);
    expect(amortize(1.234, 0, 1, 0, 3).rows).toEqual([{ month: 1, payment: 1.234, interest: 0, principal: 1.234, balance: 0 }]);
    expect(compound({ principal: 1.234, annualRatePct: 0, years: 1, perYear: 12, digits: 3 }).exact.balance).toBe("1.234");
    const budget = budgetTotals([{ id: "a", label: "a", kind: "expense", amount: "1.005" }, { id: "b", label: "b", kind: "expense", amount: "2.005" }]);
    expect(budget.expenses).toBe(3.02); expect(budget.left).toBe(-3.02);
  });
});
