import { describe, expect, it } from "vitest";
import { inWords, LETTERS, monthsBetween, PAPERS, RENT_AGREEMENT, RENT_RECEIPT, rollNumbers, rupees, seat, textHtml, type Paper } from "../src/papers/engine";

const example = (p: Paper) => Object.fromEntries(p.fields.map(f => [f.key, f.example ?? f.def ?? ""]));

describe("papers", () => {
  it("every paper writes its example with nothing left out", () => {
    for (const p of Object.values(PAPERS).flat()) {
      const v = example(p), out = (p.html ?? p.text)!(v);
      expect(out, p.id).not.toMatch(/undefined|NaN/);
      for (const f of p.fields) if (f.type !== "photo") expect(v[f.key] || f.optional, `${p.id}.${f.key} needs an example`).toBeTruthy();
    }
    expect(LETTERS.length).toBeGreaterThan(5);
  });
  it("rent receipts cover each month across a year end and escape names", () => {
    expect(monthsBetween("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(() => monthsBetween("2026-05", "2026-04")).toThrow();
    const html = RENT_RECEIPT.html!({ ...example(RENT_RECEIPT), tenant: "A <b>", from: "2027-02", to: "2027-02" });
    expect(html).toContain("A &lt;b&gt;"); expect(html).toContain("28 February 2027"); expect(html).toContain("Rs. 18,000"); expect(html).toContain("Rupees eighteen thousand only");
  });
  it("money", () => {
    expect(rupees(1234567.5)).toBe("Rs. 12,34,567.50");
    expect(inWords(150000.25)).toBe("Rupees one lakh fifty thousand and twenty-five paise only");
  });
  it("an 11 month agreement ends the day before", () => {
    const t = RENT_AGREEMENT.text!({ ...example(RENT_AGREEMENT), start: "2026-04-01" });
    expect(t).toContain("from 1 April 2026 to 28 February 2027");
    expect(textHtml(t)).toMatch(/^<h1/);
  });
  it("seats everyone once and separates classes", () => {
    expect(rollNumbers("08-10, A1-A2, X")).toEqual(["08", "09", "10", "A1", "A2", "X"]);
    expect(() => rollNumbers("1-3, 2")).toThrow(/twice/);
    const classes = [{ name: "8", rolls: rollNumbers("1-30") }, { name: "9", rolls: rollNumbers("1-30") }], rooms = seat(classes, 6, 5);
    expect(rooms).toHaveLength(2);
    expect(new Set(rooms.flat(2).filter(Boolean)).size).toBe(60);
    for (const row of rooms[0]!) row.forEach((s, i) => { if (i) expect(s.split("\n")[0]).not.toBe(row[i - 1]!.split("\n")[0]); });
  });
});
