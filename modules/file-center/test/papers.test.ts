import { describe, expect, it } from "vitest";
import { inWords, LETTERS, PAPERS, RENT_AGREEMENT, rollNumbers, rupees, seat, textHtml, type Paper } from "../src/papers/engine";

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
  it("every paper but the seating plan prints a notice", () => {
    for (const p of Object.values(PAPERS).flat()) if (p.id !== "exam-seating-plan") expect(p.notice, p.id).toMatch(/verify details before use.*Not .*advice/i);
    expect(PAPERS["rental-agreement-generator"]![0]!.notice).toMatch(/DRAFT TEMPLATE.*not a registered or legal agreement/);
    expect(PAPERS["medicine-schedule"]![0]!.notice).toMatch(/Follow your doctor's prescription/);
    expect(PAPERS["rent-receipt-generator"]).toBeUndefined();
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

describe("paper export fidelity", () => {
  const schedule = PAPERS["medicine-schedule"]![0]!, seating = PAPERS["exam-seating-plan"]![0]!;
  const chart = (list: string) => schedule.html!({ ...example(schedule), list });
  it("keeps timing qualifiers with or without a comma for every dose", () => {
    const html = chart("Sample L, 1 unit, morning 16:45 night before food\nSample M, 2 units, 12:00, after food");
    expect(html.match(/before food/g)).toHaveLength(3);
    expect(html.match(/after food/g)).toHaveLength(1);
    for (const value of ["Morning", "16:45", "Night", "12:00"]) expect(html).toContain(value);
    expect(chart("A, 1 item, 00:00 23:59 1 am 12:30 PM")).toContain("12:30pm");
  });
  it.each(["25:00", "08:76", "morning bedtime", "00:20 pm", "13 am", "nightly", "8:4", "12:00 noonish", "morning, 24:00", "before food"])("blocks an invalid or partial schedule (%s)", value => {
    expect(() => chart("A, 1 item, evening\nB, 1 item, " + value)).toThrow(/line 2/);
  });
  it.each([["2027-01-31","1","28 February 2027"],["2027-03-31","11","29 February 2028"],["2026-12-31","2","28 February 2027"],["2027-01-15","1","14 February 2027"]] as const)("bounds the inclusive end of a term starting %s", (start, months, end) => {
    const draft = RENT_AGREEMENT.text!({ ...example(RENT_AGREEMENT), start, months });
    expect(draft).toContain("to " + end + ".");
    expect(draft).not.toContain("for 1 months");
  });
  it("uses a singular label for a single student in the last room", () => {
    const output = seating.html!({ ...example(seating), rows: "2", cols: "2", classes: "QA: 1-9" });
    expect(output.match(/4 students/g)).toHaveLength(2);
    expect(output).toContain("1 student</p>");
  });
});
