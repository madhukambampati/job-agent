import { describe, expect, it } from "vitest";
import { displayInvoiceNumber, invoiceNumberInput } from "../src/invoice/numbers";
import {
  computeTotals, csvCell, detectImage, divRound, emptyInvoice, formatMoney, isSafeLogoDataUrl, itemsCsv, nextInvoiceNumber, parseInvoiceJson,
  parseScaled, type Invoice, type LineItem,
} from "../src/invoice/engine";

const item = (quantity: string, unitPrice: string, taxRate = "0", description = "x"): LineItem => ({ id: Math.random().toString(), description, quantity, unitPrice, taxRate });
const invoice = (over: Partial<Invoice>): Invoice => ({ ...emptyInvoice(new Date(2026, 11, 5)), ...over });

describe("exact decimal parsing", () => {
  it("refuses malformed grouping instead of treating it as a different financial amount", () => {
    for (const input of ["1.23,456", "1234,567", "12,34", "1,23,456"]) expect(() => parseScaled(input, 2)).toThrow("is not a number");
    expect(parseScaled("1,234,567.89", 2)).toBe(123456789n);
  });

  it("localizes exact invoice input and preserves legacy stored values across display languages", () => {
    expect(invoiceNumberInput("1.234,56", "es")).toBe("1234.56");
    expect(invoiceNumberInput("١٬٢٣٤٫٥٦", "ar")).toBe("1234.56");
    expect(invoiceNumberInput("१,२३,४५६.७८", "hi")).toBe("123456.78");
    expect(invoiceNumberInput("౧౨౩.౪౫", "te")).toBe("123.45");
    expect(invoiceNumberInput("1.23,456", "en")).toBeNull();
    expect(displayInvoiceNumber("1,234.56", "es")).toBe("1234,56");
    expect(displayInvoiceNumber("9007199254740993.1234", "es")).toBe("9.007.199.254.740.993,1234");
  });
  it.each([
    ["19.99", 2, 1999n],
    ["1,234.5", 2, 123450n],
    ["1.005", 2, 101n],
    ["1.004", 2, 100n],
    ["-2.5", 0, -3n],
    [".5", 2, 50n],
    ["7", 3, 7000n],
    ["  3.10 ", 2, 310n],
  ])("%s at scale %d = %s", (input, scale, out) => expect(parseScaled(input, scale)).toBe(out));

  it("returns null for empty and rejects garbage", () => {
    expect(parseScaled("", 2)).toBeNull();
    expect(() => parseScaled("12abc", 2)).toThrow(/not a number/);
    expect(() => parseScaled("1e5", 2)).toThrow(/not a number/);
    expect(() => parseScaled(".", 2)).toThrow(/not a number/);
  });

  it("rounds half away from zero", () => {
    expect(divRound(5n, 2n)).toBe(3n);
    expect(divRound(-5n, 2n)).toBe(-3n);
    expect(divRound(4n, 3n)).toBe(1n);
  });
});

describe("invoice totals", () => {
  it("adds lines, tax and shipping without float drift", () => {
    const t = computeTotals(invoice({ items: [item("3", "0.10"), item("1", "0.20")], shipping: "5" }));
    expect(t.errors).toEqual({});
    expect(t.subtotal).toBe(50n);
    expect(t.total).toBe(550n);
  });

  it("keeps sub-cent unit prices exact and rounds only the line amount", () => {
    expect(computeTotals(invoice({ items: [item("1000", "0.0125")] })).subtotal).toBe(1250n);
    expect(computeTotals(invoice({ items: [item("3", "0.333")] })).subtotal).toBe(100n);
  });

  it("supports fractional quantities", () => {
    const t = computeTotals(invoice({ items: [item("1.5", "80")] }));
    expect(t.subtotal).toBe(12000n);
  });

  it("groups tax by rate on the discounted base", () => {
    const t = computeTotals(invoice({
      items: [item("1", "100", "10"), item("1", "100", "10"), item("2", "50", "5")],
      discount: { type: "percent", value: "10" },
    }));
    expect(t.subtotal).toBe(30000n);
    expect(t.discount).toBe(3000n);
    expect(t.taxes).toEqual([
      { rate: "5", taxable: 9000n, tax: 450n },
      { rate: "10", taxable: 18000n, tax: 1800n },
    ]);
    expect(t.total).toBe(30000n - 3000n + 2250n);
  });

  it("allocates a fixed discount exactly across lines", () => {
    const t = computeTotals(invoice({ items: [item("1", "1"), item("1", "1"), item("1", "1")], discount: { type: "amount", value: "1" } }));
    expect(t.lines.reduce((s, l) => s + l.discount, 0n)).toBe(100n);
    expect(t.lines.map((l) => l.discount).sort()).toEqual([33n, 33n, 34n]);
  });

  it("uses each currency's minor unit", () => {
    expect(computeTotals(invoice({ currency: "JPY", items: [item("3", "333.5")] })).subtotal).toBe(1001n);
    expect(computeTotals(invoice({ currency: "KWD", items: [item("1", "1.2345")] })).subtotal).toBe(1235n);
  });

  it("computes the balance after a payment", () => {
    const t = computeTotals(invoice({ items: [item("1", "100")], amountPaid: "40" }));
    expect(t.balanceDue).toBe(6000n);
  });

  it("reports each invalid field and zeroes the totals", () => {
    const t = computeTotals(invoice({
      items: [item("-1", "10"), item("1", "abc"), item("1", "10", "150")],
      discount: { type: "amount", value: "999" },
      dueDate: "2020-01-01",
    }));
    expect(Object.keys(t.errors).sort()).toEqual(["discount", "dueDate", "items.0.quantity", "items.1.unitPrice", "items.2.taxRate"]);
    expect(t.total).toBe(0n);
    expect(computeTotals(invoice({ items: [item("1", "10")], discount: { type: "amount", value: "11" } })).errors.discount).toMatch(/larger than the subtotal/);
  });

  it("formats money with the currency", () => {
    expect(formatMoney(123456n, "USD", "en-US")).toBe("$1,234.56");
    expect(formatMoney(1001n, "JPY", "en-US")).toBe("¥1,001");
    expect(formatMoney(150000n, "INR", "en-IN")).toBe("₹1,500.00");
  });
});

describe("invoice helpers", () => {
  it.each([
    ["INV-0042", "INV-0043"],
    ["INV-0099", "INV-0100"],
    ["2026/9", "2026/10"],
    ["A12-B", "A13-B"],
    ["ABC", "ABC-2"],
    ["", "INV-0001"],
  ])("next number after %s is %s", (a, b) => expect(nextInvoiceNumber(a)).toBe(b));

  it("neutralises CSV formulas", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+1")).toBe("\"'+1\"");
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe("\"a,b\"");
  });

  it("exports items as CSV", () => {
    const inv = invoice({ items: [item("2", "10.5", "0", "@SUM(A1)")] });
    expect(itemsCsv(inv, computeTotals(inv))).toBe("Description,Quantity,Unit price,Tax %,Amount\r\n\"'@SUM(A1)\",2,10.5,0,21.00\r\n");
  });

  it("detects image types by signature only", () => {
    expect(detectImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(detectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(detectImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });

  it("accepts only data URLs whose bytes match their type", () => {
    expect(isSafeLogoDataUrl("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==")).toBe(true);
    expect(isSafeLogoDataUrl("data:image/png;base64,/9j/4AAQSkZJRg==")).toBe(false);
    expect(isSafeLogoDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeLogoDataUrl("javascript:alert(1)")).toBe(false);
  });

  it("round-trips a saved invoice and drops unsafe or unknown content", () => {
    const inv = invoice({ number: "INV-7", items: [item("1", "5")], logo: "data:image/svg+xml;base64,PHN2Zz4=" });
    const back = parseInvoiceJson(JSON.stringify({ ...inv, extra: "<script>" }));
    expect(back.number).toBe("INV-7");
    expect(back.logo).toBeUndefined();
    expect("extra" in back).toBe(false);
    expect(() => parseInvoiceJson("{")).toThrow(/not valid JSON/);
    expect(() => parseInvoiceJson('{"version":2}')).toThrow(/not an invoice/);
  });
});
